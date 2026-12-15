import { lstat, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { SkillCatalog } from "../src/api/ai/skills";

export async function scanSkills(
  root = String.raw`D:\MyConfiguration\TCLXUSER\.codex\skills`
): Promise<SkillCatalog> {
  const catalog: SkillCatalog = { root, items: [], skipped: [] };
  for (const dir of await readdir(root, { withFileTypes: true })) {
    if (!dir.isDirectory() || dir.name.startsWith(".")) continue;
    const path = join(root, dir.name, "SKILL.md");
    try {
      const info = await lstat(path);
      if (!info.isFile() || info.size > 512 * 1024) throw new Error();
      const raw = (await readFile(path, "utf8")).replace(/^\uFEFF/, "");
      if (!raw.trim()) throw new Error();
      const header = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(raw);
      const meta = header?.[1] ?? "";
      const name = /^name:[ \t]*["']?([\w.-]+)["']?[ \t]*$/m.exec(meta)?.[1] || dir.name;
      const body = raw.slice(header?.[0].length ?? 0);
      const description =
        /^description:[ \t]*(.*(?:\r?\n[ \t]+.+)*)/m
          .exec(meta)?.[1]
          ?.replace(/^[>|][-+]?|^["']|["']$/g, "")
          .replace(/\s+/g, " ")
          .trim() ||
        /^#\s+(.+)$/m.exec(body)?.[1] ||
        "";
      catalog.items.push({ name, path, description, raw, body, updated: info.mtimeMs });
    } catch {
      catalog.skipped.push(dir.name);
    }
  }
  catalog.items.sort((a, b) => b.updated - a.updated);
  return catalog;
}
