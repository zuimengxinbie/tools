import type { RequirementDocument } from "@/api/ai/requirement";
import type { Snapshot } from "@/api/ai/workbench";
type Files = RequirementDocument[];
export function snapshotKey(root: string, id: string) {
  const path = root.replaceAll("\\", "/").replace(/\/+$/, "");
  return JSON.stringify([1, /^[a-z]:/i.test(path) ? path.toLowerCase() : path, id]);
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("workbench-read", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("baseline");
    request.onerror = request.onblocked = () => reject(new Error("无法打开已读记录"));
    request.onsuccess = () => resolve(request.result);
  });
}

// 同一事务内读取和初始化，已有基线仅允许显式确认覆盖。
async function persist(entries: Map<string, Files>, confirm: boolean) {
  const db = await openDatabase();
  try {
    return await new Promise<Map<string, Files>>((resolve, reject) => {
      const tx = db.transaction("baseline", "readwrite");
      const store = tx.objectStore("baseline");
      const result = new Map(entries);
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
      for (const [key, files] of entries) {
        if (confirm) {
          store.put(files, key);
          continue;
        }
        const request = store.get(key);
        request.onsuccess = () => {
          if (request.result === undefined) store.add(files, key);
          else result.set(key, request.result);
        };
      }
    });
  } finally {
    db.close();
  }
}

export function createSnapshots(save = persist) {
  const memory = new Map<string, Files>();
  let temporary = false;
  let generation = 0;
  async function load(snapshot: Snapshot) {
    const token = ++generation;
    const entries = new Map<string, Files>();
    if (!snapshot.taskError)
      for (const task of snapshot.tasks) {
        const docs = task.documents;
        if (
          docs &&
          docs.length === task.files.length &&
          docs.every((d) => Number.isFinite(d.size) && Number.isFinite(d.modifiedAt))
        ) {
          entries.set(snapshotKey(snapshot.root, task.id), docs);
        }
      }
    if (entries.size && !temporary) {
      try {
        const saved = await save(entries, false);
        if (token === generation) for (const [key, files] of saved) memory.set(key, files);
      } catch {
        if (token === generation) temporary = true;
      }
    }
    if (token !== generation) entries.clear();
    const baselines: Record<string, Files> = {};
    for (const [key, files] of entries) {
      if (!memory.has(key)) memory.set(key, files);
      baselines[key] = memory.get(key)!;
    }
    return { baselines, temporary };
  }
  async function confirm(key: string, docs: Files) {
    const files = docs.map(({ name, path, size, modifiedAt }) => ({
      name,
      path,
      size,
      modifiedAt,
    }));
    if (!temporary) await save(new Map([[key, files]]), true);
    memory.set(key, files);
    return files;
  }
  return { load, confirm };
}
