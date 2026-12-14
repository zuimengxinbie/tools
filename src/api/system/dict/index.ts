import request from "@/utils/request";
import type { DictItemOption } from "./types";

const DICT_BASE_URL = "/api/v1/dicts";

type DictTagTypeCode = "N" | "P" | "S" | "W" | "I" | "D";

const decodeDictTagType = (code?: unknown): DictItemOption["tagType"] => {
  const val = String(code ?? "")
    .trim()
    .toUpperCase();
  switch (val as DictTagTypeCode) {
    case "P":
      return "primary";
    case "S":
      return "success";
    case "W":
      return "warning";
    case "I":
      return "info";
    case "D":
      return "danger";
    case "N":
    default:
      return "";
  }
};

const DictAPI = {
  /** 获取字典项列表 */
  getDictItems(dictCode: string) {
    return request<any, DictItemOption[]>({
      url: `${DICT_BASE_URL}/${dictCode}/items/options`,
      method: "get",
    }).then((items) =>
      (items ?? []).map((item) => ({
        ...item,
        tagType: decodeDictTagType((item as any).tagType),
      }))
    );
  },
};

export default DictAPI;

// 重导出类型
export * from "./types";
