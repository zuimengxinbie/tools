import type { TodoItem } from "@/api/affairs";

export function running(task: TodoItem) {
  const last = task.sessions?.at(-1);
  return !!last && last.end === undefined;
}
export function stopTimer(task: TodoItem, now = Date.now()) {
  const last = task.sessions?.at(-1);
  if (last && last.end === undefined) last.end = Math.max(last.start, now);
}

export function elapsed(task: TodoItem, now: number, from = 0, to = now) {
  return (task.sessions ?? []).reduce((sum, s) => {
    const ms = Math.min(s.end ?? now, now, to) - Math.max(s.start, from);
    return sum + (Number.isFinite(ms) && ms > 0 ? ms : 0);
  }, 0);
}
export function duration(ms: number) {
  const n = Math.floor(ms / 1000);
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}
function dayKey(d: Date) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function weekly(tasks: TodoItem[], now: Date, offset = 0) {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) + offset * 7);
  const day = (i: number) =>
    new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
  const start = dayKey(monday),
    end = dayKey(day(7));
  const done: string[] = [],
    tracked: string[] = [],
    next: string[] = [],
    doing: string[] = [];
  let total = 0;
  for (const task of tasks) {
    if (task.inbox) continue;
    const time = elapsed(task, now.getTime(), +monday, +day(7));
    const date = task.finishedAt?.slice(0, 10);
    if (task.status === "done" && date >= start && date < end) done.push(task.title);
    if (time) {
      total += time;
      tracked.push(task.title + " · " + duration(time));
    }
    if (task.status === "doing") doing.push(task.title + " · " + task.progress + "%");
    if (
      task.status !== "cancelled" &&
      task.status !== "done" &&
      task.dueDate >= end &&
      task.dueDate < dayKey(day(14))
    )
      next.push(task.dueDate + " " + task.title);
  }
  const section = (title: string, items: string[]) =>
    "## " + title + "\n" + (items.length ? items.map((item) => "- " + item).join("\n") : "暂无");
  return {
    total,
    count: done.length,
    text: [
      "# 周报（" + start + " 至 " + dayKey(day(6)) + "）",
      "完成 " + done.length + " 项，累计计时 " + duration(total),
      section("本周完成", done),
      section("时间投入", tracked),
      section("当前进行中", doing),
      section("下周到期的未完成任务", next),
    ].join("\n\n"),
  };
}
