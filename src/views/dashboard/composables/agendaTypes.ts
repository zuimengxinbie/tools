import type { RouteLocationRaw } from "vue-router";

export type CalendarSource = "time" | "todo" | "reminder" | "weekend" | "holiday" | "reservation";

export type CalendarSourceGroup = "affairs" | "travel" | "business";
export type CalendarEventStatus = "active" | "completed" | "cancelled";

export interface UnifiedCalendarEvent {
  id: string;
  entityId: string;
  source: CalendarSource;
  group: CalendarSourceGroup;
  title: string;
  subtitle: string;
  date: string;
  endDate?: string;
  time?: string;
  status: CalendarEventStatus;
  route?: RouteLocationRaw;
}
