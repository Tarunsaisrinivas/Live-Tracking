import s0 from './seeds/admins.json'
import s1 from './seeds/customers.json'
import s2 from './seeds/drivers.json'
import s3 from './seeds/vehicles.json'
import s4 from './seeds/products.json'
import s5 from './seeds/orders.json'
import s6 from './seeds/assignments.json'
import s7 from './seeds/locations.json'
import s8 from './seeds/location-history.json'
import s9 from './seeds/delivery-history.json'
import s10 from './seeds/settings.json'
import { database } from './model'
export const seeds = () =>
  database.parse({
    admins: s0,
    customers: s1,
    drivers: s2,
    vehicles: s3,
    products: s4,
    orders: s5,
    assignments: s6,
    locations: s7,
    'location-history': s8,
    'delivery-history': s9,
    settings: s10,
  })
