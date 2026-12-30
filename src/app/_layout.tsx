import { useEffect } from 'react'
import { Stack } from 'expo-router'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { StatusBar } from 'expo-status-bar'
import Animated, {
  FadeIn,
  FadeOut,
  withRepeat,
  withTiming,
  useSharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated'
import { View } from 'react-native'
import { boot, useApp } from '@/stores/app'
import { watchLifecycle } from '@/services/tracking'
import { Button, confirm, Screen, T, useTheme, colors } from '@/components/ui'
function Loading() {
  const opacity = useSharedValue(0.4)
  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 680 }), -1, true)
  }, [opacity])
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }))
  return (
    <Screen>
      {[60, 170, 120, 120].map((height, i) => (
        <Animated.View
          key={i}
          style={[style, { height, borderRadius: 18, backgroundColor: '#DCE4EF' }]}
        />
      ))}
    </Screen>
  )
}
export default function Root() {
  const { session, data, error, toast } = useApp()
  const destination = session ? `(${session.role})` : '(auth)'
  const t = useTheme()
  useEffect(() => {
    void boot()
    return watchLifecycle()
  }, [])
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style={t.night ? 'light' : 'dark'} />
      {error ? (
        <Screen title="Storage error">
          <T>{error}</T>
          <Button title="Retry" onPress={() => boot()} />
          <Button
            title="Reset demo data"
            secondary
            onPress={() =>
              confirm('Reset all data?', 'This erases local changes.', () => boot(true))
            }
          />
        </Screen>
      ) : !data ? (
        <Loading />
      ) : (
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
          <Stack.Screen name="index" />
          <Stack.Protected guard={!session} redirectTo={destination}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          <Stack.Protected guard={session?.role === 'admin'} redirectTo={destination}>
            <Stack.Screen name="(admin)" />
          </Stack.Protected>
          <Stack.Protected guard={session?.role === 'customer'} redirectTo={destination}>
            <Stack.Screen name="(customer)" />
          </Stack.Protected>
          <Stack.Protected guard={session?.role === 'driver'} redirectTo={destination}>
            <Stack.Screen name="(driver)" />
          </Stack.Protected>
        </Stack>
      )}
      {toast && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', bottom: 98, left: 16, right: 16 }}
        >
          <Animated.View
            entering={FadeIn}
            exiting={FadeOut}
            style={{ backgroundColor: colors.navy, padding: 16, borderRadius: 14 }}
          >
            <T color={colors.white}>{toast}</T>
          </Animated.View>
        </View>
      )}
    </GestureHandlerRootView>
  )
}
