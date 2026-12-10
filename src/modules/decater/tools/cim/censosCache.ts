import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import { cimDb } from './cimFirebase';
import type { CimRecord } from './types';

const CACHE_TTL_MS = 5 * 60_000;
const CENSOS_BATCH_SIZE = 500;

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
    const colRef = collection(cimDb, 'censos');
    const docs: CimRecord[] = [];
    let cursor: QueryDocumentSnapshot<DocumentData> | null = null;

    // Busca em lotes com cursor para evitar payloads gigantes numa única chamada
    while (true) {
      const q: Query<DocumentData> = cursor
        ? query(colRef, orderBy('dataLevantamento', 'desc'), startAfter(cursor), limit(CENSOS_BATCH_SIZE))
        : query(colRef, orderBy('dataLevantamento', 'desc'), limit(CENSOS_BATCH_SIZE));

      const snap: QuerySnapshot<DocumentData> = await getDocs(q);
      snap.docs.forEach((d) => {
        docs.push({
          ...(d.data() as Omit<CimRecord, 'id'>),
          id: d.id,
        });
      });

      if (snap.docs.length < CENSOS_BATCH_SIZE) break;
      cursor = snap.docs[snap.docs.length - 1];
    }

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

export function upsertCensosInCache(records: CimRecord[]): void {
  if (!cachedCensos || records.length === 0) return;
  const byId = new Map<string, CimRecord>(records.map((r) => [r.id, r]));
  const next = cachedCensos.map((item) => byId.get(item.id) ?? item);
  const existingIds = new Set(cachedCensos.map((item) => item.id));
  const inserted = records.filter((r) => !existingIds.has(r.id));
  cachedCensos = [...inserted, ...next];
  cachedAt = Date.now();
}

export function removeCensoFromCache(id: string): void {
  if (!cachedCensos) return;
  cachedCensos = cachedCensos.filter((item) => item.id !== id);
  cachedAt = Date.now();
}

export function invalidateCensosCache(): void {
  cachedCensos = null;
  cachedAt = 0;
}
