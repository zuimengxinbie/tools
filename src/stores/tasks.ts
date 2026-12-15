import { defineStore } from "pinia";
import { ref, computed, watch, nextTick } from "vue";
import { ElMessage } from "element-plus";
import AffairsAPI, { type TodoItem } from "@/api/affairs";
import { changeIdea } from "@/api/ai/inspirations";
import { running, stopTimer } from "@/utils/taskTime";

const nowStr = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const useTasks = defineStore("tasks", () => {
  const inboxOpen = ref(false);
  const inbox = ref<TodoItem[]>([]);
  const trash = ref<TodoItem[]>([]);
  const ready = ref(false);
  let previous: TodoItem[] = [];
  const todoList = ref<TodoItem[]>([]);
  const loading = ref(false);
  type AutoSaveStatus = "saved" | "pending" | "saving" | "error";
  type AutoSaveTagType = "success" | "warning" | "info" | "danger";

  const AUTO_SAVE_DELAY = 400;
  const autoSaveStatus = ref<AutoSaveStatus>("saved");
  const autoSaveMeta = computed<{ text: string; type: AutoSaveTagType }>(() => {
    switch (autoSaveStatus.value) {
      case "pending":
        return { text: "等待自动保存", type: "warning" };
      case "saving":
        return { text: "保存中…", type: "info" };
      case "error":
        return { text: "保存失败，点击重试", type: "danger" };
      default:
        return { text: "已自动保存", type: "success" };
    }
  });

  let hydrating = true;
  let changeVersion = 0;
  let savedVersion = 0;
  let saveTimer: ReturnType<typeof setTimeout> | undefined;
  let saveWorker: Promise<void> | null = null;

  const clearSaveTimer = () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = undefined;
    }
  };

  const runSaveQueue = async () => {
    while (savedVersion < changeVersion) {
      const version = changeVersion;
      const snapshot: TodoItem[] = JSON.parse(
        JSON.stringify([...todoList.value, ...inbox.value, ...trash.value])
      );
      autoSaveStatus.value = "saving";

      try {
        await AffairsAPI.saveTodos(snapshot, previous);
        previous = snapshot;
        savedVersion = version;
        autoSaveStatus.value = savedVersion < changeVersion ? "pending" : "saved";
      } catch {
        autoSaveStatus.value = "error";
        ElMessage.error("自动保存失败，请点击保存状态重试");
        break;
      }
    }
  };

  const flushAutoSave = () => {
    clearSaveTimer();
    if (!saveWorker && savedVersion < changeVersion) {
      saveWorker = runSaveQueue().finally(() => {
        saveWorker = null;
      });
    }
    return saveWorker ?? Promise.resolve();
  };

  const scheduleAutoSave = () => {
    clearSaveTimer();
    saveTimer = setTimeout(() => {
      saveTimer = undefined;
      void flushAutoSave();
    }, AUTO_SAVE_DELAY);
  };

  watch(
    [todoList, inbox, trash],
    () => {
      if (hydrating || !ready.value) return;
      for (const item of todoList.value) {
        if (item.status !== "doing" && running(item)) stopTimer(item);
      }
      changeVersion += 1;
      autoSaveStatus.value = "pending";
      scheduleAutoSave();
    },
    { deep: true, flush: "post" }
  );

  const loadList = async () => {
    if (loading.value) return;
    loading.value = true;
    hydrating = true;
    try {
      const list = await AffairsAPI.getTodos();
      if (!Array.isArray(list)) throw new Error("待办格式异常");
      previous = JSON.parse(JSON.stringify(list));
      inbox.value = list.filter((t) => t.inbox && !t.deletedAt);
      trash.value = list.filter((t) => t.deletedAt);
      todoList.value = list.filter((t) => !t.inbox && !t.deletedAt);
      ready.value = true;
      await nextTick();
      changeVersion = 0;
      savedVersion = 0;
      autoSaveStatus.value = "saved";
    } finally {
      hydrating = false;
      loading.value = false;
    }
  };

  function defaultTodo(): TodoItem {
    return {
      id: 0,
      title: "",
      category: "work",
      priority: "medium",
      status: "todo",
      planDate: "",
      dueDate: "",
      remindAt: "",
      tags: [],
      progress: 0,
      repeat: "none",
      starred: false,
      description: "",
      checklist: [],
      createdAt: "",
      updatedAt: "",
      finishedAt: "",
      budget: undefined,
    };
  }

  const nextId = () =>
    ([...todoList.value, ...inbox.value, ...trash.value].reduce((m, t) => Math.max(m, t.id), 0) ||
      0) + 1;

  let initial: Promise<void> | undefined;
  async function refresh() {
    if (ready.value && autoSaveStatus.value === "saved" && !loading.value) return loadList();
    return ensure();
  }
  function ensure() {
    if (ready.value) return Promise.resolve();
    return (initial ??= loadList().finally(() => {
      initial = undefined;
    }));
  }
  function capture(
    text: string,
    options: Partial<Pick<TodoItem, "category" | "planDate" | "starred" | "inbox">> = {}
  ) {
    if (!ready.value || loading.value || !text.trim() || text.length > 500) return;
    const target = options.inbox === false ? todoList : inbox;
    target.value.unshift({
      ...defaultTodo(),
      id: nextId(),
      inbox: true,
      ...options,
      title: text.trim(),
      createdAt: nowStr(),
      updatedAt: nowStr(),
    });
  }
  function convert(item: TodoItem, planDate = "") {
    const i = inbox.value.findIndex((t) => t.id === item.id);
    if (i < 0 || loading.value) return;
    inbox.value.splice(i, 1);
    todoList.value.unshift({ ...item, planDate, inbox: false, updatedAt: nowStr() });
  }
  function update(item: TodoItem, patch: Partial<TodoItem>) {
    if (!ready.value || loading.value) return;
    Object.assign(item, patch, { updatedAt: nowStr() });
  }
  function toggleDone(item: TodoItem) {
    if (item.inbox || item.deletedAt || item.status === "cancelled") return;
    const done = item.status !== "done";
    update(item, {
      status: done ? "done" : "todo",
      finishedAt: done ? nowStr() : "",
      progress: done ? 100 : 0,
    });
  }
  function recycle(item: TodoItem) {
    if (loading.value || !ready.value) return;
    const live = item.inbox ? inbox : todoList;
    const from = item.deletedAt ? trash : live;
    const to = item.deletedAt ? live : trash;
    const i = from.value.findIndex((t) => t.id === item.id);
    if (i < 0) return;
    stopTimer(item);
    from.value.splice(i, 1);
    to.value.unshift({ ...item, deletedAt: item.deletedAt ? "" : nowStr(), updatedAt: nowStr() });
  }
  const ideaVersion = ref(0);
  async function inspire(text: string, item?: TodoItem) {
    if (!text.trim() || !ready.value || loading.value) return false;
    loading.value = true;
    try {
      await nextTick();
      await flushAutoSave();
      if (autoSaveStatus.value !== "saved") return false;
      const source = item && previous.find((t) => t.id === item.id && t.inbox && !t.deletedAt);
      if (item && !source) return false;
      await changeIdea({
        action: "create",
        draft: { title: "", content: text.trim(), tags: [] },
        inboxItem: source,
      });
      if (source) {
        hydrating = true;
        previous = previous.filter((t) => t.id !== source.id);
        inbox.value = inbox.value.filter((t) => t.id !== source.id);
        await nextTick();
      }
      ideaVersion.value++;
      ElMessage.success("已存入个人灵感库");
      return true;
    } catch {
      return false;
    } finally {
      hydrating = false;
      loading.value = false;
    }
  }
  function toggleTimer(item: TodoItem) {
    if (loading.value || !ready.value || ["done", "cancelled"].includes(item.status)) return;
    if (running(item)) stopTimer(item);
    else {
      const other = todoList.value.find(running);
      if (other) return ElMessage.warning("请先暂停「" + other.title + "」");
      item.status = "doing";
      (item.sessions ??= []).push({ start: Date.now() });
    }
    item.updatedAt = nowStr();
  }
  return {
    inboxOpen,
    trash,
    recycle,
    toggleDone,
    update,
    inspire,
    ideaVersion,
    todoList,
    inbox,
    ready,
    loading,
    autoSaveMeta,
    autoSaveStatus,
    flushAutoSave,
    loadList,
    ensure,
    refresh,
    defaultTodo,
    nextId,
    capture,
    convert,
    toggleTimer,
  };
});
