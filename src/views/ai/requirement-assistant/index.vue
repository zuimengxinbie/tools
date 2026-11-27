<template>
  <main class="requirement-assistant">
    <section class="hero-panel">
      <div>
        <p class="eyebrow">AI REQUIREMENT COPILOT</p>
        <h1>需求 Prompt 工作台</h1>
        <p class="hero-description">读取本地需求资料，快速生成边界清晰、可直接复制的协作文案。</p>
      </div>
      <div class="hero-actions">
        <el-button size="large" :icon="RefreshLeft" @click="resetWorkspace">重置</el-button>
        <el-button type="primary" size="large" :icon="MagicStick" @click="generatePrompt()">
          生成 Prompt
        </el-button>
      </div>
    </section>

    <el-alert class="privacy-alert" type="info" :closable="false" show-icon>
      <template #title>资料仅在当前浏览器中读取，不会上传到服务器。</template>
    </el-alert>

    <section class="workspace-grid">
      <el-card class="workspace-card material-card" shadow="never">
        <template #header>
          <div class="card-title">
            <span class="step-number">1</span>
            <div>
              <h2>需求资料</h2>
              <p>选择符合约定结构的需求目录</p>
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
          :disabled="readingFolder"
          @click="openFolderPicker"
        >
          <el-icon class="folder-icon"><FolderOpened /></el-icon>
          <span class="folder-picker-title">
            {{ readingFolder ? "正在读取目录…" : snapshot ? "重新选择需求目录" : "选择需求目录" }}
          </span>
          <span class="folder-picker-description">浏览器会请求读取所选目录中的文件</span>
        </button>

        <div v-if="snapshot" class="folder-summary">
          <div>
            <strong>{{ snapshot.rootName }}</strong>
            <span>{{ snapshot.files.length }} 个文件</span>
          </div>
          <el-tag :type="missingMaterialCount ? 'warning' : 'success'" effect="light">
            {{ missingMaterialCount ? `缺少 ${missingMaterialCount} 类资料` : "资料结构完整" }}
          </el-tag>
        </div>

        <div class="material-list">
          <div v-for="item in materialChecks" :key="item.key" class="material-item">
            <el-icon :class="item.matchedPaths.length ? 'status-success' : 'status-missing'">
              <CircleCheckFilled v-if="item.matchedPaths.length" />
              <WarningFilled v-else />
            </el-icon>
            <div>
              <strong>{{ item.label }}</strong>
              <span>
                {{
                  item.matchedPaths.length ? formatMatchCount(item.matchedPaths.length) : "未识别"
                }}
              </span>
            </div>
          </div>
        </div>

        <el-collapse v-if="snapshot?.files.length" class="file-collapse">
          <el-collapse-item :title="`查看全部文件（${snapshot.files.length}）`" name="files">
            <el-scrollbar max-height="240px">
              <ul class="file-list">
                <li v-for="file in snapshot.files" :key="file.path" :title="file.path">
                  <el-icon><Document /></el-icon>
                  <span>{{ file.path }}</span>
                </li>
              </ul>
            </el-scrollbar>
          </el-collapse-item>
        </el-collapse>
      </el-card>

      <el-card class="workspace-card configuration-card" shadow="never">
        <template #header>
          <div class="card-title">
            <span class="step-number">2</span>
            <div>
              <h2>任务配置</h2>
              <p>控制阶段、权限和上下文范围</p>
            </div>
          </div>
        </template>

        <el-form label-position="top">
          <el-form-item label="需求目录">
            <el-input
              v-model="requirementPath"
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
              <el-radio-button value="embedded">内嵌任务说明</el-radio-button>
            </el-radio-group>
          </el-form-item>

          <el-form-item label="本次诉求">
            <el-input
              v-model="requestText"
              type="textarea"
              :rows="4"
              resize="vertical"
              maxlength="1000"
              show-word-limit
              placeholder="描述这次希望 Codex 完成什么"
            />
          </el-form-item>

          <el-collapse class="configuration-collapse">
            <el-collapse-item title="自动提取的任务信息" name="sections">
              <el-form-item label="当前阶段">
                <el-input v-model="sections.currentStage" type="textarea" :rows="2" />
              </el-form-item>
              <el-form-item label="本期目标">
                <el-input v-model="sections.goals" type="textarea" :rows="4" />
              </el-form-item>
              <el-form-item label="明确不做">
                <el-input v-model="sections.outOfScope" type="textarea" :rows="3" />
              </el-form-item>
              <el-form-item label="最新资料">
                <el-input v-model="sections.latestMaterials" type="textarea" :rows="3" />
              </el-form-item>
              <el-form-item label="技术约束">
                <el-input v-model="sections.constraints" type="textarea" :rows="3" />
              </el-form-item>
              <el-form-item label="验收标准">
                <el-input v-model="sections.acceptance" type="textarea" :rows="3" />
              </el-form-item>
            </el-collapse-item>
            <el-collapse-item title="我的固定规则" name="rules">
              <el-input v-model="fixedRules" type="textarea" :rows="7" resize="vertical" />
              <p class="field-tip">每行一条，自动加入所有阶段的 Prompt，并保存在当前浏览器。</p>
            </el-collapse-item>
          </el-collapse>
        </el-form>
      </el-card>

      <el-card class="workspace-card preview-card" shadow="never">
        <template #header>
          <div class="preview-header">
            <div class="card-title">
              <span class="step-number">3</span>
              <div>
                <h2>Prompt 预览</h2>
                <p>{{ promptStats }}</p>
              </div>
            </div>
            <el-tag v-if="generatedPrompt" type="success" effect="plain">已生成</el-tag>
          </div>
        </template>

        <PromptPreview
          v-model="generatedPrompt"
          class="prompt-preview"
          type="textarea"
          resize="none"
          placeholder="选择需求目录并生成 Prompt 后，可在这里继续微调。"
        />

        <div class="preview-actions">
          <el-button :disabled="!generatedPrompt" :icon="Download" @click="downloadPrompt">
            下载 Markdown
          </el-button>
          <el-button
            type="primary"
            :disabled="!generatedPrompt"
            :icon="DocumentCopy"
            @click="copyPrompt"
          >
            复制 Prompt
          </el-button>
        </div>
      </el-card>
    </section>
  </main>
</template>

<script setup lang="ts">
import { ElMessage, ElMessageBox } from "element-plus";
import PromptPreview from "@/components/PromptPreview/index.vue";
import {
  CircleCheckFilled,
  Document,
  DocumentCopy,
  Download,
  FolderOpened,
  MagicStick,
  RefreshLeft,
  WarningFilled,
} from "@element-plus/icons-vue";
import {
  buildRequirementPrompt,
  DEFAULT_FIXED_RULES,
  detectMaterials,
  extractRequirementSections,
  readRequirementDirectory,
  STAGE_DEFINITIONS,
  type ContextMode,
  type OperationPermission,
  type RequirementDirectorySnapshot,
  type RequirementSections,
  type WorkStage,
} from "./utils";

defineOptions({ name: "RequirementAssistant" });

const SETTINGS_KEY = "requirement-assistant-settings:v1";
const EMPTY_SECTIONS: RequirementSections = {
  currentStage: "",
  goals: "",
  outOfScope: "",
  latestMaterials: "",
  constraints: "",
  acceptance: "",
  requestedWork: "",
};

interface SavedSettings {
  stage?: WorkStage;
  permission?: OperationPermission;
  contextMode?: ContextMode;
  fixedRules?: string;
}

const folderInputRef = ref<HTMLInputElement>();
const readingFolder = ref(false);
const snapshot = ref<RequirementDirectorySnapshot | null>(null);
const requirementPath = ref("");
const selectedStage = ref<WorkStage>("solution");
const permission = ref<OperationPermission>("readonly");
const contextMode = ref<ContextMode>("paths");
const requestText = ref(
  STAGE_DEFINITIONS.find((item) => item.value === "solution")!.defaultRequest
);
const fixedRules = ref(DEFAULT_FIXED_RULES);
const generatedPrompt = ref("");
const sections = reactive<RequirementSections>({ ...EMPTY_SECTIONS });

const materialChecks = computed(() => detectMaterials(snapshot.value?.files ?? []));
const missingMaterialCount = computed(
  () => materialChecks.value.filter((item) => item.matchedPaths.length === 0).length
);
const promptStats = computed(() => {
  if (!generatedPrompt.value) return "等待生成";
  const lineCount = generatedPrompt.value.split("\n").length;
  return `${generatedPrompt.value.length.toLocaleString("zh-CN")} 字符 · ${lineCount} 行`;
});

function openFolderPicker(): void {
  if (readingFolder.value) return;
  folderInputRef.value?.click();
}

async function handleFolderChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  if (!input.files?.length) return;

  readingFolder.value = true;
  try {
    const nextSnapshot = await readRequirementDirectory(input.files);
    snapshot.value = nextSnapshot;
    requirementPath.value = nextSnapshot.rootName;
    Object.assign(sections, extractRequirementSections(nextSnapshot.taskDocument));
    const definition = STAGE_DEFINITIONS.find((item) => item.value === selectedStage.value)!;
    requestText.value = sections.requestedWork || definition.defaultRequest;
    generatePrompt(false);

    if (!nextSnapshot.taskDocument) {
      ElMessage.warning("未识别到 00-任务说明.md，请手动补充任务信息");
    } else {
      ElMessage.success(`已读取 ${nextSnapshot.files.length} 个文件`);
    }
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "需求目录读取失败");
  } finally {
    readingFolder.value = false;
    input.value = "";
  }
}

function handleStageChange(value: WorkStage): void {
  const definition = STAGE_DEFINITIONS.find((item) => item.value === value);
  if (!definition) return;
  permission.value = definition.permission;
  requestText.value = definition.defaultRequest;
}

function generatePrompt(showMessage = true): void {
  if (!snapshot.value) {
    ElMessage.warning("请先选择需求目录");
    return;
  }
  if (!requirementPath.value.trim()) {
    ElMessage.warning("请填写需求目录路径");
    return;
  }

  generatedPrompt.value = buildRequirementPrompt({
    requirementPath: requirementPath.value,
    files: snapshot.value.files,
    taskDocument: snapshot.value.taskDocument,
    sections: { ...sections },
    stage: selectedStage.value,
    permission: permission.value,
    contextMode: contextMode.value,
    request: requestText.value,
    fixedRules: fixedRules.value,
  });
  if (showMessage) ElMessage.success("Prompt 已生成");
}

async function writeClipboard(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  try {
    if (!document.execCommand("copy")) throw new Error("copy failed");
  } finally {
    textarea.remove();
  }
}

async function copyPrompt(): Promise<void> {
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

function downloadPrompt(): void {
  const stageLabel =
    STAGE_DEFINITIONS.find((item) => item.value === selectedStage.value)?.label ?? "需求";
  const rootName = (snapshot.value?.rootName || "需求").replace(/[\\/:*?"<>|]/g, "-");
  const blob = new Blob([`${generatedPrompt.value}\n`], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${rootName}-${stageLabel}-${formatDate(new Date())}.md`;
  anchor.click();
  URL.revokeObjectURL(url);
  ElMessage.success("Prompt 文件已下载");
}

function formatMatchCount(count: number): string {
  return count === 1 ? "已识别" : `已识别 ${count} 项`;
}

async function resetWorkspace(): Promise<void> {
  if (snapshot.value || generatedPrompt.value) {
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

  snapshot.value = null;
  requirementPath.value = "";
  selectedStage.value = "solution";
  permission.value = "readonly";
  contextMode.value = "paths";
  requestText.value = STAGE_DEFINITIONS.find((item) => item.value === "solution")!.defaultRequest;
  generatedPrompt.value = "";
  Object.assign(sections, EMPTY_SECTIONS);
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
    if (saved.contextMode === "paths" || saved.contextMode === "embedded") {
      contextMode.value = saved.contextMode;
    }
    if (typeof saved.fixedRules === "string" && saved.fixedRules.trim()) {
      fixedRules.value = saved.fixedRules;
    }
    const definition = STAGE_DEFINITIONS.find((item) => item.value === selectedStage.value)!;
    requestText.value = definition.defaultRequest;
  } catch {
    localStorage.removeItem(SETTINGS_KEY);
  }
}

watch([selectedStage, permission, contextMode, fixedRules], () => {
  const settings: SavedSettings = {
    stage: selectedStage.value,
    permission: permission.value,
    contextMode: contextMode.value,
    fixedRules: fixedRules.value,
  };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
});

onMounted(loadSettings);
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
  flex-shrink: 0;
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

.card-title,
.preview-header {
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

.folder-summary {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-top: 18px;

  div {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  span {
    margin-top: 2px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.material-list {
  display: grid;
  gap: 8px;
  margin-top: 18px;
}

.material-item {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 10px 12px;
  background: var(--el-fill-color-lighter);
  border-radius: 10px;

  > div {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  strong {
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 13px;
    white-space: nowrap;
  }

  span {
    margin-top: 2px;
    font-size: 11px;
    color: var(--el-text-color-secondary);
  }
}

.status-success {
  color: var(--el-color-success);
}

.status-missing {
  color: var(--el-color-warning);
}

.file-collapse,
.configuration-collapse {
  margin-top: 16px;
  border-top: 0;
}

.file-list {
  padding: 0 4px;
  margin: 0;
  list-style: none;

  li {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 7px 0;
    color: var(--el-text-color-regular);

    span {
      overflow: hidden;
      text-overflow: ellipsis;
      font-size: 12px;
      white-space: nowrap;
    }
  }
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

.preview-header {
  justify-content: space-between;
}

.prompt-preview {
  display: block;

  :deep(.el-textarea__inner) {
    height: clamp(520px, calc(100vh - 330px), 760px);
    padding: 16px;
    font-family: "Cascadia Code", Consolas, "Microsoft YaHei", monospace;
    font-size: 13px;
    line-height: 1.7;
    background: var(--el-fill-color-extra-light);
    border-radius: 12px;
    box-shadow: none;
  }
}

.preview-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

@media (max-width: 1280px) {
  .workspace-grid {
    grid-template-columns: minmax(260px, 0.85fr) minmax(360px, 1.15fr);
  }

  .preview-card {
    position: static;
    grid-column: 1 / -1;
  }

  .prompt-preview :deep(.el-textarea__inner) {
    height: 520px;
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

  .preview-actions {
    .el-button {
      flex: 1;
    }
  }
}
</style>
