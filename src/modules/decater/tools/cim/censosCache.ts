import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { cimDb } from './cimFirebase';
import type { CimRecord } from './types';

const CACHE_TTL_MS = 60_000;

let cachedCensos: CimRecord[] | null = null;
let cachedAt = 0;
let inFlightRequest: Promise<CimRecord[]> | null = null;

export async function getCensosCached(forceRefresh = false): Promise<CimRecord[]> {
  const now = Date.now();
  if (!forceRefresh && cachedCensos && now - cachedAt < CACHE_TTL_MS) {
    return cachedCensos;
  }

  if (!forceRefresh && inFlightRequest) {
    return inFlightRequest;
  }

  const request = (async () => {
    const q = query(collection(cimDb, 'censos'), orderBy('dataLevantamento', 'desc'));
    const querySnapshot = await getDocs(q);
    const docs: CimRecord[] = querySnapshot.docs.map((d) => ({
      ...(d.data() as Omit<CimRecord, 'id'>),
      id: d.id,
    }));
    cachedCensos = docs;
    cachedAt = Date.now();
    return docs;
  })();

  inFlightRequest = request;
  try {
    return await request;
  } finally {
    if (inFlightRequest === request) {
      inFlightRequest = null;
    }
  }
}

export function setCensosCache(docs: CimRecord[]): void {
  cachedCensos = docs;
  cachedAt = Date.now();
}

export function invalidateCensosCache(): void {
  cachedCensos = null;
  cachedAt = 0;
}
