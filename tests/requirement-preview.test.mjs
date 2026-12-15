import assert from "node:assert/strict";
import test from "node:test";
import { parseMarkdown, inlineTokens } from "../src/utils/requirement/previewMarkdown.mjs";

const cases = [
 ["标题", parseMarkdown("#### 本期目标")[0].level===4],
 ["有序及无序", parseMarkdown("1. 甲\n2. 乙\n- 丙").length===2],
 ["行内语法",inlineTokens("**重点** 和 `code`").map(t=>t.tag).join()==="strong,span,code"],
 ["表格转义",parseMarkdown("|A|B|\n|---|---:|\n|1|2\\|3|")[0].rows[0][1]==="2|3"],
 ["代码块内容",parseMarkdown("```ts\r\n  a();\r\n\r\nb();\r\n```")[0].text==="  a();\n\nb();"],
 ["多代码块",parseMarkdown("~~~js\na\n~~~\n```\nb\n```")[1].text==="b"],
 ["未闭合",parseMarkdown("```\na")[0].text==="a"],
 ["HTML保留为文本",inlineTokens("<img src=x onerror=alert(1)>")[0].tag==="span"],
 ["空白", parseMarkdown("   ").length===0]
];

for (const [title, passed] of cases) {
  test("资料预览 · " + title, () => assert.equal(passed, true));
}
