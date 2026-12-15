import type { RequirementDocument } from "@/api/ai/requirement";
export function diffDocuments(before: RequirementDocument[], after: RequirementDocument[]) {
  const old = new Map(before.map((d) => [d.path, d]));
  const changes: { type: "新增" | "修改" | "删除"; file: RequirementDocument }[] = [];
  for (const file of after) {
    const prev = old.get(file.path);
    if (!prev) changes.push({ type: "新增", file });
    else if (
      (["size", "modifiedAt"] as const).some(
        (k) => prev[k] != null && file[k] != null && prev[k] !== file[k]
      )
    )
      changes.push({ type: "修改", file });
    old.delete(file.path);
  }
  for (const file of old.values()) changes.push({ type: "删除", file });
  return changes.sort(
    (a, b) => a.type.localeCompare(b.type) || a.file.path.localeCompare(b.file.path)
  );
}
