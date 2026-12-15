import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,symlink,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {createServer} from "vite";
import {createServer as http} from "node:http";

test("需求资料只读服务",async t=>{
 const root=await mkdtemp(join(tmpdir(),"workbench-"));
 const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null},optimizeDeps:{noDiscovery:true}});
 t.after(async()=>{await vite.close();await rm(root,{recursive:true,force:true})});
 const {workbenchPlugin}=await vite.ssrLoadModule("/dev/workbench.ts");
 const plugin=workbenchPlugin(root,join(root,"missing"));
 const server=http();
 plugin.configureServer({middlewares:{use(_,handler){server.on("request",handler)}}});
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 t.after(async()=>{server.close();await plugin.closeBundle()});
 const get=(url,paths,headers={})=>fetch("http://127.0.0.1:"+server.address().port+url,{method:paths?"POST":"GET",body:paths?JSON.stringify({paths}):undefined,headers:{"X-Workbench":"local",...headers}});
 const read=async paths=>(await (await get("/tasks/1001/documents/read",paths)).json()).items;
 const dir=join(root,"1001");
 for(const sub of ["1001/a/b/c","1001/.private","other"])await mkdir(join(root,sub),{recursive:true});
 for(const file of ["00-任务说明.md","a/b/协议.md","a/b/c/x.md",".private/x.md","x.png"])await writeFile(join(dir,file),"正文");
 await writeFile(join(root,"other/x.md"),"private");
 await symlink(join(root,"other"),join(dir,"outside"),"junction");
 await t.test("01-1 列表详情及去重",async()=>{
 const task=await (await get("/tasks/1001")).json();
 assert.equal(task.documents.length,2);
 assert.equal(task.documents[0].content,undefined);
 assert.deepEqual((await read(["00-任务说明.md","a/b/协议.md","a/b/协议.md"])).map(i=>i.content),["正文","正文"]);
 });
 await t.test("01-2 范围",async()=>{
 assert.ok((await read(["a/b/c/x.md",".private/x.md","outside/x.md","x.png","../other/x.md"])).every(i=>i.error));
 assert.equal((await get("/tasks/other")).status,404);
 });
 await t.test("01-3 越界、容量、来源",async()=>{
 assert.equal((await get("/tasks/99")).status,404);
 assert.equal((await get("/",null,{origin:"https://example.org"})).status,403);
 for(let i=0;i<6;i++)await writeFile(join(dir,i+".md"),Buffer.alloc(1048576+Number(i===5)));
 await get("/?refresh=1");
 const items=await read(["5.md","0.md","1.md","2.md","3.md","4.md"]);
 assert.match(items[0].error,/1 MiB/);
 assert.equal(items[1].content.length,1048576);
 assert.match(items[5].error,/4 MiB/);
 assert.equal((await get("/tasks/1001/documents/read",Array.from({length:21},(_,i)=>i+".md"))).status,413);
 });
 await t.test("01-4 只刷新资料",async()=>{
 const list=await (await get("/?refresh=1")).json();
 assert.equal(list.git,null);assert.equal(list.tasks.length,1);assert.equal(list.tasks[0].files.length,8);
 });
});
