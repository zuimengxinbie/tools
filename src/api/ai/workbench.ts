export interface Task {
  id: string;
  path: string;
  files: string[];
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
  taskError: string;
  watching: boolean;
}

export async function loadWorkbench(refresh = false): Promise<Snapshot> {
  if (!import.meta.env.DEV) throw new Error("请在本机 pnpm dev 开发服务中打开研发工作台。");
  const response = await fetch("/__workbench" + (refresh ? "?refresh=1" : ""), {
    headers: { "X-Workbench": "local" },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json"))
    throw new Error("请使用 localhost 访问本机开发服务，或重启 pnpm dev 后重试。");
  return response.json();
}
