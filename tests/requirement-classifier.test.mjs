import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import ts from "typescript";
async function load(name){
 const source=await readFile(new URL("../src/utils/requirement/"+name+".ts",import.meta.url),"utf8");
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ES2022,target:ts.ScriptTarget.ES2022}}).outputText;
 return import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
}

const {recommendDocuments}=await load("documentClassifier");
const name=n=>"00-任务说明"+n+".md";
const run=(items,manual)=>recommendDocuments(items.map((item,i)=>{const path=typeof item==="string"&&item.endsWith(".md")?item:name(item);return {path,name:path.split("/").pop(),modifiedAt:i}}),manual);
test("02-1 数字排序",()=>{const r=run([10,2,"-v12",11,1]);assert.deepEqual(r.documents.map(d=>d.version),[1,2,10,11,12]);assert.equal(r.current,name("-v12"))});
test("02-2 最近修改独立",()=>{const r=run(["",11,3]);assert.equal(r.latest,name(3));assert.equal(r.current,name(11));assert.equal(r.base,name(""))});
test("02-3 手选失效",()=>{assert.equal(run([2,12],name(2)).current,name(2));const r=run([12],name(2));assert.ok(r.invalid);assert.equal(r.current,name(12))});
test("02-4 兼容和归档",()=>{assert.equal(run(["本期需求.md"]).current,"本期需求.md");assert.equal(run(["其他.md"]).current,"");assert.equal(run([]).current,"");assert.equal(run([2,"history/"+name(11)]).current,name(2))});
