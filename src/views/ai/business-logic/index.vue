<template>
  <main class="workspace">
    <header>
      <el-tag>双图模式</el-tag>
      <h1>业务逻辑分析助手</h1>
    </header>
    <p>填写脱敏资料，将提示词复制给 AI，再粘贴返回的 JSON。页面仅在本地处理，刷新后清空。</p>
    <div class="columns">
      <el-card shadow="never">
        <template #header><b>01 整理业务资料</b></template>
        <el-form label-position="top" @submit.prevent>
          <el-form-item label="业务主题">
            <el-input v-model="topic" placeholder="例如口令助力活动" />
          </el-form-item>
          <el-form-item label="分析重点">
            <el-input v-model="focus" placeholder="默认分析主流程、分支、接口状态及异常" />
          </el-form-item>
          <el-form-item label="业务资料" required>
            <el-input
              v-model="material"
              type="textarea"
              :rows="7"
              placeholder="粘贴需求、代码片段、接口样例，或提供外部 AI 可访问的项目路径"
            />
          </el-form-item>
        </el-form>
        <el-button type="primary" :loading="busy" :disabled="!material.trim()" @click="copy">
          复制分析提示词
        </el-button>
        <el-collapse v-model="opened">
          <el-collapse-item title="查看生成的提示词" name="prompt">
            <el-input type="textarea" readonly :rows="9" :model-value="prompt" />
          </el-collapse-item>
        </el-collapse>
      </el-card>
      <el-card shadow="never">
        <template #header><b>02 校验 AI 返回结果</b></template>
        <el-input
          v-model="raw"
          type="textarea"
          :rows="15"
          aria-label="分析结果 JSON"
          placeholder="粘贴 JSON 对象，支持 Markdown 代码块。也可以载入示例体验导图。"
        />
        <div class="actions">
          <el-button type="primary" :disabled="!raw.trim()" @click="validate">
            校验并生成图表
          </el-button>
          <el-button @click="demo">体验双图示例</el-button>
        </div>
        <el-alert v-if="error" :title="error" type="error" :closable="false" />
        <el-alert
          v-else-if="result"
          :title="
            '校验通过，共 ' + result.count + ' 个业务节点 · ' + result.stepCount + ' 个执行步骤'
          "
          type="success"
          :closable="false"
        />
      </el-card>
    </div>
    <el-card shadow="never">
      <template #header>
        <div class="toolbar">
          <el-radio-group v-model="mode">
            <el-radio-button value="map">业务逻辑思维导图</el-radio-button>
            <el-radio-button value="flow">代码执行流程图</el-radio-button>
          </el-radio-group>
          <template v-if="result">
            <template v-if="mode === 'map'">
              <el-button @click="setLevel(1)">一级概览</el-button>
              <el-button @click="setLevel(8)">全部展开</el-button>
              <el-checkbox v-model="details">显示说明与出处</el-checkbox>
            </template>
            <el-button-group>
              <el-button :disabled="zoom <= 20" @click="zoom -= 10">缩小</el-button>
              <el-button @click="zoom = 100">{{ zoom }}%</el-button>
              <el-button :disabled="zoom >= 180" @click="zoom += 10">放大</el-button>
            </el-button-group>
          </template>
        </div>
      </template>
      <el-empty
        v-if="!result"
        description="粘贴分析结果，或点击「体验双图示例」"
        :image-size="72"
      />
      <el-empty
        v-else-if="mode === 'flow' && !result.flow"
        description="旧数据只有业务分类。请将补充提示词发送给能读取源码的 AI，再粘贴完整结果。"
      >
        <el-button type="primary" @click="supplement">复制补充流程提示词</el-button>
      </el-empty>
      <template v-else>
        <small>
          {{
            mode === "map"
              ? "点击分支标题展开或收起 · 横向滚动查看各模块"
              : "从上往下阅读 · 黄色为条件判断，绿色为终止路径，汇合线表示继续执行"
          }}
        </small>
        <div :key="revision + '-' + mode" class="map">
          <div class="drawing" :style="{ zoom: zoom / 100 }">
            <LogicBranch
              v-if="mode === 'map'"
              :level="0"
              :limit="limit"
              :details="details"
              :node="result.root"
            />
            <ExecutionFlow v-else-if="result.flow" :steps="result.flow" />
          </div>
        </div>
      </template>
    </el-card>
  </main>
</template>
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { writeClipboard } from "@/views/ai/assistant/clipboard";
import ExecutionFlow from "./ExecutionFlow.vue";
import LogicBranch from "./LogicBranch.vue";
import { example, makePrompt, parseAnalysis } from "./logic";
defineOptions({ name: "BusinessLogicAssistant" });
const topic = ref(""),
  focus = ref(""),
  material = ref(""),
  raw = ref("");
const busy = ref(false),
  opened = ref<string[]>([]);
const prompt = computed(() => makePrompt(topic.value, material.value, focus.value));
const result = ref<ReturnType<typeof parseAnalysis>>();
const mode = ref("map"),
  zoom = ref(100),
  limit = ref(1),
  details = ref(false);
function setLevel(n: number) {
  limit.value = n;
  revision.value++;
}
async function supplement() {
  try {
    await writeClipboard(
      prompt.value +
        "\n保留下列原始业务树，依据可访问源码补充 flow，返回包含 version、root 和 flow 的完整 JSON。\n" +
        JSON.stringify({ version: "1.0", root: result.value?.root })
    );
    ElMessage.success("已复制，包含原业务树，请确认脱敏后发送");
  } catch {
    ElMessage.error("复制失败，请使用上方完整提示词重新生成");
  }
}
const revision = ref(0),
  error = ref("");
watch(
  raw,
  () => {
    result.value = undefined;
    error.value = "";
  },
  { flush: "sync" }
);
async function copy() {
  if (busy.value || !material.value.trim()) return;
  busy.value = true;
  try {
    await writeClipboard(prompt.value);
    ElMessage.success("已复制，请发送给 AI");
  } catch {
    opened.value = ["prompt"];
    ElMessage.warning("复制失败，请手动复制展开的提示词");
  } finally {
    busy.value = false;
  }
}
function validate() {
  try {
    result.value = parseAnalysis(raw.value);
    setLevel(result.value.count > 40 ? 1 : 8);
    zoom.value = 100;
    error.value = "";
  } catch (e) {
    result.value = undefined;
    error.value = (e as Error).message;
  }
}
async function demo() {
  if (
    raw.value.trim() &&
    !(await ElMessageBox.confirm("载入示例将替换当前 JSON，是否继续？", "载入示例").then(
      () => true,
      () => false
    ))
  )
    return;
  raw.value = JSON.stringify(example, null, 2);
  validate();
}
</script>
<style scoped>
.workspace {
  padding: 22px;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color-page);
}
header,
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}
h1 {
  margin: 0;
  font-size: 22px;
}
p,
small {
  line-height: 1.7;
  color: var(--el-text-color-regular);
}
.columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 16px;
}
.actions,
.el-collapse {
  margin: 16px 0 0;
}
.actions .el-button {
  margin: 0;
}
.el-alert {
  margin-top: 12px;
  overflow-wrap: anywhere;
}
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}
.toolbar .el-button + .el-button {
  margin-left: 0;
}
.map {
  max-height: 72vh;
  margin-top: 12px;
  overflow: auto;
  background: radial-gradient(var(--el-border-color) 1px, transparent 1px) 0 0/18px 18px;
  --tone: #386bc4;
}
.drawing {
  width: max-content;
  padding: 32px;
  margin: auto;
}
@media (max-width: 850px) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
  .workspace {
    padding: 10px;
  }
}
</style>
