import { Stack } from 'expo-router'
import type { Role } from '@/data/model'
import { RouteState, useApp } from '@/stores/app'

// Keep exiting screens from reading a different role's session during navigation.
export function RoleLayout({ role }: { role?: Role }) {
  const session = useApp((s) => s.session)
  const data = useApp((s) => s.data)
  if (!data || session?.role !== role) return null

  return (
    <RouteState.Provider value={{ data, session }}>
      <Stack screenOptions={{ headerShown: false }} />
    </RouteState.Provider>
  )
}
