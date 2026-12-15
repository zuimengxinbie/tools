import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { defineMock } from "./base";
import type { Change, Inspiration, Draft } from "../src/api/ai/inspirations";

const file = path.resolve("mock/data/inspirations.json");

function fields(d: Draft) {
  if (
    typeof d?.content !== "string" ||
    !d.content.trim() ||
    d.content.length > 10000 ||
    typeof d.title !== "string" ||
    d.title.length > 80 ||
    !Array.isArray(d.tags) ||
    d.tags.some((t) => typeof t !== "string" || !t.trim() || t.length > 20) ||
    d.tags.length > 12
  )
    throw Error("请填写灵感内容，最多添加 12 个标签，每个不超过 20 字");
  return {
    title: d.title.trim(),
    content: d.content.trim(),
    tags: [...new Set(d.tags.map((t) => t.trim()))],
  };
}

function read(): Inspiration[] {
  if (!fs.existsSync(file)) return [];
  const rows = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!Array.isArray(rows)) throw Error();
  const ids = new Set<string>();
  return rows.map((row) => {
    const item = {
      title: "",
      tags: [],
      favorite: false,
      archived: false,
      createdAt: "",
      updatedAt: "",
      ...row,
    };
    if (
      typeof item.id !== "string" ||
      !item.id ||
      ids.has(item.id) ||
      typeof item.favorite !== "boolean" ||
      typeof item.archived !== "boolean" ||
      [item.createdAt, item.updatedAt].some(
        (t) => typeof t !== "string" || (t && !Number.isFinite(Date.parse(t)))
      )
    )
      throw Error();
    ids.add(item.id);
    fields(item);
    return item;
  });
}

function update(rows: Inspiration[], change: Change) {
  const now = new Date().toISOString();
  if (change?.action === "create") {
    rows.unshift({
      ...fields(change.draft),
      id: randomUUID(),
      favorite: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
    });
  } else {
    const i = rows.findIndex((r) => r.id === change?.id);
    const row = rows[i];
    if (!row || row.updatedAt !== change.updatedAt) throw Error("记录已变更，请刷新列表后重试");
    switch (change.action) {
      case "delete":
        rows.splice(i, 1);
        break;
      case "edit":
        Object.assign(row, fields(change.draft));
        break;
      case "favorite":
        row.favorite = !row.favorite;
        break;
      case "archive":
        row.archived = !row.archived;
        break;
      default:
        throw Error("无效操作");
    }
    row.updatedAt = new Date(
      Math.max(Date.now(), (Date.parse(row.updatedAt) || 0) + 1)
    ).toISOString();
  }
}

function handle(write: boolean, change?: Change) {
  try {
    const rows = read();
    if (write) {
      if (!change) throw Error("缺少操作");
      try {
        update(rows, change);
      } catch (e) {
        return { code: "B0400", data: null, msg: e instanceof Error ? e.message : "操作无效" };
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = file + "." + randomUUID() + ".tmp";
      try {
        fs.writeFileSync(tmp, JSON.stringify(rows, null, 2) + "\n");
        const source = change.action === "create" && change.inboxItem;
        if (!source) {
          fs.renameSync(tmp, file);
        } else {
          // 仅移动仍与用户看到的内容一致的收集项。两份文件先暂存，再同步替换。
          const todos = path.join(path.dirname(file), "todolist.json");
          const list = JSON.parse(fs.readFileSync(todos, "utf8"));
          const index = list.findIndex(
            (t: typeof source) =>
              t.inbox && !t.deletedAt && JSON.stringify(t) === JSON.stringify(source)
          );
          if (index < 0 || rows[0].content !== source.title.trim()) throw Error("收集项已变化");
          list.splice(index, 1);
          const backup = todos + "." + randomUUID() + ".bak";
          const staged = backup + ".tmp";
          try {
            fs.writeFileSync(staged, JSON.stringify(list, null, 2));
            fs.copyFileSync(todos, backup);
            try {
              fs.renameSync(staged, todos);
              fs.renameSync(tmp, file);
            } catch (error) {
              fs.renameSync(backup, todos);
              throw error;
            }
            fs.rmSync(backup, { force: true });
          } finally {
            fs.rmSync(staged, { force: true });
          }
        }
      } finally {
        fs.rmSync(tmp, { force: true });
      }
    }
    return { code: "00000", data: rows, msg: "成功" };
  } catch {
    return { code: "B0500", data: null, msg: "灵感库读写失败，请检查数据文件和权限" };
  }
}

export default defineMock([
  { url: "ai/inspirations", method: ["GET"], body: () => handle(false) },
  { url: "ai/inspirations", method: ["PUT"], body: ({ body }) => handle(true, body as Change) },
]);
