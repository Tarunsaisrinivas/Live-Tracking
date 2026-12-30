const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const ts = require('typescript')
const { mock } = require('node:test')
const Module = require('node:module')
const original = Module._load
const permissions = { granted: false }
const gps = {
  getForegroundPermissionsAsync: async () => permissions,
  requestForegroundPermissionsAsync: async () => permissions,
  hasServicesEnabledAsync: async () => false,
}
let session
const secure = {
  setItemAsync: async (_, v) => {
    session = v
  },
  getItemAsync: async () => session,
  deleteItemAsync: async () => {
    session = undefined
  },
}
const adapters = {
  'expo-location': gps,
  'expo-secure-store': secure,
  'react-native': { AppState: { addEventListener: () => ({ remove() {} }) } },
}
Module._load = function (name, ...args) {
  if (name in adapters) return adapters[name]
  return original.call(
    this,
    name.startsWith('@/') ? path.resolve('src', name.slice(2)) : name,
    ...args,
  )
}
require.extensions['.ts'] = (file, name) =>
  file._compile(
    ts.transpileModule(fs.readFileSync(name, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText,
    name,
  )
const { JsonStorage } = require('./src/data/storage')
const { visibleOrders, assigned } = require('./src/data/model')
const {
  arrival,
  positionStatus,
  orderPosition,
  priorityOrders,
  localDay,
} = require('./src/data/operations')
const { recordLocation } = require('./src/data/dispatch')
const { seeds } = require('./src/data/seeds')
const {
  createOrder,
  saveRecord,
  assign,
  advance,
  startTrip,
  removeRecord,
} = require('./src/data/dispatch')
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'fleetline-'))
require('node:test').after(() => fs.rmSync(folder, { recursive: true, force: true }))
const files = {
  async read(name) {
    const file = path.join(folder, name)
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined
  },
  async replace(name, value) {
    const file = path.join(folder, name)
    fs.writeFileSync(file + '.tmp', value)
    fs.renameSync(file + '.tmp', file)
  },
  remove(name) {
    fs.unlinkSync(path.join(folder, name))
  },
}
const storage = new JsonStorage(files)
adapters['@/data/native'] = { storage }
const { boot, state, login, save } = require('./src/stores/app')
const { start, stop, watchLifecycle } = require('./src/services/tracking')
test('admin to driver to customer to delivery and restart', async (t) => {
  const unwatch = watchLifecycle()
  t.after(() => {
    unwatch()
    mock.timers.reset()
  })
  await boot()
  assert.ifError(state().error)
  await assert.rejects(login('admin', 'admin@example.com', 'wrong'))
  const sign = (role, id) => login(role, id, 'Demo1234')
  await sign('admin', 'admin@example.com')
  const seed = state().data
  assert.equal(seed.orders.length, 15)
  const customer = {
    ...seed.customers[0],
    id: 'CUS-123',
    email: 'new@example.com',
    mobile: '0000003999',
  }
  const driver = {
    ...seed.drivers[0],
    id: 'DRV-123',
    email: 'driver@example.com',
    mobile: '0000003998',
    availability: 'Available',
    vehicleId: 'VEH-123',
  }
  const vehicle = { ...seed.vehicles[0], id: 'VEH-123', capacity: 1, registration: 'TG 00 XX 9090' }
  const products = seed.products
    .slice(0, 2)
    .map((p, i) => ({ ...p, name: `Test ${p.name}`, id: 'PRD-90' + i }))
  await Promise.all([
    save((db) => saveRecord(db, 'customers', customer, false)),
    save((db) => saveRecord(db, 'vehicles', vehicle, false)),
    ...products.map((p) => save((db) => saveRecord(db, 'products', p, false))),
  ])
  await save((db) => saveRecord(db, 'drivers', driver, false))
  await assert.rejects(
    save((db) => saveRecord(db, 'drivers', driver, false)),
    /Duplicate/,
  )
  await save((db) =>
    createOrder(
      db,
      {
        customerId: customer.id,
        pickup: seed.orders[0].pickup,
        destination: seed.orders[0].destination,
        pickupAddress: 'Jeedimetla',
        deliveryAddress: 'Kukatpally',
        expectedDeliveryDate: '2027-01-05',
        instructions: '',
      },
      { 'PRD-900': 3, 'PRD-901': 2 },
    ),
  )
  const id = state().data.orders[0].id
  await assert.rejects(
    save((db) => assign(db, [id], driver.id)),
    /capacity/,
  )
  await save((db) => saveRecord(db, 'vehicles', { ...vehicle, capacity: 1000 }, true))
  await save((db) => assign(db, [id], driver.id))
  await assert.rejects(
    save((db) => removeRecord(db, 'customers', customer.id)),
    /linked/,
  )
  await sign('driver', driver.mobile)
  const progress = (status) => save((db) => advance(db, state().session, id, status))
  await assert.rejects(progress('delivered'), /Invalid/)
  await progress('picked_up')
  await assert.rejects(progress('in_transit'), /Start the trip/)
  await save((db) => startTrip(db, state().session, id))
  await progress('in_transit')
  const trip = state().data.orders[0].assignmentId
  await assert.rejects(start(trip, 'device'), /denied/)
  permissions.granted = true
  await assert.rejects(start(trip, 'device'), /GPS disabled/)
  mock.timers.enable({ apis: ['setInterval', 'Date'], now: Date.now() })
  await start(trip, 'demo')
  await assert.rejects(start(trip, 'demo'), /Stop/)
  await sign('customer', customer.id)
  const orders = visibleOrders(state().data, state().session)
  assert.equal(orders.length, 1)
  assert.equal(orders[0].driverId, driver.id)
  assert.equal(orders[0].products.length, 2)
  for (let i = 0; i < 3; i++) {
    mock.timers.tick(3000)
    await storage.export()
  }
  const trail = state().data['location-history'].filter((l) => l.assignmentId === trip)
  assert.equal(trail.length, 4)
  assert.equal(Date.parse(trail[1].updatedAt) - Date.parse(trail[0].updatedAt), 3000)
  assert.notEqual(trail[0].area, trail[1].area)
  await assert.rejects(progress('arriving'), /Invalid/)
  await sign('driver', driver.id)
  await progress('arriving')
  await progress('delivered')
  assert.equal(state().sharing, undefined)
  await sign('admin', 'admin@example.com')
  assert.equal(state().data.orders[0].status, 'delivered')
  await sign('customer', customer.email)
  await boot()
  assert.equal(state().session.id, customer.id)
  assert.equal(visibleOrders(state().data, state().session)[0].status, 'delivered')
  assert.equal(visibleOrders(state().data, state().session).filter(assigned).length, 0)
  assert.equal((await new JsonStorage(files).initialize()).orders[0].status, 'delivered')
})
test('live state and arrival depend on the latest matching assignment and fix', () => {
  const data = seeds()
  const [order] = data.orders
  const fix = data.locations[0]
  const time = Date.parse(fix.updatedAt)
  const sharing = {
    driverId: fix.driverId,
    assignmentId: fix.assignmentId,
    mode: 'device',
    requestedAt: time,
  }
  assert.equal(orderPosition(data, order, sharing), undefined)
  assert.equal(positionStatus(fix, sharing, time).live, false)
  const device = { ...fix, source: 'device', isTracking: true, speedKmh: 30 }
  recordLocation(data, device)
  assert.equal(orderPosition(data, order, sharing), device)
  assert.equal(positionStatus(device, sharing, time).live, true)
  assert.equal(positionStatus(device, sharing, time + 16000).live, false)
  assert.equal(arrival(order, device, sharing, time + 16000), undefined)
  assert.equal(arrival(order, device, undefined, time), undefined)
  assert.equal(arrival(order, { ...device, accuracy: 100 }, sharing, time), undefined)
  assert.equal(arrival(order, { ...device, speedKmh: 0 }, sharing, time), undefined)
  assert.equal(
    arrival(order, device, sharing, time).getTime(),
    arrival(order, device, sharing, time + 3000).getTime(),
  )
  assert.equal(
    priorityOrders([...data.orders].reverse(), sharing)[0].assignmentId,
    fix.assignmentId,
  )
  assert.equal(localDay(new Date(2026, 11, 31, 23, 59)), '2026-12-31')
})

test('reassignment keeps the remaining manifest and independent last positions', () => {
  const data = seeds()
  const [left, transfer] = data.orders
  const prior = data.assignments[0]
  const driver = data.drivers[0]
  assign(data, [transfer.id], data.drivers[3].id)
  assert.deepEqual(prior.orderIds, [left.id])
  assert.equal(prior.endedAt, null)
  const job = data.orders.find((o) => o.status === 'pending')
  assign(data, [job.id], driver.id)
  const actor = { role: 'driver', id: driver.id }
  advance(data, actor, job.id, 'picked_up')
  startTrip(data, actor, job.id)
  advance(data, actor, job.id, 'in_transit')
  const original = orderPosition(data, left)
  recordLocation(data, {
    ...original,
    id: 'LOC-999',
    assignmentId: job.assignmentId,
    isTracking: true,
  })
  assert.equal(orderPosition(data, left), original)
  assert.equal(orderPosition(data, job).id, 'LOC-999')
  assert.equal(orderPosition(data, transfer), undefined)
})

test('recovery, empty datasets and reset', async () => {
  await files.replace('orders.json', '{bad')
  await assert.rejects(storage.initialize(), /damaged/)
  assert.equal(await files.read('orders.json'), '{bad')
  await storage.reset()
  await storage.write('orders', [])
  assert.deepEqual((await storage.initialize()).orders, [])
  await files.replace('pending.json', JSON.stringify({ customers: [], orders: [] }))
  assert.equal((await storage.initialize()).customers.length, 0)
  assert.equal(await files.read('pending.json'), undefined)
  await storage.reset()
  assert.equal(storage.read('customers').length, 10)
})
