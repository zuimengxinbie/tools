import type { RequirementDocument } from "./requirement";
export interface Task {
  id: string;
  path: string;
  files: string[];
  documents?: RequirementDocument[];
  updated: number;
}

export interface Repository {
  driver: string;
  branch: string;
  base: string;
  compared: boolean;
  changes: Record<string, string[]>;
}

export interface Snapshot {
  root: string;
  repo: string;
  tasks: Task[];
  git: Repository | null;
  repositories?: { path: string; git: Repository | null }[];
  taskError: string;
  watching: boolean;
}

export function loadWorkbench(refresh = false) {
  return requestWorkbench<Snapshot>(refresh ? "?refresh=1" : "");
}
export async function requestWorkbench<T>(path: string, paths?: string[]): Promise<T> {
  if (!import.meta.env.DEV) throw new Error("请在本机 pnpm dev 开发服务中打开研发工作台。");
  const response = await fetch("/__workbench" + path, {
    method: paths ? "POST" : "GET",
    body: paths ? JSON.stringify({ paths }) : undefined,
    headers: { "X-Workbench": "local" },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error("请使用 localhost 访问本机开发服务，或重启 pnpm dev 后重试。");
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "请求失败，请刷新重试");
  return result;
}
