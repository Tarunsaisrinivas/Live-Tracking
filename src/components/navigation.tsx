import { Tabs } from 'expo-router'
import { AppIcon, useTheme, type Glyph } from './ui'
import { useSession } from '@/stores/app'
const tabs: Record<string, [string, string, Glyph][]> = {
  admin: [
    ['dashboard', 'Dashboard', 'view-dashboard-outline'],
    ['orders', 'Orders', 'package-variant-closed'],
    ['drivers', 'Drivers', 'truck-outline'],
    ['customers', 'Customers', 'account-group-outline'],
    ['more', 'More', 'dots-horizontal'],
  ],
  customer: [
    ['home', 'Home', 'home-outline'],
    ['orders', 'My Orders', 'package-variant-closed'],
    ['track', 'Track', 'map-marker-path'],
    ['profile', 'Profile', 'account-circle-outline'],
  ],
  driver: [
    ['home', 'Home', 'home-outline'],
    ['deliveries', 'Deliveries', 'clipboard-check-outline'],
    ['live-location', 'Location', 'crosshairs-gps'],
    ['profile', 'Profile', 'account-circle-outline'],
  ],
}
export default function Navigation() {
  const t = useTheme(),
    session = useSession()
  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: t.accentText,
        tabBarInactiveTintColor: t.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarItemStyle: { paddingTop: 4 },
        tabBarActiveBackgroundColor: t.accent + '0C',
        tabBarStyle: { backgroundColor: t.surface, borderTopColor: t.line },
        tabBarHideOnKeyboard: true,
      }}
    >
      {tabs[session.role].map(([name, title, icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ color }) => <AppIcon name={icon} color={String(color)} size={24} />,
          }}
        />
      ))}
    </Tabs>
  )
}
