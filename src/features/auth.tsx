import { View } from 'react-native'
import { router } from 'expo-router'
import { useForm, Controller } from 'react-hook-form'
import { z } from 'zod'
import { login, run, useData } from '@/stores/app'
import {
  Screen,
  T,
  Row,
  Fill,
  AppIcon,
  Card,
  Avatar,
  Input,
  Button,
  colors,
  accents,
  type Glyph,
} from '@/components/ui'
import { type Role } from '@/data/model'
const identities: Record<Role, [string, Glyph, string, string]> = {
  customer: [
    'Customer',
    'package-variant-closed',
    'Follow your orders and deliveries',
    'Email or customer ID',
  ],
  driver: [
    'Lorry Driver',
    'truck-outline',
    'Manage pickups and share your trip',
    'Mobile number or driver ID',
  ],
  admin: ['Admin', 'view-dashboard-outline', 'Manage orders, vehicles and people', 'Email'],
}
export function Welcome() {
  return (
    <Screen>
      <View style={{ gap: 18, paddingTop: 30, paddingBottom: 12 }}>
        <Row>
          <View style={{ backgroundColor: colors.blue, padding: 12, borderRadius: 16 }}>
            <AppIcon name="truck-fast" size={30} color={colors.white} />
          </View>
          <T kind="title">Fleetline</T>
        </Row>
        <T kind="title">Welcome aboard</T>
        <T>Choose your role to sign in.</T>
      </View>
      {(['customer', 'driver', 'admin'] as const).map((role) => {
        const [name, icon, description] = identities[role]
        return (
          <Card
            key={role}
            onPress={() =>
              router.push(
                role === 'driver'
                  ? '/driver-login'
                  : role === 'admin'
                    ? '/admin-login'
                    : '/customer-login',
              )
            }
          >
            <Row style={{ paddingVertical: 10 }}>
              <Avatar icon={icon} color={accents[role]} />
              <Fill>
                <T kind="heading">{name}</T>
                <T kind="small">{description}</T>
              </Fill>
              <AppIcon name="chevron-right" color={accents[role]} />
            </Row>
          </Card>
        )
      })}
      <Row style={{ marginTop: 14 }}>
        <AppIcon name="shield-outline" />
        <Fill>
          <T kind="small">
            Demo only. Use fictional data. All roles share this device’s local files.
          </T>
        </Fill>
      </Row>
    </Screen>
  )
}
export function Login({ role }: { role: Role }) {
  const data = useData()
  const [name, icon, , title] = identities[role]
  const demo =
    role === 'admin'
      ? data.admins[0]?.email
      : role === 'driver'
        ? data.drivers[0]?.id
        : data.customers.find((c) => c.status === 'Active')?.id
  const password = role === 'admin' ? data.admins[0]?.password : data.settings.password
  const form = useForm({ defaultValues: { id: '', password: '' } })
  const submit = form.handleSubmit((values) =>
    run(async () => {
      const result = z
        .object({
          id: role === 'admin' ? z.email() : z.string().trim().min(1),
          password: z.string().min(1),
        })
        .safeParse(values)
      if (!result.success) {
        for (const issue of result.error.issues)
          form.setError(issue.path[0] as 'id' | 'password', { message: 'Enter valid credentials.' })
        return
      }
      await login(role, values.id, values.password)
    }),
  )
  return (
    <Screen back title={name}>
      <View style={{ marginVertical: 18, gap: 16 }}>
        <AppIcon name={icon} size={54} color={accents[role]} />
        <T kind="title">Sign in</T>
        <T kind="small">Demonstration access on this device</T>
      </View>
      {(['id', 'password'] as const).map((key) => (
        <Controller
          key={key}
          control={form.control}
          name={key}
          render={({ field, fieldState }) => (
            <Input
              title={key === 'id' ? title : 'Password'}
              value={field.value}
              change={field.onChange}
              secret={key === 'password'}
              error={fieldState.error?.message}
            />
          )}
        />
      ))}
      <Button
        title="Sign in"
        color={accents[role]}
        onPress={submit}
        disabled={form.formState.isSubmitting}
      />
      <Card>
        <T bold>Demo credentials</T>
        {demo ? (
          <>
            <T>
              {demo} · {password}
            </T>
            <Button
              title="Fill credentials"
              secondary
              color={accents[role]}
              onPress={() => form.reset({ id: demo, password })}
            />
          </>
        ) : (
          <T>No active demo accounts.</T>
        )}
      </Card>
    </Screen>
  )
}
