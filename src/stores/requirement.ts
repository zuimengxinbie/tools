import { defineStore } from "pinia";
import { ref, shallowRef } from "vue";
import {
  documentsOf,
  loadTask,
  readTaskDocuments,
  type RequirementDocument,
} from "@/api/ai/requirement";
import { recommendDocuments } from "@/utils/requirement/documentClassifier";

export type Workspace = {
  id: string;
  repository?: string;
  root: string;
  documents: RequirementDocument[];
  recent: string[];
  local?: Map<string, File>;
};
export function browserFolder(files: File[]): Workspace {
  const local = new Map<string, File>();
  for (const file of files) {
    const path = (file.webkitRelativePath || file.name).replace(/^[^/]+\//, "");
    if (path.split("/").some((part) => part.startsWith(".") || part === "node_modules")) continue;
    local.set(path, file);
  }
  return {
    id: "",
    root: files[0]?.webkitRelativePath.split("/")[0] || "",
    recent: [],
    local,
    documents: Array.from(local, ([path, file]) => ({
      path,
      name: file.name,
      size: file.size,
      modifiedAt: file.lastModified,
    })),
  };
}
export async function verifyFiles(space: Workspace, paths: string[]) {
  const remote = space.local ? null : documentsOf(await loadTask(space.id, true));
  for (const path of paths) {
    const before = space.documents.find((d) => d.path === path);
    const file = space.local?.get(path);
    if (file) {
      try {
        await file.slice(0, 1).arrayBuffer();
      } catch {
        throw new Error(path + " 已失效，请重新选择目录");
      }
    } else {
      const now = remote?.find((d) => d.path === path);
      if (!before || !now || before.modifiedAt !== now.modifiedAt || before.size !== now.size)
        throw new Error(path + " 已变化或移除，请重新加载或取消勾选");
    }
  }
}
export async function readDocument(space: Workspace, path: string) {
  if (!/\.md$/i.test(path) || !space.documents.some((d) => d.path === path))
    throw new Error(path + " 不可读取");
  if (space.local) {
    const file = space.local.get(path);
    if (!file) throw new Error(path + " 不存在");
    if (file.size > 1048576) throw new Error(path + " 超过 1 MiB");
    try {
      return await file.text();
    } catch {
      throw new Error(path + " 已失效，请重新选择目录");
    }
  }
  const result = await readTaskDocuments(space.id, [path]);
  const item = result.items.find((i) => i.path === path);
  if (item?.content == null) throw new Error(path + " · " + (item?.error ?? "读取失败"));
  return item.content;
}

export const useRequirementStore = defineStore("requirement", () => {
  const handoff = ref<{ id: string; current: string; recent: string[]; repository?: string }>();
  const workspace = shallowRef<Workspace>();
  const loading = ref(false),
    error = ref("");
  const current = ref(""),
    selected = ref<string[]>([]);
  const sources = shallowRef(new Map<string, string>());
  let generation = 0;
  function clear() {
    generation++;
    workspace.value = undefined;
    loading.value = false;
    error.value = "";
    current.value = "";
    selected.value = [];
    sources.value = new Map();
  }
  async function open(input: string | File[], refresh = false) {
    clear();
    const token = generation;
    loading.value = true;
    try {
      let space: Workspace;
      if (typeof input === "string") {
        if (!/^\d+$/.test(input)) throw new Error("需求编号无效");
        const task = await loadTask(input, refresh);
        space = {
          id: input,
          root: task.path,
          repository: handoff.value?.id === input ? handoff.value.repository : undefined,
          documents: documentsOf(task),
          recent: handoff.value?.id === input ? handoff.value.recent : [],
        };
      } else space = browserFolder(input);
      if (token !== generation) return;
      workspace.value = space;
      const info = recommendDocuments(
        space.documents.filter((d) => /\.md$/i.test(d.path)),
        space.id && handoff.value?.id === space.id ? handoff.value.current : ""
      );
      current.value = info.current;
      selected.value = [
        ...new Set([info.current, info.base || "", info.change || ""].filter(Boolean)),
      ];
      const texts = new Map<string, string>();
      const errors: string[] = [];
      // 变更作为上下文，不能覆盖任务表单中的目标和指令。
      for (const path of new Set([info.current, info.base])) {
        if (!path) continue;
        try {
          texts.set(path, await readDocument(space, path));
        } catch (e) {
          errors.push((e as Error).message);
        }
        if (token !== generation) return;
      }
      sources.value = texts;
      error.value = errors.join("；");
    } catch (e) {
      if (token === generation) error.value = (e as Error).message;
    } finally {
      if (token === generation) loading.value = false;
    }
  }
  return { handoff, workspace, loading, error, current, selected, sources, clear, open };
});
