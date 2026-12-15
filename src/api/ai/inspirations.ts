import request from "@/utils/request";

export interface Draft {
  title: string;
  content: string;
  tags: string[];
}
export interface Inspiration extends Draft {
  id: string;
  favorite: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}
export type Change =
  | { action: "create"; draft: Draft; inboxItem?: import("@/api/affairs").TodoItem }
  | ({
      id: string;
      updatedAt: string;
    } & ({ action: "edit"; draft: Draft } | { action: "favorite" | "archive" | "delete" }));

const url = "/api/v1/ai/inspirations";
export const listIdeas = () => request<unknown, Inspiration[]>({ url, method: "get" });
export const changeIdea = (data: Change) =>
  request<unknown, Inspiration[]>({ url, method: "put", data });
