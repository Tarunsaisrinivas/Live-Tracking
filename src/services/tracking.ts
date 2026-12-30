import * as GPS from 'expo-location'
import { AppState } from 'react-native'
import { distance, find, moving, now, uid, type Location, type Point } from '@/data/model'
import { recordLocation } from '@/data/dispatch'
import { state, useApp, save, notify, run } from '@/stores/app'
let timer: ReturnType<typeof setInterval> | undefined
let subscription: GPS.LocationSubscription | undefined
let generation = 0
let paused = false
export function stop() {
  generation++
  if (timer) clearInterval(timer)
  subscription?.remove()
  timer = undefined
  subscription = undefined
  const sharing = state().sharing
  useApp.setState({ sharing: undefined })
  if (sharing)
    void run(() =>
      save((db) => {
        db.locations
          .filter((l) => l.assignmentId === sharing.assignmentId)
          .forEach((l) => (l.isTracking = false))
      }),
    )
}
export function watchLifecycle() {
  const unsubscribe = useApp.subscribe(({ sharing, data, session }) => {
    if (
      sharing &&
      (!session ||
        (sharing.mode === 'device' && session.id !== sharing.driverId) ||
        !data?.orders.some((o) => o.assignmentId === sharing.assignmentId && moving(o)))
    )
      stop()
  })
  const app = AppState.addEventListener('change', (status) => {
    if (status === 'background' && state().sharing) {
      paused = true
      stop()
    }
    if (status === 'active' && paused) {
      paused = false
      notify('Sharing paused in background. Restart when parked.')
    }
  })
  return () => {
    unsubscribe()
    app.remove()
    stop()
  }
}
const emptyAddress = {
  area: 'Address unavailable',
  street: '',
  city: '',
  district: '',
  state: '',
  postalCode: '',
  country: '',
}
function geocoder(onAddress: (address: typeof emptyAddress) => void) {
  let address = emptyAddress
  let last: Point | undefined
  let time = 0
  let busy = false
  return (p: Point) => {
    if (
      !busy &&
      (!last || Date.now() - time > 90000 || (Date.now() - time > 15000 && distance(p, last) > 0.2))
    ) {
      time = Date.now()
      last = p
      busy = true
      GPS.reverseGeocodeAsync(p)
        .then(([place]) => {
          if (place)
            address = {
              area:
                place.district ||
                place.subregion ||
                place.city ||
                place.street ||
                emptyAddress.area,
              street: place.street ?? '',
              city: place.city ?? '',
              district: place.district ?? '',
              state: place.region ?? '',
              postalCode: place.postalCode ?? '',
              country: place.country ?? '',
            }
          onAddress(address)
        })
        .catch(() => {
          address = emptyAddress
        })
        .finally(() => {
          busy = false
        })
    }
    return address
  }
}
export async function start(assignmentId: string, mode: 'demo' | 'device') {
  const { session, data, sharing } = state()
  if (sharing) throw Error('Stop the current sharing session first.')
  if (!data) throw Error('Open the trip again.')
  const trip = find(data.assignments, assignmentId)
  if (
    !trip ||
    session?.role !== 'driver' ||
    trip.driverId !== session.id ||
    !data.orders.some((o) => o.assignmentId === assignmentId && moving(o))
  )
    throw Error('Start a trip first.')
  const driverId = session.id
  const token = ++generation
  useApp.setState({ sharing: { driverId, assignmentId, mode, requestedAt: Date.now() } })
  const publish = (
    point: Omit<
      Location,
      'id' | 'driverId' | 'assignmentId' | 'updatedAt' | 'source' | 'isTracking'
    >,
  ) => {
    if (token !== generation) return
    const l: Location = {
      ...point,
      id: uid('LOC'),
      driverId,
      assignmentId,
      updatedAt: now(),
      source: mode,
      isTracking: true,
    }
    save((db) => recordLocation(db, l)).catch((e) => {
      if (token === generation) {
        stop()
        notify(String(e))
      }
    })
  }
  if (mode === 'demo') {
    const routes = data.settings.routes
    const route = routes[data.drivers.findIndex((d) => d.id === driverId) % routes.length]
    let index = 0
    const tick = () => {
      const p = route[index],
        next = route[(index + 1) % route.length]
      const heading =
        ((Math.atan2(next.longitude - p.longitude, next.latitude - p.latitude) * 180) / Math.PI +
          360) %
        360
      publish({
        ...emptyAddress,
        ...p,
        city: 'Hyderabad',
        state: 'Telangana',
        country: 'India',
        accuracy: 8,
        speedKmh: 32,
        heading,
        progress: Math.round((index * 100) / (route.length - 1)),
      })
      index = (index + 1) % route.length
    }
    tick()
    timer = setInterval(tick, 3000)
    return
  }
  try {
    const permission = await GPS.getForegroundPermissionsAsync()
    if (token !== generation) return
    if (!permission.granted && !(await GPS.requestForegroundPermissionsAsync()).granted)
      throw Error('Location access denied. Enable it in Settings.')
    if (token !== generation) return
    if (!(await GPS.hasServicesEnabledAsync()))
      throw Error('GPS disabled. Turn on location services.')
    if (token !== generation) return
    const address = geocoder((value) => {
      if (token !== generation) return
      void run(() =>
        save((db) => {
          const fix = db.locations.find(
            (l) => l.assignmentId === assignmentId && l.source === 'device' && l.isTracking,
          )
          if (fix) Object.assign(fix, value)
        }),
      )
    })
    let last = 0
    const handle = await GPS.watchPositionAsync(
      { accuracy: GPS.Accuracy.High, timeInterval: 3000, distanceInterval: 0 },
      ({ coords: c, timestamp }) => {
        if (timestamp - last < 2900 || Date.now() - timestamp > 15000) return
        last = timestamp
        const p = { latitude: c.latitude, longitude: c.longitude }
        publish({
          ...p,
          ...address(p),
          accuracy: c.accuracy,
          speedKmh: c.speed != null && c.speed >= 0 ? c.speed * 3.6 : null,
          heading: c.heading != null && c.heading >= 0 ? c.heading : null,
          progress: null,
        })
      },
      (reason) => {
        if (token === generation) {
          stop()
          notify('GPS unavailable. ' + reason)
        }
      },
    )
    if (token !== generation) handle.remove()
    else subscription = handle
  } catch (e) {
    if (token === generation) {
      stop()
      throw e
    }
  }
}
