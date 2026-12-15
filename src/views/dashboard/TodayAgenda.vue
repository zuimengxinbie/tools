<template>
  <section v-loading="loading" aria-label="今日安排">
    <header>
      <strong>今日安排</strong>
      <el-button link type="primary" @click="router.push('/affairs/todolist')">
        待办清单 · {{ pending }} →
      </el-button>
      <WeeklyReport />
    </header>
    <el-alert v-if="errors.length" type="warning" :closable="false">
      {{ errors.join("，") }}
      <el-button link @click="load(true)">重试</el-button>
    </el-alert>
    <div class="metrics">
      <div>
        进行中
        <b>{{ active.length }}</b>
      </div>
      <div>
        已逾期事件
        <b>{{ overdueEvents.length }}</b>
      </div>
      <button @click="tasks.inboxOpen = true">
        待整理
        <b>{{ tasks.inbox.length }}</b>
      </button>
      <div>
        本周投入
        <b>{{ duration(summary.total) }}</b>
      </div>
    </div>
    <div class="columns">
      <div v-for="group in groups" :key="group.label">
        <strong>{{ group.label }} · {{ group.items.length }}</strong>
        <p v-if="!group.items.length">暂无安排</p>
        <button
          v-for="event in group.items.slice(0, 5)"
          :key="event.id"
          class="entry"
          :disabled="!event.route"
          @click="event.route && router.push(event.route)"
        >
          <time>{{ group.today ? event.time || "全天" : event.date.slice(5) }}</time>
          <span>{{ event.title }}</span>
          <small>{{ event.subtitle }}</small>
        </button>
      </div>
    </div>
  </section>
</template>
<script setup lang="ts">
import { belongs, dateKey } from "@/utils/todos";
import type { useDashboardAgenda } from "@/views/dashboard/composables/useDashboardAgenda";
import { useTasks } from "@/stores/tasks";
import { duration, weekly } from "@/utils/taskTime";
import WeeklyReport from "@/components/WeeklyReport.vue";
const router = useRouter();
const tasks = useTasks();
const props = defineProps<{
  calendar: ReturnType<typeof useDashboardAgenda>;
}>();
const { now, todayEvents, upcomingEvents, overdueEvents, errors, loading, load } = props.calendar;
const pending = computed(
  () => tasks.todoList.filter((t) => belongs(t, "today", dateKey(now.value), "")).length
);
const summary = computed(() => weekly(tasks.todoList, now.value));
const active = computed(() => tasks.todoList.filter((t) => t.status === "doing"));
const groups = computed(() => [
  {
    label: "今日待处理",
    today: true,
    items: todayEvents.value.filter((e) => e.status === "active"),
  },
  { label: "未来七天", today: false, items: upcomingEvents.value },
]);
</script>
<style scoped>
section {
  padding: clamp(16px, 2vw, 28px);
  margin: 22px 0;
  background: var(--dash-glass-strong);
  border: 1px solid var(--dash-line);
  border-radius: 22px;
  box-shadow: var(--dash-shadow);
}
header,
.entry {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}
header strong {
  font-size: 20px;
}
.metrics,
.columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.metrics {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 20px 0;
}
button {
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 0;
}
button:disabled {
  cursor: default;
}
.metrics > * {
  padding: 16px;
  color: var(--dash-muted);
  background: var(--el-fill-color-light);
  border-radius: 14px;
}
b {
  display: block;
  margin-top: 6px;
  font-size: clamp(16px, 2vw, 24px);
  font-variant-numeric: tabular-nums;
  color: var(--dash-ink);
}
.entry {
  width: 100%;
  padding: 14px 0;
  font-size: 14px;
  border-bottom: 1px solid var(--dash-line);
}
span {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
small,
p {
  color: var(--dash-muted);
}
time,
button:enabled:hover {
  color: var(--dash-blue);
}
@media (max-width: 760px) {
  .metrics {
    grid-template-columns: repeat(2, 1fr);
  }
  .columns {
    grid-template-columns: 1fr;
  }
}
</style>
