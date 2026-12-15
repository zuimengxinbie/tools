<template>
  <main class="requirement-assistant">
    <section class="hero-panel">
      <div>
        <p class="eyebrow">AI REQUIREMENT COPILOT</p>
        <h1>需求 Prompt 工作台</h1>
        <p class="hero-description">读取本地需求资料，快速生成边界清晰、可直接复制的协作文案。</p>
      </div>
      <div class="hero-actions">
        <el-button @click="back">返回工作台</el-button>
        <el-button size="large" :icon="RefreshLeft" @click="resetWorkspace">重置</el-button>
        <el-button
          type="primary"
          size="large"
          :disabled="store.loading || switching"
          :loading="generating"
          :icon="MagicStick"
          @click="generatePrompt()"
        >
          生成 Prompt
        </el-button>
      </div>
    </section>

    <TaskHeader
      class="privacy-alert"
      :space="workspace"
      :current="current"
      :count="selected.length"
      :busy="store.loading"
      @reload="reload"
    />
    <DocumentPreview
      v-if="workspace"
      :space="workspace"
      :path="previewPath"
      :root="requirementPath"
      @close="previewPath = ''"
      @invalid="
        (path) => {
          if (selected.includes(path)) stale = true;
        }
      "
    />
    <el-alert v-if="store.error" :title="store.error" type="error" :closable="false">
      <el-button v-if="routeId" @click="reload">重试</el-button>
      也可手动选择目录
    </el-alert>
    <section class="workspace-grid">
      <el-card class="workspace-card material-card" shadow="never">
        <template #header>
          <div class="card-title">
            <span class="step-number">1</span>
            <div>
              <h2>资料管理</h2>
              <p>点击名称预览，勾选加入 Prompt</p>
            </div>
          </div>
        </template>

        <input
          ref="folderInputRef"
          class="folder-input"
          type="file"
          webkitdirectory
          multiple
          @change="handleFolderChange"
        />

        <button
          class="folder-picker"
          type="button"
          :disabled="store.loading"
          @click="openFolderPicker"
        >
          <el-icon class="folder-icon"><FolderOpened /></el-icon>
          <span class="folder-picker-title">
            {{ store.loading ? "正在读取目录…" : workspace ? "重新选择需求目录" : "选择需求目录" }}
          </span>
          <span class="folder-picker-description">浏览器会请求读取所选目录中的文件</span>
        </button>

        <DocumentTree
          v-if="workspace && !store.loading"
          :key="workspace.root"
          v-model="selected"
          :documents="info.documents"
          :current="current"
          :latest="info.latest"
          :base="info.base"
          :space="workspace"
          @preview="previewPath = $event"
          @select="selectTask"
        />
        <p v-if="workspace && !store.loading && !selected.length">
          尚未选择资料，请勾选 Markdown 文件。
        </p>
      </el-card>

      <el-card class="workspace-card configuration-card" shadow="never">
        <template #header>
          <div class="card-title">
            <span class="step-number">2</span>
            <div>
              <h2>任务协作</h2>
              <p>控制阶段、权限和上下文范围</p>
            </div>
          </div>
        </template>

        <el-form label-position="top">
          <el-form-item v-if="workspace?.repository" label="代码仓库">
            <el-input :model-value="workspace.repository" readonly />
            <p class="field-tip">来自研发工作台。如需调整，请返回工作台切换仓库后重新进入。</p>
          </el-form-item>
          <el-form-item label="需求目录">
            <el-input
              v-model="requirementPath"
              :readonly="!!workspace?.id"
              clearable
              placeholder="例如 docs/requirements/697568"
            />
            <p class="field-tip">可调整为 Codex 工作区中的相对路径或本机绝对路径。</p>
          </el-form-item>

          <div class="form-row">
            <el-form-item label="工作阶段">
              <el-select v-model="selectedStage" @change="handleStageChange">
                <el-option
                  v-for="stage in STAGE_DEFINITIONS"
                  :key="stage.value"
                  :label="stage.label"
                  :value="stage.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="操作权限">
              <el-select v-model="permission">
                <el-option label="只读分析" value="readonly" />
                <el-option label="允许修改代码" value="writable" />
              </el-select>
            </el-form-item>
          </div>

          <el-form-item label="上下文模式">
            <el-radio-group v-model="contextMode">
              <el-radio-button value="paths">引用资料路径</el-radio-button>
              <el-radio-button value="embedded">内嵌正文</el-radio-button>
              <el-radio-button value="mixed">混合</el-radio-button>
            </el-radio-group>
            <p v-if="contextMode === 'mixed'" class="field-tip">
              内嵌已勾选的当前任务、基础说明和根目录的 04-需求变更.md，其余仅列路径。
            </p>
          </el-form-item>

          <el-form-item v-if="contextMode !== 'paths'" label="内嵌正文上限（字符）">
            <el-input-number v-model="limit" :min="1" :precision="0" :step="1000" />
          </el-form-item>
          <el-form-item label="本次诉求">
            <el-input
              :model-value="sections.requestedWork"
              type="textarea"
              :rows="4"
              resize="vertical"
              show-word-limit
              placeholder="描述这次希望 Codex 完成什么"
              @update:model-value="edits.requestedWork = $event"
            />
            <small v-if="derived.origins.requestedWork" class="field-tip">
              {{ derived.origins.requestedWork }}
            </small>
          </el-form-item>

          <el-collapse class="configuration-collapse">
            <el-collapse-item title="自动提取的任务信息" name="sections">
              <el-form-item label="当前阶段">
                <el-input
                  :model-value="sections.currentStage"
                  type="textarea"
                  :rows="2"
                  @update:model-value="edits.currentStage = $event"
                />
                <small v-if="derived.origins.currentStage" class="field-tip">
                  {{ derived.origins.currentStage }}
                </small>
              </el-form-item>
              <el-form-item label="本期目标">
                <el-input
                  :model-value="sections.goals"
                  type="textarea"
                  :rows="4"
                  @update:model-value="edits.goals = $event"
                />
                <small v-if="derived.origins.goals" class="field-tip">
                  {{ derived.origins.goals }}
                </small>
              </el-form-item>
              <el-form-item label="明确不做">
                <el-input
                  :model-value="sections.outOfScope"
                  type="textarea"
                  :rows="3"
                  @update:model-value="edits.outOfScope = $event"
                />
                <small v-if="derived.origins.outOfScope" class="field-tip">
                  {{ derived.origins.outOfScope }}
                </small>
              </el-form-item>
              <el-form-item label="最新资料">
                <el-input
                  :model-value="sections.latestMaterials"
                  type="textarea"
                  :rows="3"
                  @update:model-value="edits.latestMaterials = $event"
                />
                <small v-if="derived.origins.latestMaterials" class="field-tip">
                  {{ derived.origins.latestMaterials }}
                </small>
              </el-form-item>
              <el-form-item label="技术约束">
                <el-input
                  :model-value="sections.constraints"
                  type="textarea"
                  :rows="3"
                  @update:model-value="edits.constraints = $event"
                />
                <small v-if="derived.origins.constraints" class="field-tip">
                  {{ derived.origins.constraints }}
                </small>
              </el-form-item>
              <el-form-item label="验收标准">
                <el-input
                  :model-value="sections.acceptance"
                  type="textarea"
                  :rows="3"
                  @update:model-value="edits.acceptance = $event"
                />
                <small v-if="derived.origins.acceptance" class="field-tip">
                  {{ derived.origins.acceptance }}
                </small>
              </el-form-item>
            </el-collapse-item>
            <el-collapse-item title="我的固定规则" name="rules">
              <el-input v-model="fixedRules" type="textarea" :rows="7" resize="vertical" />
              <p class="field-tip">每行一条，自动加入所有阶段的 Prompt，并保存在当前浏览器。</p>
            </el-collapse-item>
          </el-collapse>
        </el-form>
      </el-card>

      <PromptPreview
        v-model="generatedPrompt"
        :count="sourceCount"
        :stale="stale"
        :error="generationError"
        :busy="generating || exporting || store.loading"
        @copy="copyPrompt"
        @download="downloadPrompt"
      />
    </section>
  </main>
</template>

<script setup lang="ts">
import DocumentTree from "./components/DocumentTree.vue";
import TaskHeader from "./components/TaskHeader.vue";
import DocumentPreview from "./components/DocumentPreview.vue";
import { ElMessage, ElMessageBox } from "element-plus";
import PromptPreview from "./components/PromptPreview.vue";
import { collectSources, sourcePlan, resolveSections } from "@/utils/requirement/promptBuilder";
import { FolderOpened, MagicStick, RefreshLeft } from "@element-plus/icons-vue";
import {
  buildRequirementPrompt,
  DEFAULT_FIXED_RULES,
  extractRequirementSections,
  STAGE_DEFINITIONS,
  type ContextMode,
  type OperationPermission,
  type RequirementSections,
  type WorkStage,
} from "./utils";

import { computed, ref, watch, onMounted, onActivated, onDeactivated, onUnmounted } from "vue";
import { storeToRefs } from "pinia";
import { useRoute, useRouter } from "vue-router";
import { useRequirementStore, verifyFiles, readDocument } from "@/stores/requirement";
import { recommendDocuments } from "@/utils/requirement/documentClassifier";
import { writeClipboard } from "@/views/ai/assistant/clipboard";
defineOptions({ name: "RequirementAssistant" });

const SETTINGS_KEY = "requirement-assistant-settings:v1";
interface SavedSettings {
  stage?: WorkStage;
  permission?: OperationPermission;
  contextMode?: ContextMode;
  fixedRules?: string;
}

const folderInputRef = ref<HTMLInputElement>();
const store = useRequirementStore();
const { workspace, selected, current, sources } = storeToRefs(store);
const route = useRoute(),
  router = useRouter();
const routeId = computed(() => route.query.taskId);
const requirementPath = ref("");
const selectedStage = ref<WorkStage>("solution");
const permission = ref<OperationPermission>("readonly");
const contextMode = ref<ContextMode>("paths");
const fixedRules = ref(DEFAULT_FIXED_RULES);
const generatedPrompt = ref("");
const edits = ref<Partial<RequirementSections>>({});
const info = computed(() =>
  recommendDocuments(
    workspace.value?.documents.filter((d) => /\.md$/i.test(d.path)) ?? [],
    current.value
  )
);
const derived = computed(() =>
  resolveSections(
    selected.value,
    current.value,
    info.value.base,
    sources.value,
    edits.value,
    extractRequirementSections
  )
);
const sections = computed(() => {
  const result = { ...derived.value.values };
  result.requestedWork ||= STAGE_DEFINITIONS.find(
    (s) => s.value === selectedStage.value
  )!.defaultRequest;
  return result;
});
const generationError = ref("");
const original = ref("");
const edited = computed(() => generatedPrompt.value !== original.value);
const sourceCount = ref(0);
const limit = ref(30000);
const exporting = ref(false);
const previewPath = ref("");
const stale = ref(false);
const switching = ref(false);
const generating = ref(false);
let revision = 0;
watch(
  [
    limit,
    selected,
    current,
    sections,
    requirementPath,
    contextMode,
    permission,
    fixedRules,
    selectedStage,
  ],
  () => {
    revision++;
    generationError.value = "";
    stale.value = true;
  },
  { deep: true, flush: "sync" }
);
async function confirmLoss() {
  try {
    await ElMessageBox.confirm("此操作将替换当前编辑内容，是否继续？", "确认切换", {
      type: "warning",
    });
    return true;
  } catch {
    return false;
  }
}
async function selectTask(path: string) {
  const space = workspace.value;
  if (!space || switching.value) return;
  switching.value = true;
  try {
    const text = await readDocument(space, path);
    if ((Object.keys(edits.value).length || edited.value) && !(await confirmLoss())) return;
    if (!active || workspace.value !== space) return;
    edits.value = {};
    current.value = path;
    selected.value = [...new Set([...selected.value, path])];
    sources.value = new Map(sources.value).set(path, text);
  } catch (e) {
    if (workspace.value === space) ElMessage.error((e as Error).message);
  } finally {
    switching.value = false;
  }
}

function back() {
  router.push({
    name: "DevWorkbench",
    query: workspace.value?.id ? { taskId: workspace.value.id } : {},
  });
}
let active = false;
function clearForm() {
  previewPath.value = "";
  requirementPath.value = "";
  edits.value = {};
  generatedPrompt.value = original.value = "";
  sourceCount.value = 0;
  generationError.value = "";
}
async function open(input: string | File[], refresh = false) {
  clearForm();
  await store.open(input, refresh);
  if (active && workspace.value) requirementPath.value = workspace.value.root;
}
async function reload() {
  if ((Object.keys(edits.value).length || generatedPrompt.value) && !(await confirmLoss())) return;
  const id = routeId.value;
  if (typeof id === "string") void open(id, true);
}
function activate() {
  if (active) return;
  active = true;
  const id = routeId.value;
  if (id !== undefined) {
    void open(typeof id === "string" ? id : "");
  } else if (workspace.value?.id || (!workspace.value && (store.loading || store.error))) {
    clearForm();
    store.clear();
  }
}
function leave() {
  active = false;
  previewPath.value = "";
  revision++;
}
onActivated(activate);
onDeactivated(leave);
onUnmounted(leave);
function openFolderPicker() {
  folderInputRef.value?.click();
}
async function handleFolderChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = "";
  if (!files.length) return;
  if ((edited.value || Object.keys(edits.value).length) && !(await confirmLoss())) return;
  if (routeId.value !== undefined) await router.push({ name: "RequirementAssistant" });
  if (route.name === "RequirementAssistant" && routeId.value === undefined) await store.open(files);
}
watch(
  workspace,
  (space) => {
    clearForm();
    requirementPath.value = space?.root ?? "";
  },
  { flush: "sync" }
);
function handleStageChange(value: WorkStage) {
  const stage = STAGE_DEFINITIONS.find((s) => s.value === value)!;
  permission.value = stage.permission;
  edits.value.requestedWork = stage.defaultRequest;
}
async function generatePrompt() {
  const space = workspace.value;
  if (generating.value || exporting.value || store.loading) return;
  if (!space || !selected.value.length) return ElMessage.warning("请先勾选资料");
  if (!requirementPath.value.trim()) return ElMessage.warning("请填写需求目录路径");
  const token = revision;
  generating.value = true;
  try {
    if (edited.value && !(await confirmLoss())) return;
    if (token !== revision) return;
    stale.value = true;
    generationError.value = "";
    const plan = sourcePlan(selected.value, current.value, info.value.base, contextMode.value);
    const paths = plan.map((item) => item.path);
    await verifyFiles(space, paths);
    if (token !== revision) return;
    const embeddedSources = await collectSources(plan, limit.value, async (path) => {
      if (token !== revision) throw new Error("输入已变化");
      return readDocument(space, path);
    });
    if (token !== revision) return;
    const files = paths.map((path) => {
      const file = space.documents.find((d) => d.path === path)!;
      return { ...file, type: "md", size: file.size ?? 0 };
    });
    generatedPrompt.value = buildRequirementPrompt({
      requirementPath: requirementPath.value,
      repository: space.repository,
      files,
      taskDocument: "",
      embeddedSources,
      sections: sections.value,
      stage: selectedStage.value,
      permission: permission.value,
      contextMode: contextMode.value,
      request: sections.value.requestedWork,
      fixedRules: fixedRules.value,
    });
    original.value = generatedPrompt.value;
    sourceCount.value = paths.length;
    stale.value = false;
  } catch (e) {
    if (token === revision) generationError.value = (e as Error).message;
  } finally {
    generating.value = false;
  }
}
async function readyToExport() {
  const space = workspace.value;
  if (!space || stale.value || generating.value || exporting.value) return false;
  const token = revision;
  exporting.value = true;
  try {
    await verifyFiles(space, selected.value);
    return token === revision && !stale.value;
  } catch (e) {
    if (token === revision) {
      stale.value = true;
      generationError.value = (e as Error).message;
    }
    return false;
  } finally {
    exporting.value = false;
  }
}
async function copyPrompt(): Promise<void> {
  if (!(await readyToExport())) return;
  try {
    await writeClipboard(generatedPrompt.value);
    ElMessage.success("Prompt 已复制，可直接粘贴到对话框");
  } catch {
    ElMessage.error("复制失败，请手动选择预览内容复制");
  }
}

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

async function downloadPrompt() {
  if (!(await readyToExport())) return;
  const stageLabel =
    STAGE_DEFINITIONS.find((item) => item.value === selectedStage.value)?.label ?? "需求";
  const rootName = (
    workspace.value?.id ||
    workspace.value?.root.split(/[\\/]/).pop() ||
    "需求"
  ).replace(/[\\/:*?"<>|]/g, "-");
  const blob = new Blob([generatedPrompt.value], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${rootName}-${stageLabel}-${formatDate(new Date())}.md`;
  anchor.click();
  URL.revokeObjectURL(url);
  ElMessage.success("Prompt 文件已下载");
}

async function resetWorkspace(): Promise<void> {
  if (workspace.value || generatedPrompt.value) {
    try {
      await ElMessageBox.confirm(
        "确定清空当前目录和 Prompt 吗？固定规则会继续保留。",
        "重置工作台",
        {
          type: "warning",
          confirmButtonText: "重置",
          cancelButtonText: "取消",
        }
      );
    } catch {
      return;
    }
  }

  store.clear();
  clearForm();
  selectedStage.value = "solution";
  permission.value = "readonly";
  contextMode.value = "paths";
  if (routeId.value !== undefined) await router.push({ name: "RequirementAssistant" });
}

function loadSettings(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") as SavedSettings;
    if (STAGE_DEFINITIONS.some((item) => item.value === saved.stage)) {
      selectedStage.value = saved.stage!;
    }
    if (saved.permission === "readonly" || saved.permission === "writable") {
      permission.value = saved.permission;
    }
    if (
      saved.contextMode === "paths" ||
      saved.contextMode === "embedded" ||
      saved.contextMode === "mixed"
    ) {
      contextMode.value = saved.contextMode;
    }
    if (typeof saved.fixedRules === "string" && saved.fixedRules.trim()) {
      fixedRules.value = saved.fixedRules;
    }
  } catch {
    return;
  }
}

watch([selectedStage, permission, contextMode, fixedRules], () => {
  const settings: SavedSettings = {
    stage: selectedStage.value,
    permission: permission.value,
    contextMode: contextMode.value,
    fixedRules: fixedRules.value,
  };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* 浏览器禁用存储 */
  }
});

onMounted(() => {
  loadSettings();
  activate();
});
</script>

<style scoped lang="scss">
.requirement-assistant {
  min-height: 100%;
  padding: 24px;
  background:
    radial-gradient(circle at 90% 0%, rgb(124 92 255 / 10%), transparent 30%),
    var(--el-bg-color-page);
}

.hero-panel {
  display: flex;
  gap: 24px;
  align-items: flex-end;
  justify-content: space-between;
  padding: 30px 32px;
  color: #fff;
  background: linear-gradient(125deg, #25305f 0%, #5c4bd8 58%, #8d65f2 100%);
  border-radius: 18px;
  box-shadow: 0 16px 40px rgb(59 43 143 / 20%);

  h1 {
    margin: 4px 0 8px;
    font-size: 30px;
    line-height: 1.2;
  }
}

.eyebrow {
  margin: 0;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.16em;
  opacity: 0.7;
}

.hero-description {
  margin: 0;
  color: rgb(255 255 255 / 78%);
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.privacy-alert {
  margin-top: 18px;
  border: 0;
  border-radius: 12px;
}

.workspace-grid {
  display: grid;
  grid-template-columns: minmax(260px, 0.85fr) minmax(330px, 1.05fr) minmax(380px, 1.35fr);
  gap: 18px;
  align-items: start;
  margin-top: 18px;
}

.workspace-card {
  min-width: 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;

  :deep(.el-card__header) {
    padding: 20px 22px 16px;
    border-bottom-color: var(--el-border-color-extra-light);
  }

  :deep(.el-card__body) {
    padding: 20px 22px 22px;
  }
}

.card-title {
  display: flex;
  align-items: center;
}

.card-title {
  gap: 12px;

  h2 {
    margin: 0;
    font-size: 17px;
    color: var(--el-text-color-primary);
  }

  p {
    margin: 4px 0 0;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.step-number {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  font-weight: 700;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-radius: 10px;
}

.folder-input {
  display: none;
}

.folder-picker {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  padding: 24px 16px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: var(--el-fill-color-extra-light);
  border: 1px dashed var(--el-border-color);
  border-radius: 14px;
  transition: 0.2s ease;

  &:hover:not(:disabled) {
    color: var(--el-color-primary);
    background: var(--el-color-primary-light-9);
    border-color: var(--el-color-primary);
    transform: translateY(-1px);
  }

  &:disabled {
    cursor: wait;
    opacity: 0.7;
  }
}

.folder-icon {
  margin-bottom: 10px;
  font-size: 30px;
  color: var(--el-color-primary);
}

.folder-picker-title {
  font-size: 15px;
  font-weight: 600;
}

.folder-picker-description {
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.configuration-collapse {
  margin-top: 16px;
}
.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;

  :deep(.el-select) {
    width: 100%;
  }
}

.field-tip {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.preview-card {
  position: sticky;
  top: 16px;
}

@media (max-width: 1280px) {
  .workspace-grid {
    grid-template-columns: minmax(260px, 0.85fr) minmax(360px, 1.15fr);
  }

  .preview-card {
    position: static;
    grid-column: 1 / -1;
  }
}

@media (max-width: 760px) {
  .requirement-assistant {
    padding: 14px;
  }

  .hero-panel {
    flex-direction: column;
    align-items: stretch;
    padding: 24px;

    h1 {
      font-size: 26px;
    }
  }

  .hero-actions {
    .el-button {
      flex: 1;
    }
  }

  .workspace-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .preview-card {
    grid-column: auto;
  }

  .form-row {
    grid-template-columns: 1fr;
    gap: 0;
  }
}
</style>
