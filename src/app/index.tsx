import { Redirect } from 'expo-router'
import { useApp } from '@/stores/app'
export default function Index() {
  const role = useApp((s) => s.session?.role)
  return (
    <Redirect
      href={
        role === 'admin'
          ? '/(admin)/(tabs)/dashboard'
          : role === 'driver'
            ? '/(driver)/(tabs)/home'
            : role === 'customer'
              ? '/(customer)/(tabs)/home'
              : '/role-selection'
      }
    />
  )
}
