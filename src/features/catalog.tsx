import { useState } from 'react'
import { router, useLocalSearchParams } from 'expo-router'
import { Controller, useForm } from 'react-hook-form'

import { customer, driver, product, vehicle, find, now, uid, type Catalog } from '@/data/model'
import { removeRecord, saveRecord } from '@/data/dispatch'
import { positionStatus } from '@/data/operations'
import { useClock } from '@/hooks/use-clock'
import { useData, run, save, useApp } from '@/stores/app'
import {
  Screen,
  Card,
  Row,
  Fill,
  Avatar,
  AppIcon,
  Button,
  T,
  Input,
  Chips,
  Info,
  Badge,
  Empty,
  confirm,
  colors,
  type Glyph,
} from '@/components/ui'
import { OrderCard } from './orders'
const fields = {
  customers: {
    name: 'Full name',
    company: 'Company',
    email: 'Email',
    mobile: 'Mobile',
    address: 'Delivery address',
    city: 'City',
    state: 'State',
    pin: 'PIN code',
    latitude: 'Latitude',
    longitude: 'Longitude',
    status: 'Account status',
  },
  drivers: {
    name: 'Full name',
    mobile: 'Mobile',
    email: 'Email',
    avatar: 'Avatar initials',
    vehicleId: 'Vehicle',
    availability: 'Availability',
  },
  vehicles: {
    name: 'Vehicle name',
    registration: 'Registration number',
    type: 'Vehicle type',
    capacity: 'Capacity (kg)',
    status: 'Vehicle status',
  },
  products: {
    name: 'Product name',
    category: 'Category',
    description: 'Description',
    quantity: 'Quantity',
    unit: 'Unit',
    weightKg: 'Weight per unit (kg)',
    packages: 'Packages per unit',
    status: 'Product status',
  },
}
const models = { customers: customer, drivers: driver, vehicles: vehicle, products: product }
const types: Record<Catalog, [string, string, Glyph, string]> = {
  customers: ['Customers', 'customer', 'account-outline', 'CUS'],
  drivers: ['Drivers', 'driver', 'truck-outline', 'DRV'],
  products: ['Products', 'product', 'package-variant', 'PRD'],
  vehicles: ['Vehicles', 'vehicle', 'truck-cargo-container', 'VEH'],
}
const numeric = ['latitude', 'longitude', 'capacity', 'quantity', 'weightKg', 'packages']
function CatalogList({ kind }: { kind: Catalog }) {
  const db = useData()
  const [query, set] = useState(''),
    [filter, choose] = useState('All'),
    [ascending, sort] = useState(true)
  const [title, single, icon] = types[kind]
  const items = [...db[kind]]
    .filter(
      (r) =>
        Object.values(r).join(' ').toLowerCase().includes(query.toLowerCase()) &&
        (filter === 'All' || filter === ('status' in r ? r.status : r.availability)),
    )
    .sort((a, b) => a.name.localeCompare(b.name) * (ascending ? 1 : -1))
  return (
    <Screen
      title={title}
      back={kind === 'vehicles' || kind === 'products'}
      action={
        <Button
          title="Add"
          icon="plus"
          onPress={() => router.push({ pathname: '/(admin)/edit/[key]', params: { key: kind } })}
        />
      }
    >
      <Input placeholder={'Search ' + title.toLowerCase()} value={query} change={set} />
      <Row>
        <Fill>
          <Chips
            items={[
              'All',
              ...new Set(db[kind].map((r) => ('status' in r ? r.status : r.availability))),
            ]}
            value={filter}
            select={choose}
          />
        </Fill>
        <Button secondary title={ascending ? 'A–Z' : 'Z–A'} onPress={() => sort(!ascending)} />
      </Row>
      {!items.length && <Empty message={'No ' + single + ' records'} />}
      {items.map((r) => (
        <Card
          key={r.id}
          onPress={() =>
            router.push({ pathname: '/(admin)/record/[key]', params: { key: kind, id: r.id } })
          }
        >
          <Row>
            <Avatar
              name={r.name}
              icon={kind === 'drivers' || kind === 'customers' ? undefined : icon}
            />
            <Fill>
              <T bold>{r.name}</T>
              <T kind="small">
                {r.id} ·{' '}
                {'registration' in r
                  ? r.registration
                  : 'company' in r
                    ? r.company
                    : 'category' in r
                      ? r.category
                      : r.mobile}
              </T>
            </Fill>
            <AppIcon name="chevron-right" />
          </Row>
          <Badge value={'status' in r ? r.status : r.availability} />
        </Card>
      ))}
    </Screen>
  )
}
export const Drivers = () => <CatalogList kind="drivers" />
export const Customers = () => <CatalogList kind="customers" />
export const Products = () => <CatalogList kind="products" />
export const Vehicles = () => <CatalogList kind="vehicles" />
function useRecord() {
  const { key, id } = useLocalSearchParams<{ key: Catalog; id?: string }>()
  const db = useData()
  return {
    kind: key,
    db,
    id,
    record: Object.hasOwn(types, key) ? find([...db[key]], id ?? null) : undefined,
  }
}
export function RecordPage() {
  const { kind, db, record: r } = useRecord()
  const time = useClock()
  const sharing = useApp((s) => s.sharing)
  if (!r)
    return (
      <Screen back title="Record">
        <Empty />
      </Screen>
    )
  const orders = db.orders.filter(
    (o) =>
      o.customerId === r.id ||
      o.driverId === r.id ||
      o.vehicleId === r.id ||
      o.products.some((p) => p.productId === r.id),
  )
  const loc = db.locations
    .filter((l) => l.driverId === r.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  return (
    <Screen title={types[kind][1] + ' profile'} back>
      <Card>
        <Row>
          <Avatar name={r.name} />
          <Fill>
            <T kind="heading">{r.name}</T>
            <T kind="small">{r.id}</T>
          </Fill>
        </Row>
        {Object.entries(fields[kind])
          .filter(([k]) => k !== 'name' && k !== 'avatar')
          .map(([k, title]) => (
            <Info key={k} title={title} value={String(Reflect.get(r, k) ?? 'Unassigned')} />
          ))}
        {'createdAt' in r && <Info title="Created" value={r.createdAt.slice(0, 10)} />}
        {'registration' in r && (
          <Info
            title="Assigned driver"
            value={db.drivers.find((d) => d.vehicleId === r.id)?.name}
          />
        )}
        {'vehicleId' in r && (
          <>
            <Info title="Registration" value={find(db.vehicles, r.vehicleId)?.registration} />
            <Info title="Type" value={find(db.vehicles, r.vehicleId)?.type} />
            <Info title="Area" value={loc?.area} />
            <Info
              title="Coordinates"
              value={loc && loc.latitude.toFixed(5) + ', ' + loc.longitude.toFixed(5)}
            />
            <Info title="Last update" value={loc && new Date(loc.updatedAt).toLocaleString()} />
            <Info title="Sharing" value={positionStatus(loc, sharing, time).status} />
          </>
        )}
      </Card>
      <Button
        title="Edit"
        onPress={() =>
          router.push({ pathname: '/(admin)/edit/[key]', params: { key: kind, id: r.id } })
        }
      />
      <Button
        title="Delete"
        color={colors.red}
        secondary
        onPress={() =>
          confirm('Delete ' + r.name + '?', 'This removes the local record.', () =>
            run(async () => {
              await save((db) => removeRecord(db, kind, r.id), 'Deleted')
              router.back()
            }),
          )
        }
      />
      <T kind="heading">Orders & history</T>
      {orders.length ? orders.map((o) => <OrderCard key={o.id} order={o} />) : <Empty />}
    </Screen>
  )
}
export function Editor() {
  const { kind, db, id, record } = useRecord()
  const form = useForm<Record<string, string>>({
    defaultValues: Object.fromEntries(
      Object.entries(
        record ?? {
          status: 'Active',
          availability: 'Available',
          city: 'Hyderabad',
          state: 'Telangana',
          quantity: 1,
          packages: 1,
          unit: 'pieces',
        },
      ).map(([k, v]) => [k, String(v ?? '')]),
    ),
  })
  if (!Object.hasOwn(types, kind) || (id && !record))
    return (
      <Screen back title="Record">
        <Empty />
      </Screen>
    )
  const [, single, , prefix] = types[kind]
  const submit = form.handleSubmit((values) =>
    run(async () => {
      const raw: Record<string, unknown> = { ...record, ...values, id: id ?? uid(prefix) }
      for (const k of numeric)
        if (k in fields[kind]) raw[k] = values[k]?.trim() ? Number(values[k]) : undefined
      if (kind === 'customers')
        raw.createdAt = record && 'createdAt' in record ? record.createdAt : now()
      if (kind === 'drivers') {
        raw.vehicleId = values.vehicleId || null
        raw.avatar =
          values.avatar ||
          values.name
            ?.split(' ')
            .map((n) => n[0])
            .join('')
            .slice(0, 2)
      }
      if (kind === 'products') raw.image = record && 'image' in record ? record.image : 'box'
      const parsed = models[kind].safeParse(raw)
      if (!parsed.success) {
        for (const issue of parsed.error.issues)
          form.setError(String(issue.path[0]), { message: issue.message })
        return
      }
      await save((db) => saveRecord(db, kind, parsed.data, !!id), 'Saved')
      router.back()
    }),
  )
  return (
    <Screen back title={(id ? 'Edit ' : 'Add ') + single}>
      {Object.entries(fields[kind]).map(([k, title]) => {
        const options =
          k === 'status'
            ? ['Active', kind === 'vehicles' ? 'Maintenance' : 'Inactive']
            : k === 'availability'
              ? record &&
                'availability' in record &&
                ['Assigned', 'On trip'].includes(record.availability)
                ? [record.availability]
                : ['Available', 'Offline']
              : undefined
        const vehicles = db.vehicles.filter(
          (v) => !db.drivers.some((d) => d.vehicleId === v.id && d.id !== id),
        )
        return (
          <Controller
            key={k}
            name={k}
            control={form.control}
            defaultValue=""
            render={({ field, fieldState }) => {
              if (k === 'vehicleId')
                return (
                  <Card>
                    <T bold>Assigned vehicle</T>
                    <Button
                      title="Unassigned"
                      secondary={!!field.value}
                      onPress={() => field.onChange('')}
                    />
                    {vehicles.map((v) => (
                      <Button
                        key={v.id}
                        title={v.registration + ' · ' + v.name}
                        secondary={field.value !== v.id}
                        onPress={() => field.onChange(v.id)}
                      />
                    ))}
                  </Card>
                )
              if (options)
                return (
                  <>
                    <T bold>{title}</T>
                    <Chips items={options} value={field.value} select={field.onChange} />
                  </>
                )
              return (
                <Input
                  title={title}
                  value={field.value}
                  change={field.onChange}
                  error={fieldState.error?.message}
                  number={numeric.includes(k)}
                />
              )
            }}
          />
        )
      })}
      <Button title={'Save ' + single} onPress={submit} disabled={form.formState.isSubmitting} />
    </Screen>
  )
}
