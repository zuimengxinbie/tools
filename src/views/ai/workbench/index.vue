<template>
  <main class="bench">
    <header>
      <div>
        <h1>研发工作台</h1>
        <small>{{ data?.root }} · {{ data?.tasks.length ?? 0 }} 个需求</small>
      </div>
      <div class="actions">
        <small v-if="time">{{ time }} 更新 · {{ data?.watching ? "监听中" : "定时扫描" }}</small>
        <el-button :loading="loading" @click="sync(true)">刷新</el-button>
      </div>
    </header>
    <el-alert
      v-if="error || data?.taskError"
      :title="error || data?.taskError"
      type="error"
      :closable="false"
    />
    <el-alert
      v-if="temporary"
      title="浏览器存储不可用，已读记录仅在当前页面保留"
      type="warning"
      :closable="false"
    />
    <div v-if="data" class="layout">
      <aside>
        <el-input v-model="query" clearable placeholder="搜索需求编号或文档名" />
        <div class="list">
          <button
            v-for="item in filtered"
            :key="item.id"
            :class="{ selected: item.id === task?.id }"
            @click="selected = item.id"
          >
            <b>#{{ item.id }}</b>
            <el-tag v-if="changes[item.id]?.length" type="warning" size="small">
              {{ changes[item.id].length }} 未读
            </el-tag>
            <el-tag v-if="item.id === match" size="small">当前分支</el-tag>
            <small>
              {{ item.files.length }} 份文档 · {{ new Date(item.updated).toLocaleDateString() }}
            </small>
          </button>
          <el-empty v-if="!filtered.length" description="没有匹配的需求" />
        </div>
      </aside>
      <div class="detail">
        <section>
          <div class="row">
            <h2>代码改动</h2>
            <el-button v-if="match && !linked" link type="primary" @click="jump">
              定位 #{{ match }}
            </el-button>
          </div>
          <div v-if="task" class="repo-picker">
            <el-select
              :model-value="manualRepo"
              placeholder="自动匹配代码仓库"
              aria-label="当前需求的代码仓库"
              @change="setRepository"
            >
              <el-option label="自动匹配代码仓库" value="" />
              <el-option
                v-for="entry in repositories"
                :key="entry.path"
                :label="entry.path"
                :value="entry.path"
              />
            </el-select>
            <small>{{ choice.reason }} · 仅对 #{{ task.id }} 生效</small>
          </div>
          <small>{{ choice.path }} {{ git ? " · " + git.driver : "" }}</small>
          <template v-if="git">
            <p>
              <el-tag>{{ git.branch }}</el-tag>
              相对 {{ git.base }} · {{ count }} 个文件
            </p>
            <el-alert
              v-if="!git.compared"
              type="warning"
              :closable="false"
              title="基线比较失败，已提交文件未知。请检查本地 origin/master 和共同祖先。"
            />
            <el-alert
              v-if="!linked"
              type="info"
              :closable="false"
              title="分支与所选需求未匹配，以下改动不会加入需求材料。"
            />
            <el-collapse v-if="count">
              <el-collapse-item
                v-for="(files, group) in git.changes"
                :key="group"
                :name="group"
                :title="
                  group + ' · ' + (group === '已提交' && !git.compared ? '未知' : files.length)
                "
                :disabled="!files.length"
              >
                <div v-for="file in files" :key="file" class="file">{{ file }}</div>
              </el-collapse-item>
            </el-collapse>
            <small v-else>{{ git.compared ? "未发现文件改动" : "暂无本地改动" }}</small>
          </template>
          <el-alert v-else-if="!choice.path" type="info" :title="choice.reason" :closable="false" />
          <el-alert
            v-else
            type="warning"
            title="无法读取 Git，请检查仓库根目录、Git 安装及访问权限。"
            :closable="false"
          />
        </section>
        <section v-if="task">
          <div class="row">
            <h2>#{{ task.id }} · 需求资料</h2>
            <div class="actions">
              <el-button link type="primary" @click="copy(task.path)">复制目录</el-button>
              <el-button type="primary" :disabled="!!error" @click="openAssistant">
                进入需求助手
              </el-button>
            </div>
          </div>
          <div v-if="changes[task.id]?.length">
            <div class="row">
              <b>自上次已读后 · {{ changes[task.id].length }} 份变化</b>
              <el-button
                link
                type="primary"
                :loading="saving"
                :disabled="loading || !!error"
                @click="markRead"
              >
                标记本需求已读
              </el-button>
            </div>
            <div class="updates">
              <div v-for="{ type, file } in changes[task.id]" :key="file.path" class="file">
                <el-tag
                  size="small"
                  :type="type === '删除' ? 'danger' : type === '新增' ? 'success' : 'warning'"
                >
                  {{ type }}
                </el-tag>
                {{ file.path }}
                <small>
                  {{ type === "删除" ? "删除前修改于" : "修改于" }}
                  {{ new Date(file.modifiedAt!).toLocaleString() }}
                </small>
              </div>
            </div>
          </div>
          <small v-else-if="!changes[task.id]">缺少文件元数据，请更新本机开发服务。</small>
          <p v-if="task.files.length">
            基础任务 · {{ recommendation.base || "未识别" }}
            <br />
            最近修改 · {{ recommendation.latest || "时间未知" }}
          </p>
          <div v-if="task.files.length" class="row">
            <small>{{ recommendation.reason }}</small>
            <el-button v-if="choices[task.path]" link @click="doc = ''">恢复推荐</el-button>
          </div>
          <el-select v-if="task.files.length" v-model="doc" filterable placeholder="选择主文档">
            <el-option
              v-for="file in recommendation.documents"
              :key="file.path"
              :value="file.path"
              :label="file.path"
            >
              <small>{{ file.type }} · {{ file.path }}</small>
            </el-option>
          </el-select>
          <p v-else>暂无 Markdown 文档，使用需求目录。</p>
          <div class="actions modes">
            <el-radio-group v-model="mode">
              <el-radio-button
                v-for="name in modes"
                :key="name"
                :value="name"
                :disabled="name !== modes[0] && !linked"
              >
                {{ name }}
              </el-radio-button>
            </el-radio-group>
            <el-button type="primary" :disabled="!!error || !prompt" @click="copy(prompt)">
              复制提示词
            </el-button>
          </div>
          <el-input type="textarea" readonly :rows="9" :model-value="prompt" />
          <small>仅包含路径、文件清单与话术。复制前请核对需求归属，移除敏感信息。</small>
        </section>
        <el-empty v-else description="请选择需求" />
      </div>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onActivated, onDeactivated, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useWorkReminders } from "@/stores/workReminders";
import { useRequirementStore } from "@/stores/requirement";
import { ElMessage } from "element-plus";
import { loadWorkbench, type Snapshot } from "@/api/ai/workbench";
import { diffDocuments } from "@/utils/requirement/documentDiff";
import { createSnapshots, snapshotKey } from "@/utils/requirement/documentSnapshot";
import type { RequirementDocument } from "@/api/ai/requirement";
import { documentsOf, readTaskDocuments } from "@/api/ai/requirement";
import {
  branchMatches,
  chooseRepository,
  documentRepositories,
  repositoryKey,
} from "@/utils/requirement/repository";
import { recommendDocuments } from "@/utils/requirement/documentClassifier";
import { buildPrompt, scenarios } from "@/utils/workPrompts";
import { writeClipboard } from "@/utils/clipboard";

defineOptions({ name: "DevWorkbench" });
const route = useRoute();
const router = useRouter();
const workspace = useRequirementStore();
function openAssistant() {
  const t = task.value;
  if (!t) return;
  if (!choice.value.path) {
    ElMessage.warning(choice.value.reason);
    return;
  }
  workspace.handoff = {
    id: t.id,
    repository: choice.value.path || undefined,
    current: choices.value[t.path] || "",
    recent: (changes.value[t.id] ?? []).filter((c) => c.type !== "删除").map((c) => c.file.path),
  };
  router.push({ name: "RequirementAssistant", query: { taskId: t.id } });
}
function restoreTask() {
  const id = route.query.taskId;
  if (route.name === "DevWorkbench" && typeof id === "string" && /^\d+$/.test(id)) {
    query.value = "";
    selected.value = id;
  }
}
watch(() => [route.name, route.query.taskId], restoreTask);
const modes = ["需求分析", "生成提测文档", "代码审查"];
const mode = ref(modes[0]);
const data = ref<Snapshot>();
const selected = ref("");
const choices = ref<Record<string, string>>({});
const query = ref("");
const time = ref("");
const error = ref("");
const loading = ref(false);
const repositories = computed(() => {
  const snapshot = data.value;
  if (!snapshot) return [];
  return snapshot.repositories ?? [{ path: snapshot.repo, git: snapshot.git }];
});
const overrides = ref<Record<string, string>>({});
const preference = computed(() =>
  task.value ? "workbench-repo:v1:" + repositoryKey(task.value.path) : ""
);
const manualRepo = computed<string>(() => {
  const key = preference.value;
  if (!key) return "";
  let value = overrides.value[key];
  if (value === undefined) {
    try {
      value = localStorage.getItem(key) ?? "";
    } catch {
      return "";
    }
  }
  return repositories.value.some((entry) => entry.path === value) ? value : "";
});
function setRepository(path: string) {
  const key = preference.value;
  if (!key) return;
  overrides.value[key] = path;
  try {
    if (path) localStorage.setItem(key, path);
    else localStorage.removeItem(key);
  } catch {
    ElMessage.warning("当前浏览器无法保存仓库选择，本次会话内生效");
  }
}
const mentioned = ref<string[]>([]);
const checkingRepo = ref(false);
const choice = computed(() => {
  if (checkingRepo.value && !manualRepo.value) return { path: "", reason: "正在核对任务说明" };
  const items = repositories.value;
  const id = task.value?.id ?? "";
  return chooseRepository(
    items.map((item) => item.path),
    manualRepo.value,
    mentioned.value,
    items.filter((item) => branchMatches(item.git?.branch, id)).map((item) => item.path)
  );
});
const git = computed(() => repositories.value.find((item) => item.path === choice.value.path)?.git);
const count = computed(() => new Set(Object.values(git.value?.changes ?? {}).flat()).size);
const tasks = computed(() => data.value?.tasks ?? []);
const match = computed(() => {
  const ids: string[] = git.value?.branch.match(/\d+/g) ?? [];
  const found = tasks.value.filter((t) => ids.includes(t.id));
  return found.length === 1 ? found[0].id : "";
});
const filtered = computed(() => {
  const q = query.value.trim().replace(/^#/, "").toLowerCase();
  return tasks.value.filter(
    (t) => t.id.includes(q) || t.files.some((f) => f.toLowerCase().includes(q))
  );
});
const task = computed(
  () => filtered.value.find((t) => t.id === selected.value) ?? filtered.value[0]
);
const linked = computed(() => !!match.value && task.value?.id === match.value);
watch(
  () => {
    const current = task.value;
    if (!current) return "";
    const doc = documentsOf(current).find((item) => item.path === "00-任务说明.md");
    return JSON.stringify([
      current.path,
      doc?.size,
      doc?.modifiedAt,
      manualRepo.value,
      repositories.value.map((item) => item.path),
    ]);
  },
  async (_, __, onCleanup) => {
    const current = task.value;
    mentioned.value = [];
    checkingRepo.value = false;
    if (!current || manualRepo.value || !current.files.includes("00-任务说明.md")) return;
    let cancelled = false;
    onCleanup(() => {
      cancelled = true;
    });
    checkingRepo.value = true;
    try {
      const { items } = await readTaskDocuments(current.id, ["00-任务说明.md"]);
      if (cancelled) return;
      const text = items[0]?.content;
      if (text === undefined) throw new Error();
      mentioned.value = documentRepositories(
        text,
        repositories.value.map((item) => item.path)
      );
    } catch {
      if (!cancelled) ElMessage.warning("任务说明读取失败，请核对当前代码仓库");
    } finally {
      if (!cancelled) checkingRepo.value = false;
    }
  }
);
function jump() {
  query.value = "";
  selected.value = match.value;
}
const recommendation = computed(() =>
  recommendDocuments(
    task.value ? documentsOf(task.value) : [],
    choices.value[task.value?.path ?? ""]
  )
);
const doc = computed({
  get: () => recommendation.value.current,
  set: (path: string) => {
    if (task.value) choices.value[task.value.path] = path;
  },
});
watch(recommendation, (value) => {
  if (value.invalid) {
    doc.value = "";
    ElMessage.warning("手选文档已失效，已重新推荐");
  }
});
watch(linked, (value) => {
  if (!value) mode.value = modes[0];
});
const prompt = computed(() => {
  const t = task.value;
  const g = linked.value ? git.value : null;
  const scene = scenarios.find((s) => s.name === mode.value);
  if (!choice.value.path) return "";
  if (!t || (t.files.length && !doc.value) || !scene || (!g && mode.value !== modes[0])) return "";
  const material = g
    ? [
        "当前分支 " + g.branch + "，基线 " + g.base + "（本地引用，未 fetch）",
        ...Object.entries(g.changes).map(
          ([key, files]) =>
            key +
            "：" +
            (key === "已提交" && !g.compared ? "基线比较失败，待确认" : files.join("、") || "无")
        ),
      ].join("\n")
    : "";
  return buildPrompt(scene, {
    ...scene.defaults,
    issue: t.id,
    path: doc.value ? t.path + (t.path.includes("\\") ? "\\" : "/") + doc.value : t.path,
    target: choice.value.path || undefined,
    material,
    extra: g
      ? "文件列表仅供定位，请核实每个文件与本需求的关联。"
      : "只分析所选需求资料，未关联 Git 分支。",
  });
});
async function copy(text: string) {
  try {
    await writeClipboard(text);
    ElMessage.success("已复制");
  } catch {
    ElMessage.error("复制失败，请手动选择文本复制");
  }
}
const reminders = useWorkReminders();
const snapshots = createSnapshots();
const baselines = ref<Record<string, RequirementDocument[]>>({});
const temporary = ref(false);
const saving = ref(false);
const changes = computed(() => {
  const result: Record<string, ReturnType<typeof diffDocuments>> = {};
  for (const item of tasks.value) {
    const before = baselines.value[snapshotKey(data.value!.root, item.id)];
    if (before && item.documents) result[item.id] = diffDocuments(before, item.documents);
  }
  return result;
});
async function markRead() {
  if (saving.value || loading.value || !task.value?.documents || !data.value) return;
  const key = snapshotKey(data.value.root, task.value.id);
  saving.value = true;
  try {
    baselines.value[key] = await snapshots.confirm(key, task.value.documents);
    reminders.publish(data.value, baselines.value, temporary.value);
  } catch {
    ElMessage.error("保存已读记录失败，请重试");
  } finally {
    saving.value = false;
  }
}
let generation = 0;
async function sync(force = false) {
  if (loading.value || saving.value) return;
  const token = ++generation;
  loading.value = true;
  try {
    const first = !data.value;
    const next = await loadWorkbench(force);
    if (token !== generation) return;
    if (next.taskError) throw new Error(next.taskError);
    const state = await snapshots.load(next);
    if (token !== generation) return;
    baselines.value = state.baselines;
    temporary.value = state.temporary;
    data.value = next;
    reminders.publish(next, state.baselines, state.temporary);
    if (first) selected.value = next.tasks[0]?.id ?? "";
    if (first) {
      const ids = next.tasks.filter((item) =>
        repositories.value.some((entry) => branchMatches(entry.git?.branch, item.id))
      );
      if (ids.length === 1) selected.value = ids[0].id;
    }
    if (first) restoreTask();
    time.value = new Date().toLocaleTimeString();
    error.value = "";
  } catch (e) {
    if (token !== generation) return;
    error.value = e instanceof Error ? e.message : "加载失败，请刷新重试";
  } finally {
    if (token === generation) loading.value = false;
  }
}
let timer: number | undefined;
function start() {
  restoreTask();
  if (timer !== undefined) return;
  void sync();
  if (import.meta.env.DEV)
    timer = window.setInterval(() => {
      if (!document.hidden) void sync();
    }, 10000);
}
function stop() {
  generation++;
  loading.value = false;
  window.clearInterval(timer);
  timer = undefined;
}
onMounted(start);
onActivated(start);
onDeactivated(stop);
onUnmounted(stop);
</script>

<style scoped>
.updates {
  max-height: 200px;
  overflow: auto;
}
.repo-picker {
  display: grid;
  gap: 6px;
  margin: 12px 0;
}
.bench {
  padding: 20px;
  overflow-wrap: anywhere;
}
header,
.row,
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
}
header,
.row,
.modes {
  margin-bottom: 14px;
}
h1,
h2 {
  margin: 0;
  font-size: 21px;
}
h2 {
  font-size: 16px;
}
small {
  display: block;
  margin-top: 6px;
  color: var(--el-text-color-secondary);
}
.layout {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 16px;
  margin-top: 14px;
}
aside,
section {
  padding: 18px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 10px;
}
aside {
  align-self: start;
}
.list {
  max-height: 68vh;
  margin-top: 10px;
  overflow: auto;
}
.list button {
  display: block;
  width: 100%;
  padding: 12px;
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 6px;
}
.list button:hover,
.list .selected {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
b {
  margin-right: 8px;
}
section + section,
.modes,
.el-alert,
.el-collapse {
  margin-top: 14px;
}
.file {
  font-family: monospace;
  line-height: 1.8;
}
@media (max-width: 820px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .list {
    max-height: 180px;
  }
}
</style>
