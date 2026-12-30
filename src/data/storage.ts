import { database, schemas, type Data, type Table } from './model'
import { seeds } from './seeds'
export interface Files {
  read(name: string): Promise<string | undefined>
  replace(name: string, value: string): Promise<void>
  remove(name: string): void
}
const keys = Object.keys(schemas) as (keyof Data)[]
const journal = 'pending.json'
const changes = database.partial()
export class JsonStorage {
  private queue = Promise.resolve()
  private snapshot?: Data
  constructor(private files: Files) {}
  private serialize<T>(task: () => Promise<T>) {
    const result = this.queue.then(task)
    this.queue = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }
  private async apply(patch: Partial<Data>) {
    for (const key of keys)
      if (patch[key] !== undefined)
        await this.files.replace(key + '.json', JSON.stringify(patch[key]))
    this.files.remove(journal)
  }
  private async commit(patch: Partial<Data>) {
    await this.files.replace(journal, JSON.stringify(patch))
    try {
      await this.apply(patch)
    } catch (error) {
      this.snapshot = undefined
      throw error
    }
  }
  initialize(restart = true) {
    return this.serialize(async () => {
      const pending = await this.files.read(journal)
      if (pending) await this.apply(changes.parse(JSON.parse(pending)))
      const seed = seeds()
      const entries = await Promise.all(
        keys.map(async (key) => {
          const raw = await this.files.read(key + '.json')
          if (raw === undefined) {
            await this.files.replace(key + '.json', JSON.stringify(seed[key]))
            return [key, seed[key]]
          }
          try {
            return [key, schemas[key].parse(JSON.parse(raw))]
          } catch {
            throw Error(key + '.json is damaged. Retry or reset demo data.')
          }
        }),
      )
      const data = database.parse(Object.fromEntries(entries))
      if (restart && data.locations.some((l) => l.isTracking)) {
        data.locations.forEach((l) => (l.isTracking = false))
        await this.commit({ locations: data.locations })
      }
      return (this.snapshot = data)
    })
  }
  read<K extends keyof Data>(key: K) {
    if (!this.snapshot) throw Error('Storage unavailable. Reload the app to recover.')
    return this.snapshot[key]
  }
  filter<K extends Table>(key: K, test: (item: Data[K][number]) => boolean) {
    return (this.read(key) as Data[K][number][]).filter(test)
  }
  find<K extends Table>(key: K, id: string) {
    return this.filter(key, (r) => r.id === id)[0]
  }
  transaction(change: (draft: Data) => void) {
    return this.serialize(async () => {
      if (!this.snapshot) throw Error('Reload the app to recover storage.')
      const draft = database.parse(this.snapshot)
      change(draft)
      const next = database.parse(draft)
      const patch = Object.fromEntries(
        keys
          .filter((k) => JSON.stringify(next[k]) !== JSON.stringify(this.snapshot?.[k]))
          .map((k) => [k, next[k]]),
      )
      if (Object.keys(patch).length) await this.commit(patch)
      return (this.snapshot = next)
    })
  }
  write<K extends keyof Data>(key: K, value: Data[K]) {
    return this.transaction((d) => {
      d[key] = value
    })
  }
  create<K extends Table>(key: K, item: Data[K][number]) {
    return this.transaction((d) => {
      if (d[key].some((r) => r.id === item.id)) throw Error('Duplicate ID')
      ;(d[key] as Data[K][number][]).push(item)
    })
  }
  update<K extends Table>(key: K, item: Data[K][number]) {
    return this.transaction((d) => {
      const index = d[key].findIndex((r) => r.id === item.id)
      if (index < 0) throw Error('Record missing')
      ;(d[key] as Data[K][number][])[index] = item
    })
  }
  delete(key: Table, id: string) {
    return this.transaction((d) => {
      const index = d[key].findIndex((r) => r.id === id)
      if (index < 0) throw Error('Record missing')
      d[key].splice(index, 1)
    })
  }
  export() {
    return this.serialize(async () => JSON.stringify(database.parse(this.snapshot), null, 2))
  }
  reset() {
    return this.serialize(async () => {
      const data = seeds()
      await this.commit(data)
      return (this.snapshot = data)
    })
  }
}
