import { label, type Role } from '@/data/model'
import { refresh, run, useApp } from '@/stores/app'
import { MaterialCommunityIcons as Icon } from '@expo/vector-icons'
import { router } from 'expo-router'
import { useState, type ReactNode } from 'react'
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
  type ViewStyle,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

export type Glyph = React.ComponentProps<typeof Icon>['name']

export const accents = {
  admin: '#5146D9',
  customer: '#2563EB',
  driver: '#0F766E',
}

export const colors = {
  blue: '#2563EB',
  deep: '#1D4ED8',
  teal: '#0F766E',
  red: '#DC2626',
  green: '#16A34A',
  amber: '#F59E0B',
  white: '#FFFFFF',
  navy: '#0F172A',
  ink: '#102440',
  mist: '#C5D7EC',
}

const light = {
  bg: '#F5F7FB',
  surface: colors.white,
  text: colors.navy,
  muted: '#64748B',
  line: '#E2E8F0',
}

const dark = {
  bg: '#0B1220',
  surface: '#172235',
  text: '#F1F5F9',
  muted: '#A6B5CA',
  line: '#2C3B52',
}

export const space = { xs: 6, sm: 10, md: 16, lg: 22 }

export const radius = {
  small: 12,
  card: 20,
  pill: 40,
}

export const shadow = {
  shadowColor: '#142440',
  shadowOpacity: 0.08,
  shadowOffset: { width: 0, height: 4 },
  shadowRadius: 12,
  elevation: 3,
}

// Theme hook
export function useTheme(role?: Role) {
  const selected = useApp((s) => s.data?.settings?.theme)

  const scheme = useColorScheme()

  const session = useApp((s) => s.session?.role)

  const night = (selected === 'system' || !selected ? scheme : selected) === 'dark'

  return {
    ...(night ? dark : light),
    night,
    accent: accents[role ?? session ?? 'customer'],
    accentText: night ? '#B5D4FF' : accents[role ?? session ?? 'customer'],
  }
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },

  card: {
    padding: space.md,
    borderRadius: radius.card,
    gap: space.sm,
    ...shadow,
  },

  screen: {
    flex: 1,
  },

  content: {
    padding: space.md,
    gap: space.md,
    paddingBottom: 32,
  },

  title: {
    fontWeight: '800',
    fontSize: 27,
    letterSpacing: -0.8,
  },

  heading: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },

  body: {
    fontSize: 15,
    lineHeight: 21,
  },

  small: {
    fontSize: 13,
    lineHeight: 18,
  },

  button: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radius.small,
    paddingHorizontal: 14,
    flexDirection: 'row',
    gap: 8,
  },

  input: {
    minHeight: 49,
    padding: 13,
    borderRadius: radius.small,
    borderWidth: 1,
    fontSize: 16,
    flex: 1,
  },

  chip: {
    paddingHorizontal: 13,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: radius.pill,
  },

  avatar: {
    height: 44,
    width: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
})

export const Fill = ({ children }: { children: ReactNode }) => (
  <View style={{ flex: 1, gap: 4 }}>{children}</View>
)

export const Row = ({ children, style }: { children: ReactNode; style?: ViewStyle }) => (
  <View style={[styles.row, style]}>{children}</View>
)

export function T({
  children,
  kind = 'body',
  color,
  bold = false,
}: {
  children: ReactNode
  kind?: 'title' | 'heading' | 'body' | 'small'
  color?: string
  bold?: boolean
}) {
  const t = useTheme()

  return (
    <Text
      style={[
        styles[kind],
        { color: color ?? (kind === 'small' ? t.muted : t.text) },
        bold && { fontWeight: '700' },
      ]}
    >
      {children}
    </Text>
  )
}

export function AppIcon({
  name,
  size = 22,
  color,
}: {
  name: Glyph
  size?: number
  color?: string
}) {
  const t = useTheme()

  return <Icon name={name} size={size} color={color ?? t.accent} />
}

export function Avatar({ name, icon, color }: { name?: string; icon?: Glyph; color?: string }) {
  const t = useTheme()
  const tone = color ?? t.accent

  return (
    <View style={[styles.avatar, { backgroundColor: tone + '19' }]}>
      {icon ? (
        <AppIcon name={icon} color={tone} />
      ) : (
        <T color={tone} bold>
          {name
            ?.split(' ')
            .map((s) => s[0])
            .slice(0, 2)
            .join('')
            .toUpperCase()}
        </T>
      )}
    </View>
  )
}

export function Card({
  children,
  onPress,
  style,
}: {
  children: ReactNode
  onPress?: () => void
  style?: ViewStyle
}) {
  const t = useTheme()

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: t.surface,
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {children}
    </Pressable>
  )
}

export function Button({
  title,
  icon,
  onPress,
  secondary,
  disabled,
  color,
}: {
  title: string
  icon?: Glyph
  onPress: () => void
  secondary?: boolean
  disabled?: boolean
  color?: string
}) {
  const t = useTheme()
  const tone = color ?? t.accent
  const ink = secondary ? (t.night ? t.text : tone) : colors.white

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: secondary ? tone + '14' : tone,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
      ]}
    >
      {icon && <AppIcon name={icon} color={ink} size={19} />}
      <T bold color={ink}>
        {title}
      </T>
    </Pressable>
  )
}

export function Action({
  name,
  onPress,
  title,
}: {
  name: Glyph
  onPress: () => void
  title: string
}) {
  const t = useTheme()

  return (
    <Pressable
      accessibilityLabel={title}
      accessibilityRole="button"
      style={[styles.avatar, { backgroundColor: t.surface }]}
      onPress={onPress}
    >
      <AppIcon name={name} />
    </Pressable>
  )
}

export function Badge({ value }: { value: string }) {
  const t = useTheme()

  const tone = ['delivered', 'Available', 'Active'].includes(value)
    ? colors.green
    : ['cancelled', 'Inactive', 'Offline', 'Maintenance'].includes(value)
      ? colors.red
      : ['pending', 'ready_for_pickup'].includes(value)
        ? '#D97706'
        : t.accent

  return (
    <View
      style={{
        backgroundColor: tone + '16',
        borderRadius: radius.pill,
        paddingHorizontal: 10,
        paddingVertical: 5,
        alignSelf: 'flex-start',
      }}
    >
      <T kind="small" bold color={t.night ? t.text : tone}>
        {label(value)}
      </T>
    </View>
  )
}

export function Input({
  title,
  value,
  change,
  secret,
  number,
  error,
  placeholder,
  compact,
}: {
  title?: string
  value: string
  change: (v: string) => void
  secret?: boolean
  number?: boolean
  error?: string
  placeholder?: string
  compact?: boolean
}) {
  const t = useTheme()
  const [show, set] = useState(false)

  return (
    <View style={{ gap: 5, minWidth: 80, width: compact ? 88 : undefined }}>
      {title && (
        <T kind="small" bold>
          {title}
        </T>
      )}

      <Row>
        <TextInput
          accessibilityLabel={title ?? placeholder}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={number ? 'decimal-pad' : 'default'}
          secureTextEntry={secret && !show}
          placeholder={placeholder}
          placeholderTextColor={t.muted}
          style={[
            styles.input,
            {
              color: t.text,
              borderColor: error ? colors.red : t.line,
              backgroundColor: t.surface,
            },
          ]}
          value={value}
          onChangeText={change}
        />

        {secret && (
          <Action
            name={show ? 'eye-off-outline' : 'eye-outline'}
            title="Toggle password visibility"
            onPress={() => set(!show)}
          />
        )}
      </Row>

      {error && (
        <T kind="small" color={colors.red}>
          {error}
        </T>
      )}
    </View>
  )
}

export function Chips({
  items,
  value,
  select,
}: {
  items: string[]
  value: string
  select: (s: string) => void
}) {
  const t = useTheme()

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8 }}
    >
      {items.map((s) => (
        <Pressable
          key={s}
          accessibilityRole="button"
          accessibilityState={{ selected: s === value }}
          onPress={() => select(s)}
          style={[styles.chip, { backgroundColor: s === value ? t.accent : t.surface }]}
        >
          <T kind="small" color={s === value ? colors.white : t.text} bold>
            {label(s)}
          </T>
        </Pressable>
      ))}
    </ScrollView>
  )
}

export function Screen({
  title,
  children,
  back,
  action,
}: {
  title?: string
  children: ReactNode
  back?: boolean
  action?: ReactNode
}) {
  const t = useTheme()

  const [refreshing, set] = useState(false)

  return (
    <SafeAreaView
      edges={back ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']}
      style={[styles.screen, { backgroundColor: t.bg }]}
    >
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                set(true)
                void run(refresh).finally(() => set(false))
              }}
            />
          }
        >
          {title && (
            <Row>
              {back && <Action name="arrow-left" title="Back" onPress={() => router.back()} />}

              <Fill>
                <T kind="title">{title}</T>
              </Fill>

              {action}
            </Row>
          )}

          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

export function Empty({ message = 'No matching records' }: { message?: string }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: 32 }}>
      <AppIcon name="inbox-outline" size={34} />
      <T kind="small">{message}</T>
    </Card>
  )
}

export function Info({ title, value }: { title: string; value: ReactNode }) {
  return (
    <Row>
      <Fill>
        <T kind="small">{title}</T>
      </Fill>

      <Fill>
        <T bold>{value ?? '—'}</T>
      </Fill>
    </Row>
  )
}

export function confirm(title: string, message: string, action: () => void) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Confirm', onPress: action },
  ])
}

export function Disclosure({
  title,
  children,
  icon = 'chevron-down',
}: {
  title: string
  children: ReactNode
  icon?: Glyph
}) {
  const [open, setOpen] = useState(false)
  const t = useTheme()
  return (
    <View style={{ gap: space.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={[
          styles.row,
          {
            minHeight: 48,
            paddingHorizontal: 12,
            borderRadius: radius.small,
            backgroundColor: t.surface,
          },
        ]}
      >
        {icon !== 'chevron-down' && <AppIcon name={icon} size={20} />}
        <Fill>
          <T bold>{title}</T>
        </Fill>
        <AppIcon name={open ? 'chevron-up' : 'chevron-down'} color={t.muted} />
      </Pressable>
      {open && children}
    </View>
  )
}

export function Stats({ items }: { items: [string, number | string, Glyph][] }) {
  return (
    <Row style={{ flexWrap: 'wrap' }}>
      {items.map(([name, value, icon]) => (
        <Card key={name} style={{ width: '47%', flexGrow: 1, padding: 14, gap: 5 }}>
          <Row>
            <AppIcon name={icon} size={20} />
            <T kind="heading">{value}</T>
          </Row>

          <T kind="small">{name}</T>
        </Card>
      ))}
    </Row>
  )
}

export function Menu({
  icon,
  title,
  onPress,
  subtitle,
}: {
  icon: Glyph
  title: string
  onPress: () => void
  subtitle?: string
}) {
  return (
    <Card onPress={onPress} style={{ paddingVertical: 12 }}>
      <Row>
        <Avatar icon={icon} />

        <Fill>
          <T bold>{title}</T>
          {subtitle && <T kind="small">{subtitle}</T>}
        </Fill>

        <AppIcon name="chevron-right" />
      </Row>
    </Card>
  )
}
