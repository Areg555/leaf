import type { Book } from './types'
let dbPromise: Promise<IDBDatabase> | undefined
function database() {
  if (!dbPromise) dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('leaf-react-library', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('books', { keyPath: 'id' })
      req.result.createObjectStore('content')
    }
    req.onsuccess = () => { req.result.onversionchange = () => { req.result.close(); dbPromise = undefined }; resolve(req.result) }
    req.onerror = () => { dbPromise = undefined; reject(req.error) }
    req.onblocked = () => { dbPromise = undefined; reject(new Error('Close other Lamphour tabs and try again.')) }
  })
  return dbPromise
}
async function get<T>(store: string, key?: string): Promise<T> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const objectStore = db.transaction(store).objectStore(store)
    const req = key === undefined ? objectStore.getAll() : objectStore.get(key)
    req.onsuccess = () => resolve(req.result as T)
    req.onerror = () => reject(req.error)
  })
}
export const listBooks = () => get<Book[]>('books')
export const readContent = (id: string) => get<string | Blob | undefined>('content', id)
export async function saveBook(book: Book, content: string | Blob): Promise<void> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['books', 'content'], 'readwrite')
    tx.objectStore('books').put(book)
    tx.objectStore('content').put(content, book.id)
    tx.oncomplete = () => resolve()
    tx.onabort = tx.onerror = () => reject(tx.error || new Error('Storage unavailable'))
  })
}
export async function deleteBook(id: string): Promise<void> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['books', 'content'], 'readwrite')
    tx.objectStore('books').delete(id); tx.objectStore('content').delete(id)
    tx.oncomplete = () => resolve()
    tx.onabort = tx.onerror = () => reject(tx.error || new Error('Could not delete book'))
  })
}
