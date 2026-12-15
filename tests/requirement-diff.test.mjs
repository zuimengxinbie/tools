import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
async function load(name) {
  const source = await readFile(
    new URL("../src/utils/requirement/" + name + ".ts", import.meta.url),
    "utf8"
  );
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
}

const { diffDocuments } = await load("documentDiff");
const { createSnapshots, snapshotKey } = await load("documentSnapshot");
const file = (path, size = 1) => ({ path, name: path, size, modifiedAt: 1 });
const a = file("A"),
  b = file("B"),
  c = file("C");
const snapshot = (...docs) => ({
  root: "D:/task/",
  tasks: docs.map((documents, i) => ({
    id: String(i + 1001),
    documents,
    files: documents.map((f) => f.path),
  })),
});
const key = snapshotKey("d:/task", "1001"),
  other = snapshotKey("d:/task", "1002");
test("03-1 净增删改", () => {
  for (let i = 0; i < 2; i++) {
    const delta = diffDocuments([a, b], [file("A", 2), c]);
    assert.deepEqual(Object.fromEntries(delta.map((d) => [d.file.path, d.type])), {
      A: "修改",
      B: "删除",
      C: "新增",
    });
  }
  assert.equal(diffDocuments([a], [{ ...a, modifiedAt: 2 }]).length, 1);
  assert.equal(diffDocuments([a], [{ path: "A" }]).length, 0);
});
test("03-2 确认只写当前需求可见版本，重开恢复", async () => {
  const db = new Map();
  const save = async (entries, confirm) => {
    for (const [k, v] of entries) if (confirm || !db.has(k)) db.set(k, structuredClone(v));
    return new Map(db);
  };
  const store = createSnapshots(save);
  await store.load(snapshot([a], [b]));
  await store.load(snapshot([a, c], []));
  const visible = [a, c];
  const pending = store.confirm(key, visible);
  visible.push(b);
  await pending;
  const { baselines } = await createSnapshots(save).load(snapshot([a, c], []));
  assert.deepEqual(baselines[key], [a, c]);
  assert.deepEqual(baselines[other], [b]);
  assert.equal(diffDocuments(baselines[key], visible).length, 1);
});
test("03-3 扫描失败、存储异常和乱序返回", async () => {
  let release;
  const delayed = new Promise((resolve) => {
    release = resolve;
  });
  let calls = 0;
  const store = createSnapshots(async (entries, confirm) => {
    if (confirm) throw Error();
    if (!calls++) await delayed;
    return entries;
  });
  const old = store.load(snapshot([a]));
  await store.load(snapshot([b]));
  release();
  assert.deepEqual((await old).baselines, {});
  await assert.rejects(store.confirm(key, [c]));
  await store.load({ ...snapshot([]), taskError: "error" });
  assert.equal(calls, 2);
  const fallback = createSnapshots(async () => {
    throw Error();
  });
  await fallback.load(snapshot([a]));
  const state = await fallback.load(snapshot([]));
  assert.ok(state.temporary);
  assert.deepEqual(state.baselines[key], [a]);
});
test("03-4 空目录基线和净变化归零", async () => {
  const store = createSnapshots(async () => {
    throw Error();
  });
  await store.load(snapshot([]));
  const state = await store.load(snapshot([a]));
  assert.equal(diffDocuments(state.baselines[key], [a]).length, 1);
  assert.deepEqual(diffDocuments(state.baselines[key], []), []);
});
