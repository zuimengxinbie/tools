export function repositoryKey(path: string) {
  const normalized = path.trim().replaceAll("\\", "/").replace(/\/+$/, "");
  return /^[a-z]:/i.test(normalized) ? normalized.toLowerCase() : normalized;
}

// 只在本机已经配置的候选仓库中匹配。文档里的其他路径不参与 Git 调用。
export function configuredRepositories(primary: string, extra: string) {
  const paths = [primary, "D:\\gitLab\\act2\\tc-trip-fe-activity", ...extra.split(";")];
  const unique = new Map<string, string>();
  for (const path of paths) {
    const key = repositoryKey(path);
    if (/^(?:[a-z]:\/|\/)/.test(key) && !unique.has(key)) unique.set(key, path.trim());
  }
  return [...unique.values()];
}

export function documentRepositories(text: string, paths: string[]) {
  const source = text.replaceAll("\\", "/");
  return paths.filter((path) => {
    const key = repositoryKey(path);
    const body = /^[a-z]:/.test(key) ? source.toLowerCase() : source;
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(escaped + "(?=$|[\\s/`'\")）。，,])").test(body);
  });
}

export function branchMatches(branch: string | undefined, id: string) {
  return !!branch?.match(/\d+/g)?.includes(id);
}

export function chooseRepository(
  paths: string[],
  manual: string,
  mentioned: string[],
  matched: string[]
) {
  if (manual && paths.includes(manual)) return { path: manual, reason: "手动指定" };
  if (mentioned.length === 1) return { path: mentioned[0], reason: "任务说明匹配" };
  if (mentioned.length > 1) return { path: "", reason: "任务说明涉及多个仓库，请手动选择" };
  if (matched.length === 1) return { path: matched[0], reason: "分支编号匹配" };
  if (matched.length > 1) return { path: "", reason: "多个仓库分支匹配，请手动选择" };
  return { path: paths[0] ?? "", reason: "默认仓库，请核对" };
}
