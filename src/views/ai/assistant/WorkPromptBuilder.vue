<template>
  <section class="quick-work" aria-label="常用工作">
    <strong>常用工作</strong>
    <button v-for="(item, i) in scenarios" :key="item.name" type="button" @click="open(i)">
      {{ item.name }}
    </button>
  </section>
  <el-dialog
    v-model="visible"
    :title="scene.name"
    width="min(960px, 94vw)"
    top="5vh"
    append-to-body
    :close-on-click-modal="false"
  >
    <div class="work-columns">
      <el-form label-position="top" @submit.prevent>
        <el-form-item v-for="key in scene.inputs" :key="key" :label="fields[key][0]">
          <el-input v-model="draft[key]" :placeholder="fields[key][1]" clearable />
        </el-form-item>
        <el-form-item :label="fields.material[0]">
          <el-input
            v-model="draft.material"
            type="textarea"
            :rows="5"
            :placeholder="fields.material[1]"
          />
        </el-form-item>
        <el-form-item :label="fields.extra[0]">
          <el-input
            v-model="draft.extra"
            type="textarea"
            :rows="2"
            :placeholder="fields.extra[1]"
          />
        </el-form-item>
      </el-form>
      <div class="preview">
        <strong>提示词预览</strong>
        <small>{{ prompt.length }} 字</small>
        <textarea ref="output" :value="prompt" readonly aria-label="提示词预览" />
        <small>仅在当前页面拼接文本，不读取本地文件，不调用 AI。刷新后草稿清空。</small>
      </div>
    </div>
    <template #footer>
      <div class="work-footer">
        <el-popconfirm title="清空当前场景的输入并恢复默认值？" @confirm="reset">
          <template #reference><el-button>重置</el-button></template>
        </el-popconfirm>
        <span>{{ hint }}</span>
        <el-button @click="visible = false">关闭</el-button>
        <el-button type="primary" :disabled="!!hint" :loading="copying" @click="copy">
          复制提示词
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onDeactivated, ref } from "vue";
import { ElMessage } from "element-plus";
import { writeClipboard } from "./clipboard";
import { buildPrompt, fields, scenarios, type Draft } from "./workPrompts";

const visible = ref(false);
const copying = ref(false);
const output = ref<HTMLTextAreaElement>();
const index = ref(0);
const drafts = ref<Draft[]>(scenarios.map((item) => ({ ...item.defaults })));
const scene = computed(() => scenarios[index.value]!);
const draft = computed(() => drafts.value[index.value]!);
const prompt = computed(() => buildPrompt(scene.value, draft.value));
const hint = computed(() => {
  const keys = scene.value.required;
  return keys?.length && !keys.some((key) => draft.value[key]?.trim())
    ? "请填写" + keys.map((key) => fields[key][0]).join("或")
    : "";
});

function open(i: number) {
  index.value = i;
  visible.value = true;
}

function reset() {
  drafts.value[index.value] = { ...scene.value.defaults };
}

async function copy() {
  if (copying.value || hint.value) return;
  copying.value = true;
  try {
    await writeClipboard(prompt.value);
    ElMessage.success("提示词已复制");
  } catch {
    output.value?.focus();
    output.value?.select();
    ElMessage.warning("自动复制失败，请按 Ctrl + C 复制选中的内容");
  } finally {
    copying.value = false;
  }
}

onDeactivated(() => {
  visible.value = false;
});
</script>

<style scoped>
.quick-work,
.work-footer {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.quick-work {
  margin-bottom: 16px;
  font-size: 14px;
}
.quick-work strong {
  margin-right: 8px;
}
.quick-work button {
  padding: 8px 13px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
}
.quick-work button:hover,
.quick-work button:focus-visible {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary-light-5);
}
.work-columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  max-height: 68vh;
  overflow: auto;
}
.work-columns :deep(.el-form-item) {
  margin-bottom: 12px;
}
.preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.preview textarea {
  flex: 1;
  min-height: 260px;
  padding: 16px;
  font: inherit;
  line-height: 1.75;
  color: var(--el-text-color-primary);
  resize: none;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}
.preview small,
.work-footer span {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.work-footer span {
  flex: 1;
  text-align: left;
}
.work-footer .el-button {
  margin: 0;
}
@media (max-width: 720px) {
  .work-columns {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .work-footer span {
    flex-basis: 100%;
    order: -1;
  }
}
</style>
