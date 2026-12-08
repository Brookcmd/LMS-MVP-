import { Timestamp, type Firestore } from "firebase-admin/firestore";

/**
 * Lightweight in-memory Firestore emulator for Vitest integration tests.
 * Supports collections, docs, queries (==, in), orderBy, limit, batches, and transactions.
 */
export function createInMemoryFirestore(): Firestore {
  const store = new Map<string, Map<string, Record<string, any>>>();

  function getColMap(name: string): Map<string, Record<string, any>> {
    let m = store.get(name);
    if (!m) {
      m = new Map();
      store.set(name, m);
    }
    return m;
  }

  function cloneValue(val: any): any {
    if (val === null || val === undefined) return val;
    if (val instanceof Timestamp) return Timestamp.fromMillis(val.toMillis());
    if (val instanceof Date) return new Date(val.getTime());
    if (Array.isArray(val)) return val.map(cloneValue);
    if (typeof val === "object") {
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(val)) {
        out[k] = cloneValue(v);
      }
      return out;
    }
    return val;
  }

  function toComparable(v: any): any {
    if (v instanceof Timestamp) return v.toMillis();
    if (v instanceof Date) return v.getTime();
    return v;
  }

  function makeDocSnap(id: string, data: Record<string, any> | undefined) {
    return {
      id,
      exists: data !== undefined,
      data: () => (data !== undefined ? cloneValue(data) : undefined),
    };
  }

  function makeDocRef(colName: string, docId: string) {
    return {
      id: docId,
      path: `${colName}/${docId}`,
      async get() {
        const col = getColMap(colName);
        return makeDocSnap(docId, col.get(docId));
      },
      async set(data: Record<string, any>, options?: { merge?: boolean }) {
        const col = getColMap(colName);
        if (options?.merge && col.has(docId)) {
          col.set(docId, { ...col.get(docId)!, ...cloneValue(data) });
        } else {
          col.set(docId, cloneValue(data));
        }
      },
      async delete() {
        getColMap(colName).delete(docId);
      },
    };
  }

  function makeQuery(
    colName: string,
    filters: Array<{ field: string; op: string; value: any }> = [],
    orderings: Array<{ field: string; dir: "asc" | "desc" }> = [],
    limitCount?: number
  ) {
    return {
      where(field: string, op: string, value: any) {
        return makeQuery(colName, [...filters, { field, op, value }], orderings, limitCount);
      },
      orderBy(field: string, dir: "asc" | "desc" = "asc") {
        return makeQuery(colName, filters, [...orderings, { field, dir }], limitCount);
      },
      limit(n: number) {
        return makeQuery(colName, filters, orderings, n);
      },
      async get() {
        const col = getColMap(colName);
        let entries = Array.from(col.entries()).filter(([, doc]) => {
          for (const f of filters) {
            const actual = toComparable(doc[f.field]);
            if (f.op === "==") {
              if (actual !== toComparable(f.value)) return false;
            } else if (f.op === "in") {
              const list = Array.isArray(f.value) ? f.value.map(toComparable) : [];
              if (!list.includes(actual)) return false;
            }
          }
          return true;
        });

        if (orderings.length > 0) {
          entries = entries.sort(([, a], [, b]) => {
            for (const o of orderings) {
              const va = toComparable(a[o.field]);
              const vb = toComparable(b[o.field]);
              if (va === vb) continue;
              if (va === undefined || va === null) return 1;
              if (vb === undefined || vb === null) return -1;
              const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : String(va).localeCompare(String(vb));
              if (cmp !== 0) return o.dir === "desc" ? -cmp : cmp;
            }
            return 0;
          });
        }

        if (typeof limitCount === "number") {
          entries = entries.slice(0, limitCount);
        }

        const docs = entries.map(([id, data]) => makeDocSnap(id, data));
        return {
          empty: docs.length === 0,
          size: docs.length,
          docs,
        };
      },
    };
  }

  const db: any = {
    collection(name: string) {
      const q = makeQuery(name);
      return {
        ...q,
        doc(id: string) {
          return makeDocRef(name, id);
        },
      };
    },
    batch() {
      const ops: Array<() => Promise<void>> = [];
      return {
        set(ref: any, data: Record<string, any>, options?: { merge?: boolean }) {
          ops.push(() => ref.set(data, options));
        },
        delete(ref: any) {
          ops.push(() => ref.delete());
        },
        async commit() {
          for (const op of ops) {
            await op();
          }
        },
      };
    },
    async runTransaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      const tx = {
        get(target: any) {
          return target.get();
        },
        set(ref: any, data: Record<string, any>, options?: { merge?: boolean }) {
          return ref.set(data, options);
        },
        delete(ref: any) {
          return ref.delete();
        },
      };
      return fn(tx);
    },
  };

  return db as Firestore;
}
