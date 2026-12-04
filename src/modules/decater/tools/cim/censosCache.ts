import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { cimDb } from './cimFirebase';

const CACHE_TTL_MS = 60_000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cachedCensos: any[] | null = null;
let cachedAt = 0;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function getCensosCached(forceRefresh = false): Promise<any[]> {
  const now = Date.now();
  if (!forceRefresh && cachedCensos && now - cachedAt < CACHE_TTL_MS) {
    return cachedCensos;
  }

  const q = query(collection(cimDb, 'censos'), orderBy('dataLevantamento', 'desc'));
  const querySnapshot = await getDocs(q);
  const docs = querySnapshot.docs.map((d) => ({ ...d.data(), id: d.id }));
  cachedCensos = docs;
  cachedAt = Date.now();
  return docs;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function setCensosCache(docs: any[]): void {
  cachedCensos = docs;
  cachedAt = Date.now();
}

export function invalidateCensosCache(): void {
  cachedCensos = null;
  cachedAt = 0;
}
