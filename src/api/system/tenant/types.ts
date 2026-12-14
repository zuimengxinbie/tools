/** 租户信息 */
export interface TenantInfo {
  /** 租户ID */
  id: number;
  /** 租户名称 */
  name: string;
  /** 租户域名 */
  domain?: string;
}
