import request from "@/utils/request";
import type { NoticeQueryParams, NoticeItem, NoticeDetail } from "./types";

const NOTICE_BASE_URL = "/api/v1/notices";

const NoticeAPI = {
  /** 查看通知 */
  getDetail(id: string) {
    return request<any, NoticeDetail>({ url: `${NOTICE_BASE_URL}/${id}/detail`, method: "get" });
  },
  /** 全部已读 */
  readAll() {
    return request({ url: `${NOTICE_BASE_URL}/read-all`, method: "put" });
  },
  /** 获取我的通知分页列表 */
  getMyNoticePage(queryParams?: NoticeQueryParams) {
    return request<any, PageResult<NoticeItem>>({
      url: `${NOTICE_BASE_URL}/my`,
      method: "get",
      params: queryParams,
    });
  },
};

export default NoticeAPI;

// 重导出类型
export * from "./types";
