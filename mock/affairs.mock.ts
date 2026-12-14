import type { TimeSession, TodoItem } from "../src/api/affairs";
import fs from "node:fs";
import path from "node:path";
import { defineMock } from "./base";

/**
 * 事务管理 Mock
 *
 * 数据持久化到 mock/data/requirements.json
 * - GET  affairs/requirements → 读取 JSON
 * - PUT  affairs/requirements → 覆盖写入整份列表
 */

const DATA_DIR = path.resolve(process.cwd(), "mock/data");
const REQUIREMENTS_FILE = path.join(DATA_DIR, "requirements.json");
const TODOLIST_FILE = path.join(DATA_DIR, "todolist.json");
const GROUP_BUILDING_FILE = path.join(DATA_DIR, "group-building.json");

const readJson = (file: string) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return [];
  }
};

const writeJson = (file: string, data: unknown) => {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf-8");
};

function validSessions(list: TodoItem[]) {
  let active = 0;
  return list.every((item) => {
    if (
      !item ||
      typeof item.title !== "string" ||
      (item.inbox && (!item.title.trim() || item.title.length > 500))
    )
      return false;
    if (item.sessions === undefined) return true;
    return (
      Array.isArray(item.sessions) &&
      item.sessions.every((s: TimeSession, index, sessions) => {
        if (
          !s ||
          !Number.isSafeInteger(s.start) ||
          s.start < 0 ||
          s.start > Date.now() ||
          s.start < (sessions[index - 1]?.end ?? 0)
        )
          return false;
        if (s.end === undefined)
          return (
            !item.inbox &&
            item.status === "doing" &&
            index === sessions.length - 1 &&
            ++active === 1
          );
        return Number.isSafeInteger(s.end) && s.end >= s.start && s.end <= Date.now();
      })
    );
  });
}

export default defineMock([
  {
    url: "affairs/requirements",
    method: ["GET"],
    body: () => ({
      code: "00000",
      data: readJson(REQUIREMENTS_FILE),
      msg: "一切ok",
    }),
  },
  {
    url: "affairs/requirements",
    method: ["PUT"],
    body: ({ body }) => {
      const list = Array.isArray(body) ? body : [];
      writeJson(REQUIREMENTS_FILE, list);
      return {
        code: "00000",
        data: list.length,
        msg: `已保存 ${list.length} 条需求数据到 mock/data/requirements.json`,
      };
    },
  },
  {
    url: "affairs/todolist",
    method: ["GET"],
    body: () => ({
      code: "00000",
      data: JSON.parse(fs.readFileSync(TODOLIST_FILE, "utf8")),
      msg: "一切ok",
    }),
  },
  {
    url: "affairs/todolist",
    method: ["PUT"],
    body: ({ body }) => {
      const { list, previous } = body ?? {};
      const current = JSON.parse(fs.readFileSync(TODOLIST_FILE, "utf8"));
      if (
        !Array.isArray(list) ||
        !Array.isArray(current) ||
        JSON.stringify(previous) !== JSON.stringify(current)
      ) {
        return { code: "B0001", msg: "待办数据已变化，请重新加载后再试" };
      }
      if (!validSessions(list)) return { code: "B0001", msg: "收集内容或计时记录无效" };
      const tmp = TODOLIST_FILE + ".tmp";
      try {
        fs.writeFileSync(tmp, JSON.stringify(list, null, 2), "utf8");
        fs.renameSync(tmp, TODOLIST_FILE);
      } finally {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      }
      return {
        code: "00000",
        data: list.length,
        msg: `已保存 ${list.length} 条待办数据到 mock/data/todolist.json`,
      };
    },
  },
  {
    url: "affairs/group-building",
    method: ["GET"],
    body: () => ({
      code: "00000",
      data: readJson(GROUP_BUILDING_FILE),
      msg: "一切ok",
    }),
  },
  {
    url: "affairs/group-building",
    method: ["PUT"],
    body: ({ body }) => {
      const list = Array.isArray(body) ? body : [];
      writeJson(GROUP_BUILDING_FILE, list);
      return {
        code: "00000",
        data: list.length,
        msg: `已保存 ${list.length} 条团建报名数据到 mock/data/group-building.json`,
      };
    },
  },
]);
