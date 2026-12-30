import { type ComponentType, useRef, useState, useEffect } from 'react'
import { View, Platform, StyleSheet } from 'react-native'
import MapView, {
  MapMarker,
  Marker,
  type MapMarkerProps,
  MarkerAnimated,
  AnimatedRegion,
  type Region,
} from 'react-native-maps'
import { type Location, type Order, type Point, find } from '@/data/model'
import { useData } from '@/stores/app'
import { Action, AppIcon, colors, useTheme, shadow } from './ui'
// The library types expose the constructor instead of its animated props.
const AnimatedTruck = MarkerAnimated as unknown as ComponentType<
  Omit<MapMarkerProps, 'coordinate'> & { coordinate: AnimatedRegion }
>
const region = (p: Point, delta = 0.05): Region => ({
  latitude: p.latitude,
  longitude: p.longitude,
  latitudeDelta: delta,
  longitudeDelta: delta,
})
function Truck({ location: l }: { location: Location }) {
  const db = useData()
  const ref = useRef<MapMarker>(null)
  const [position] = useState(() => new AnimatedRegion(region(l)))
  const [initial] = useState(() => ({ latitude: l.latitude, longitude: l.longitude }))
  const { latitude, longitude } = l
  useEffect(() => {
    if (Platform.OS === 'android')
      ref.current?.animateMarkerToCoordinate({ latitude, longitude }, 850)
    else
      position
        .timing({
          ...region({ latitude, longitude }),
          toValue: 0,
          duration: 850,
          useNativeDriver: false,
        })
        .start()
  }, [position, latitude, longitude])
  const props = {
    title: find(db.drivers, l.driverId)?.name,
    description: l.area + ' · ' + (l.source === 'demo' ? 'Demo' : 'GPS'),
    anchor: { x: 0.5, y: 0.5 },
    children: (
      <View style={{
        width: 48,
        height: 48, alignItems: 'center', justifyContent: 'center'
      }}>
        <View
          style={{
            borderRadius: 20,
            backgroundColor: l.source === 'demo' ? colors.blue : colors.teal,
            padding: 7,
            borderWidth: 2,
            borderColor: colors.white,
          }}
        >
          <AppIcon name="truck" color={colors.white} />
        </View>
        <View
          style={{
            position: 'absolute',
            transform: [{ rotate: (l.heading ?? 0) + 'deg' }],
            height: 48,
          }}
        >
          <AppIcon name="navigation" size={12} color={colors.navy} />
        </View>
      </View>
    ),
  }
  return Platform.OS === 'android' ? (
    <Marker ref={ref} coordinate={initial} {...props} />
  ) : (
    <AnimatedTruck coordinate={position} {...props} />
  )
}
export function FleetMap({
  locations,
  order,
  expand,
  expanded = false,
}: {
  locations: Location[]
  order?: Order
  expand?: () => void
  expanded?: boolean
}) {
  const t = useTheme(),
    db = useData()
  const map = useRef<MapView>(null)
  const [follow, setFollow] = useState(false)
  const center = locations[0] ?? order?.pickup ?? db.settings.routes[0][0]
  const [initial] = useState(() => region(center))
  const current = useRef(initial)
  const last = locations[0]
  const fit = () => {
    setFollow(false)
    const coords: Point[] = [...locations, ...(order ? [order.pickup, order.destination] : [])]
    if (coords.length > 1)
      map.current?.fitToCoordinates(
        coords.map((p) => ({ latitude: p.latitude, longitude: p.longitude })),
        { edgePadding: { top: 65, left: 44, bottom: 70, right: 58 }, animated: true },
      )
    else map.current?.animateToRegion(region(center))
  }
  useEffect(() => {
    if (follow && last)
      map.current?.animateCamera(
        { center: { latitude: last.latitude, longitude: last.longitude } },
        { duration: 700 },
      )
  }, [follow, last])
  const zoom = (factor: number) => {
    const r = current.current
    const delta = (n: number) => Math.max(0.0005, Math.min(150, n * factor))
    map.current?.animateToRegion(
      { ...r, latitudeDelta: delta(r.latitudeDelta), longitudeDelta: delta(r.longitudeDelta) },
      300,
    )
  }
  return (
    <View
      style={{
        flex: 1,
        overflow: 'hidden',
        borderRadius: expand ? 0 : 18,
        minHeight: expand ? 0 : 210,
      }}
    >
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={initial}
        onMapReady={fit}
        onRegionChangeComplete={(value) => {
          current.current = value
        }}
        onPanDrag={() => setFollow(false)}
        userInterfaceStyle={t.night ? 'dark' : 'light'}
        toolbarEnabled={false}
        mapPadding={{
          top: expand ? 86 : 0,
          left: 0,
          right: 0,
          bottom: expand && !expanded ? 155 : 0,
        }}
      >
        {order && (
          <>
            <Marker title="Pickup" coordinate={order.pickup} pinColor={colors.teal} />
            <Marker title="Destination" coordinate={order.destination} pinColor={colors.red} />
          </>
        )}
        {locations.map((l) => (
          <Truck key={l.assignmentId + l.source} location={l} />
        ))}
      </MapView>
      <View style={{ position: 'absolute', right: 12, top: expand ? 118 : 12, gap: 7, ...shadow }}>
        {expand && (
          <Action
            title="Expand map"
            name={expanded ? 'arrow-collapse' : 'arrow-expand'}
            onPress={expand}
          />
        )}
        <Action name="plus" title="Zoom in" onPress={() => zoom(0.5)} />
        <Action name="minus" title="Zoom out" onPress={() => zoom(2)} />
        <Action name="fit-to-screen-outline" title="Fit all markers" onPress={fit} />
        {expand && order && (
          <>
            <Action
              name="crosshairs-gps"
              title="Recenter"
              onPress={() => map.current?.animateToRegion(region(center, 0.012))}
            />
            <Action
              name={follow ? 'navigation' : 'navigation-outline'}
              title="Follow driver"
              onPress={() => setFollow(!follow)}
            />
            <Action
              name="map-marker-outline"
              title="Destination"
              onPress={() => {
                setFollow(false)
                map.current?.animateToRegion(region(order.destination, 0.012))
              }}
            />
          </>
        )}
      </View>
    </View>
  )
}
