import type { ContextMode, RequirementSections } from "@/views/ai/requirement-assistant/utils";

export function sourcePlan(
  selected: string[],
  current: string,
  base: string | undefined,
  mode: ContextMode
) {
  const paths = new Set(selected);
  const primary = [current, base ?? "", "04-需求变更.md"].filter((p) => p && paths.has(p));
  const ordered = [...new Set([...primary, ...[...paths].sort()])];
  return ordered.map((path) => ({
    path,
    embed: mode === "embedded" || (mode === "mixed" && primary.includes(path)),
  }));
}

export async function collectSources(
  plan: ReturnType<typeof sourcePlan>,
  limit: number,
  read: (path: string) => Promise<string>
) {
  if (!plan.length) throw new Error("请先勾选资料");
  const texts = new Map<string, string>();
  let total = 0;
  for (const { path, embed } of plan) {
    if (!embed) continue;
    const body = await read(path);
    total += body.length;
    if (!Number.isSafeInteger(limit) || total > limit)
      throw new Error(path + " 使内嵌正文超出 " + limit + " 字符，请减少选择或使用路径模式");
    texts.set(path, body);
  }
  return texts;
}

export function resolveSections(
  selected: string[],
  current: string,
  base: string | undefined,
  texts: Map<string, string>,
  edits: Partial<RequirementSections>,
  extract: (body: string) => RequirementSections
) {
  const result = extract("");
  const origins: Partial<Record<keyof RequirementSections, string>> = {};
  for (const path of [current, base]) {
    if (!path || !selected.includes(path)) continue;
    const fields = extract(texts.get(path) ?? "");
    for (const key of Object.keys(result) as (keyof RequirementSections)[]) {
      if (!result[key] && fields[key]) {
        result[key] = fields[key];
        origins[key] = path;
      }
    }
  }
  for (const key of Object.keys(edits) as (keyof RequirementSections)[]) origins[key] = "手动填写";
  return { values: { ...result, ...edits }, origins };
}
