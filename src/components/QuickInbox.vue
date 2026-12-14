<template>
  <el-button text title="快捷记录 Alt + N" @click="tasks.inboxOpen = true">
    ＋ 收集箱{{ tasks.inbox.length ? " · " + tasks.inbox.length : "" }}
  </el-button>
  <el-drawer
    v-model="tasks.inboxOpen"
    title="快捷收集箱"
    size="min(440px, 100vw)"
    append-to-body
    @open="tasks.ensure()"
    @opened="input?.focus()"
  >
    <el-input
      ref="input"
      v-model="draft"
      type="textarea"
      :rows="4"
      placeholder="记下想法、链接或待办…"
      maxlength="500"
      show-word-limit
      @keydown.ctrl.enter.prevent="add"
    />
    <div class="actions">
      <small>Ctrl + Enter</small>
      <el-button
        type="primary"
        :disabled="!draft.trim() || !tasks.ready || tasks.loading"
        @click="add"
      >
        记下来
      </el-button>
    </div>
    <el-alert v-if="tasks.autoSaveStatus === 'error'" type="error" :closable="false">
      修改尚未保存
      <el-button link @click="tasks.flushAutoSave()">重试</el-button>
    </el-alert>
    <el-button v-if="!tasks.ready && !tasks.loading" @click="tasks.ensure()">重新加载</el-button>
    <div v-loading="tasks.loading">
      <div class="actions">
        <strong>待整理 · {{ tasks.inbox.length }}</strong>
        <el-button
          link
          type="primary"
          @click="
            tasks.inboxOpen = false;
            router.push('/affairs/todolist');
          "
        >
          查看待办 →
        </el-button>
      </div>
      <el-empty v-if="tasks.ready && !tasks.inbox.length" description="收集箱已清空" />
      <article v-for="item in tasks.inbox" :key="item.id">
        {{ item.title }}
        <div class="actions">
          <small>{{ item.createdAt }}</small>
          <el-button link type="primary" :disabled="tasks.loading" @click="tasks.convert(item)">
            转为待办
          </el-button>
        </div>
      </article>
    </div>
  </el-drawer>
</template>
<script setup lang="ts">
import { useTasks } from "@/stores/tasks";
import { useEventListener } from "@vueuse/core";
const tasks = useTasks();
const router = useRouter();
const input = ref<{ focus: () => void }>();
const draft = ref("");
function add() {
  if (!tasks.ready || tasks.loading || !draft.value.trim()) return;
  tasks.capture(draft.value);
  draft.value = "";
}
useEventListener(window, "keydown", (e) => {
  if (e.altKey && e.code === "KeyN" && !e.repeat) {
    e.preventDefault();
    tasks.inboxOpen = true;
  }
});
useEventListener(window, "beforeunload", (e) => {
  if (tasks.autoSaveStatus !== "saved") {
    e.preventDefault();
    e.returnValue = true;
  }
});
</script>
<style scoped>
.actions {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin: 14px 0;
}
small {
  color: var(--el-text-color-secondary);
}
article {
  padding-top: 16px;
  line-height: 1.6;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  border-top: 1px solid var(--el-border-color-lighter);
}
</style>
