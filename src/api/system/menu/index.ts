import request from "@/utils/request";
import type { RouteItem } from "./types";

const MENU_BASE_URL = "/api/v1/menus";

const MenuAPI = {
  /** 获取当前用户的路由列表 */
  getRoutes() {
    return request<any, RouteItem[]>({ url: `${MENU_BASE_URL}/routes`, method: "get" });
  },
};

export default MenuAPI;

// 重导出类型
export * from "./types";
