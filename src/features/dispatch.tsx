import { useState } from 'react'
import { router, useLocalSearchParams } from 'expo-router'
import { useForm, Controller } from 'react-hook-form'
import { z } from 'zod'
import { active, assigned, find, point, type Order } from '@/data/model'
import { localDay } from '@/data/operations'
import { assign, createOrder, vehicleLoad } from '@/data/dispatch'
import { useData, save, run } from '@/stores/app'
import {
  Button,
  Empty,
  Screen,
  Card,
  Row,
  Fill,
  Input,
  T,
  Info,
  confirm,
  AppIcon,
  Action,
  Chips,
  colors,
} from '@/components/ui'
import { OrderCard } from './orders'
const formSchema = z.object({
  pickupAddress: z.string().trim().min(1),
  deliveryAddress: z.string().trim().min(1),
  expectedDeliveryDate: z.iso.date(),
  instructions: z.string(),
  pickup: point,
  destination: point,
})
const fields = {
  pickupAddress: 'Pickup address',
  pickupLat: 'Pickup latitude',
  pickupLon: 'Pickup longitude',
  deliveryAddress: 'Delivery address',
  destLat: 'Destination latitude',
  destLon: 'Destination longitude',
  expectedDeliveryDate: 'Expected delivery (YYYY-MM-DD)',
  instructions: 'Special instructions',
}
export function NewOrder() {
  const db = useData()
  const [customerId, select] = useState('')
  const [qty, set] = useState<Record<string, string>>({})
  const [search, query] = useState('')
  const [picking, showPicker] = useState(false)
  const form = useForm<Record<keyof typeof fields, string>>({
    defaultValues: {
      pickupAddress: '',
      pickupLat: '',
      pickupLon: '',
      deliveryAddress: '',
      destLat: '',
      destLon: '',
      expectedDeliveryDate: '',
      instructions: '',
    },
  })
  const customers = db.customers.filter((c) => c.status === 'Active')
  const products = db.products.filter((p) => p.status === 'Active')
  const chosen = products.filter((p) => p.id in qty)
  const matches = products.filter(
    (p) => !(p.id in qty) && p.name.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const weight = chosen.reduce((sum, p) => sum + p.weightKg * (Number(qty[p.id]) || 0), 0)
  const packages = chosen.reduce((sum, p) => sum + p.packages * (Number(qty[p.id]) || 0), 0)
  const invalidQuantity = (p: (typeof products)[number]) => {
    const value = Number(qty[p.id])
    return !Number.isInteger(value) || value < 1 || value > p.quantity
  }
  const submit = form.handleSubmit((v) =>
    run(async () => {
      const coord = (s: string) => (s.trim() ? Number(s) : NaN)
      const result = formSchema.safeParse({
        ...v,
        pickup: { latitude: coord(v.pickupLat), longitude: coord(v.pickupLon) },
        destination: { latitude: coord(v.destLat), longitude: coord(v.destLon) },
      })
      if (!result.success) throw Error('Check both addresses, coordinates and delivery date.')
      if (result.data.expectedDeliveryDate < localDay(new Date()))
        throw Error('Choose today or a later date.')
      await save(
        (db) =>
          createOrder(
            db,
            { ...result.data, customerId },
            Object.fromEntries(chosen.map((p) => [p.id, Number(qty[p.id])])),
          ),
        'Order created',
      )
      router.back()
    }),
  )
  return (
    <Screen title="New order" back>
      <T kind="heading">Customer</T>
      {customers.length ? (
        <Chips
          items={customers.map((c) => c.name + ' · ' + c.id)}
          value={customers.find((c) => c.id === customerId)?.name + ' · ' + customerId}
          select={(s) => {
            const c = customers.find((c) => s.endsWith(c.id))!
            select(c.id)
            form.setValue('deliveryAddress', c.address + ', ' + c.city)
            form.setValue('destLat', String(c.latitude))
            form.setValue('destLon', String(c.longitude))
          }}
        />
      ) : (
        <Empty message="Add an active customer first" />
      )}
      <Row>
        <Fill>
          <T kind="heading">Products</T>
        </Fill>
        <Button
          title={picking ? 'Done' : 'Add product'}
          secondary
          icon={picking ? 'check' : 'plus'}
          onPress={() => showPicker(!picking)}
        />
      </Row>
      {picking && (
        <Card>
          <Input placeholder="Search products" value={search} change={query} />
          {matches.slice(0, 5).map((p) => (
            <Row key={p.id}>
              <Fill>
                <T bold>{p.name}</T>
                <T kind="small">
                  {p.quantity} {p.unit} · {p.weightKg} kg each
                </T>
              </Fill>
              <Button
                title="Add"
                secondary
                onPress={() => {
                  set({ ...qty, [p.id]: '1' })
                  query('')
                  showPicker(false)
                }}
              />
            </Row>
          ))}
          {matches.length > 5 && <T kind="small">Search to narrow {matches.length} results</T>}
          {!matches.length && <T kind="small">No matching products</T>}
        </Card>
      )}
      {chosen.map((p) => (
        <Card key={p.id}>
          <Row>
            <Fill>
              <T bold>{p.name}</T>
              <T kind="small">
                Up to {p.quantity} {p.unit}
              </T>
            </Fill>
            <Input
              compact
              placeholder="Qty"
              number
              value={qty[p.id]}
              change={(v) => set({ ...qty, [p.id]: v })}
            />
            <Action
              title={'Remove ' + p.name}
              name="close"
              onPress={() => {
                const copy = { ...qty }
                delete copy[p.id]
                set(copy)
              }}
            />
          </Row>
          {invalidQuantity(p) && (
            <T kind="small" color={colors.red}>
              Enter 1 to {p.quantity} whole units
            </T>
          )}
        </Card>
      ))}
      {chosen.length > 0 && (
        <T bold>
          {packages} packages · {weight.toFixed(2)} kg
        </T>
      )}
      <T kind="heading">Delivery details</T>
      {Object.entries(fields).map(([key, title]) => (
        <Controller
          key={key}
          name={key as keyof typeof fields}
          control={form.control}
          render={({ field }) => (
            <Input
              title={title}
              number={/Lat|Lon/.test(key)}
              value={field.value}
              change={field.onChange}
            />
          )}
        />
      ))}
      <Button
        title="Create order"
        disabled={
          !customerId ||
          !chosen.length ||
          chosen.some(invalidQuantity) ||
          form.formState.isSubmitting
        }
        onPress={submit}
      />
    </Screen>
  )
}
export function Assignments() {
  const db = useData()
  const { id } = useLocalSearchParams<{ id?: string }>()
  const [ids, set] = useState<string[]>(id ? [id] : [])
  const [driverId, choose] = useState('')
  const options = db.orders.filter((o) => active(o) && (!assigned(o) || o.id === id))
  const selected = options.filter((o) => ids.includes(o.id))
  const sum = (orders: Order[]) => orders.reduce((s, o) => s + o.totalWeight, 0)
  const weight = sum(selected),
    driver = find(db.drivers, driverId),
    vehicle = find(db.vehicles, driver?.vehicleId ?? null)
  const load = vehicle ? vehicleLoad(db, vehicle.id) : 0
  const excess = vehicle && load + weight > vehicle.capacity
  const drivers = db.drivers.filter(
    (d) =>
      d.availability !== 'Offline' &&
      find(db.vehicles, d.vehicleId)?.status === 'Active' &&
      !selected.some((o) => o.driverId === d.id),
  )
  return (
    <Screen title="Assign deliveries" back>
      <T kind="heading">Select orders</T>
      {!options.length && <Empty message="No unassigned orders" />}
      {options.map((o) => (
        <OrderCard
          key={o.id}
          order={o}
          compact
          selected={ids.includes(o.id)}
          select={() => {
            set(ids.includes(o.id) ? ids.filter((i) => i !== o.id) : [...ids, o.id])
            choose('')
          }}
        />
      ))}
      {selected.length > 0 && (
        <T bold>
          {selected.length} selected · {weight} kg
        </T>
      )}
      <T kind="heading">Drivers & vehicles</T>
      {!drivers.length && <Empty message="No drivers with available vehicles" />}
      {drivers.map((d) => {
        const v = find(db.vehicles, d.vehicleId)!
        const available = v.capacity - vehicleLoad(db, v.id)
        return (
          <Card key={d.id} onPress={() => choose(d.id)}>
            <Row>
              <Fill>
                <T bold>
                  {d.name} · {d.availability}
                </T>
                <T kind="small">
                  {v.registration} · {available} kg available
                </T>
              </Fill>
              {available < weight && (
                <T kind="small" color={colors.red}>
                  Over capacity
                </T>
              )}
              <AppIcon name={driverId === d.id ? 'radiobox-marked' : 'radiobox-blank'} />
            </Row>
          </Card>
        )
      })}
      <Card>
        <T kind="heading">Assignment summary</T>
        {selected.map((o) => (
          <Info
            key={o.id}
            title={find(db.customers, o.customerId)?.name ?? o.id}
            value={o.products.map((p) => p.name + ' × ' + p.quantity).join(', ')}
          />
        ))}
        <Info title="Orders" value={selected.length} />
        <Info title="Total load" value={weight + ' kg'} />
        {vehicle && (
          <>
            <Info title="Driver" value={driver?.name} />
            <Info title="Vehicle" value={vehicle.registration} />
            <Info title="Combined load" value={load + weight + ' / ' + vehicle.capacity + ' kg'} />
          </>
        )}
        {excess && <T color={colors.red}>Vehicle capacity exceeded.</T>}
      </Card>
      <Button
        title="Confirm assignment"
        disabled={!driver || !selected.length || !!excess}
        onPress={() =>
          confirm(
            'Assign to ' + driver?.name + '?',
            selected.length +
              ' orders · ' +
              weight +
              ' kg.' +
              (selected.some(assigned) ? ' Reassigned orders restart at pickup.' : ''),
            () =>
              run(async () => {
                await save(
                  (db) =>
                    assign(
                      db,
                      selected.map((o) => o.id),
                      driverId,
                    ),
                  'Delivery assigned',
                )
                router.back()
              }),
          )
        }
      />
    </Screen>
  )
}
