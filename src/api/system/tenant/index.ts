import request from "@/utils/request";
import type { TenantInfo } from "./types";

const TENANT_BASE_URL = "/api/v1/tenants";

/**
 * 租户信息
 */

const TenantAPI = {
  /**
   * 获取当前用户可访问的租户列表
   */
  getTenantList() {
    return request<any, TenantInfo[]>({
      url: `${TENANT_BASE_URL}/options`,
      method: "get",
    });
  },
  /**
   * 获取当前租户信息
   */
  getCurrentTenant() {
    return request<any, TenantInfo>({
      url: `${TENANT_BASE_URL}/current`,
      method: "get",
    });
  },
  /**
   * 切换租户
   *
   * @param tenantId 目标租户ID
   */
  switchTenant(tenantId: number) {
    return request<any, TenantInfo>({
      url: `${TENANT_BASE_URL}/${tenantId}/switch`,
      method: "post",
    });
  },
};

export default TenantAPI;

// 重导出类型
export * from "./types";
