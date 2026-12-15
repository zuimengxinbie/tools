import type { TodoItem, TodoCategory } from "@/api/affairs";
export const categories: Record<TodoCategory, string> = {
  work: "工作",
  life: "生活",
  study: "学习",
  side: "副业",
  health: "健康",
  family: "家庭",
  finance: "财务",
  shopping: "购物",
  hobby: "兴趣",
  other: "其他",
};
export const views = {
  inbox: "收集箱",
  today: "今天",
  week: "未来七天",
  star: "重要事项",
  all: "全部待办",
  later: "暂未安排",
  done: "已完成",
  trash: "回收站",
};
export type View = keyof typeof views;
export function dateKey(now: Date, offset = 0) {
  const d = new Date(now);
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function shortcuts(now: Date) {
  const day = now.getDay();
  return [
    ["今天", 0],
    ["明天", 1],
    ["本周六", 6 - (day || 7)],
    ["下周一", 8 - (day || 7)],
  ]
    .filter(([, n]) => Number(n) >= 0)
    .map(([text, n]) => ({ text: String(text), value: dateKey(now, Number(n)) }));
}
export function belongs(t: TodoItem, v: View, today: string, end: string) {
  if (t.deletedAt) return v === "trash";
  if (t.inbox) return v === "inbox";
  if (t.status === "done") return v === "done";
  if (t.status === "cancelled") return false;
  switch (v) {
    case "today":
      return !!((t.planDate && t.planDate <= today) || (t.dueDate && t.dueDate <= today));
    case "week":
      return [t.planDate, t.dueDate].some((d) => d && d > today && d <= end);
    case "star":
      return t.starred;
    case "all":
      return true;
    case "later":
      return !t.planDate && !t.dueDate;
    default:
      return false;
  }
}
export function rank(t: TodoItem, today: string) {
  return t.dueDate && t.dueDate < today ? 0 : t.starred ? 1 : 2;
}
