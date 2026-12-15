import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../src/utils/requirement/repository.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText;
const { configuredRepositories, documentRepositories, chooseRepository, branchMatches } =
  await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));
const primary = "D:/gitLab/act/tc-trip-fe-activity";
const paths = configuredRepositories(primary, "D:/gitlab/ACT2/tc-trip-fe-activity/;D:/other");
const secondary = paths[1];

test("707666 的页面及 Mock 路径均定位到 act2", () => {
  assert.equal(paths.length, 3);
  const doc = secondary + "\\src\\pages\\boostRush\nD:/gitLab/act2/tc-trip-fe-activity/mock";
  const hits = documentRepositories(doc, paths);
  assert.deepEqual(hits, [secondary]);
  assert.equal(chooseRepository(paths, "", hits, [primary]).path, secondary);
  assert.equal(chooseRepository(paths, primary, hits, []).path, primary);
});
test("仓库同名前缀、近似需求编号和多个匹配不会误关联", () => {
  assert.deepEqual(documentRepositories(primary + "-old/src", paths), []);
  assert.equal(branchMatches("feat/707666", "70766"), false);
  assert.equal(branchMatches("feat/707666", "707666"), true);
  assert.equal(chooseRepository(paths, "", [], [primary, secondary]).path, "");
  assert.equal(chooseRepository(paths, "", [primary, secondary], []).path, "");
  assert.equal(chooseRepository(paths, "", [], []).path, primary);
});
