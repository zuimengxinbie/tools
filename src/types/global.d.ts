/**
 * 全局类型声明
 *
 * @deprecated 请使用 @/types 下的具名导出
 */
declare global {
  type ApiResponse<T = any> = import("@/api/common").ApiResponse<T>;
  type BaseQueryParams = import("@/api/common").BaseQueryParams;
  type PageResult<T> = import("@/api/common").PageResult<T>;
  type OptionItem = import("@/api/common").OptionItem;
  type ExcelResult = import("@/api/common").ExcelResult;
  type TagView = import("@/types/ui").TagView;
  type AppSettings = import("@/types/ui").AppSettings;
}

export {};
