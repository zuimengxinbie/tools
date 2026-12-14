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
          <small>{{ data.repo }} {{ git ? " · " + git.driver : "" }}</small>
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
            <el-button link type="primary" @click="copy(task.path)">复制目录</el-button>
          </div>
          <el-select v-if="task.files.length" v-model="doc" placeholder="选择主文档">
            <el-option v-for="file in task.files" :key="file" :value="file" :label="file" />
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
import { ElMessage } from "element-plus";
import { loadWorkbench, type Snapshot } from "@/api/ai/workbench";
import { buildPrompt, scenarios } from "@/views/ai/assistant/workPrompts";
import { writeClipboard } from "@/views/ai/assistant/clipboard";

defineOptions({ name: "DevWorkbench" });
const modes = ["需求分析", "生成提测文档", "代码审查"];
const mode = ref(modes[0]);
const data = ref<Snapshot>();
const selected = ref("");
const doc = ref("");
const query = ref("");
const time = ref("");
const error = ref("");
const loading = ref(false);
const git = computed(() => data.value?.git);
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
function jump() {
  query.value = "";
  selected.value = match.value;
}
watch(task, (t, old) => {
  if (old?.id === t?.id && t?.files.includes(doc.value)) return;
  doc.value =
    ["本期需求.md", "00-任务说明.md", "需求分析.md", "需求文档.md"].find((f) =>
      t?.files.includes(f)
    ) ??
    t?.files[0] ??
    "";
});
watch(linked, (value) => {
  if (!value) mode.value = modes[0];
});
const prompt = computed(() => {
  const t = task.value;
  const g = linked.value ? git.value : null;
  const scene = scenarios.find((s) => s.name === mode.value);
  if (!t || !scene || (!g && mode.value !== modes[0])) return "";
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
    target: g ? data.value?.repo : undefined,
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
async function sync(force = false) {
  if (loading.value) return;
  loading.value = true;
  try {
    const first = !data.value;
    data.value = await loadWorkbench(force);
    if (first && match.value) jump();
    time.value = new Date().toLocaleTimeString();
    error.value = "";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败，请刷新重试";
    data.value = undefined;
  } finally {
    loading.value = false;
  }
}
let timer: number | undefined;
function start() {
  if (timer !== undefined) return;
  void sync();
  if (import.meta.env.DEV)
    timer = window.setInterval(() => {
      if (!document.hidden) void sync();
    }, 10000);
}
function stop() {
  window.clearInterval(timer);
  timer = undefined;
}
onMounted(start);
onActivated(start);
onDeactivated(stop);
onUnmounted(stop);
</script>

<style scoped>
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
