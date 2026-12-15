import { defineStore } from "pinia";
import { ref } from "vue";
import { loadWorkbench, type Snapshot } from "@/api/ai/workbench";
import type { RequirementDocument } from "@/api/ai/requirement";
import { createSnapshots } from "@/utils/requirement/documentSnapshot";
import { workReminders, type Reminder } from "@/utils/reminders";

export const useWorkReminders = defineStore("workReminders", () => {
  const rows = ref<Reminder[]>([]);
  const warning = ref("");
  const loading = ref(false);
  const ready = ref(false);
  const snapshots = createSnapshots();
  let revision = 0;
  function publish(
    data: Snapshot,
    baselines: Record<string, RequirementDocument[]>,
    temporary: boolean
  ) {
    revision++;
    ready.value = true;
    rows.value = workReminders(data, baselines);
    warning.value = temporary ? "研发已读记录仅在本次会话有效" : "";
  }
  async function refresh() {
    if (!import.meta.env.DEV || loading.value) return;
    const token = revision;
    loading.value = true;
    try {
      const data = await loadWorkbench();
      if (data.taskError) throw Error(data.taskError);
      const state = await snapshots.load(data);
      if (token === revision) publish(data, state.baselines, state.temporary);
    } catch {
      if (token === revision) warning.value = "研发资料同步失败，保留上次结果";
    } finally {
      loading.value = false;
    }
  }
  return { rows, warning, loading, ready, publish, refresh };
});
