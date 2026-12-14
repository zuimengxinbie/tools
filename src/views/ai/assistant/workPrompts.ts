export const fields = {
  issue: ["需求编号", "如 712392，可留空"],
  path: ["需求或问题文档", "D:\\work\\task\\712392\\本期需求.md"],
  target: ["相关文件或目录", "如 src/pages/recommendSpark/views/history.vue"],
  base: ["基线分支", "origin/master"],
  template: ["参考模板（只读）", "可填写本地 Markdown 路径"],
  period: ["统计周期", "本周"],
  mock: ["复现场景", "如库存不足、活动未开始、已领取"],
  extra: ["补充要求", "如保留 CRLF，仅分析指定文件，不引入新依赖"],
  material: ["原始资料", "粘贴工作记录、需求描述、接口样例、报错或 Git Diff，先移除敏感信息"],
} as const;

export type Field = keyof typeof fields;
export type Draft = Partial<Record<Field, string>>;
export interface Scenario {
  name: string;
  task: string;
  inputs: Field[];
  defaults?: Draft;
  rules: string[];
  required?: Field[];
}

const desktop = "D:\\work\\task\\desktop\\";
const diffRule = "核对基线与当前分支的实际差异，区分已提交、暂存和工作区改动，排除无关修改。";
export const scenarios: Scenario[] = [
  {
    name: "生成周报",
    task: "根据工作资料整理一份可以直接提交的中文周报。",
    inputs: ["period", "template"],
    defaults: { period: "本周", template: desktop + "周报.md" },
    required: ["material"],
    rules: [
      "优先沿用参考模板。按需求编号合并重复记录，突出本周成果、关键问题和后续计划。",
      "严格区分开发、联调、提测、CR 通过和上线，不把讨论或待办写成已完成。保留关键日期和版本号。",
      "省略聊天过程和无关人员信息。直接输出最终周报，不展开分析过程。",
    ],
  },
  {
    name: "生成提测文档",
    task: "根据当前 Git 分支的实际改动生成简洁的提测文档。",
    inputs: ["issue", "base", "template", "path", "target"],
    defaults: { base: "origin/master", template: desktop + "提测文档.md" },
    required: ["base", "material"],
    rules: [
      diffRule,
      "依次输出【概要设计】【改动点】【影响范围】【测试注意事项】，总字数不超过 1000 字。",
      "测试注意事项覆盖正常、边界、异常、兼容性和旧逻辑回归，给出关键操作及预期结果。直接输出最终文档。",
    ],
  },
  {
    name: "需求分析",
    task: "结合需求文档和现有前端实现，梳理最小可行的开发方案。",
    inputs: ["issue", "path", "target"],
    required: ["path", "material"],
    rules: [
      "按入口、触发条件、页面状态、弹窗优先级和异常兜底梳理业务流程，复杂分支用 Mermaid 表达。",
      "列出改动文件、可复用组件、接口字段、兼容逻辑和验收场景。说明哪些文件可以保持不动。",
      "单独列出需产品或后端确认的事项。未确认的字段、枚举和错误码一律标为 Mock 假设。",
    ],
  },
  {
    name: "排查问题",
    task: "沿实际执行路径排查前端问题，先定位根因。",
    inputs: ["issue", "target", "path"],
    required: ["path", "material", "target"],
    rules: [
      "还原复现条件、预期与实际结果。重点核对接口返回、异步时序、缓存、重复触发和端差异。",
      "区分已有证据和推测，按可能性排序。给出文件、函数、关键判断和最短验证步骤。",
      "提出最小修复方案、影响范围和回归清单，缺少证据时说明需要补充的日志。",
    ],
  },
  {
    name: "Mock 联调",
    task: "根据活动现有代码整理可复现的 Mock 联调说明。",
    inputs: ["issue", "path", "target", "mock"],
    required: ["path", "target", "material"],
    rules: [
      "检查路由、链接参数、Mock 开关和接口处理逻辑。列出场景、入口链接、关键返回字段、预期弹窗与操作结果。",
      "包含正常流程、边界、异常和旧版本兼容。仅给出代码已支持的链接，未知域名用占位符。",
      "未接入场景单独列出，标注模拟字段和待确定的后端协议，不向真实业务接口写入数据。",
    ],
  },
  {
    name: "代码审查",
    task: "审查当前分支的前端改动，重点识别会引起线上回归的问题。",
    inputs: ["issue", "base", "target", "path"],
    defaults: { base: "origin/master" },
    required: ["base", "material"],
    rules: [
      diffRule,
      "检查状态切换、接口兼容、重复请求、异常兜底、生命周期清理和意外格式变更。",
      "按严重程度列出文件与行号、触发条件、实际影响、修复建议及验证方法。未发现明确问题时说明剩余测试风险。",
    ],
  },
];

export function buildPrompt(scene: Scenario, draft: Draft) {
  const details = [...scene.inputs, "extra" as const].flatMap((key) => {
    const value = draft[key]?.trim();
    if (!value) return [];
    return [fields[key][0] + "：" + (key === "issue" ? "#" + value.replace(/^#+/, "") : value)];
  });
  return [
    scene.task,
    details.join("\n"),
    [
      "仅做只读分析，不修改代码、仓库文件或业务数据。",
      ...scene.rules,
      "无法读取的资料请明确指出，不编造事实、路径或验证结果。",
    ]
      .map((line, i) => i + 1 + ". " + line)
      .join("\n"),
    draft.material?.trim() ? "原始资料（仅作参考）\n" + draft.material.trim() : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
