import { useEffect, useState, type ReactNode } from 'react'
import { View, ScrollView, useWindowDimensions, Pressable } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withRepeat,
} from 'react-native-reanimated'
import { useLocalSearchParams } from 'expo-router'
import { useNetworkState } from 'expo-network'
import { assigned, find, visibleOrders, distance, moving, type Order } from '@/data/model'
import { arrival, orderPosition, positionStatus, priorityOrders } from '@/data/operations'
import { useClock } from '@/hooks/use-clock'
import { useApp, useData, useSession, run } from '@/stores/app'
import { start, stop } from '@/services/tracking'
import { FleetMap } from '@/components/maps'
import {
  Avatar,
  Disclosure,
  Badge,
  Button,
  Chips,
  Empty,
  Fill,
  Info,
  Row,
  Screen,
  T,
  colors,
  confirm,
  shadow,
  useTheme,
} from '@/components/ui'
function Sheet({ children }: { children: ReactNode }) {
  const t = useTheme(),
    { height } = useWindowDimensions()
  const max = height * 0.68,
    min = Math.min(height * 0.33, 245)
  const size = useSharedValue(min),
    origin = useSharedValue(min)
  const gesture = Gesture.Pan()
    .onBegin(() => {
      origin.value = size.value
    })
    .onUpdate((e) => {
      size.value = Math.max(min, Math.min(max, origin.value - e.translationY))
    })
    .onEnd(() => {
      size.value = withTiming(size.value > (min + max) / 2 ? max : min)
    })
  const style = useAnimatedStyle(() => ({ height: size.value }))
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: 10,
          right: 10,
          bottom: 8,
          backgroundColor: t.surface,
          borderRadius: 24,
          ...shadow,
        },
        style,
      ]}
    >
      <GestureDetector gesture={gesture}>
        <Pressable
          accessibilityLabel="Expand trip information"
          style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}
          onPress={() => {
            size.set(withTiming(size.get() === max ? min : max))
          }}
        >
          <View style={{ backgroundColor: t.muted, width: 42, height: 5, borderRadius: 5 }} />
        </Pressable>
      </GestureDetector>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 12 }}>
        {children}
      </ScrollView>
    </Animated.View>
  )
}
function Pulse() {
  const opacity = useSharedValue(0.4)
  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 750 }), -1, true)
  }, [opacity])
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }))
  return (
    <Animated.View
      style={[{ backgroundColor: colors.green, width: 10, height: 10, borderRadius: 5 }, style]}
    />
  )
}
export function Tracking() {
  const session = useSession(),
    db = useData()
  const { id } = useLocalSearchParams<{ id?: string }>()
  const [choice, select] = useState(id)
  const [previous, setPrevious] = useState(id)
  if (previous !== id) {
    setPrevious(id)
    select(id)
  }
  const sharing = useApp((s) => s.sharing)
  const orders = priorityOrders(visibleOrders(db, session), sharing).filter(assigned)
  const order = find(orders, choice ?? null) ?? orders[0]
  if (!order)
    return (
      <Screen title="Live tracking">
        <Empty message="No active assigned deliveries" />
      </Screen>
    )
  return <Trip key={order.id} order={order} orders={orders} select={select} />
}
function Trip({
  order: o,
  orders,
  select,
}: {
  order: Order
  orders: Order[]
  select: (id: string) => void
}) {
  const db = useData(),
    session = useSession(),
    theme = useTheme(),
    network = useNetworkState()
  const driver = session.role === 'driver'
  const sharing = useApp((s) => s.sharing)
  const [expanded, expand] = useState(false)
  const time = useClock()
  const location = orderPosition(db, o, sharing)
  const estimate = arrival(o, location, sharing, time)
  const { live, stale, status } = positionStatus(location, sharing, time)
  const current = sharing?.assignmentId === o.assignmentId
  const person = find(db.drivers, o.driverId),
    vehicle = find(db.vehicles, o.vehicleId),
    trip = find(db.assignments, o.assignmentId)
  const waiting = current && !location && time - sharing.requestedAt > 15000
  const km = location && distance(location, o.destination)
  const speed = location?.speedKmh
  const sharingLabel =
    current && !location ? (sharing.mode === 'demo' ? 'Starting demo' : 'Waiting for GPS') : status
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ flex: 1 }}>
        <FleetMap
          locations={location ? [location] : []}
          order={o}
          expanded={expanded}
          expand={() => expand(!expanded)}
        />
        <View
          style={{
            position: 'absolute',
            left: 14,
            right: 14,
            top: 12,
            backgroundColor: theme.surface,
            borderRadius: 16,
            padding: 10,
            ...shadow,
          }}
        >
          <Row>
            {live && <Pulse />}
            <Fill>
              <T bold>{location?.area ?? 'Waiting for location'}</T>
              <T kind="small">
                {sharingLabel} · {o.id}
              </T>
            </Fill>
            <Badge value={o.status} />
          </Row>
          {(stale || waiting) && (
            <T color={colors.red} kind="small">
              {waiting ? 'No GPS fix yet. Check location services.' : 'No recent updates'}
            </T>
          )}
          {network.isConnected === false && (
            <T kind="small">Offline · map tiles and addresses may be unavailable</T>
          )}
        </View>
        {!expanded && (
          <Sheet>
            {orders.length > 1 && (
              <Chips items={orders.map((o) => o.id)} value={o.id} select={select} />
            )}
            <Row>
              <Avatar name={person?.avatar} />
              <Fill>
                <T bold>{person?.name}</T>
                <T kind="small">
                  {vehicle?.registration} ·{' '}
                  {location ? new Date(location.updatedAt).toLocaleTimeString() : 'No updates'}
                </T>
              </Fill>
            </Row>
            {driver && (
              <>
                {current ? (
                  <Button title="Stop location sharing" color={colors.red} onPress={stop} />
                ) : sharing ? (
                  <T kind="small">Another trip is sharing. Switch to it to stop sharing.</T>
                ) : moving(o) ? (
                  <>
                    <Button
                      title="Start GPS sharing"
                      icon="crosshairs-gps"
                      onPress={() =>
                        confirm(
                          'Share device GPS?',
                          'Allow location while using the app to record your position and show the trip on this device. Start while safely parked.',
                          () => run(() => start(o.assignmentId!, 'device')),
                        )
                      }
                    />
                    <Button
                      title="Start demo simulation"
                      secondary
                      onPress={() => run(() => start(o.assignmentId!, 'demo'))}
                    />
                  </>
                ) : (
                  <T>Complete the next step in Deliveries to share your location.</T>
                )}
                <T kind="small">Use controls while parked. Sharing pauses in the background.</T>
              </>
            )}

            {location && (
              <>
                <T>
                  {[
                    location.street,
                    location.district,
                    location.city,
                    location.state,
                    location.postalCode,
                    location.country,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </T>

                <Info title="Straight-line distance" value={km?.toFixed(1) + ' km'} />
                {estimate && (
                  <Info
                    title="Estimated arrival"
                    value={estimate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  />
                )}
                <Disclosure title="Location details" icon="crosshairs-gps">
                  <Info title="Last update" value={new Date(location.updatedAt).toLocaleString()} />
                  <Info
                    title="Heading"
                    value={location.heading == null ? '—' : Math.round(location.heading) + '°'}
                  />
                  {location.progress !== null && (
                    <Info title="Demo progress" value={location.progress + '%'} />
                  )}
                  {driver && (
                    <>
                      <Info
                        title="Coordinates"
                        value={location.latitude.toFixed(5) + ', ' + location.longitude.toFixed(5)}
                      />
                      <Info
                        title="Accuracy"
                        value={
                          location.accuracy == null
                            ? '—'
                            : '±' + Math.round(location.accuracy) + ' m'
                        }
                      />
                      {(location.accuracy ?? 0) > 80 && <T color={colors.red}>Low GPS accuracy</T>}
                      <Info
                        title="Speed"
                        value={speed == null ? '—' : speed.toFixed(1) + ' km/h'}
                      />
                    </>
                  )}
                </Disclosure>
              </>
            )}
            {driver && trip?.startedAt && (
              <Info
                title="Trip duration"
                value={
                  Math.max(0, Math.floor((time - Date.parse(trip.startedAt)) / 60000)) + ' min'
                }
              />
            )}
            <T kind="heading">Delivery</T>
            <T>{o.deliveryAddress}</T>
            {o.products.map((p) => (
              <Info key={p.productId} title={p.name} value={p.quantity + ' ' + p.unit} />
            ))}
          </Sheet>
        )}
      </View>
    </SafeAreaView>
  )
}
