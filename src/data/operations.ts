import { active, assigned, distance, moving, type Data, type Location, type Order } from './model'
export type Sharing = {
  driverId: string
  assignmentId: string
  mode: Location['source']
  requestedAt: number
}
export function localDay(date: Date) {
  const part = (n: number) => String(n).padStart(2, '0')
  return date.getFullYear() + '-' + part(date.getMonth() + 1) + '-' + part(date.getDate())
}
export function priorityOrders(orders: Order[], sharing?: Sharing) {
  const priority = (o: Order) => {
    if (moving(o) && o.assignmentId === sharing?.assignmentId) return 0
    if (o.status === 'arriving') return 1
    if (moving(o)) return 2
    if (o.status === 'picked_up') return 3
    return assigned(o) ? 4 : 5
  }
  return orders
    .filter(active)
    .sort(
      (a, b) =>
        priority(a) - priority(b) || a.expectedDeliveryDate.localeCompare(b.expectedDeliveryDate),
    )
}
export function orderPosition(db: Data, order: Order, sharing?: Sharing) {
  if (!assigned(order)) return undefined
  const fix = db.locations.find(
    (l) => l.assignmentId === order.assignmentId && l.driverId === order.driverId,
  )
  if (
    sharing?.assignmentId === order.assignmentId &&
    (fix?.source !== sharing.mode || !fix.isTracking)
  )
    return undefined
  return fix
}
export function positionStatus(
  fix: Location | undefined,
  sharing: Sharing | undefined,
  time: number,
) {
  const current =
    sharing &&
    fix?.assignmentId === sharing.assignmentId &&
    fix.driverId === sharing.driverId &&
    fix.source === sharing.mode &&
    fix.isTracking
  const updated = fix ? Date.parse(fix.updatedAt) : 0
  const stale = !!fix && time - updated > 15000
  const live = !!current && !stale
  const source = fix?.source === 'demo' ? 'Demo' : 'GPS'
  const status = !fix ? 'Awaiting location' : live ? source + ' · Live' : source + ' · Last known'
  return { live, stale, status, updated }
}
export function arrival(
  order: Order,
  fix: Location | undefined,
  sharing: Sharing | undefined,
  time: number,
) {
  const { live, updated } = positionStatus(fix, sharing, time)
  if (
    !fix ||
    !live ||
    !moving(order) ||
    !fix.speedKmh ||
    fix.speedKmh < 1 ||
    (fix.accuracy ?? 0) > 80
  )
    return
  const estimate = updated + (distance(fix, order.destination) / fix.speedKmh) * 3600000
  return estimate >= time ? new Date(estimate) : undefined
}
export function orderDate(value: string) {
  return new Date(value + 'T12:00:00').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
