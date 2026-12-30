import { create } from 'zustand'
import { createContext, useContext } from 'react'
import type { Sharing } from '@/data/operations'
import * as secure from 'expo-secure-store'
import { storage } from '@/data/native'
import { sessionSchema, authenticate, type Data, type Session, type Role } from '@/data/model'
type State = {
  data?: Data
  session?: Session
  error?: string
  toast?: string
  sharing?: Sharing
}
export const useApp = create<State>(() => ({}))
export const state = useApp.getState
let timeout: ReturnType<typeof setTimeout>
export function notify(message: string) {
  clearTimeout(timeout)
  useApp.setState({ toast: message })
  timeout = setTimeout(() => useApp.setState({ toast: undefined }), 3200)
}
export async function refresh() {
  useApp.setState({ data: await storage.initialize(false) })
}
export async function boot(reset = false) {
  useApp.setState({ error: undefined, data: undefined })
  try {
    const data = await (reset ? storage.reset() : storage.initialize())
    const raw = await secure.getItemAsync('session')
    let session: Session | undefined
    if (raw) {
      try {
        session = sessionSchema.parse(JSON.parse(raw))
      } catch {
        await secure.deleteItemAsync('session')
      }
    }
    const valid =
      session &&
      data[
        session.role === 'admin' ? 'admins' : session.role === 'customer' ? 'customers' : 'drivers'
      ].some((user) => user.id === session.id && (!('status' in user) || user.status === 'Active'))
    useApp.setState({ data, session: valid ? session : undefined })
  } catch (e) {
    useApp.setState({ error: String(e) })
  }
}
export async function login(role: Role, id: string, password: string) {
  const session = authenticate(state().data!, role, id, password)
  await secure.setItemAsync('session', JSON.stringify(session))
  useApp.setState({ session })
}
export async function logout() {
  await secure.deleteItemAsync('session')
  useApp.setState({ session: undefined })
}
export async function save(change: (db: Data) => void, message?: string) {
  const data = await storage.transaction(change)
  useApp.setState({ data })
  if (message) notify(message)
}
export async function run(task: () => Promise<void>) {
  try {
    await task()
  } catch (e) {
    notify(e instanceof Error ? e.message : String(e))
  }
}
export const RouteState = createContext<{ data: Data; session?: Session } | null>(null)
export function useData() {
  const route = useContext(RouteState)
  if (!route) throw Error('Data requires a role layout.')
  return route.data
}
export function useSession() {
  const session = useContext(RouteState)?.session
  if (!session) throw Error('This screen requires a signed-in account.')
  return session
}
