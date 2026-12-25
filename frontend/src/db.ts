// What this device remembers, so the app opens without internet: a tiny IndexedDB key-value store.
const STORES = ['kv', 'state', 'unsent'] as const
type Store = (typeof STORES)[number]
let opened: Promise<IDBDatabase> | undefined

const open = () => (opened ??= new Promise((resolve, reject) => {
  const req = indexedDB.open('lockin', 1)
  req.onupgradeneeded = () => STORES.forEach((s) => req.result.createObjectStore(s))
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
}))

/** Several changes, all or nothing. A value of undefined deletes the key. */
export async function dbWrite(list: [store: Store, key: string, value: unknown][]): Promise<void> {
  const tx = (await open()).transaction(STORES, 'readwrite')
  for (const [store, key, value] of list) { if (value === undefined) tx.objectStore(store).delete(key); else tx.objectStore(store).put(value, key) }
  return new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error) })
}

export async function dbAll<T>(store: Store): Promise<[string, T][]> {
  const s = (await open()).transaction(store).objectStore(store), keys = s.getAllKeys(), values = s.getAll()
  return new Promise((resolve, reject) => {
    values.onsuccess = () => resolve(keys.result.map((k, i) => [String(k), values.result[i] as T]))
    values.onerror = () => reject(values.error)
  })
}
