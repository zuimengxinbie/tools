import { execFile } from "node:child_process";
import { readdir, lstat } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";
import { promisify } from "node:util";
import { watch, type FSWatcher } from "chokidar";
import type { Plugin } from "vite";
import type { Repository, Snapshot, Task } from "../src/api/ai/workbench";

const run = promisify(execFile);
const base = "origin/master";
const visible = (name: string) => !name.startsWith(".") && name !== "node_modules";

export async function scanTasks(root: string) {
  const entries = await readdir(root, { withFileTypes: true });
  const tasks: Task[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^\d+$/.test(entry.name)) continue;
    const path = join(root, entry.name);
    const task: Task = { id: entry.name, path, files: [], updated: 0 };
    async function collect(dir: string, depth: number) {
      for (const file of await readdir(join(path, dir), { withFileTypes: true })) {
        if (!visible(file.name)) continue;
        const relative = join(dir, file.name);
        if (file.isDirectory() && depth < 2) await collect(relative, depth + 1);
        if (!file.isFile() || !/\.md$/i.test(file.name)) continue;
        const stat = await lstat(join(path, relative));
        if (!stat.isFile()) continue;
        task.files.push(relative);
        task.updated = Math.max(task.updated, stat.mtimeMs);
      }
    }
    await collect("", 0);
    if (!task.updated) task.updated = (await lstat(path)).mtimeMs;
    tasks.push(task);
  }
  return tasks.sort((a, b) => b.updated - a.updated);
}

// Simple Git 为可选开发依赖。离线环境仍可执行相同的只读 Git 命令。
interface GitClient {
  raw(args: string[]): Promise<string>;
}
function createClient(repo: string): GitClient | undefined {
  const requireLocal = createRequire(import.meta.url);
  try {
    requireLocal.resolve("simple-git");
  } catch {
    return;
  }
  const { simpleGit } = requireLocal("simple-git");
  return simpleGit({
    baseDir: repo,
    trimmed: false,
    timeout: { block: 6000 },
  }).env({
    ...process.env,
    GIT_OPTIONAL_LOCKS: "0",
    GIT_TERMINAL_PROMPT: "0",
    GIT_NO_LAZY_FETCH: "1",
  });
}

export async function readRepository(repo: string): Promise<Repository> {
  const client = createClient(repo);
  const git = async (...args: string[]) =>
    client
      ? client.raw(args)
      : (
          await run("git", ["--no-optional-locks", ...args], {
            cwd: repo,
            timeout: 6000,
            maxBuffer: 4 * 1024 * 1024,
            windowsHide: true,
            env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_NO_LAZY_FETCH: "1" },
          })
        ).stdout;
  if ((await git("rev-parse", "--show-prefix")).trim()) throw new Error("请选择仓库根目录");
  const files = async (...args: string[]) =>
    (await git(...args)).split("\0").filter((name) => name && !/(^|\/)\.env[^/]*$/i.test(name));
  const diff = (...args: string[]) =>
    files("diff", "--no-ext-diff", "--no-textconv", "--name-only", "-z", ...args, "--");
  const [branch, committed, staged, modified, untracked] = await Promise.all([
    git("rev-parse", "--abbrev-ref", "HEAD"),
    diff(base + "...HEAD").catch(() => null),
    diff("--cached"),
    diff(),
    files("ls-files", "--others", "--exclude-standard", "-z"),
  ]);
  return {
    driver: client ? "Simple Git" : "Git CLI",
    branch: branch.trim(),
    base,
    compared: committed !== null,
    changes: { 已提交: committed ?? [], 已暂存: staged, 未暂存: modified, 未跟踪: untracked },
  };
}

export function workbenchPlugin(
  root = "D:\\work\\task",
  repo = "D:\\gitLab\\act\\tc-trip-fe-activity"
): Plugin {
  let watcher: FSWatcher | undefined;
  return {
    name: "local-workbench",
    apply: "serve",
    configureServer(server) {
      let cached: Task[] | undefined;
      let version = 0;
      let watching = false;
      function invalidate() {
        version++;
        cached = undefined;
      }
      function start() {
        watcher = watch(root, {
          depth: 3,
          followSymlinks: false,
          ignoreInitial: true,
          ignored: (path) => path !== root && !visible(path.split(/[\\/]/).pop()!),
        })
          .on("all", invalidate)
          .on("ready", () => {
            watching = true;
            invalidate();
          })
          .on("error", () => {
            watching = false;
            invalidate();
          });
      }
      server.middlewares.use("/__workbench", async (req, res) => {
        const host = req.headers.host ?? "";
        const origin = req.headers.origin;
        if (
          req.method !== "GET" ||
          req.headers["x-workbench"] !== "local" ||
          !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "") ||
          !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host) ||
          (origin && origin !== "http://" + host && origin !== "https://" + host) ||
          (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin")
        ) {
          res.writeHead(403).end();
          return;
        }
        const git = readRepository(repo).catch(() => null);
        let taskError = "";
        let tasks: Task[] = [];
        try {
          if (!watcher) start();
          if (req.url?.includes("refresh=1")) invalidate();
          const current = version;
          tasks = cached ?? (await scanTasks(root));
          if (watching && current === version) cached = tasks;
        } catch {
          taskError = "需求目录读取失败，请检查路径和权限后刷新。";
          invalidate();
        }
        const data: Snapshot = { root, repo, tasks, git: await git, taskError, watching };
        res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        res.end(JSON.stringify(data));
      });
    },
    async closeBundle() {
      await watcher?.close();
      watcher = undefined;
    },
  };
}
