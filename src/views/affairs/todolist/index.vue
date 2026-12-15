<template>
  <main v-loading="tasks.loading" class="todos">
    <aside>
      <h2>待办清单</h2>
      <nav>
        <button
          v-for="(name, key) in views"
          :key="key"
          :class="{ current: view === key }"
          @click="go(key)"
        >
          <el-icon><component :is="icons[key]" /></el-icon>
          {{ name }}
          <small>{{ count(key) }}</small>
        </button>
      </nav>
    </aside>
    <section>
      <header>
        <div>
          <small>{{ today }} · {{ "星期" + "日一二三四五六"[now.getDay()] }}</small>
          <h1>
            {{ views[view] }}
            <small>{{ rows.length }}</small>
          </h1>
        </div>
        <el-button link :type="tasks.autoSaveMeta.type" @click="tasks.flushAutoSave()">
          {{ tasks.autoSaveMeta.text }}
        </el-button>
      </header>
      <el-result v-if="!tasks.ready && !tasks.loading" title="待办加载失败">
        <template #extra><el-button @click="init">重新加载</el-button></template>
      </el-result>
      <template v-if="tasks.ready">
        <div v-if="view === 'today'" class="progress">
          <el-progress
            :percentage="
              Math.round((100 * finished.length) / Math.max(1, finished.length + rows.length))
            "
            :show-text="false"
          />
          <small>已完成 {{ finished.length }} / {{ finished.length + rows.length }}</small>
        </div>
        <div class="bar">
          <el-input
            v-model="q"
            clearable
            placeholder="搜索标题、备注或步骤"
            :prefix-icon="Search"
          />
          <el-select v-model="category" clearable placeholder="全部分类" style="width: 130px">
            <el-option v-for="(label, key) in categories" :key="key" :value="key" :label="label" />
          </el-select>
        </div>
        <div v-if="view !== 'done' && view !== 'trash'" class="bar add">
          <el-input
            v-model="title"
            maxlength="500"
            :placeholder="view === 'inbox' ? '随手记一条…' : '添加任务，按 Enter 保存'"
            @keyup.enter="add"
          />
          <el-button type="primary" :disabled="!title.trim() || tasks.loading" @click="add">
            {{ view === "week" ? "＋ 加入明天" : "＋ 添加" }}
          </el-button>
        </div>
        <article v-for="t in rows" :key="t.id">
          <el-checkbox
            v-if="!t.inbox && !t.deletedAt"
            :model-value="t.status === 'done'"
            :aria-label="'切换完成 ' + t.title"
            @change="tasks.toggleDone(t)"
          />
          <button class="subject" :disabled="!!t.deletedAt" @click="open(t)">
            <strong :class="{ strike: t.status === 'done' }">{{ t.title }}</strong>
            <div class="meta">
              <span>{{ categories[t.category] }}</span>
              <span v-if="t.deletedAt">移除于 {{ t.deletedAt }}</span>
              <span v-else-if="t.status === 'done'">{{ t.finishedAt }} 完成</span>
              <template v-else>
                <span v-if="t.planDate">{{ t.planDate === today ? "今天" : t.planDate }}计划</span>
                <span v-if="t.dueDate" :class="{ late: t.dueDate < today }">
                  {{ t.dueDate < today ? "已逾期 · " : "" }}{{ t.dueDate }} 截止
                </span>
                <span v-if="t.checklist?.length">
                  步骤 {{ t.checklist.filter((s) => s.done).length }} / {{ t.checklist.length }}
                </span>
              </template>
            </div>
          </button>
          <el-button v-if="t.deletedAt" link type="primary" @click="restore(t)">恢复</el-button>
          <template v-else>
            <template v-if="t.inbox">
              <el-button link type="primary" @click="tasks.convert(t, today)">今天</el-button>
              <el-button link @click="tasks.convert(t)">转待办</el-button>
              <el-button link @click="tasks.inspire(t.title, t)">转灵感</el-button>
            </template>
            <template v-else-if="t.status !== 'done'">
              <el-dropdown trigger="click" @command="(date: string) => schedule(t, date)">
                <el-button text :icon="Calendar">安排</el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item v-for="s in shortcuts(now)" :key="s.text" :command="s.value">
                      {{ s.text }}
                    </el-dropdown-item>
                    <el-dropdown-item command="custom">自定义日期</el-dropdown-item>
                    <el-dropdown-item command="clear">取消安排</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
              <button
                class="star"
                :class="{ gold: t.starred }"
                :aria-label="t.starred ? '取消重要' : '标为重要'"
                @click="tasks.update(t, { starred: !t.starred })"
              >
                {{ t.starred ? "★" : "☆" }}
              </button>
            </template>
            <el-button text circle :icon="Delete" title="移至回收站" @click="remove(t)" />
          </template>
        </article>
        <el-empty
          v-if="!rows.length"
          :image-size="82"
          :description="q || category ? '没有匹配的记录' : empty[view]"
        />
        <details v-if="view === 'today' && finished.length">
          <summary>今天已完成 · {{ finished.length }}</summary>
          <article v-for="t in finished" :key="t.id">
            <el-checkbox :model-value="true" aria-label="重新打开" @change="tasks.toggleDone(t)" />
            <button class="subject strike" @click="open(t)">{{ t.title }}</button>
          </article>
        </details>
      </template>
    </section>
    <el-drawer
      v-model="show"
      title="事项详情"
      size="min(464px,100vw)"
      append-to-body
      :close-on-click-modal="false"
    >
      <el-form v-if="draft" label-position="top" :disabled="tasks.loading">
        <el-form-item label="标题">
          <el-input v-model="draft.title" type="textarea" autosize maxlength="500" />
        </el-form-item>
        <template v-if="!draft.inbox">
          <el-form-item label="分类">
            <el-select v-model="draft.category">
              <el-option
                v-for="(label, key) in categories"
                :key="key"
                :value="key"
                :label="label"
              />
            </el-select>
          </el-form-item>
          <el-checkbox v-model="draft.starred">标为重要</el-checkbox>
          <el-form-item label="计划日期">
            <el-date-picker
              v-model="draft.planDate"
              value-format="YYYY-MM-DD"
              :editable="false"
              placeholder="打算哪天做"
            />
          </el-form-item>
          <el-form-item label="截止日期">
            <el-date-picker
              v-model="draft.dueDate"
              value-format="YYYY-MM-DD"
              :editable="false"
              placeholder="最晚哪天完成"
            />
          </el-form-item>
          <el-alert
            v-if="draft.dueDate && draft.planDate && draft.planDate > draft.dueDate"
            title="计划晚于截止日期，请留意"
            type="warning"
            :closable="false"
          />
          <h4>子任务</h4>
          <div v-for="(s, i) in draft.checklist" :key="s.id" class="bar">
            <el-checkbox v-model="s.done" @change="s.finishedAt = s.done ? today : ''" />
            <el-input v-model="s.title" maxlength="500" />
            <el-button link :disabled="!!s.expenses?.length" @click="draft.checklist.splice(i, 1)">
              移除
            </el-button>
          </div>
          <el-input
            v-model="step"
            maxlength="500"
            placeholder="添加步骤"
            @keydown.enter.prevent="addStep"
          >
            <template #append><el-button @click="addStep">添加</el-button></template>
          </el-input>
          <el-form-item label="备注">
            <el-input v-model="draft.description" type="textarea" :rows="4" />
          </el-form-item>
        </template>
        <small>创建于 {{ draft.createdAt }}</small>
      </el-form>
      <template #footer>
        <el-button @click="show = false">取消</el-button>
        <el-button type="primary" :disabled="tasks.loading" @click="save">保存</el-button>
      </template>
    </el-drawer>
  </main>
</template>
<script setup lang="ts">
import { useNow } from "@vueuse/core";
import {
  Calendar,
  Delete,
  Search,
  Sunny,
  Star,
  Files,
  Clock,
  Finished,
  Box,
} from "@element-plus/icons-vue";
import { ElMessage } from "element-plus";
import type { TodoCategory, TodoItem } from "@/api/affairs";
import { useTasks } from "@/stores/tasks";
import { dateKey, shortcuts, categories, views, belongs, rank, type View } from "@/utils/todos";
defineOptions({ name: "PersonalTodos" });
const icons = {
  inbox: Box,
  today: Sunny,
  week: Calendar,
  star: Star,
  all: Files,
  later: Clock,
  done: Finished,
  trash: Delete,
};
const empty = {
  today: "今天暂无待办",
  week: "未来七天暂无安排",
  inbox: "收集箱已清空",
  all: "暂无待办",
  star: "暂无重要事项",
  later: "没有待安排的事项",
  done: "暂无完成记录",
  trash: "回收站为空",
};
const tasks = useTasks(),
  route = useRoute(),
  router = useRouter();
const now = useNow({ interval: 30000 }),
  today = computed(() => dateKey(now.value)),
  end = computed(() => dateKey(now.value, 7));
const view = ref<View>("today"),
  category = ref<TodoCategory | "">(""),
  q = ref(""),
  title = ref("");
const show = ref(false),
  draft = ref<TodoItem>(),
  step = ref("");
const items = computed(() => [...tasks.todoList, ...tasks.inbox, ...tasks.trash]);
const matches = computed(() =>
  items.value.filter(
    (t) =>
      (!category.value || category.value === t.category) &&
      [t.title, t.description, ...(t.checklist ?? []).map((s) => s.title)]
        .join(" ")
        .toLowerCase()
        .includes(q.value.trim().toLowerCase())
  )
);
const count = (v: View) => items.value.filter((t) => belongs(t, v, today.value, end.value)).length;
const finished = computed(() =>
  matches.value.filter(
    (t) => belongs(t, "done", today.value, end.value) && t.finishedAt?.startsWith(today.value)
  )
);
const rows = computed(() =>
  matches.value
    .filter((t) => belongs(t, view.value, today.value, end.value))
    .sort((a, b) => {
      if (view.value === "done") return (b.finishedAt || "").localeCompare(a.finishedAt || "");
      if (view.value === "trash") return b.deletedAt!.localeCompare(a.deletedAt!);
      if (view.value === "week") {
        const next = (t: TodoItem) =>
          [t.planDate || "", t.dueDate].filter((d) => d > today.value).sort()[0];
        return next(a).localeCompare(next(b));
      }
      return rank(a, today.value) - rank(b, today.value);
    })
);
function go(key: View) {
  q.value = "";
  category.value = "";
  view.value = key;
  router.replace({ path: "/affairs/todolist", query: { view: key } });
}
function add() {
  if (!title.value.trim() || tasks.loading || !tasks.ready) return;
  tasks.capture(title.value, {
    inbox: view.value === "inbox",
    category: category.value || "work",
    starred: view.value === "star",
    planDate:
      view.value === "today" ? today.value : view.value === "week" ? dateKey(now.value, 1) : "",
  });
  title.value = "";
  q.value = "";
}
function schedule(t: TodoItem, date: string) {
  if (date === "custom") return open(t);
  tasks.update(t, { planDate: date === "clear" ? "" : date });
  ElMessage.success(date === "clear" ? "已取消计划，截止日期不变" : "已安排至 " + date);
}
function remove(t: TodoItem) {
  tasks.recycle(t);
  ElMessage.info("已移至回收站，可恢复");
}
function restore(t: TodoItem) {
  tasks.recycle(t);
  ElMessage.success(
    t.inbox ? "已恢复至收集箱" : t.status === "done" ? "已恢复至已完成" : "已恢复至全部待办"
  );
}
function open(t: TodoItem) {
  draft.value = JSON.parse(JSON.stringify({ ...tasks.defaultTodo(), ...t }));
  step.value = "";
  show.value = true;
}
function addStep() {
  if (!draft.value || !step.value.trim()) return;
  const list = draft.value.checklist;
  list.push({
    id: Math.max(0, ...list.map((s) => s.id)) + 1,
    title: step.value.trim(),
    done: false,
    expenses: [],
  });
  step.value = "";
}
function save() {
  const d = draft.value;
  if (!d || tasks.loading) return;
  const item = items.value.find((t) => t.id === d.id && !t.deletedAt && !!t.inbox === !!d.inbox);
  if (!item) return ElMessage.warning("记录已经移动，请重新打开");
  addStep();
  if (!d.title.trim() || d.checklist.some((s) => !s.title.trim()))
    return ElMessage.warning("标题和步骤不能为空");
  tasks.update(item, {
    title: d.title.trim(),
    ...(!d.inbox
      ? {
          starred: d.starred,
          category: d.category,
          planDate: d.planDate || "",
          dueDate: d.dueDate || "",
          description: d.description,
          checklist: d.checklist,
        }
      : {}),
  });
  show.value = false;
}
function init() {
  tasks.ensure().catch(() => {});
}
onMounted(init);
watch(
  () => [route.fullPath, tasks.ready],
  () => {
    if (route.path !== "/affairs/todolist" || !tasks.ready) return;
    const key = String(route.query.view);
    if (key !== view.value) {
      q.value = "";
      category.value = "";
    }
    view.value = Object.hasOwn(views, key) ? (key as View) : "today";
    if (route.query.task) {
      const t = tasks.todoList.find((t) => String(t.id) === route.query.task);
      if (t) {
        go(t.status === "done" ? "done" : "all");
        open(t);
      }
    }
  },
  { immediate: true }
);
</script>
<style scoped>
.todos {
  display: grid;
  grid-template-columns: 210px minmax(0, 1fr);
  gap: 18px;
  max-width: 1160px;
  padding: 0 16px;
  margin: clamp(12px, 3vw, 36px) auto;
  color: var(--el-text-color-primary);
}
aside,
section {
  align-self: start;
  padding: 18px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
}
section {
  min-height: 560px;
  padding: clamp(16px, 3vw, 34px);
}
button:not(.el-button) {
  font: inherit;
  color: inherit;
  cursor: pointer;
  background: none;
  border: none;
}
h2 {
  margin: 6px 10px 20px;
  font-size: 17px;
}
nav button,
header,
.bar,
article,
.meta,
.progress {
  display: flex;
  gap: 10px;
  align-items: center;
}
nav button {
  width: 100%;
  padding: 12px;
  margin-bottom: 4px;
  white-space: nowrap;
  border-radius: 9px;
}
nav button small {
  margin-left: auto;
}
nav button.current,
nav button:hover {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
header {
  justify-content: space-between;
  margin-bottom: 18px;
}
h1 {
  margin: 6px 0 0;
  font-size: 26px;
}
small,
.meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.progress {
  margin-bottom: 22px;
}
.el-progress,
.subject,
.bar > .el-input {
  flex: 1;
  min-width: 0;
}
.bar {
  margin: 12px 0;
}
.add {
  margin-bottom: 18px;
}
article {
  flex-wrap: wrap;
  padding: 14px 4px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
article:hover {
  background: var(--el-fill-color-lighter);
}
.subject {
  min-width: 120px;
  padding: 0;
  text-align: left;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
strong {
  font-weight: 500;
  line-height: 1.6;
}
.meta {
  flex-wrap: wrap;
  margin-top: 4px;
}
.star {
  font-size: 22px;
  color: var(--el-text-color-placeholder);
}
.gold {
  color: var(--el-color-warning);
}
.late {
  color: var(--el-color-danger);
}
.strike {
  color: var(--el-text-color-secondary);
  text-decoration: line-through;
}
summary {
  margin-top: 22px;
  color: var(--el-text-color-secondary);
  cursor: pointer;
}
article .el-button {
  margin: 0;
}
@media (max-width: 800px) {
  .todos {
    display: block;
    padding: 0 8px;
  }
  aside {
    padding: 6px;
    margin-bottom: 10px;
  }
  h2 {
    display: none;
  }
  nav {
    display: flex;
    overflow: auto;
  }
  nav button {
    width: auto;
    margin: 0;
  }
}
</style>
