import { defineStore } from "pinia";
import { ref, computed, watch, nextTick } from "vue";
import { ElMessage } from "element-plus";
import AffairsAPI, { type TodoItem } from "@/api/affairs";
import { running, stopTimer } from "@/utils/taskTime";

const nowStr = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const useTasks = defineStore("tasks", () => {
  const inboxOpen = ref(false);
  const inbox = ref<TodoItem[]>([]);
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
      const snapshot: TodoItem[] = JSON.parse(JSON.stringify([...todoList.value, ...inbox.value]));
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
    [todoList, inbox],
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
      inbox.value = list.filter((t) => t.inbox);
      todoList.value = list.filter((t) => !t.inbox);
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
    ([...todoList.value, ...inbox.value].reduce((m, t) => Math.max(m, t.id), 0) || 0) + 1;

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
  function capture(text: string) {
    if (!ready.value || loading.value || !text.trim() || text.length > 500) return;
    inbox.value.unshift({
      ...defaultTodo(),
      id: nextId(),
      inbox: true,
      title: text.trim(),
      createdAt: nowStr(),
      updatedAt: nowStr(),
    });
  }
  function convert(item: TodoItem) {
    const i = inbox.value.findIndex((t) => t.id === item.id);
    if (i < 0 || loading.value) return;
    inbox.value.splice(i, 1);
    todoList.value.unshift({ ...item, inbox: false, updatedAt: nowStr() });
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
