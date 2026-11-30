import Dexie from 'dexie'

export interface LocalDump {
  figureKey: string
  filename: string
  data: ArrayBuffer
}

const db = new Dexie('amiibo-link-dex')
db.version(1).stores({ dumps: '&figureKey' })
export const dumps = db.table<LocalDump, string>('dumps')
