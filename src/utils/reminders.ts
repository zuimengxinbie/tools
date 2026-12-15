import type { TodoItem } from "@/api/affairs";
import type { Snapshot } from "@/api/ai/workbench";
import type { RequirementDocument } from "@/api/ai/requirement";
import { diffDocuments } from "@/utils/requirement/documentDiff";
import { snapshotKey } from "@/utils/requirement/documentSnapshot";
import { dateKey } from "@/utils/todos";

export const groups = { todo: "待办", inbox: "收集箱", work: "研发" };
export type Group = keyof typeof groups;
export interface Reminder {
  key: string;
  group: Group;
  title: string;
  label: string;
  detail: string;
  due?: TodoItem;
  inbox?: TodoItem;
  taskId?: string;
}
export function personalReminders(todos: TodoItem[], inbox: TodoItem[], now: Date, hours: number) {
  const today = dateKey(now),
    tomorrow = dateKey(now, 1);
  const rows: Reminder[] = [];
  for (const t of todos) {
    if (
      t.deletedAt ||
      t.inbox ||
      !t.dueDate ||
      t.dueDate > tomorrow ||
      ["done", "cancelled"].includes(t.status)
    )
      continue;
    const label = t.dueDate < today ? "已逾期" : t.dueDate === today ? "今天截止" : "明天截止";
    rows.push({
      group: "todo",
      key: JSON.stringify(["todo", t.id, t.createdAt, t.dueDate, label]),
      label,
      title: t.title,
      detail: t.dueDate + " 截止",
      due: t,
    });
  }
  rows.sort(
    (a, b) =>
      a.due!.dueDate.localeCompare(b.due!.dueDate) ||
      Number(b.due!.starred) - Number(a.due!.starred)
  );
  for (const t of inbox) {
    const age = now.getTime() - Date.parse((t.createdAt || "").replace(" ", "T"));
    if (t.deletedAt || !t.inbox || !Number.isFinite(age) || age < hours * 3600000) continue;
    rows.push({
      group: "inbox",
      inbox: t,
      key: JSON.stringify(["inbox", t.id, t.createdAt]),
      title: t.title,
      label: "待整理",
      detail: t.createdAt + " 收集",
    });
  }
  return rows;
}
export function workReminders(
  snapshot: Snapshot,
  baselines: Record<string, RequirementDocument[]>
) {
  const rows: Reminder[] = [];
  for (const t of snapshot.tasks) {
    const id = snapshotKey(snapshot.root, t.id);
    if (!t.documents || !baselines[id]) continue;
    const changes = diffDocuments(baselines[id], t.documents);
    if (!changes.length) continue;
    const version = changes.map(({ type, file }) => [type, file.path, file.modifiedAt, file.size]);
    rows.push({
      group: "work",
      key: JSON.stringify([id, version]),
      taskId: t.id,
      label: "资料变化",
      title: "#" + t.id + " · " + changes.length + " 份资料有变化",
      detail:
        changes
          .slice(0, 3)
          .map((c) => c.type + " " + c.file.path)
          .join(" · ") + (changes.length > 3 ? " …" : ""),
    });
  }
  return rows;
}
