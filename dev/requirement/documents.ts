import { lstat, open, realpath } from "node:fs/promises";
import { join, relative } from "node:path";
import type { Task } from "../../src/api/ai/workbench";

const limit = 1024 * 1024;

export async function readDocuments(root: string, task: Task, paths: string[]) {
  const allowed = new Set(task.documents?.map((d) => d.path));
  const base = await realpath(root);
  let remaining = 4 * limit;
  const items = [];
  for (const path of paths) {
    if (
      !allowed.has(path) ||
      path.includes("\\") ||
      path.includes(":") ||
      path.split("/").some((p) => !p || p.startsWith("."))
    ) {
      items.push({ path, error: "路径无效或文件未列入清单" });
      continue;
    }
    try {
      let file = base;
      for (const part of [task.id, ...path.split("/")]) {
        file = join(file, part);
        if ((await lstat(file)).isSymbolicLink()) throw Error();
      }
      if (relative(file, await realpath(file))) throw Error();
      const expected = await lstat(file);
      if (!expected.isFile()) throw Error();
      const handle = await open(file, "r");
      try {
        const stat = await handle.stat();
        if (
          !stat.isFile() ||
          stat.dev !== expected.dev ||
          stat.ino !== expected.ino ||
          relative(file, await realpath(file))
        )
          throw Error();
        if (stat.size > limit || stat.size > remaining) {
          items.push({ path, error: stat.size > limit ? "单份超过 1 MiB" : "合计超过 4 MiB" });
          continue;
        }
        const buffer = Buffer.alloc(stat.size + 1);
        let offset = 0;
        while (offset < buffer.length) {
          const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, null);
          if (!bytesRead) break;
          offset += bytesRead;
        }
        if (offset !== stat.size) throw Error();
        remaining -= offset;
        items.push({ path, content: buffer.toString("utf8", 0, offset) });
      } finally {
        await handle.close();
      }
    } catch {
      items.push({ path, error: "文件不可用或已变化，请刷新重试" });
    }
  }
  return items;
}
