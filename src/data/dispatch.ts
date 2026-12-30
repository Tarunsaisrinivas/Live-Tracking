import {
  active,
  assigned,
  find,
  moving,
  now,
  stages,
  uid,
  visibleOrders,
  type Data,
  type Order,
  type Session,
  type Status,
  type Catalog,
  type Location,
} from './model'
export function requireValue<T>(value: T | undefined, message = 'Record unavailable'): T {
  if (value === undefined) throw Error(message)
  return value
}
export function saveRecord<K extends Catalog>(
  db: Data,
  key: K,
  record: Data[K][number],
  editing: boolean,
) {
  const list = db[key] as Data[K][number][]
  const index = list.findIndex((r) => r.id === record.id)
  if (editing !== index >= 0) throw Error('Duplicate or missing ID.')
  if (
    ['customers', 'drivers', 'products', 'vehicles'].some(
      (k) => k !== key && db[k as Catalog].some((r) => r.id === record.id),
    )
  )
    throw Error('Duplicate ID.')
  if (
    'email' in record &&
    [...db.customers, ...db.drivers].some(
      (r) => r.id !== record.id && (r.email === record.email || r.mobile === record.mobile),
    )
  )
    throw Error('Email or mobile already in use.')
  if (
    'name' in record &&
    key === 'products' &&
    db.products.some(
      (p) => p.id !== record.id && p.name.toLowerCase() === record.name.toLowerCase(),
    )
  )
    throw Error('Product already exists.')
  if ('registration' in record) {
    if (db.vehicles.some((v) => v.id !== record.id && v.registration === record.registration))
      throw Error('Registration already in use.')
    const load = db.orders
      .filter((o) => assigned(o) && o.vehicleId === record.id)
      .reduce((sum, o) => sum + o.totalWeight, 0)
    if (load > record.capacity || (load && record.status !== 'Active'))
      throw Error('Vehicle has an active load.')
  }
  if ('vehicleId' in record) {
    const old = find(db.drivers, record.id)
    if (
      old &&
      ['Assigned', 'On trip'].includes(old.availability) &&
      (old.vehicleId !== record.vehicleId || old.availability !== record.availability)
    )
      throw Error('Complete or reassign active orders first.')
    if (
      record.vehicleId &&
      (!find(db.vehicles, record.vehicleId) ||
        db.drivers.some((d) => d.id !== record.id && d.vehicleId === record.vehicleId))
    )
      throw Error('Vehicle unavailable.')
  }
  if (
    'company' in record &&
    record.status === 'Inactive' &&
    db.orders.some((o) => active(o) && o.customerId === record.id)
  )
    throw Error('Customer has active orders.')
  if (editing) list[index] = record
  else list.unshift(record)
}
export function removeRecord(db: Data, key: Catalog, id: string) {
  if (
    db.orders.some(
      (o) =>
        o.customerId === id ||
        o.driverId === id ||
        o.vehicleId === id ||
        o.products.some((p) => p.productId === id),
    ) ||
    db.assignments.some((a) => a.driverId === id || a.vehicleId === id) ||
    db.drivers.some((d) => d.vehicleId === id)
  )
    throw Error('This record is linked to a vehicle, order or delivery history.')
  const index = db[key].findIndex((r) => r.id === id)
  if (index < 0) throw Error('Record missing.')
  db[key].splice(index, 1)
}
function log(db: Data, o: Order, status: Status) {
  o.status = status
  o.updatedAt = now()
  db['delivery-history'].push({
    id: uid('EVT'),
    orderId: o.id,
    driverId: o.driverId,
    status,
    at: o.updatedAt,
  })
}
export function createOrder(
  db: Data,
  input: Pick<
    Order,
    | 'customerId'
    | 'pickup'
    | 'pickupAddress'
    | 'destination'
    | 'deliveryAddress'
    | 'expectedDeliveryDate'
    | 'instructions'
  >,
  quantities: Record<string, number>,
) {
  const customer = find(db.customers, input.customerId)
  if (customer?.status !== 'Active') throw Error('Choose an active customer.')
  const products = Object.entries(quantities).map(([id, quantity]) => {
    const p = requireValue(find(db.products, id))
    if (
      p.status !== 'Active' ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > p.quantity
    )
      throw Error('Check available quantity for ' + p.name)
    return {
      productId: id,
      name: p.name,
      quantity,
      unit: p.unit,
      image: p.image,
      weightKg: p.weightKg * quantity,
      packages: p.packages * quantity,
    }
  })
  if (!products.length) throw Error('Select at least one product.')
  const o: Order = {
    ...input,
    id: uid('ORD'),
    driverId: null,
    vehicleId: null,
    assignmentId: null,
    products,
    totalWeight: products.reduce((s, p) => s + p.weightKg, 0),
    totalPackages: products.reduce((s, p) => s + p.packages, 0),
    createdAt: now(),
    updatedAt: now(),
    status: 'pending',
  }
  db.orders.unshift(o)
  log(db, o, 'pending')
}
function reconcile(db: Data) {
  for (const a of db.assignments) {
    if (!a.endedAt && !db.orders.some((o) => o.assignmentId === a.id && active(o)))
      a.endedAt = now()
  }
  for (const d of db.drivers) {
    const jobs = db.orders.filter((o) => o.driverId === d.id && active(o))
    if (d.availability !== 'Offline')
      d.availability = jobs.some(
        (o) =>
          moving(o) ||
          (o.status === 'picked_up' && find(db.assignments, o.assignmentId)?.startedAt),
      )
        ? 'On trip'
        : jobs.length
          ? 'Assigned'
          : 'Available'
  }
  for (const l of db.locations)
    if (!db.orders.some((o) => o.assignmentId === l.assignmentId && moving(o))) l.isTracking = false
}
export function vehicleLoad(db: Data, vehicleId: string) {
  return db.orders
    .filter((o) => assigned(o) && o.vehicleId === vehicleId)
    .reduce((sum, order) => sum + order.totalWeight, 0)
}
export function assign(db: Data, ids: string[], driverId: string) {
  if (!ids.length || new Set(ids).size !== ids.length) throw Error('Select distinct orders.')
  const d = requireValue(find(db.drivers, driverId), 'Select a driver.')
  const v = find(db.vehicles, d.vehicleId)
  if (d.availability === 'Offline' || v?.status !== 'Active')
    throw Error('Choose an available driver with an active vehicle.')
  const orders = ids.map((id) => requireValue(find(db.orders, id)))
  if (orders.some((o) => !active(o) || o.driverId === d.id))
    throw Error('Choose open orders for a different driver.')
  const weight = orders.reduce((s, o) => s + o.totalWeight, 0) + vehicleLoad(db, v.id)
  if (weight > v.capacity) throw Error('Load exceeds ' + v.capacity + ' kg capacity.')
  const assignment = {
    id: uid('ASN'),
    driverId,
    vehicleId: v.id,
    orderIds: ids,
    createdAt: now(),
    startedAt: null,
    endedAt: null,
  }
  db.assignments.unshift(assignment)
  for (const o of orders) {
    const prior = find(db.assignments, o.assignmentId)
    if (prior) {
      const remaining = prior.orderIds.filter((id) => id !== o.id)
      if (remaining.length) prior.orderIds = remaining
    }
    if (o.status === 'pending') log(db, o, 'ready_for_pickup')
    o.driverId = driverId
    o.vehicleId = v.id
    o.assignmentId = assignment.id
    log(db, o, 'assigned')
  }
  reconcile(db)
}
export function startTrip(db: Data, session: Session, id: string) {
  const order = requireValue(find(visibleOrders(db, session), id))
  const trip = requireValue(find(db.assignments, order.assignmentId))
  if (session.role !== 'driver' || order.status !== 'picked_up' || trip.endedAt || trip.startedAt)
    throw Error('Confirm pickup before starting a new trip.')
  trip.startedAt = now()
  reconcile(db)
}
export function advance(db: Data, session: Session, id: string, next: Status) {
  const o = requireValue(find(visibleOrders(db, session), id))
  const valid =
    session.role === 'admin'
      ? next === 'cancelled' || (o.status === 'pending' && next === 'ready_for_pickup')
      : session.role === 'driver' &&
        assigned(o) &&
        next !== 'cancelled' &&
        stages[stages.indexOf(o.status) + 1] === next
  if (!active(o) || !valid) throw Error('Invalid delivery transition.')
  if (next === 'in_transit') {
    const a = requireValue(find(db.assignments, o.assignmentId))
    if (!a.startedAt) throw Error('Start the trip first.')
  }
  log(db, o, next)
  reconcile(db)
}
export function recordLocation(db: Data, l: Location) {
  if (
    !db.orders.some(
      (o) => o.assignmentId === l.assignmentId && o.driverId === l.driverId && moving(o),
    )
  )
    throw Error('Start a trip before sharing.')
  db.locations = db.locations.filter((item) => item.assignmentId !== l.assignmentId)
  db.locations.push(l)
  db['location-history'].push(l)
  db['location-history'] = db['location-history'].slice(-db.settings.retention)
}
