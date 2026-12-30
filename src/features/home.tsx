import { useState } from 'react'
import { View } from 'react-native'
import { router } from 'expo-router'
import { assigned, moving, visibleOrders, find, stages, label, type Role } from '@/data/model'
import {
  localDay,
  orderDate,
  priorityOrders,
  orderPosition,
  positionStatus,
  arrival,
} from '@/data/operations'
import { exportData } from '@/data/native'
import { useClock } from '@/hooks/use-clock'
import { useData, useSession, save, run, logout, login, boot, useApp } from '@/stores/app'
import { stop } from '@/services/tracking'
import { FleetMap } from '@/components/maps'
import {
  Screen,
  Disclosure,
  AppIcon,
  T,
  Avatar,
  Card,
  Row,
  Fill,
  Button,
  Info,
  Badge,
  Stats,
  Empty,
  Menu,
  Chips,
  Input,
  confirm,
  colors,
  useTheme,
} from '@/components/ui'
import { OrderCard, track, DriverAction } from './orders'
export function Dashboard() {
  const db = useData(),
    theme = useTheme()
  const [search, set] = useState(''),
    [filter, choose] = useState('All')
  const orders = db.orders.filter(
    (o) =>
      [o.id, find(db.customers, o.customerId)?.name, find(db.drivers, o.driverId)?.name]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === 'All' || filter === o.status),
  )
  const count = (s: string) => orders.filter((o) => o.status === s).length
  const time = useClock()
  const sharing = useApp((s) => s.sharing)
  const today = localDay(new Date(time))
  const open = priorityOrders(db.orders, sharing)
  const unassigned = open.filter((o) => !assigned(o))
  const overdue = open.filter((o) => o.expectedDeliveryDate < today)
  const fleet = db.locations.filter((l) =>
    open.some(
      (o) => moving(o) && o.assignmentId === l.assignmentId && orderPosition(db, o, sharing) === l,
    ),
  )
  const activeFleet = fleet.filter((l) => positionStatus(l, sharing, time).live)
  const attention = [...overdue, ...unassigned.filter((o) => o.expectedDeliveryDate >= today)]
  const completed = orders.filter((o) => o.status === 'delivered').length
  return (
    <Screen title="Dispatch" action={<Avatar name={db.admins[0]?.name} />}>
      <Card style={{ backgroundColor: colors.ink, gap: 16 }}>
        <Row>
          <Fill>
            <T kind="small" color={colors.mist}>
              Awaiting assignment
            </T>
            <T kind="title" color={colors.white}>
              {unassigned.length}
            </T>
          </Fill>
          <Fill>
            <T kind="small" color={colors.mist}>
              In transit
            </T>
            <T kind="title" color={colors.white}>
              {open.filter(moving).length}
            </T>
          </Fill>
          <Fill>
            <T kind="small" color={colors.mist}>
              Overdue
            </T>
            <T kind="title" color={overdue.length ? '#FFB9A7' : colors.white}>
              {overdue.length}
            </T>
          </Fill>
        </Row>
        <Row>
          <Fill>
            <Button
              title="New order"
              icon="plus"
              onPress={() => router.push('/(admin)/new-order')}
            />
          </Fill>
          <Fill>
            <Button
              title="Assign"
              color={colors.blue}
              icon="truck-outline"
              onPress={() => router.push('/(admin)/assignments')}
            />
          </Fill>
        </Row>
      </Card>
      {attention.length > 0 && (
        <>
          <Row>
            <Fill>
              <T kind="heading">Needs attention</T>
            </Fill>
            <Button
              title="All orders"
              secondary
              onPress={() => router.navigate('/(admin)/(tabs)/orders')}
            />
          </Row>
          {attention.slice(0, 3).map((o) => (
            <OrderCard key={o.id} order={o} compact />
          ))}
        </>
      )}
      <Row>
        <Fill>
          <T kind="heading">Fleet</T>
        </Fill>
        <T kind="small">{activeFleet.length} sharing now</T>
      </Row>
      <FleetMap locations={fleet} />
      {fleet.map((l) => (
        <Card
          key={l.assignmentId}
          style={{ paddingVertical: 12 }}
          onPress={() =>
            router.push({
              pathname: '/(admin)/record/[key]',
              params: { key: 'drivers', id: l.driverId },
            })
          }
        >
          <Row>
            <Avatar icon="truck-outline" />
            <Fill>
              <T bold>{find(db.drivers, l.driverId)?.name}</T>
              <T kind="small">
                {l.area} · {positionStatus(l, sharing, time).status}
              </T>
            </Fill>
            <AppIcon name="chevron-right" />
          </Row>
        </Card>
      ))}
      <Disclosure title="Reports & activity" icon="chart-box-outline">
        <Stats
          items={[
            ['Customers', db.customers.length, 'account-group-outline'],
            ['Drivers', db.drivers.length, 'account-outline'],
            ['Vehicles', db.vehicles.length, 'truck-outline'],
            ['Orders', db.orders.length, 'clipboard-list-outline'],
            ['Pending', db.orders.filter((o) => o.status === 'pending').length, 'clock-outline'],
            [
              'Assigned',
              db.orders.filter((o) => o.status === 'assigned').length,
              'account-check-outline',
            ],
            ['Active deliveries', open.filter(moving).length, 'map-marker-path'],
            [
              'Completed',
              db.orders.filter((o) => o.status === 'delivered').length,
              'check-circle-outline',
            ],
          ]}
        />
        <Card>
          <T kind="heading">Driver availability</T>
          {['Available', 'Assigned', 'On trip', 'Offline'].map((s) => (
            <Info key={s} title={s} value={db.drivers.filter((d) => d.availability === s).length} />
          ))}
        </Card>
        <Input placeholder="Find order, customer or driver" value={search} change={set} />
        <Chips items={['All', ...stages]} value={filter} select={choose} />
        <Card>
          <T kind="heading">Delivery performance</T>
          <T>
            {completed} of {orders.length} orders delivered
          </T>
          <View style={{ backgroundColor: theme.line, borderRadius: 6, overflow: 'hidden' }}>
            <View
              style={{
                height: 12,
                width: (100 * completed) / Math.max(1, orders.length) + '%',
                backgroundColor: colors.green,
              }}
            />
          </View>
          <T kind="heading">Order distribution</T>
          {stages.map((s) => (
            <Row key={s}>
              <Fill>
                <T kind="small">{label(s)}</T>
              </Fill>
              <Fill>
                <View style={{ height: 7, borderRadius: 5, backgroundColor: theme.line }}>
                  <View
                    style={{
                      height: 7,
                      borderRadius: 5,
                      width: (100 * count(s)) / Math.max(1, orders.length) + '%',
                      backgroundColor: theme.accent,
                    }}
                  />
                </View>
              </Fill>
              <T bold>{count(s)}</T>
            </Row>
          ))}
        </Card>
        <T kind="heading">Recent activity</T>
        {db['delivery-history']
          .filter((e) => orders.some((o) => o.id === e.orderId))
          .slice(-4)
          .reverse()
          .map((e) => (
            <Row key={e.id}>
              <Fill>
                <T bold>
                  {e.orderId} · {label(e.status)}
                </T>
                <T kind="small">{new Date(e.at).toLocaleString()}</T>
              </Fill>
            </Row>
          ))}
        <T kind="heading">Recent orders</T>
        {orders.length ? (
          orders.slice(0, 4).map((o) => <OrderCard key={o.id} order={o} />)
        ) : (
          <Empty />
        )}
      </Disclosure>
    </Screen>
  )
}
export function CustomerHome() {
  const db = useData(),
    session = useSession(),
    customer = find(db.customers, session.id)
  const sharing = useApp((s) => s.sharing)
  const time = useClock()
  const orders = visibleOrders(db, session)
  const open = priorityOrders(orders, sharing)
  const delivery = open[0]
  const driver = find(db.drivers, delivery?.driverId ?? null)
  const location = delivery && orderPosition(db, delivery, sharing)
  const estimate = delivery && arrival(delivery, location, sharing, time)
  const recent = orders
    .filter((o) => o.id !== delivery?.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return (
    <Screen
      title={'Hello, ' + customer?.name.split(' ')[0]}
      action={<Avatar name={customer?.name} />}
    >
      {delivery ? (
        <Card>
          <Row>
            <Fill>
              <T kind="small">{delivery.id}</T>
              <T kind="heading">Due {orderDate(delivery.expectedDeliveryDate)}</T>
            </Fill>
            <Badge value={delivery.status} />
          </Row>
          {driver ? (
            <>
              <FleetMap key={delivery.id} locations={location ? [location] : []} order={delivery} />
              <Row>
                <Avatar name={driver.avatar} />
                <Fill>
                  <T bold>{driver.name}</T>
                  <T kind="small">{find(db.vehicles, delivery.vehicleId)?.registration}</T>
                </Fill>
                <T kind="small">{positionStatus(location, sharing, time).status}</T>
              </Row>
              {location && (
                <Row>
                  <Fill>
                    <T bold>{location.area}</T>
                    <T kind="small">Updated {new Date(location.updatedAt).toLocaleString()}</T>
                  </Fill>
                  {estimate && (
                    <T bold>
                      Est. {estimate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </T>
                  )}
                </Row>
              )}
            </>
          ) : (
            <T kind="small">Waiting for a driver assignment</T>
          )}
          <T>{delivery.products.map((p) => p.name + ' × ' + p.quantity).join(' · ')}</T>
          <Button
            title={driver ? 'Track delivery' : 'View order'}
            icon={driver ? 'map-marker-path' : 'package-variant'}
            onPress={() =>
              driver
                ? track(delivery.id)
                : router.push({ pathname: '/(customer)/details/[id]', params: { id: delivery.id } })
            }
          />
        </Card>
      ) : (
        <Empty message="No open orders" />
      )}
      <Row>
        <Fill>
          <T kind="heading">Other orders</T>
        </Fill>
        <Button
          title="View all"
          secondary
          onPress={() => router.navigate('/(customer)/(tabs)/orders')}
        />
      </Row>
      {recent.length ? (
        recent.slice(0, 3).map((o) => <OrderCard key={o.id} order={o} compact />)
      ) : (
        <T kind="small">No other orders</T>
      )}
    </Screen>
  )
}
export function DriverHome() {
  const db = useData(),
    session = useSession(),
    driver = find(db.drivers, session.id)!
  const sharing = useApp((s) => s.sharing)
  const vehicle = find(db.vehicles, driver.vehicleId),
    orders = visibleOrders(db, session)
  const open = priorityOrders(orders, sharing),
    job = open[0]
  const time = useClock()
  const today = localDay(new Date(time))
  const location = job && orderPosition(db, job, sharing)
  const customer = find(db.customers, job?.customerId ?? null)
  const pickup = job?.status === 'assigned'
  return (
    <Screen title={'Hello, ' + driver.name.split(' ')[0]} action={<Avatar name={driver.avatar} />}>
      <Card style={{ backgroundColor: colors.ink }}>
        <Row>
          <AppIcon name="truck-outline" color={colors.mist} size={28} />
          <Fill>
            <T bold color={colors.white}>
              {vehicle?.registration ?? 'No vehicle assigned'}
            </T>
            <T kind="small" color={colors.mist}>
              {vehicle ? vehicle.name + ' · ' : ''}
              {driver.availability}
            </T>
          </Fill>
        </Row>
        <Row>
          {[
            ['Open stops', open.length],
            ['Packages', open.reduce((s, o) => s + o.totalPackages, 0)],
            ['Load', open.reduce((s, o) => s + o.totalWeight, 0) + ' kg'],
          ].map(([name, value]) => (
            <Fill key={name}>
              <T kind="heading" color={colors.white}>
                {value}
              </T>
              <T kind="small" color={colors.mist}>
                {name}
              </T>
            </Fill>
          ))}
        </Row>
      </Card>
      {job ? (
        <>
          <T kind="heading">{pickup ? 'Next pickup' : 'Next delivery'}</T>
          <Card>
            <Row>
              <Fill>
                <T bold>{customer?.name}</T>
                <T kind="small">
                  {job.id} · {orderDate(job.expectedDeliveryDate)}
                </T>
              </Fill>
              <Badge value={job.status} />
            </Row>
            <Row>
              <AppIcon name={pickup ? 'warehouse' : 'map-marker-outline'} />
              <Fill>
                <T>{pickup ? job.pickupAddress : job.deliveryAddress}</T>
              </Fill>
            </Row>
            {!!job.instructions && <T kind="small">{job.instructions}</T>}
            <DriverAction order={job} />
            <Button
              title="Delivery details"
              secondary
              icon="clipboard-list-outline"
              onPress={() =>
                router.push({ pathname: '/(driver)/details/[id]', params: { id: job.id } })
              }
            />
            {moving(job) && (
              <Button
                title="Live location"
                secondary
                icon="crosshairs-gps"
                onPress={() => track(job.id, true)}
              />
            )}
            {location && (
              <T kind="small">
                {location.area} · {positionStatus(location, sharing, time).status}
              </T>
            )}
            <FleetMap key={job.id} locations={location ? [location] : []} order={job} />
          </Card>
        </>
      ) : (
        <Empty message="No deliveries assigned" />
      )}
      <Row>
        <Fill>
          <T kind="heading">{open.length > 1 ? 'Other stops' : 'Deliveries'}</T>
        </Fill>
        <Button
          title="View all"
          secondary
          onPress={() => router.navigate('/(driver)/(tabs)/deliveries')}
        />
      </Row>
      {open.slice(1, 4).map((o) => (
        <OrderCard key={o.id} order={o} compact />
      ))}
      <Disclosure title="Trip summary" icon="chart-box-outline">
        <Card>
          <Info
            title="Assigned today"
            value={
              orders.filter((o) => {
                const a = find(db.assignments, o.assignmentId)
                return a && localDay(new Date(a.createdAt)) === today
              }).length
            }
          />
          <Info
            title="Pending pickups"
            value={open.filter((o) => o.status === 'assigned').length}
          />
          <Info title="In transit" value={open.filter(moving).length} />
          <Info title="Delivered" value={orders.filter((o) => o.status === 'delivered').length} />
        </Card>
      </Disclosure>
    </Screen>
  )
}
export function Profile() {
  const db = useData(),
    session = useSession(),
    admin = session.role === 'admin'
  const sharing = useApp((s) => s.sharing)
  const user = admin
    ? find(db.admins, session.id)
    : session.role === 'customer'
      ? find(db.customers, session.id)
      : find(db.drivers, session.id)
  const [role, choose] = useState<Role>(session.role === 'driver' ? 'customer' : 'driver')
  const users =
    role === 'admin'
      ? db.admins
      : role === 'customer'
        ? db.customers.filter((c) => c.status === 'Active')
        : db.drivers
  return (
    <Screen title={admin ? 'More' : 'Profile'}>
      <Card>
        <Row>
          <Avatar name={user?.name} />
          <Fill>
            <T kind="heading">{user?.name}</T>
            <T kind="small">
              {label(session.role)} · {session.id}
            </T>
          </Fill>
        </Row>
        <T>{user?.email}</T>
        {user && 'mobile' in user && <T>{user.mobile}</T>}
        {user && 'address' in user && (
          <T>
            {user.address}, {user.city}
          </T>
        )}
      </Card>
      {admin && (
        <>
          <Menu
            icon="truck-outline"
            title="Vehicles"
            onPress={() => router.push('/(admin)/vehicles')}
          />
          <Menu
            icon="package-variant-closed"
            title="Products"
            onPress={() => router.push('/(admin)/products')}
          />
          <Menu
            icon="clipboard-check-outline"
            title="Assignments"
            onPress={() => router.push('/(admin)/assignments')}
          />
        </>
      )}
      <T kind="heading">Appearance</T>
      <Chips
        items={['system', 'light', 'dark']}
        value={db.settings.theme}
        select={(value) =>
          run(() =>
            save((d) => {
              d.settings.theme = value as typeof db.settings.theme
            }),
          )
        }
      />
      <Disclosure title="Switch demo account" icon="account-switch-outline">
        <T kind="small">
          Accounts share local data. Demo simulation continues across roles. Device GPS stops on
          switch.
        </T>
        {sharing?.mode === 'demo' && (
          <Button title="Stop demo simulation" secondary onPress={stop} />
        )}
        <Chips
          items={['admin', 'customer', 'driver']}
          value={role}
          select={(s) => choose(s as Role)}
        />
        {users
          .filter((u) => u.id !== session.id)
          .map((u) => (
            <Menu
              key={u.id}
              icon="account-switch-outline"
              title={u.name}
              subtitle={u.id}
              onPress={() =>
                run(() =>
                  login(
                    role,
                    role === 'admin' ? u.email : u.id,
                    'password' in u ? u.password : db.settings.password,
                  ),
                )
              }
            />
          ))}
      </Disclosure>
      {admin && (
        <Disclosure title="Local data" icon="database-outline">
          <Info
            title="GPS history"
            value={db['location-history'].length + ' / ' + db.settings.retention}
          />
          <Button title="Export JSON" icon="export-variant" onPress={() => run(exportData)} />
          <Button
            title="Reset demo data"
            color={colors.red}
            secondary
            onPress={() =>
              confirm(
                'Reset demo data?',
                'Local records and location history will be replaced.',
                () => {
                  stop()
                  void boot(true)
                },
              )
            }
          />
        </Disclosure>
      )}
      <Button title="Sign out" secondary onPress={() => run(logout)} />
    </Screen>
  )
}
