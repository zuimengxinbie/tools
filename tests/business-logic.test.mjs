import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

// Compile only the dependency-free domain functions; no test framework or browser dependency.
const source = await readFile(
  new URL("../src/views/ai/business-logic/logic.ts", import.meta.url),
  "utf8"
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText;
const logic = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`
);
const { parseAnalysis, makePrompt, example } = logic;
const parse = (root) => parseAnalysis(JSON.stringify({ version: "1.0", root }));
test("示例、代码块与提示词", () => {
  const json = JSON.stringify(example);
  assert.equal(parseAnalysis("```json\n" + json + "\n```").count, 10);
  const prompt = makePrompt("测试主题", "资料正文", "审核结果");
  for (const value of [json, "测试主题", "资料正文", "审核结果"]) assert.ok(prompt.includes(value));
});
test("错误定位与类型约束", () => {
  for (const value of ["", "{", "null", "[]", '{"version":1}', "x".repeat(500001)])
    assert.throws(() => parseAnalysis(value));
  for (const child of [
    { name: " " },
    { name: "a", source: 2 },
    { name: "a", children: {} },
    { name: "a", other: true },
    null,
  ])
    assert.throws(() => parse({ name: "根", children: [child] }), /root\.children\[0\]/);
  assert.throws(() => parse({ name: "根", children: [] }));
});
test("限制节点数与深度", () => {
  const root = { name: "根", children: Array(499).fill({ name: "叶" }) };
  assert.equal(parse(root).count, 500);
  root.children.push({ name: "叶" });
  assert.throws(() => parse(root), /第 501 个节点.*500 个节点/);
  assert.match(makePrompt("", "资料", ""), /8 层、500 个节点/);
  let node = { name: "叶" };
  for (let i = 1; i < 8; i++) node = { name: "层", children: [node] };
  assert.equal(parse(node).count, 8);
  assert.throws(() => parse({ name: "根", children: [node] }), /第 9 层.*8 层/);
});
test("双图、旧版、条件汇合和提前返回", () => {
  const read = (flow) => parseAnalysis(JSON.stringify({ ...example, flow }));
  assert.equal(read(undefined).flow, undefined);
  assert.equal(read(example.flow).stepCount, 10);
  const decision = {
    name: "判断",
    branches: [
      { condition: "失败", steps: [{ name: "返回", end: true }] },
      { condition: "成功", steps: [{ name: "继续" }] },
    ],
  };
  assert.equal(read([decision, { name: "收尾" }]).flow[0].end, false);
  decision.branches[1].steps[0].end = true;
  assert.throws(() => read([decision, { name: "收尾" }]), /终止/);
  assert.throws(() => read([{ name: "异常", branches: [] }]), /分支/);
  assert.throws(() => read(Array(201).fill({ name: "步骤" })), /200/);
});
