import { computed, type ComputedRef } from "vue";
import { useDashboardAgenda } from "@/views/dashboard/composables/useDashboardAgenda";
import { useTasks } from "@/stores/tasks";
import { useBusinessStore } from "@/stores/business";

export type DashboardLoadState = "loading" | "ready" | "error";

interface UpcomingTrip {
  id: number;
  type: "weekend" | "holiday";
  title: string;
  destination: string;
  date: string;
  daysUntil: number;
  route: "/travel/weekend" | "/travel/holiday";
}

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateDistance(date: string, now: Date): number {
  if (!date) return Number.POSITIVE_INFINITY;
  const target = new Date(`${date}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

export function useDashboardOverview() {
  const businessStore = useBusinessStore();
  const calendar = useDashboardAgenda();
  const {
    now,
    weekendTrips,
    holidayPlans: holidayTrips,
    failures,
    loading,
    lastUpdatedAt,
  } = calendar;
  const businessError = computed(() => failures.value.business ?? "");
  const affairsError = computed(() => failures.value.tasks ?? "");
  const travelError = computed(() =>
    failures.value.weekend && failures.value.holiday ? "行程加载失败" : ""
  );
  const state = (error: ComputedRef<string>) =>
    computed<DashboardLoadState>(() =>
      loading.value || !lastUpdatedAt.value ? "loading" : error.value ? "error" : "ready"
    );
  const reload = () => calendar.load(true);
  const tasks = useTasks();
  const todos = computed(() => tasks.todoList);

  const businessSummary = computed(() => {
    const validOrders = businessStore.orders.filter((order) => order.status !== "voided");
    const revenue = validOrders.reduce((sum, order) => sum + order.totalAmount, 0);
    const activeOrders = businessStore.orders.filter(
      (order) => order.status === "pending" || order.status === "making"
    ).length;
    return { revenue, activeOrders };
  });

  const nextTrip = computed<UpcomingTrip | null>(() => {
    const today = toLocalDateKey(now.value);
    const candidates: UpcomingTrip[] = [
      ...weekendTrips.value
        .filter((trip) => trip.status !== "completed" && trip.date >= today)
        .map((trip) => ({
          id: trip.id,
          type: "weekend" as const,
          title: trip.title || "周末出游",
          destination: trip.destination || "目的地待定",
          date: trip.date,
          daysUntil: dateDistance(trip.date, now.value),
          route: "/travel/weekend" as const,
        })),
      ...holidayTrips.value
        .filter((trip) => (trip.status ?? "planning") !== "completed" && trip.startDate >= today)
        .map((trip) => ({
          id: trip.id,
          type: "holiday" as const,
          title: trip.festival || "假日出游",
          destination: trip.destination || "目的地待定",
          date: trip.startDate,
          daysUntil: dateDistance(trip.startDate, now.value),
          route: "/travel/holiday" as const,
        })),
    ];
    return candidates.sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
  });

  const affairsSummary = computed(() => {
    const activeTodos = todos.value.filter(
      (todo) => todo.status !== "done" && todo.status !== "cancelled"
    );
    const orderedTodos = [...activeTodos].sort((a, b) => {
      if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
      if (a.dueDate) return -1;
      if (b.dueDate) return 1;
      if (a.starred !== b.starred) return a.starred ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
    const overdueCount = activeTodos.filter(
      (todo) => todo.dueDate && dateDistance(todo.dueDate, now.value) < 0
    ).length;
    const nextTodo = orderedTodos[0] ?? null;
    return {
      nextTodo,
      openCount: activeTodos.length,
      overdueCount,
      dueDays: nextTodo?.dueDate ? dateDistance(nextTodo.dueDate, now.value) : null,
    };
  });
  return {
    calendar,
    now,
    businessSummary,
    nextTrip,
    affairsSummary,
    businessError,
    travelError,
    affairsError,
    businessState: state(businessError),
    travelState: state(travelError),
    affairsState: state(affairsError),
    loadBusiness: reload,
    loadTravel: reload,
    loadAffairs: reload,
  };
}
