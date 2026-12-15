import type { RequirementDocument } from "@/api/ai/requirement";

const categories = [
  [/产品需求/, "产品"],
  [/评审/, "评审"],
  [/接口/, "接口"],
  [/变更/, "变更"],
  [/开发/, "开发"],
  [/问题/, "问题"],
  [/自测|测试/, "自测"],
] as const;
export function classifyDocument(file: RequirementDocument) {
  const type =
    file.path === "00-任务说明.md"
      ? "基础任务"
      : (categories.find(([pattern]) => pattern.test(file.name))?.[1] ?? "其他");
  return { ...file, type };
}

export function recommendDocuments(files: RequirementDocument[], manual = "") {
  const byTime = (a: RequirementDocument, b: RequirementDocument) =>
    (b.modifiedAt ?? -Infinity) - (a.modifiedAt ?? -Infinity) || a.path.localeCompare(b.path);
  const documents = files
    .map(classifyDocument)
    .sort((a, b) => Number(a.path.includes("/")) - Number(b.path.includes("/")) || byTime(a, b));
  const find = (path: string) => documents.find((d) => d.path === path);
  const base = find("00-任务说明.md");
  const change = find("04-需求变更.md");
  const latest = documents.filter((d) => d.modifiedAt != null).sort(byTime)[0];
  const chosen = find(manual);
  const current = chosen ?? base;
  const reason = chosen
    ? "手动指定"
    : current
      ? "推荐主文档"
      : files.length
        ? "请选择主文档确认"
        : "暂无文档";
  return {
    documents,
    base: base?.path,
    change: change?.path,
    latest: latest?.path,
    current: current?.path ?? "",
    reason,
    invalid: !!manual && !chosen,
  };
}
