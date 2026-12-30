import { useState } from 'react'
import { Linking } from 'react-native'
import { localDay, orderDate, priorityOrders } from '@/data/operations'
import { router, useLocalSearchParams } from 'expo-router'
import {
  assigned,
  active,
  find,
  visibleOrders,
  label,
  stages,
  type Order,
  type Status,
} from '@/data/model'
import { advance, startTrip } from '@/data/dispatch'
import { useData, useSession, save, run, useApp } from '@/stores/app'
import {
  Screen,
  Disclosure,
  Card,
  T,
  Button,
  Input,
  Row,
  Fill,
  AppIcon,
  Empty,
  Chips,
  Avatar,
  Info,
  Badge,
  confirm,
  colors,
  useTheme,
} from '@/components/ui'
export function track(id: string, driver = false) {
  router.push(
    driver
      ? { pathname: '/(driver)/(tabs)/live-location', params: { id } }
      : { pathname: '/(customer)/(tabs)/track', params: { id } },
  )
}
export function OrderCard({
  order: o,
  select,
  selected,
  compact,
}: {
  order: Order
  select?: () => void
  selected?: boolean
  compact?: boolean
}) {
  const db = useData(),
    session = useSession()
  const driver = find(db.drivers, o.driverId),
    customer = find(db.customers, o.customerId)
  const open = () =>
    router.push({
      pathname:
        session.role === 'admin'
          ? '/(admin)/details/[id]'
          : session.role === 'driver'
            ? '/(driver)/details/[id]'
            : '/(customer)/details/[id]',
      params: { id: o.id },
    })
  const overdue = active(o) && o.expectedDeliveryDate < localDay(new Date())
  const products = compact ? o.products.slice(0, 1) : o.products
  return (
    <Card onPress={select ?? open} style={{ gap: 8 }}>
      <Row>
        <Fill>
          <T bold>{session.role === 'customer' ? o.id : customer?.name}</T>
          <T kind="small">
            {session.role === 'customer' ? orderDate(localDay(new Date(o.createdAt))) : o.id}
          </T>
        </Fill>
        <Badge value={o.status} />
        {select ? (
          <AppIcon name={selected ? 'checkbox-marked' : 'checkbox-blank-outline'} />
        ) : (
          <AppIcon name="chevron-right" size={18} />
        )}
      </Row>
      {session.role === 'driver' && active(o) && (
        <Row>
          <AppIcon name={o.status === 'assigned' ? 'warehouse' : 'map-marker-outline'} size={18} />
          <Fill>
            <T>{o.status === 'assigned' ? o.pickupAddress : o.deliveryAddress}</T>
          </Fill>
        </Row>
      )}
      {products.map((p) => (
        <T key={p.productId}>
          {p.name} × {p.quantity} {p.unit}
        </T>
      ))}
      {compact && o.products.length > 1 && (
        <T kind="small">+{o.products.length - 1} more products</T>
      )}
      <T kind="small" color={overdue ? colors.red : undefined}>
        {o.totalPackages} packages · {o.totalWeight} kg ·{' '}
        {overdue ? 'Overdue' : active(o) ? 'Due' : 'Expected'} {orderDate(o.expectedDeliveryDate)}
      </T>
      {session.role !== 'driver' && driver && (
        <T kind="small">
          {driver.name} · {find(db.vehicles, o.vehicleId)?.registration}
        </T>
      )}
      {session.role === 'customer' && assigned(o) && !compact && (
        <Button secondary icon="map-marker-path" title="Track order" onPress={() => track(o.id)} />
      )}
      {session.role === 'driver' && assigned(o) && !compact && <DriverAction order={o} />}
    </Card>
  )
}
export function Orders() {
  const db = useData(),
    session = useSession()
  const [query, set] = useState(''),
    [filter, choose] = useState(session.role === 'driver' ? 'Open' : 'All'),
    [ascending, sort] = useState(false)
  const admin = session.role === 'admin',
    driver = session.role === 'driver'
  const sharing = useApp((s) => s.sharing)
  const visible = visibleOrders(db, session)
  const orders = (filter === 'Open' ? priorityOrders(visible, sharing) : visible).filter((o) => {
    const terms = [
      o.id,
      ...o.products.map((p) => p.name),
      o.deliveryAddress,
      find(db.customers, o.customerId)?.name,
      find(db.drivers, o.driverId)?.name,
    ]
    return (
      terms.join(' ').toLowerCase().includes(query.toLowerCase()) &&
      (filter === 'Open' ||
        filter === 'All' ||
        o.status === filter ||
        (!admin &&
          filter === 'pending' &&
          ['ready_for_pickup', 'assigned', 'picked_up'].includes(o.status)) ||
        (!admin && filter === 'in_transit' && o.status === 'arriving'))
    )
  })
  if (filter !== 'Open')
    orders.sort((a, b) => a.createdAt.localeCompare(b.createdAt) * (ascending ? 1 : -1))
  const groups = driver ? [...new Set(orders.map((o) => o.customerId))] : ['all']
  return (
    <Screen
      title={admin ? 'Orders' : driver ? 'Deliveries' : 'My orders'}
      action={
        admin ? (
          <Button title="New" icon="plus" onPress={() => router.push('/(admin)/new-order')} />
        ) : undefined
      }
    >
      {admin && (
        <Button
          secondary
          title="Assign deliveries"
          icon="truck-check-outline"
          onPress={() => router.push('/(admin)/assignments')}
        />
      )}
      <Input value={query} change={set} placeholder="Search orders" />
      <Row>
        <Fill>
          <Chips
            items={
              admin
                ? ['All', 'Open', ...stages]
                : ['Open', 'All', 'pending', 'in_transit', 'delivered', 'cancelled']
            }
            value={filter}
            select={choose}
          />
        </Fill>
        {filter !== 'Open' && (
          <Button
            title={ascending ? 'Oldest' : 'Newest'}
            secondary
            onPress={() => sort(!ascending)}
          />
        )}
      </Row>
      {!orders.length && <Empty />}
      {groups.map((key) => (
        <Fill key={key}>
          {orders
            .filter((o) => !driver || o.customerId === key)
            .map((o) => (
              <OrderCard key={o.id} order={o} />
            ))}
        </Fill>
      ))}
    </Screen>
  )
}
const actions: Partial<Record<Status, string>> = {
  picked_up: 'Confirm pickup',
  in_transit: 'Mark as in transit',
  arriving: 'Mark as arriving',
  delivered: 'Confirm delivery',
}
export function DriverAction({ order: o }: { order: Order }) {
  const db = useData(),
    session = useSession()
  const next = stages[stages.indexOf(o.status) + 1]
  const needsStart = o.status === 'picked_up' && !find(db.assignments, o.assignmentId)?.startedAt
  const title = needsStart ? 'Start trip' : actions[next]
  if (!title || session.role !== 'driver' || !assigned(o) || o.driverId !== session.id) return null
  const address = o.status === 'assigned' ? o.pickupAddress : o.deliveryAddress
  return (
    <Button
      title={title}
      icon={next === 'delivered' ? 'check-circle-outline' : 'arrow-right'}
      onPress={() =>
        confirm(title + '?', o.id + ' · ' + address + '\nUse controls while parked.', () =>
          run(async () => {
            await save(
              (d) => (needsStart ? startTrip(d, session, o.id) : advance(d, session, o.id, next)),
              needsStart ? 'Trip started' : 'Order updated',
            )
            if (!needsStart && next === 'in_transit') track(o.id, true)
          }),
        )
      }
    />
  )
}
export function Details() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const db = useData(),
    session = useSession(),
    t = useTheme()
  const o = find(visibleOrders(db, session), id)
  if (!o)
    return (
      <Screen back title="Order">
        <Empty message="Order unavailable" />
      </Screen>
    )
  const driver = find(db.drivers, o.driverId),
    vehicle = find(db.vehicles, o.vehicleId),
    customer = find(db.customers, o.customerId)
  const events = db['delivery-history'].filter((e) => e.orderId === o.id)
  const change = (status: Status) =>
    confirm(
      status === 'cancelled' ? 'Cancel order?' : label(status) + '?',
      o.id + ' · ' + o.deliveryAddress,
      () =>
        run(async () => {
          await save((db) => advance(db, session, id, status), 'Order updated')
        }),
    )
  return (
    <Screen title={o.id} back>
      <Card>
        <Row>
          <Fill>
            <T kind="heading">{customer?.name}</T>
            <T kind="small">{customer?.company}</T>
          </Fill>
          <Badge value={o.status} />
        </Row>
        <T kind="small">Expected {orderDate(o.expectedDeliveryDate)}</T>
        {session.role === 'driver' && active(o) && (
          <>
            <Row>
              <AppIcon name={o.status === 'assigned' ? 'warehouse' : 'map-marker-outline'} />
              <Fill>
                <T bold>{o.status === 'assigned' ? o.pickupAddress : o.deliveryAddress}</T>
              </Fill>
            </Row>
            {!!o.instructions && <T>{o.instructions}</T>}
            <DriverAction order={o} />
            {customer && (
              <Button
                secondary
                title="Call customer"
                icon="phone-outline"
                onPress={() => run(() => Linking.openURL('tel:' + customer.mobile))}
              />
            )}
          </>
        )}
        {session.role !== 'admin' && assigned(o) && (
          <Button
            title="Live tracking"
            secondary
            icon="map-marker-path"
            onPress={() => track(id, session.role === 'driver')}
          />
        )}
      </Card>
      <Card>
        <T kind="heading">Shipment</T>
        {o.products.map((p) => (
          <Row key={p.productId}>
            <Avatar
              icon={
                p.image === 'chair'
                  ? 'chair-rolling'
                  : p.image === 'pipes'
                    ? 'pipe'
                    : 'package-variant-closed'
              }
            />
            <Fill>
              <T bold>{p.name}</T>
              <T kind="small">
                {p.quantity} {p.unit} · {p.packages} packages · {p.weightKg} kg
              </T>
            </Fill>
          </Row>
        ))}
        <Info title="Total packages" value={o.totalPackages} />
        <Info title="Weight" value={o.totalWeight + ' kg'} />
      </Card>
      <Card>
        <T kind="heading">Delivery route</T>
        <Row>
          <AppIcon name="warehouse" />
          <Fill>
            <T>{o.pickupAddress}</T>
          </Fill>
        </Row>
        <Row>
          <AppIcon name="map-marker" />
          <Fill>
            <T>{o.deliveryAddress}</T>
          </Fill>
        </Row>
        {!!o.instructions && session.role !== 'driver' && <T>Instructions · {o.instructions}</T>}
        <Disclosure title="Route details">
          <Info title="Pickup coordinates" value={o.pickup.latitude + ', ' + o.pickup.longitude} />
          <Info
            title="Destination"
            value={o.destination.latitude + ', ' + o.destination.longitude}
          />
          <Info title="Created" value={new Date(o.createdAt).toLocaleString()} />
          <Info title="Updated" value={new Date(o.updatedAt).toLocaleString()} />
        </Disclosure>
      </Card>
      {driver && session.role !== 'driver' && (
        <Card>
          <Row>
            <Avatar name={driver.avatar} />
            <Fill>
              <T bold>{driver.name}</T>
              <T kind="small">
                {vehicle?.registration} · {vehicle?.type}
              </T>
            </Fill>
          </Row>
          <Info title="Vehicle" value={vehicle?.name} />
          <Info title="Driver ID" value={driver.id} />
        </Card>
      )}
      {session.role === 'admin' && active(o) && (
        <>
          {o.status === 'pending' && (
            <Button title="Ready for pickup" onPress={() => change('ready_for_pickup')} />
          )}
          <Button
            title={driver ? 'Reassign' : 'Assign driver'}
            onPress={() => router.push({ pathname: '/(admin)/assignments', params: { id } })}
          />
          <Button
            title="Cancel order"
            secondary
            color={colors.red}
            onPress={() => change('cancelled')}
          />
        </>
      )}
      <Disclosure title="Delivery timeline" icon="history">
        <Card>
          {events.map((e, i) => (
            <Row key={e.id}>
              <AppIcon
                name={i === events.length - 1 ? 'record-circle' : 'check-circle-outline'}
                color={i === events.length - 1 ? t.accent : colors.green}
              />
              <Fill>
                <T bold>{label(e.status)}</T>
                <T kind="small">{new Date(e.at).toLocaleString()}</T>
              </Fill>
            </Row>
          ))}
        </Card>
      </Disclosure>
    </Screen>
  )
}
