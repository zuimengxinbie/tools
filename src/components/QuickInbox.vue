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
      :disabled="tasks.loading"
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
    <div class="actions">
      <el-button
        v-for="(label, key) in actions"
        :key="key"
        link
        type="primary"
        :disabled="!draft.trim() || !tasks.ready || tasks.loading"
        @click="submit(key)"
      >
        {{ label }}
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
      </div>
      <div v-if="removed" class="actions">
        <small>已移至回收站</small>
        <el-button link type="primary" :disabled="tasks.loading" @click="undo">撤销移除</el-button>
      </div>
      <el-empty v-if="tasks.ready && !tasks.inbox.length" description="收集箱已清空" />
      <article v-for="item in tasks.inbox" :key="item.id">
        <el-checkbox
          :model-value="selected.includes(item.id)"
          :disabled="tasks.loading"
          aria-label="选中记录"
          @change="
            selected = selected.includes(item.id)
              ? selected.filter((id) => id !== item.id)
              : [...selected, item.id]
          "
        />
        <el-input v-if="editing === item.id" v-model="content" type="textarea" maxlength="500" />
        <span v-else>{{ item.title }}</span>
        <div class="actions">
          <el-button v-if="editing === item.id" link @click="editing = 0">取消</el-button>
          <el-button
            link
            :disabled="tasks.loading || (!!editing && editing !== item.id)"
            @click="edit(item)"
          >
            {{ editing === item.id ? "保存" : "编辑" }}
          </el-button>
          <el-button link :disabled="tasks.loading" @click="remove(item)">移除</el-button>
          <el-button
            link
            type="primary"
            :disabled="tasks.loading || editing !== 0"
            @click="tasks.convert(item, dateKey(new Date()))"
          >
            今天
          </el-button>
          <el-button
            link
            type="primary"
            :disabled="tasks.loading || editing !== 0"
            @click="tasks.inspire(item.title, item)"
          >
            转灵感
          </el-button>
          <el-button
            link
            type="primary"
            :disabled="tasks.loading || editing !== 0"
            @click="tasks.convert(item)"
          >
            转为待办
          </el-button>
        </div>
      </article>
      <div v-if="chosen.length" class="actions">
        已选 {{ chosen.length }}
        <el-button :disabled="tasks.loading || !!editing" @click="batch(true)">加入今天</el-button>
        <el-button :disabled="tasks.loading || !!editing" @click="batch(false)">转待办</el-button>
      </div>
      <div class="actions">
        <el-button link type="primary" @click="openList('all')">查看全部待办 →</el-button>
        <el-button link @click="openList('trash')">回收站 · 恢复移除项</el-button>
      </div>
    </div>
  </el-drawer>
</template>
<script setup lang="ts">
import { ElMessage } from "element-plus";
import { useTasks } from "@/stores/tasks";
import { useEventListener } from "@vueuse/core";
import { dateKey } from "@/utils/todos";
import type { TodoItem } from "@/api/affairs";
const tasks = useTasks();
const router = useRouter();
const actions = { today: "加入今天", todo: "转为待办", idea: "存为灵感" };
const removedId = ref<number>();
const removed = computed(() => tasks.trash.find((t) => t.id === removedId.value));
function remove(item: TodoItem) {
  tasks.recycle(item);
  removedId.value = item.id;
}
function undo() {
  if (removed.value) tasks.recycle(removed.value);
  removedId.value = undefined;
}
const selected = ref<number[]>([]);
const chosen = computed(() => tasks.inbox.filter((t) => selected.value.includes(t.id)));
const editing = ref(0),
  content = ref("");
function edit(t: TodoItem) {
  if (editing.value === t.id) {
    if (!content.value.trim()) return ElMessage.warning("请输入内容");
    tasks.update(t, { title: content.value.trim() });
    editing.value = 0;
  } else {
    editing.value = t.id;
    content.value = t.title;
  }
}
watch(
  () => tasks.inbox.map((t) => t.id),
  (ids) => {
    selected.value = selected.value.filter((id) => ids.includes(id));
    if (!ids.includes(editing.value)) editing.value = 0;
  }
);
function batch(today: boolean) {
  chosen.value.forEach((t) => tasks.convert(t, today ? dateKey(new Date()) : ""));
  selected.value = [];
}
function openList(view: string) {
  tasks.inboxOpen = false;
  router.push({ path: "/affairs/todolist", query: { view } });
}
async function submit(key: keyof typeof actions) {
  if (key === "idea") {
    if (await tasks.inspire(draft.value)) draft.value = "";
    return;
  }
  tasks.capture(draft.value, {
    inbox: false,
    planDate: key === "today" ? dateKey(new Date()) : "",
  });
  draft.value = "";
  ElMessage.success(key === "today" ? "已加入今天" : "已加入待办");
}
onMounted(() => tasks.ensure().catch(() => {}));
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
  flex-wrap: wrap;
  gap: 6px;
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
