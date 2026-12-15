<template>
  <button
    type="button"
    class="bell"
    title="个人提醒中心"
    :aria-label="'个人提醒中心，' + unread + ' 条未读'"
    @click="open = true"
  >
    <el-badge :value="unread" :hidden="!unread" :max="99">
      <span class="i-svg:bell" style="display: block" />
    </el-badge>
  </button>
  <el-drawer
    v-model="open"
    append-to-body
    size="min(480px,100vw)"
    title="个人提醒中心"
    @open="refresh()"
    @closed="settings = false"
  >
    <div class="tools">
      <strong>{{ unread }} 条未读</strong>
      <el-button link type="primary" :disabled="!unread" @click="readAll">全部已读</el-button>
      <el-button link :loading="work.loading || tasks.loading" @click="refresh(true)">
        刷新
      </el-button>
      <el-button link :icon="Setting" @click="settings = !settings">
        {{ settings ? "收起" : "设置" }}
      </el-button>
    </div>
    <section v-if="settings" class="preferences">
      <div v-for="(name, key) in groups" :key="key" class="line">
        <span>{{ name }}提醒</span>
        <el-switch v-model="prefs[key]" :aria-label="name + '提醒'" />
      </div>
      <div v-if="prefs.inbox" class="line">
        收集后多久提醒
        <el-select v-model="prefs.hours" style="width: 115px">
          <el-option v-for="h in [24, 48, 72]" :key="h" :value="h" :label="h + ' 小时'" />
        </el-select>
      </div>
      <small>已读仅清除角标，不会确认研发资料。忽略后，本次提醒将隐藏。</small>
      <el-button v-if="ignored" link type="primary" @click="restore">
        恢复已忽略的 {{ ignored }} 条提醒
      </el-button>
    </section>
    <el-alert
      v-if="storageError"
      title="本机存储不可用，设置与已读状态可能无法保留"
      type="warning"
      :closable="false"
    />
    <el-alert
      v-if="!tasks.ready && !tasks.loading"
      title="待办加载失败，请点击刷新重试"
      type="warning"
      :closable="false"
    />
    <el-alert v-if="tasks.autoSaveStatus === 'error'" type="error" :closable="false">
      待办尚未保存
      <el-button link @click="tasks.flushAutoSave()">重试保存</el-button>
    </el-alert>
    <el-alert
      v-if="prefs.work && (!dev || work.warning)"
      type="info"
      :closable="false"
      :title="dev ? work.warning : '研发提醒仅在本机开发服务中可用'"
    />
    <nav>
      <button
        v-for="(name, key) in tabs"
        v-show="key === 'all' || prefs[key]"
        :key="key"
        :class="{ active: filter === key }"
        @click="filter = key"
      >
        {{ name }} {{ count(key) }}
      </button>
    </nav>
    <div v-loading="tasks.loading && !tasks.ready">
      <article v-for="r in visible" :key="r.key" :class="{ fresh: !marks[r.key] }">
        <div class="line">
          <el-tag
            size="small"
            :type="
              r.label === '已逾期'
                ? 'danger'
                : r.label === '今天截止'
                  ? 'warning'
                  : r.group === 'inbox'
                    ? 'info'
                    : 'primary'
            "
          >
            {{ r.label }}
          </el-tag>
          <small v-if="!marks[r.key]">未读</small>
          <el-button v-if="!marks[r.key]" link @click="mark(r, 'read')">标为已读</el-button>
          <el-button link @click="mark(r, 'hide')">忽略</el-button>
        </div>
        <button class="subject" @click="visit(r)">{{ r.title }}</button>
        <p>{{ r.detail }}</p>
        <div class="actions">
          <el-button link type="primary" @click="visit(r)">
            {{ r.group === "work" ? "查看变化" : r.group === "inbox" ? "去整理" : "查看详情" }} →
          </el-button>
          <template v-if="r.inbox">
            <el-button link :disabled="tasks.loading" @click="tasks.convert(r.inbox, dateKey(now))">
              加入今天
            </el-button>
            <el-button link :disabled="tasks.loading" @click="tasks.inspire(r.title, r.inbox)">
              转灵感
            </el-button>
          </template>
          <template v-if="r.due">
            <el-dropdown
              trigger="click"
              :disabled="tasks.loading"
              @command="(n: number) => postpone(r, n)"
            >
              <el-button link :disabled="tasks.loading">延期截止日 ▾</el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item v-for="n in [1, 3, 7]" :key="n" :command="n">
                    截止改为 {{ later(r, n) }}
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <el-button
              plain
              type="success"
              size="small"
              :disabled="tasks.loading"
              @click="finish(r)"
            >
              完成
            </el-button>
          </template>
        </div>
      </article>
      <el-empty
        v-if="!visible.length"
        :image-size="84"
        :description="
          work.loading && prefs.work
            ? '正在检查资料变化…'
            : ignored
              ? '暂无可见提醒，可在设置中恢复忽略项'
              : '暂无需要处理的提醒'
        "
      />
    </div>
  </el-drawer>
</template>
<script setup lang="ts">
import { Setting } from "@element-plus/icons-vue";
import { useNow, useStorage, useIntervalFn } from "@vueuse/core";
import { useTasks } from "@/stores/tasks";
import { useWorkReminders } from "@/stores/workReminders";
import { useUserStore } from "@/stores";
import { dateKey } from "@/utils/todos";
import { groups, personalReminders, type Reminder } from "@/utils/reminders";

const dev = import.meta.env.DEV;
const tasks = useTasks(),
  work = useWorkReminders(),
  router = useRouter(),
  route = useRoute();
const user = useUserStore();
const open = ref(false),
  settings = ref(false),
  storageError = ref(false);
const tabs = { all: "全部", ...groups };
const filter = ref<keyof typeof tabs>("all");
const now = useNow({ interval: 30000 });
const key = computed(() => "personal-reminders:v1:" + user.userInfo.username);
const options = {
  onError: () => {
    storageError.value = true;
  },
};
const prefs = useStorage(
  computed(() => key.value + ":settings"),
  { todo: true, inbox: true, work: true, hours: 24 },
  undefined,
  options
);
type Mark = "read" | "hide";
const marks = useStorage<Record<string, Mark>>(key, {}, undefined, options);
const all = computed(() => [
  ...personalReminders(tasks.todoList, tasks.inbox, now.value, prefs.value.hours),
  ...work.rows,
]);
const active = computed(() =>
  all.value.filter((r) => prefs.value[r.group] && marks.value[r.key] !== "hide")
);
const visible = computed(() =>
  active.value.filter((r) => filter.value === "all" || filter.value === r.group)
);
const unread = computed(() => active.value.filter((r) => !marks.value[r.key]).length);
const ignored = computed(() => all.value.filter((r) => marks.value[r.key] === "hide").length);
function count(k: keyof typeof tabs) {
  return active.value.filter((r) => k === "all" || k === r.group).length;
}
// 仅清理已经成功加载的来源，避免一次网络错误清空已读状态。
watch(all, (rows) => {
  const keys = new Set(rows.map((r) => r.key));
  for (const id of Object.keys(marks.value)) {
    const personal = id.startsWith('["todo",') || id.startsWith('["inbox",');
    if (!keys.has(id) && (personal ? tasks.ready : work.ready)) delete marks.value[id];
  }
});
function mark(r: Reminder, m: Mark) {
  marks.value[r.key] = m;
}
function readAll() {
  for (const r of active.value) if (!marks.value[r.key]) mark(r, "read");
}
function restore() {
  for (const r of all.value) if (marks.value[r.key] === "hide") delete marks.value[r.key];
}
function visit(r: Reminder) {
  mark(r, "read");
  open.value = false;
  if (r.group === "work") router.push({ name: "DevWorkbench", query: { taskId: r.taskId } });
  else
    router.push({
      name: "PersonalTodos",
      query: r.due ? { task: String(r.due.id) } : { view: "inbox" },
    });
}
function later(r: Reminder, days: number) {
  const base = r.due?.dueDate || "";
  return dateKey(base > dateKey(now.value) ? new Date(base + "T00:00:00") : now.value, days);
}
function postpone(r: Reminder, days: number) {
  if (r.due && !tasks.loading) tasks.update(r.due, { dueDate: later(r, days) });
}
function finish(r: Reminder) {
  if (!r.due || tasks.loading) return;
  tasks.toggleDone(r.due);
}
function refresh(force = false) {
  if (force || !tasks.ready) tasks.refresh().catch(() => {});
  if (prefs.value.work) void work.refresh();
}
watch(
  () => prefs.value.work,
  (enabled) => {
    if (enabled) void work.refresh();
  },
  { immediate: true }
);
watchEffect(() => {
  if (filter.value !== "all" && !prefs.value[filter.value]) filter.value = "all";
});
useIntervalFn(() => {
  if (!document.hidden && prefs.value.work && route.name !== "DevWorkbench") void work.refresh();
}, 60000);
</script>
<style scoped>
.bell,
.subject,
nav button {
  padding: 0;
  font: inherit;
  color: inherit;
  cursor: pointer;
  background: transparent;
  border: 0;
}
.bell {
  display: grid;
  place-items: center;
  width: 32px;
  height: 40px;
  font-size: 19px;
}
.bell:hover,
.subject:hover {
  color: var(--el-color-primary);
}
.tools,
.line,
.actions,
nav {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}
.tools strong,
.actions > :first-child,
.line > :first-child {
  margin-right: auto;
}
.el-button + .el-button {
  margin-left: 0;
}
.preferences {
  display: grid;
  gap: 10px;
  padding: 14px;
  margin: 12px 0;
  background: var(--el-fill-color-light);
  border-radius: 12px;
}
small,
p {
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
nav {
  gap: 6px;
  margin: 18px 0;
}
nav button {
  padding: 7px 10px;
  font-size: 13px;
  border-radius: 9px;
}
nav button.active {
  font-weight: 600;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
article {
  padding: 16px;
  margin-bottom: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
}
article.fresh {
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary-light-8);
}
.fresh small {
  color: var(--el-color-primary);
}
.subject {
  display: block;
  width: 100%;
  margin-top: 9px;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.6;
  text-align: left;
  overflow-wrap: anywhere;
}
p {
  margin: 4px 0 12px;
  overflow-wrap: anywhere;
}
.el-alert {
  margin-top: 10px;
}
</style>
