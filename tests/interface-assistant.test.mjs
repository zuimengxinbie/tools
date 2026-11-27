import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

// Compile only the dependency-free domain functions; no test framework or browser dependency.
const source = await readFile(
  new URL("../src/views/ai/interface-assistant/logic.ts", import.meta.url),
  "utf8"
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText;
const logic = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);
const rules = Object.fromEntries(Object.keys(logic.RULE_LABELS).map((key) => [key, `配置-${key}`]));
rules.injected = "traceId: ctx.traceId\nuserIp: ctx.ip\nserverOnly: ctx.state.value";
const paths = ["home", "participate", "submit", "taskResult", "refresh"];
const docs = paths.map(
  (path) => `# ${path}接口
请求方式：POST
前端路径：/boostRush/${path}
底层路径：/showcaseboost/${path}
业务数据字段：obj
## 请求参数
| 字段 | 类型 | 必填 | 说明 | 来源 |
| --- | --- | --- | --- | --- |
| memberId | string | 是 | 会员身份 | 会员系统 |
${path === "home" ? "| activityId | number | 是 | 活动ID | 活动配置 |" : "| recordCode | string | 是 | 参与标识 | 参与接口返回的 data.recordCode |"}
${path === "taskResult" || path === "refresh" ? "| taskCode | string | 是 | 任务标识 | 任务列表返回的 taskCode |" : ""}
| traceId | string | 否 | 服务端注入 | ctx.traceId |
## 返回结构
\`\`\`json
{"obj":{"ok":true}}
\`\`\`
`
);
const apis = docs.flatMap((doc, index) => logic.extractEndpoints(doc, `${paths[index]}.md`));

test("识别五份 Markdown 的路径、参数、必填标识和响应，不自动确认", () => {
  assert.equal(apis.length, 5);
  apis.forEach((api, index) => {
    assert.equal(api.frontendPath, `/boostRush/${paths[index]}`);
    assert.equal(api.upstreamPath, `/showcaseboost/${paths[index]}`);
    assert.equal(api.method, "POST");
    assert.equal(api.confirmed, false);
    assert.equal(api.fields[0].required, true);
    assert.equal(api.fields[0].type, "string");
    assert.equal(JSON.parse(api.response).obj.ok, true);
    assert.equal(api.dataPath, "obj");
  });
  assert.equal(logic.extractEndpoints(docs.join("\n"), "合并接口.md").length, 5);
});

test("Bash cURL 提取保留嵌套类型、头、Cookie 和公共前缀，拒绝不完整命令", () => {
  const parsed = logic.parseCurl(
    `curl 'https://example.com/api/boostRush/home' \\\n    -H 'Authorization: Bearer demo' -H 'Content-Length: 999' -b 'sid=demo' --data-raw '{"memberId":"demo","activityId":42,"nested":{"ok":true}}'`
  );
  assert.equal(logic.inferBaseUrl(parsed.url, apis), "https://example.com/api");
  assert.equal(parsed.body.activityId, 42);
  assert.equal(parsed.body.nested.ok, true);
  assert.equal(parsed.headers.Cookie, "sid=demo");
  assert.equal(parsed.headers["Content-Length"], undefined);
  assert.throws(() => logic.parseCurl("curl 'unterminated"));
  assert.throws(() => logic.parseCurl("curl https://example.com --data-raw @file"));
  assert.throws(() => logic.parseCurl("curl https://example.com --output file"));
  assert.equal(logic.inferBaseUrl("https://example.com/unknown", apis), "");
});

test("五份 cURL 的 JSON 与专属字段正确，保留真实示例类型，注入字段被剔除", () => {
  apis.forEach((api, index) => {
    const curl = logic.buildCurl(
      api,
      rules,
      "https://example.com/api",
      { Authorization: "demo's $(no-execution)" },
      { memberId: "真实会员", traceId: "untrusted", userIp: "untrusted", serverOnly: "untrusted" },
      { activityId: 42, recordCode: "不能自动沿用", taskCode: "不能自动沿用" }
    );
    const words = logic.shellWords(
      curl
        .split("\n")
        .filter((line) => !line.startsWith("#"))
        .join("\n")
    );
    const body = JSON.parse(words[words.indexOf("--data-raw") + 1]);
    assert.equal(body.memberId, "真实会员");
    assert.equal(body.traceId, undefined);
    assert.equal(body.userIp, undefined);
    assert.equal(body.serverOnly, undefined);
    if (index === 0) {
      assert.equal(body.activityId, 42);
      assert.equal(body.recordCode, undefined);
    } else {
      assert.equal(body.recordCode, "<待填写:recordCode>");
      assert.match(curl, /参与接口返回的 data.recordCode/);
      assert.equal(body.activityId, undefined);
    }
    if (index > 2) assert.equal(body.taskCode, "<待填写:taskCode>");
    assert.ok(words.includes("Authorization: demo's $(no-execution)"));
    assert.ok(words.includes(`https://example.com/api/boostRush/${paths[index]}`));
  });
});

test("关键缺项标记草稿，人工确认与配置修改反映到输出", () => {
  assert.match(logic.buildPrompt(rules, apis, "目标", "无", "docs", []), /草稿/);
  const confirmed = apis.map((api) => ({ ...api, confirmed: true }));
  assert.equal(logic.missingItems(rules, confirmed, "目标", "无").length, 0);
  assert.match(logic.buildPrompt(rules, confirmed, "目标", "无", "", []), /草稿/);
  const prompt = logic.buildPrompt(
    { ...rules, reference: "referralCodeBoost", success: "ctx.success(res.data.obj)" },
    confirmed,
    "目标",
    "无",
    "docs",
    []
  );
  assert.doesNotMatch(prompt, /草稿/);
  assert.match(prompt, /referralCodeBoost/);
  assert.match(prompt, /ctx.success\(res.data.obj\)/);
  assert.match(prompt, /覆盖客户端传入的同名字段/);
  assert.match(prompt, /是否进行了真实联调/);
  assert.match(
    logic.buildPrompt({ ...rules, reference: "新模块" }, confirmed, "新目标", "无", "docs", []),
    /新模块/
  );
});

test("查询方法、Shell 转义、非法配置和缺失值处理", () => {
  const value = "apostrophe's $(command) `command` \\ newline\n中文";
  assert.deepEqual(logic.shellWords(logic.shellQuote(value)), [value]);
  const curl = logic.buildCurl(
    { ...apis[0], method: "GET" },
    rules,
    "https://example.com",
    {},
    { memberId: value },
    {}
  );
  assert.match(curl, /--get/);
  assert.match(curl, /--data-urlencode/);
  assert.doesNotMatch(curl, /--data-raw/);
  assert.throws(() => logic.parseObject("[]", "参数"));
  assert.throws(() => logic.buildCurl(apis[0], rules, "file:///tmp", {}, {}, {}));
  assert.throws(() => logic.buildCurl(apis[0], rules, "https://example.com?query=x", {}, {}, {}));
  assert.throws(() =>
    logic.buildCurl(apis[0], rules, "https://example.com", { Bad: "value\r\nInjected: x" }, {}, {})
  );
});
