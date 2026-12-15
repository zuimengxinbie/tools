import { requestWorkbench, type Task } from "./workbench";
export interface RequirementDocument {
  path: string;
  name: string;
  size?: number;
  modifiedAt?: number;
}
export function documentsOf(task: Task): RequirementDocument[] {
  return (
    task.documents ??
    task.files.map((file) => {
      const path = file.replaceAll("\\", "/");
      return { path, name: path.split("/").pop()! };
    })
  );
}
function endpoint(id: string) {
  if (!/^\d+$/.test(id)) throw new Error("需求编号无效");
  return "/tasks/" + id;
}
export async function loadTask(id: string, refresh = false) {
  const task = await requestWorkbench<Task>(endpoint(id) + (refresh ? "?refresh=1" : ""));
  if (task.id !== id || !Array.isArray(task.files))
    throw new Error("需求详情不可用，请重启本机开发服务");
  return task;
}
export function readTaskDocuments(id: string, paths: string[]) {
  return requestWorkbench<{ items: { path: string; content?: string; error?: string }[] }>(
    endpoint(id) + "/documents/read",
    paths
  );
}
