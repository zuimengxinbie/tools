<template>
  <el-drawer :model-value="!!path" title="资料预览" size="min(680px, 96vw)" @close="$emit('close')">
    <div class="reader-toolbar" :class="{ 'is-fullscreen': fullscreen }">
      <el-radio-group v-model="mode" size="small" aria-label="资料展示方式">
        <el-radio-button value="markdown">Markdown 预览</el-radio-button>
        <el-radio-button value="raw">原始文本</el-radio-button>
      </el-radio-group>
      <el-button size="small" :aria-pressed="fullscreen" @click="fullscreen = !fullscreen">
        {{ fullscreen ? "退出全屏" : "全屏阅读" }}
      </el-button>
    </div>
    <b>{{ path }}</b>
    <el-button link type="primary" @click="copy">复制路径</el-button>
    <el-alert v-if="error" type="error" :closable="false" :title="error">
      <el-button @click="load">重试</el-button>
    </el-alert>
    <p v-else-if="loading">正文加载中…</p>
    <div v-else :key="path + mode" class="document-reader" tabindex="0" aria-label="资料正文">
      <pre v-if="mode === 'raw'" class="raw-text">{{ text || "文档为空" }}</pre>
      <MarkdownContent v-else-if="text.trim()" :source="text" />
      <el-empty v-else description="文档为空" />
    </div>
  </el-drawer>
</template>
<script setup lang="ts">
import MarkdownContent from "./MarkdownContent.vue";
import { ref, watch } from "vue";
import { ElMessage } from "element-plus";
import { readDocument, type Workspace } from "@/stores/requirement";
import { writeClipboard } from "@/views/ai/assistant/clipboard";
const props = defineProps<{ space: Workspace; path: string; root: string }>();
const emit = defineEmits<{ close: []; invalid: [path: string] }>();
const text = ref(""),
  error = ref(""),
  loading = ref(false);
let token = 0;
async function load() {
  const id = ++token;
  text.value = error.value = "";
  if (!props.path) return;
  loading.value = true;
  try {
    const body = await readDocument(props.space, props.path);
    if (id === token) text.value = body;
  } catch (e) {
    if (id === token) {
      error.value = (e as Error).message;
      emit("invalid", props.path);
    }
  } finally {
    if (id === token) loading.value = false;
  }
}
watch(() => [props.path, props.space], load, { immediate: true });
async function copy() {
  try {
    await writeClipboard([props.root.replace(/[\\/]+$/, ""), props.path].filter(Boolean).join("/"));
    ElMessage.success("已复制路径");
  } catch {
    ElMessage.error("复制失败，请手动选择路径");
  }
}
const mode = ref<"markdown" | "raw">("markdown");
const fullscreen = ref(false);
watch(
  () => props.path,
  (path, previous) => {
    if (!path || !previous) {
      mode.value = "markdown";
      fullscreen.value = false;
    }
  }
);
</script>
<style scoped>
.reader-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
:global(.el-drawer:has(.reader-toolbar.is-fullscreen)) {
  width: 100vw !important;
  max-width: 100vw;
}
:global(.el-drawer__body:has(> .reader-toolbar)) {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  min-height: 0;
  overflow: hidden;
}
.reader-toolbar,
.document-reader {
  width: 100%;
  min-width: 0;
}
.document-reader {
  flex: 1;
  min-height: 0;
  margin-top: 12px;
  overflow: auto;
  overscroll-behavior: contain;
  border-top: 1px solid var(--el-border-color-lighter);
}
.raw-text {
  font:
    13px/1.75 Consolas,
    monospace;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
<style scoped>
pre {
  line-height: 1.7;
  white-space: pre-wrap;
}
pre,
b {
  overflow-wrap: anywhere;
}
</style>
