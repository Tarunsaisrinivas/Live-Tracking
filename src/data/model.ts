import { z } from 'zod'
export const roles = ['admin', 'customer', 'driver'] as const
export type Role = (typeof roles)[number]
export const sessionSchema = z.object({ role: z.enum(roles), id: z.string() })
export type Session = z.infer<typeof sessionSchema>
export const stages = [
  'pending',
  'ready_for_pickup',
  'assigned',
  'picked_up',
  'in_transit',
  'arriving',
  'delivered',
  'cancelled',
] as const
export type Status = (typeof stages)[number]
export const availability = ['Available', 'Assigned', 'On trip', 'Offline'] as const
const text = z.string().trim().min(1)
const id = z.string().regex(/^[A-Z0-9-]+$/)
const date = z.iso.datetime()
const positive = z.number().positive()
const count = positive.int()
const contact = {
  id,
  name: text,
  email: z.email().toLowerCase(),
  mobile: z.string().regex(/^\d{10}$/, 'Enter 10 digits'),
}
export const point = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
})
export const customer = point.extend({
  ...contact,
  company: text,
  address: text,
  city: text,
  state: text,
  pin: z.string().regex(/^\d{6}$/, 'Enter six digits'),
  status: z.enum(['Active', 'Inactive']),
  createdAt: date,
})
export const driver = z.object({
  ...contact,
  avatar: text,
  vehicleId: id.nullable(),
  availability: z.enum(availability),
})
export const vehicle = z.object({
  id,
  name: text,
  registration: text.toUpperCase(),
  type: text,
  capacity: positive,
  status: z.enum(['Active', 'Maintenance']),
})
export const product = z.object({
  id,
  name: text,
  category: text,
  image: text,
  description: text,
  quantity: count,
  unit: text,
  weightKg: positive,
  packages: count,
  status: z.enum(['Active', 'Inactive']),
})
export const line = z.object({
  productId: id,
  name: text,
  quantity: count,
  unit: text,
  weightKg: positive,
  packages: count,
  image: text,
})
export const order = z.object({
  id,
  customerId: id,
  driverId: id.nullable(),
  vehicleId: id.nullable(),
  assignmentId: id.nullable(),
  products: z.array(line).min(1),
  pickupAddress: text,
  deliveryAddress: text,
  pickup: point,
  destination: point,
  totalWeight: positive,
  totalPackages: count,
  expectedDeliveryDate: z.iso.date(),
  instructions: z.string(),
  status: z.enum(stages),
  createdAt: date,
  updatedAt: date,
})
export const assignment = z.object({
  id,
  driverId: id,
  vehicleId: id,
  orderIds: z.array(id).min(1),
  createdAt: date,
  startedAt: date.nullable(),
  endedAt: date.nullable(),
})
export const location = point.extend({
  id,
  driverId: id,
  assignmentId: id,
  accuracy: z.number().nonnegative().nullable(),
  speedKmh: z.number().nonnegative().nullable(),
  heading: z.number().nonnegative().nullable(),
  area: text,
  street: z.string(),
  city: z.string(),
  district: z.string(),
  state: z.string(),
  postalCode: z.string(),
  country: z.string(),
  updatedAt: date,
  isTracking: z.boolean(),
  source: z.enum(['demo', 'device']),
  progress: z.number().min(0).max(100).nullable(),
})
export const schemas = {
  admins: z.array(z.object({ id, name: text, email: z.email(), password: text })),
  customers: z.array(customer),
  drivers: z.array(driver),
  vehicles: z.array(vehicle),
  products: z.array(product),
  orders: z.array(order),
  assignments: z.array(assignment),
  locations: z.array(location),
  'location-history': z.array(location),
  'delivery-history': z.array(
    z.object({ id, orderId: id, status: z.enum(stages), at: date, driverId: id.nullable() }),
  ),
  settings: z.object({
    password: text,
    retention: z.number().int().min(10).max(2000),
    theme: z.enum(['system', 'light', 'dark']),
    routes: z.array(z.array(point.extend({ area: text })).min(2)).min(1),
  }),
}
export const database = z.object(schemas)
export type Data = z.infer<typeof database>
export type Table = Exclude<keyof Data, 'settings'>
export type Catalog = 'customers' | 'drivers' | 'vehicles' | 'products'
export type Order = z.infer<typeof order>
export type Location = z.infer<typeof location>
export type Point = z.infer<typeof point>
export type Driver = z.infer<typeof driver>
export const active = (o: Order) => !['cancelled', 'delivered'].includes(o.status)
export const moving = (o: Order) => ['in_transit', 'arriving'].includes(o.status)
export const assigned = (o: Order) => active(o) && !!o.driverId
export const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replaceAll('_', ' ')
export const now = () => new Date().toISOString()
export const uid = (prefix: string) =>
  prefix +
  '-' +
  Date.now().toString(36).toUpperCase() +
  '-' +
  Math.random().toString(36).slice(2, 8).toUpperCase()
export function authenticate(data: Data, role: Role, login: string, password: string): Session {
  const key = login.trim().toLowerCase()
  const user =
    role === 'admin'
      ? data.admins.find((a) => a.email === key && a.password === password)
      : password === data.settings.password
        ? role === 'driver'
          ? data.drivers.find((d) => d.id.toLowerCase() === key || d.mobile === key)
          : data.customers.find(
              (c) => c.status === 'Active' && (c.id.toLowerCase() === key || c.email === key),
            )
        : undefined
  if (!user) throw Error('Check your demo credentials and account status.')
  return { role, id: user.id }
}
export function visibleOrders(data: Data, session: Session) {
  return data.orders.filter(
    (o) =>
      session.role === 'admin' ||
      (session.role === 'driver' ? o.driverId : o.customerId) === session.id,
  )
}
export const find = <T extends { id: string }>(items: T[], id: string | null) =>
  items.find((item) => item.id === id)
export function distance(a: Point, b: Point) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(Math.min(h, 1)))
}
