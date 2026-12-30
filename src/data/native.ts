import { Directory, File, Paths } from 'expo-file-system'
import { shareAsync, isAvailableAsync } from 'expo-sharing'
import { JsonStorage } from './storage'
const directory = new Directory(Paths.document, 'logistics-data')
const file = (name: string) => new File(directory, name)
export const storage = new JsonStorage({
  async read(name) {
    if (!directory.exists) directory.create({ intermediates: true, idempotent: true })
    const target = file(name),
      backup = file(name + '.bak')
    if (!target.exists && backup.exists) await backup.move(target)
    return target.exists ? target.text() : undefined
  },
  async replace(name, value) {
    const target = file(name),
      temp = file(name + '.tmp'),
      backup = file(name + '.bak')
    temp.create({ overwrite: true })
    await temp.write(value)
    if (backup.exists) backup.delete()
    if (target.exists) await target.move(backup)
    await temp.move(file(name))
    if (file(name + '.bak').exists) file(name + '.bak').delete()
  },
  remove(name) {
    const target = file(name)
    if (target.exists) target.delete()
  },
})
export async function exportData() {
  if (!(await isAvailableAsync())) throw Error('File sharing is unavailable.')
  const output = new File(Paths.cache, 'logistics-export.json')
  output.create({ overwrite: true })
  await output.write(await storage.export())
  await shareAsync(output.uri, { mimeType: 'application/json', UTI: 'public.json' })
}
