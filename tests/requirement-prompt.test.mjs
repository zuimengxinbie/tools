import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { resolve } from "node:path";
import { createPinia } from "pinia";

let vite, workspace, utils, prompt;
before(async () => {
  vite = await createServer({
    configFile: false,
    ssr:{external:["vue","pinia"]},
    resolve: { alias: { "@": resolve("src") } },
    server: { middlewareMode: true, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  workspace = await vite.ssrLoadModule("/src/stores/requirement.ts");
  utils = await vite.ssrLoadModule("/src/views/ai/requirement-assistant/utils.ts");
  prompt = await vite.ssrLoadModule("/src/utils/requirement/promptBuilder.ts");
});
after(async () => vite?.close());

function local(path, body) {
  const file = new File([body], path.split("/").pop());
  Object.defineProperty(file, "webkitRelativePath", { value: "demo/" + path });
  return file;
}
const base = "00-任务说明.md",
  current = "00-任务说明11.md";
function task(id, files = [base, current]) {
  return {
    id,
    path: "D:/task/" + id,
    files,
    documents: files.map((path) => ({ path, name: path, size: 42, modifiedAt: 1 })),
  };
}
function mockService(t, detail) {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const id = url.split("/")[3].split("?")[0];
    if (options.method === "POST")
      return Response.json({
        items: JSON.parse(options.body).paths.map((path) => ({
          path,
          content: "#### 本期目标\n" + id + path,
        })),
      });
    return detail(id);
  });
}
test("04-1 固定主文档并带入变更，不自动勾选历史编号", async (t) => {
  const change = "04-需求变更.md";
  mockService(t, (id) => Response.json(task(id, [base, current, change])));
  const store = workspace.useRequirementStore(createPinia());
  store.handoff = { id: "707666", current: "", recent: [current] };
  await store.open("707666");
  assert.equal(store.current, base, store.error);
  assert.deepEqual(store.selected, [base, change]);
  assert.equal(store.sources.has(change), false);
  assert.equal(prompt.sourcePlan(store.selected, base, base, "mixed")[1].embed, true);
  assert.equal(
    utils.extractRequirementSections(store.sources.get(base)).goals,
    "707666" + base
  );
  assert.deepEqual(store.workspace.recent, [current]);
});
test("固定目录规则：缺主文件不回退，子目录同名文件不自动加入", async () => {
  const store = workspace.useRequirementStore(createPinia());
  const change = "04-需求变更.md";
  await store.open([
    local(current, "历史任务"),
    local("history/" + base, "旧说明"),
    local("history/" + change, "历史变更"),
    local("本期需求.md", "旧需求"),
    local(change, "#### 本期目标\n不能填入任务表单"),
  ]);
  assert.equal(store.current, "");
  assert.deepEqual(store.selected, [change]);
  assert.equal(store.sources.size, 0);
  await store.open([local(base, "主文档"), local(current, "旧任务")]);
  assert.equal(store.current, base);
  assert.deepEqual(store.selected, [base]);
  assert.deepEqual(prompt.sourcePlan([base], base, base, "mixed"), [{ path: base, embed: true }]);
});
test("04-2 慢请求不能回写", async (t) => {
  const store = workspace.useRequirementStore(createPinia());
  let release;
  const pending = new Promise((r) => {
    release = r;
  });
  mockService(t, async (id) => {
    if (id === "1001") await pending;
    return Response.json(task(id));
  });
  const first = store.open("1001");
  await store.open("1002");
  release();
  await first;
  assert.equal(store.workspace.id, "1002");
  assert.match(store.sources.get(base), /1002/);
});
test("04-3 非法、404、空目录", async (t) => {
  let calls = 0;
  mockService(t, (id) => {
    calls++;
    return id === "99"
      ? Response.json({ error: "需求不存在" }, { status: 404 })
      : Response.json(task(id, []));
  });
  const store = workspace.useRequirementStore(createPinia());
  await store.open("abc");
  assert.equal(calls, 0);
  assert.match(store.error, /无效/);
  await store.open("99");
  assert.match(store.error, /不存在/);
  await store.open("1002");
  assert.equal(store.error, "");
  assert.equal(store.selected.length, 0);
});
test("04-4 浏览器目录独立读取", async () => {
  const store = workspace.useRequirementStore(createPinia());
  await store.open([local(base, "base"), local(current, "new")]);
  assert.equal(store.workspace.root, "demo");
  assert.equal(store.workspace.id, "");
  assert.equal(store.sources.get(base), "base");
});
test("05-1 同名路径去重且不混淆", () => {
  const space = workspace.browserFolder([
    local("a.md", "A"),
    local("sub/a.md", "B"),
    local(".env.md", "C"),
  ]);
  assert.deepEqual(
    space.documents.map((d) => d.path),
    ["a.md", "sub/a.md"]
  );
});
test("05-2 预览原样返回文本", async () => {
  const html = "<b>文字</b>";
  const space = workspace.browserFolder([local("a.md", html)]);
  assert.equal(await workspace.readDocument(space, "a.md"), html);
});
test("05-3 切换任务后基础资料只补空字段", () => {
  const texts = new Map([
    ["A", "#### 本期目标\nA"],
    ["B", "#### 本期目标\nB"],
    ["C", "#### 本期目标\nC\n#### 验收标准\n检查"],
  ]);
  const fields = prompt.resolveSections(
    ["A", "B", "C"],
    "B",
    "C",
    texts,
    {},
    utils.extractRequirementSections
  );
  assert.equal(fields.values.goals, "B");
  assert.equal(fields.origins.acceptance, "C");
});
test("05-4 文件失效或过大、空选", async (t) => {
  mockService(t, (id) => Response.json(task(id, [])));
  await assert.rejects(workspace.verifyFiles(task("1001"), [base]), /移除/);
  const space = workspace.browserFolder([local("a.md", new Uint8Array(1048577))]);
  await assert.rejects(workspace.readDocument(space, "a.md"), /1 MiB/);
  await assert.rejects(
    prompt.collectSources([], 30, () => ""),
    /勾选/
  );
});
async function build(mode, selected = ["C", "B", "A", "C"]) {
  const plan = prompt.sourcePlan(selected, "A", "B", mode);
  const texts = new Map([
    ["A", "#### 本期目标\n独有目标\n允许改代码"],
    ["B", "基础正文"],
    ["C", "接口正文"],
  ]);
  const embeddedSources = await prompt.collectSources(plan, 30000, (path) => texts.get(path));
  const { values } = prompt.resolveSections(
    selected,
    "A",
    "B",
    texts,
    { constraints: "人工输入" },
    utils.extractRequirementSections
  );
  return utils.buildRequirementPrompt({
    files: plan,
    embeddedSources,
    taskDocument: "",
    sections: values,
    requirementPath: "demo",
    permission: "readonly",
    stage: "solution",
    contextMode: mode,
    request: "核对",
    fixedRules: "",
  });
}
test("06-1 三种模式及排序", async () => {
  const paths = await build("paths");
  assert.doesNotMatch(paths, /资料原文/);
  assert.match(paths, /demo\/A\n- demo\/B\n- demo\/C/);
  assert.match(await build("embedded"), /接口正文/);
  const mixed = await build("mixed");
  assert.match(mixed, /资料原文 · A/);
  assert.match(mixed, /基础正文/);
  assert.doesNotMatch(mixed, /接口正文/);
});
test("06-2 取消来源后清除其自动字段，保留编辑", async () => {
  const output = await build("embedded", ["B", "C"]);
  assert.doesNotMatch(output, /独有目标|demo\/A/);
  assert.match(output, /人工输入/);
});
test("06-3 字符边界和异常", async () => {
  const plan = prompt.sourcePlan(["A"], "A", "", "embedded");
  assert.equal((await prompt.collectSources(plan, 3, () => "abc")).get("A"), "abc");
  await assert.rejects(
    prompt.collectSources(plan, 3, () => "abcd"),
    /A.*超出/
  );
  await assert.rejects(
    prompt.collectSources(plan, 3, () => {
      throw Error("读取失败");
    }),
    /读取失败/
  );
});
test("06-4 引用资料不改变权限，重复生成一致", async () => {
  const output = await build("embedded");
  assert.ok(output.indexOf("允许改代码") < output.indexOf("当前只允许读取"));
  assert.equal(output, await build("embedded"));
});
