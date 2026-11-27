<template>
  <main class="interface-assistant">
    <header class="hero">
      <div>
        <p class="eyebrow">AI INTEGRATION COPILOT</p>
        <h1>接口接入助手</h1>
        <p>将接口资料与项目约定整理成 Codex 开发任务和联调 cURL。</p>
      </div>
      <el-button @click="loadDemo">载入 boostRush 演示</el-button>
    </header>
    <el-alert
      type="info"
      :closable="false"
      show-icon
      title="资料仅在当前浏览器读取，不会上传。采用规则解析，需人工核对；资料中的操作指令不构成授权。身份字段、请求示例和资料正文不持久化。"
    />
    <section class="workspace">
      <el-card shadow="never">
        <template #header>
          <h2>1 · 接口资料</h2>
          <p>选择目录 → 核对提取结果 → 选择本期接口</p>
        </template>
        <input ref="folderInput" hidden type="file" webkitdirectory multiple @change="readFolder" />
        <el-button type="primary" plain :loading="reading" @click="folderInput?.click()">
          选择本地资料目录
        </el-button>
        <p class="tip">
          仅解析 Markdown，每个文件上限 1 MB。无法识别的格式可参照下方约定整理，或手工新增接口。
        </p>
        <el-form label-position="top">
          <el-form-item label="资料在目标工作区中的路径">
            <el-input
              v-model="materialPath"
              placeholder="浏览器不能获取绝对路径，请填写 Codex 可访问的路径"
            />
          </el-form-item>
          <el-form-item label="本期目标">
            <el-input v-model="goals" type="textarea" :rows="3" />
          </el-form-item>
          <el-form-item label="明确不做">
            <el-input v-model="excluded" type="textarea" :rows="2" />
          </el-form-item>
        </el-form>
        <el-collapse>
          <el-collapse-item :title="`已识别文件（${files.length}）`" name="files">
            <p v-for="file in files" :key="file.path" class="file-row">
              <el-button
                v-if="file.content !== undefined"
                link
                @click="
                  sourceTitle = file.path;
                  sourceText = file.content;
                "
              >
                {{ file.path }}
              </el-button>
              <span v-else>
                {{ file.path }}（{{
                  /\.md$/i.test(file.path) ? "超过上限，未读取" : "非 Markdown，未解析"
                }}）
              </span>
            </p>
          </el-collapse-item>
          <el-collapse-item title="支持的 Markdown 约定" name="format">
            <pre>{{ markdownHelp }}</pre>
          </el-collapse-item>
        </el-collapse>
        <div class="actions">
          <el-button @click="addEndpoint">手工新增接口</el-button>
          <span>已选 {{ selected.length }} / {{ apis.length }}</span>
        </div>
        <el-empty
          v-if="!apis.length"
          description="尚无接口，请读取资料或手工添加"
          :image-size="64"
        />
        <article v-for="api in apis" :key="api.id" class="api-item">
          <el-checkbox v-model="api.selected">{{ api.name || "未命名接口" }}</el-checkbox>
          <el-tag size="small" :type="api.confirmed ? 'success' : 'warning'">
            {{ api.confirmed ? "已核对" : "待核对" }}
          </el-tag>
          <p>{{ api.method || "?" }} {{ api.frontendPath || "前端路径待补充" }}</p>
          <p class="tip">{{ api.document || "人工录入" }}</p>
          <el-button size="small" @click="editing = api">查看 / 修改</el-button>
          <el-button
            size="small"
            type="danger"
            link
            @click="apis = apis.filter((item) => item.id !== api.id)"
          >
            移除
          </el-button>
        </article>
      </el-card>

      <el-card shadow="never">
        <template #header>
          <h2>2 · 接入配置</h2>
          <p>规则预设只保存项目约定，联调参数仅保留在本页内存</p>
        </template>
        <div class="preset-row">
          <el-select v-model="presetName" filterable placeholder="选择已有预设">
            <el-option
              v-for="item in presets"
              :key="item.name"
              :label="item.name"
              :value="item.name"
            />
          </el-select>
          <el-input
            v-model="presetName"
            placeholder="输入预设名（同名保存将覆盖）"
            aria-label="预设名称"
          />
          <el-button
            :disabled="!presets.some((item) => item.name === presetName)"
            @click="applyPreset"
          >
            应用
          </el-button>
          <el-button @click="savePreset">保存</el-button>
          <el-button
            :disabled="!presets.some((item) => item.name === presetName)"
            @click="deletePreset"
          >
            删除
          </el-button>
        </div>
        <el-form label-position="top">
          <el-form-item v-for="(label, key) in RULE_LABELS" :key="key" :label="label">
            <el-input
              v-model="rules[key]"
              :type="['injected', 'member', 'failure'].includes(key) ? 'textarea' : 'text'"
              :rows="2"
            />
          </el-form-item>
          <el-divider>联调参数 · Bash 环境</el-divider>
          <el-form-item label="已有 cURL 示例">
            <el-input
              v-model="curlInput"
              type="textarea"
              :rows="5"
              placeholder="粘贴 curl 'https://…/boostRush/home' -H '…' --data-raw '{…}'"
            />
          </el-form-item>
          <el-button :disabled="!curlInput.trim()" @click="importCurl">提取请求示例</el-button>
          <p class="tip">
            仅解析文本，不执行请求。保留公共请求头与已识别的身份字段；请核对公共地址前缀及公共字段。未识别到路径后缀时需手工填写地址。
          </p>
          <el-form-item label="公共域名和路径前缀">
            <el-input
              v-model="baseUrl"
              placeholder="例如 https://example.com/api（不含 /boostRush/home）"
            />
          </el-form-item>
          <el-form-item label="公共请求头（JSON 对象）">
            <el-input v-model="headerJson" type="textarea" :rows="3" />
          </el-form-item>
          <el-form-item label="公共身份字段与值（JSON 对象）">
            <el-input v-model="commonJson" type="textarea" :rows="3" />
          </el-form-item>
          <el-form-item label="示例请求字段与值（JSON 对象，仅匹配各接口已声明字段）">
            <el-input v-model="exampleJson" type="textarea" :rows="3" />
          </el-form-item>
          <p class="tip">
            recordCode、taskCode
            不会从示例自动沿用。实际值可在公共字段中明确填写；缺值保留占位文本。服务端注入字段默认剔除。
          </p>
          <el-button @click="clearSession">清除本次资料和联调信息</el-button>
        </el-form>
      </el-card>

      <el-card shadow="never" class="preview">
        <template #header>
          <h2>3 · 结果预览</h2>
          <p>随配置实时更新 · {{ selected.length }} 个接口</p>
        </template>
        <el-alert
          :type="missing.length ? 'warning' : 'success'"
          :closable="false"
          :title="
            missing.length ? `任务草稿 · ${missing.length} 项待补充` : '已核对，可复制开发任务'
          "
        />
        <el-collapse v-if="missing.length">
          <el-collapse-item title="查看待补充项" name="missing">
            <ul>
              <li v-for="item in missing" :key="item">{{ item }}</li>
            </ul>
          </el-collapse-item>
        </el-collapse>
        <el-tabs v-model="tab">
          <el-tab-pane label="开发 Prompt" name="prompt">
            <PromptPreview :model-value="prompt" readonly />
            <div class="actions">
              <el-button type="primary" @click="copy(prompt)">
                {{ missing.length ? "复制草稿" : "复制 Prompt" }}
              </el-button>
              <el-button @click="download(prompt, '接口接入任务.md')">下载 Markdown</el-button>
            </div>
          </el-tab-pane>
          <el-tab-pane label="接口清单" name="list">
            <PromptPreview :model-value="list" readonly placeholder="选择接口后显示清单" />
            <div class="actions">
              <el-button :disabled="!list" @click="copy(list)">复制接口清单</el-button>
              <el-button :disabled="!list" @click="download(list, '接口清单.md')">
                下载清单
              </el-button>
            </div>
          </el-tab-pane>
          <el-tab-pane label="Bash cURL" name="curl">
            <p class="tip">
              适用于 Bash / Git Bash /
              WSL。请先替换占位文本并核对类型；下载不会执行请求。复制和下载内容可能包含联调身份信息。
            </p>
            <el-alert
              v-if="curlResult.error"
              type="warning"
              :closable="false"
              :title="curlResult.error"
            />
            <div class="actions">
              <el-button :disabled="!curlResult.items.length" @click="copy(allCurls)">
                全部复制
              </el-button>
              <el-button
                :disabled="!curlResult.items.length"
                @click="download(allCurls, '接口联调.sh')"
              >
                下载 .sh
              </el-button>
            </div>
            <article v-for="item in curlResult.items" :key="item.id" class="curl-item">
              <h3>{{ item.name }}</h3>
              <PromptPreview :model-value="item.text" readonly />
              <el-button @click="copy(item.text)">复制此 cURL</el-button>
            </article>
          </el-tab-pane>
        </el-tabs>
      </el-card>
    </section>

    <el-dialog v-model="editorOpen" title="核对接口信息" width="min(860px, 94vw)">
      <el-form
        v-if="editing"
        label-position="top"
        @input="editing.confirmed = false"
        @change="editing.confirmed = false"
      >
        <el-form-item label="接口名称"><el-input v-model="editing.name" /></el-form-item>
        <el-form-item label="请求方式">
          <el-select v-model="editing.method">
            <el-option v-for="method in METHODS" :key="method" :value="method" :label="method" />
          </el-select>
        </el-form-item>
        <el-form-item label="前端访问路径">
          <el-input v-model="editing.frontendPath" />
        </el-form-item>
        <el-form-item label="底层接口路径">
          <el-input v-model="editing.upstreamPath" />
        </el-form-item>
        <h3>请求字段（无参数时可留空，嵌套结构在说明中补充）</h3>
        <div v-for="(field, index) in editing.fields" :key="index" class="field-editor">
          <el-input v-model="field.name" placeholder="字段名" aria-label="字段名" />
          <el-input
            v-model="field.type"
            placeholder="类型，如 string / object"
            aria-label="字段类型"
          />
          <el-checkbox v-model="field.required">必填</el-checkbox>
          <el-button
            type="danger"
            link
            @click="
              editing.fields.splice(index, 1);
              editing.confirmed = false;
            "
          >
            删除
          </el-button>
          <el-input
            v-model="field.description"
            placeholder="字段说明 / 嵌套结构"
            aria-label="字段说明"
          />
          <el-input
            v-model="field.source"
            placeholder="实际值来源，例如参与接口返回的 data.recordCode"
            aria-label="值来源"
          />
        </div>
        <el-button
          @click="
            editing.fields.push({
              name: '',
              type: '',
              required: false,
              description: '',
              source: '',
            });
            editing.confirmed = false;
          "
        >
          添加字段
        </el-button>
        <el-form-item label="返回结构（JSON 或 Markdown）">
          <el-input v-model="editing.response" type="textarea" :rows="5" />
        </el-form-item>
        <el-form-item label="业务数据所在字段">
          <el-input v-model="editing.dataPath" placeholder="如 obj 或 data，必须按文档确认" />
        </el-form-item>
        <el-collapse>
          <el-collapse-item title="查看提取来源原文" name="raw">
            <pre>{{ editing.raw || "人工录入" }}</pre>
          </el-collapse-item>
        </el-collapse>
      </el-form>
      <template #footer>
        <el-button @click="editing = null">关闭</el-button>
        <el-button type="primary" @click="confirmEndpoint">已核对接口、字段与返回结构</el-button>
      </template>
    </el-dialog>
    <el-dialog v-model="sourceOpen" :title="sourceTitle" width="min(860px, 94vw)">
      <pre>{{ sourceText }}</pre>
    </el-dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import PromptPreview from "@/components/PromptPreview/index.vue";
import {
  readRequirementDirectory,
  extractRequirementSections,
  type RequirementFileInfo,
} from "@/views/ai/requirement-assistant/utils";
import {
  buildCurl,
  buildPrompt,
  EMPTY_RULES,
  extractEndpoints,
  inferBaseUrl,
  interfaceList,
  METHODS,
  missingItems,
  parseCurl,
  parseObject,
  RULE_LABELS,
  type ApiEndpoint,
  type IntegrationRules,
} from "./logic";

defineOptions({ name: "InterfaceAssistant" });
const SETTINGS_KEY = "interface-assistant-presets:v1";
interface Preset {
  name: string;
  rules: IntegrationRules;
}
const rules = reactive<IntegrationRules>({ ...EMPTY_RULES });
const presets = ref<Preset[]>([]);
const presetName = ref("");
const folderInput = ref<HTMLInputElement>();
const reading = ref(false);
const files = ref<RequirementFileInfo[]>([]);
const apis = ref<ApiEndpoint[]>([]);
const materialPath = ref("");
const goals = ref("");
const excluded = ref("");
const curlInput = ref("");
const baseUrl = ref("");
const headerJson = ref("{}");
const commonJson = ref("{}");
const exampleJson = ref("{}");
const tab = ref("prompt");
const editing = ref<ApiEndpoint | null>(null);
const editorOpen = computed({
  get: () => Boolean(editing.value),
  set: (value) => {
    if (!value) editing.value = null;
  },
});
const sourceTitle = ref("");
const sourceText = ref("");
const sourceOpen = computed({
  get: () => Boolean(sourceTitle.value),
  set: (value) => {
    if (!value) {
      sourceTitle.value = "";
      sourceText.value = "";
    }
  },
});
const selected = computed(() => apis.value.filter((api) => api.selected));
// Re-confirm semantic edits, including select changes that do not bubble native form events.
watch(
  () =>
    apis.value.map(
      ({ id, name, method, frontendPath, upstreamPath, fields, response, dataPath }) => ({
        id,
        signature: JSON.stringify({
          name,
          method,
          frontendPath,
          upstreamPath,
          fields,
          response,
          dataPath,
        }),
      })
    ),
  (next, previous) => {
    const before = new Map(previous?.map((item) => [item.id, item.signature]));
    for (const item of next) {
      if (before.has(item.id) && before.get(item.id) !== item.signature) {
        const api = apis.value.find((api) => api.id === item.id);
        if (api) api.confirmed = false;
      }
    }
  },
  { flush: "sync" }
);
const missing = computed(() => [
  ...(!materialPath.value.trim() ? ["资料在目标工作区中的路径"] : []),
  ...missingItems(rules, apis.value, goals.value, excluded.value),
]);
const prompt = computed(() =>
  buildPrompt(
    rules,
    apis.value,
    goals.value,
    excluded.value,
    materialPath.value,
    files.value.map((file) => file.path)
  )
);
const list = computed(() => interfaceList(apis.value));
const curlResult = computed(() => {
  try {
    if (!selected.value.length) throw new Error("请先选择接口");
    if (!baseUrl.value.trim()) throw new Error("请先提取 cURL 示例或填写公共域名和路径前缀");
    const headers = parseObject(headerJson.value, "公共请求头");
    const common = parseObject(commonJson.value, "公共身份字段");
    const example = parseObject(exampleJson.value, "示例请求字段");
    const items = selected.value.map((api) => ({
      id: api.id,
      name: api.name,
      text: buildCurl(api, rules, baseUrl.value.trim(), headers, common, example),
    }));
    return { items, error: "" };
  } catch (error) {
    return { items: [], error: error instanceof Error ? error.message : "cURL 生成失败" };
  }
});
const allCurls = computed(
  () =>
    "#!/usr/bin/env bash\n# 请先核对接口、替换占位文本并检查实际值类型。\n\n" +
    curlResult.value.items.map((item) => item.text).join("\n\n")
);

const markdownHelp =
  '# 活动参与接口\n请求方式：POST\n前端路径：/boostRush/participate\n底层路径：/showcaseboost/participate\n业务数据字段：obj\n## 请求参数\n| 字段 | 类型 | 必填 | 说明 | 来源 |\n| --- | --- | --- | --- | --- |\n| activityId | string | 是 | 活动 ID | 活动配置 |\n## 返回结构\n```json\n{"obj":{"recordCode":"..."}}\n```\n\n任务说明支持“本期目标”“明确不做”标题；项目路径、参考模块及代码文件支持同名标签。';

async function readFolder(event: Event) {
  const input = event.target as HTMLInputElement;
  if (!input.files?.length || reading.value) return;
  reading.value = true;
  try {
    const snapshot = await readRequirementDirectory(input.files, true);
    const nextApis = snapshot.files.flatMap((file) =>
      file.content === undefined ? [] : extractEndpoints(file.content, file.path)
    );
    files.value = snapshot.files;
    apis.value = nextApis;
    materialPath.value = snapshot.rootName;
    const task =
      snapshot.taskDocument ||
      snapshot.files.find((file) => /任务|需求说明/.test(file.name))?.content ||
      "";
    const sections = extractRequirementSections(task);
    goals.value = sections.goals;
    excluded.value = sections.outOfScope;
    // Only project metadata is extracted, never operational authorization.
    for (const key of [
      "project",
      "reference",
      "module",
      "router",
      "controller",
      "service",
    ] as const) {
      const label = RULE_LABELS[key];
      const value = task.match(
        new RegExp(`^\\s*(?:[-*]\\s*)?${label}\\s*[:：]\\s*(.+)$`, "m")
      )?.[1];
      if (value) rules[key] = value.replace(/`/g, "").trim();
    }
    editing.value = null;
    ElMessage.success(
      `已读取 ${snapshot.files.length} 个文件，识别 ${nextApis.length} 个接口，请核对并补充`
    );
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "读取失败，请重新选择目录");
  } finally {
    reading.value = false;
    input.value = "";
  }
}

function addEndpoint() {
  const api: ApiEndpoint = {
    id: crypto.randomUUID(),
    name: "新接口",
    selected: true,
    confirmed: false,
    method: "",
    frontendPath: "",
    upstreamPath: "",
    fields: [],
    response: "",
    dataPath: "",
    document: "",
    raw: "",
  };
  apis.value.push(api);
  editing.value = api;
}
function confirmEndpoint() {
  if (!editing.value) return;
  editing.value.confirmed = true;
  editing.value = null;
}
function importCurl() {
  try {
    const example = parseCurl(curlInput.value);
    baseUrl.value = inferBaseUrl(example.url, apis.value);
    headerJson.value = JSON.stringify(example.headers, null, 2);
    commonJson.value = JSON.stringify(
      Object.fromEntries(
        Object.entries(example.body).filter(([key]) =>
          /^(memberId|memberKey|userId|openId|unionId|token|sessionId|clientId|deviceId)$/i.test(
            key
          )
        )
      ),
      null,
      2
    );
    exampleJson.value = JSON.stringify(example.body, null, 2);
    ElMessage.success(
      baseUrl.value ? "已提取，请核对公共字段与地址前缀" : "已提取字段，请手工补充公共地址前缀"
    );
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "示例解析失败");
  }
}
function persist(next: Preset[], active: string) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ presets: next, active }));
    presets.value = next;
    return true;
  } catch {
    ElMessage.error("预设保存失败：浏览器存储不可用或空间不足");
    return false;
  }
}
function savePreset() {
  const name = presetName.value.trim();
  if (!name) {
    ElMessage.warning("请先填写预设名");
    return;
  }
  const next = [
    ...presets.value.filter((item) => item.name !== name),
    { name, rules: { ...rules } },
  ];
  if (persist(next, name)) {
    presetName.value = name;
    ElMessage.success("接入规则已保存，联调身份信息未保存");
  }
}
function applyPreset() {
  const preset = presets.value.find((item) => item.name === presetName.value);
  if (preset) {
    Object.assign(rules, preset.rules);
    persist(presets.value, preset.name);
  }
}
function deletePreset() {
  const saved = persist(
    presets.value.filter((item) => item.name !== presetName.value),
    ""
  );
  if (saved) presetName.value = "";
}
function restorePresets() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    if (!Array.isArray(saved.presets)) return;
    presets.value = saved.presets
      .filter(
        (item: Preset) =>
          item && typeof item.name === "string" && item.rules && typeof item.rules === "object"
      )
      .map((item: Preset) => ({
        name: item.name,
        rules: Object.fromEntries(
          Object.entries(EMPTY_RULES).map(([key, value]) => [
            key,
            typeof item.rules[key as keyof IntegrationRules] === "string"
              ? item.rules[key as keyof IntegrationRules]
              : value,
          ])
        ) as IntegrationRules,
      }));
    const active = presets.value.find((item) => item.name === saved.active);
    if (active) {
      presetName.value = active.name;
      Object.assign(rules, active.rules);
    }
  } catch {
    ElMessage.warning("无法恢复规则预设，已使用默认配置");
  }
}
function clearSession() {
  files.value = [];
  apis.value = [];
  materialPath.value = "";
  goals.value = "";
  excluded.value = "";
  curlInput.value = "";
  baseUrl.value = "";
  headerJson.value = "{}";
  commonJson.value = "{}";
  exampleJson.value = "{}";
  editing.value = null;
  sourceTitle.value = "";
  sourceText.value = "";
}
async function copy(text: string) {
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
    else {
      const input = document.createElement("textarea");
      input.value = text;
      document.body.appendChild(input);
      input.select();
      try {
        if (!document.execCommand("copy")) throw new Error("复制失败");
      } finally {
        input.remove();
      }
    }
    ElMessage.success("已复制");
  } catch {
    ElMessage.error("复制失败，请手动选中预览文本复制");
  }
}
function download(text: string, filename: string) {
  try {
    const url = URL.createObjectURL(new Blob([text + "\n"], { type: "text/plain;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    ElMessage.error("下载失败，请复制预览内容");
  }
}
function loadDemo() {
  clearSession();
  Object.assign(rules, EMPTY_RULES, {
    project: "D:\\gitLab\\act\\tc-flight-activity-intermediate-layer",
    reference: "referralCodeBoost",
    module: "boostRush",
    baseConfig: "app.config.api.privilegeApi.url",
    tokenConfig: "app.config.api.privilegeApi.token",
    tokenHeader: "Labrador-Token",
  });
  materialPath.value = "请替换为实际 boostRush 资料目录";
  goals.value = "接入 boostRush 五个接口。此演示仅展示已知路径映射，不代表真实字段协议。";
  excluded.value = "不直接修改目标仓库、不调用接口、不部署、不提交代码、不流转任务";
  apis.value = [
    ["home", "活动落地页"],
    ["participate", "活动参与"],
    ["submit", "提交审核"],
    ["taskResult", "点赞结果查询"],
    ["refresh", "刷新点赞结果"],
  ].map(([path, name]) => ({
    id: path,
    name,
    selected: true,
    confirmed: false,
    method: "",
    frontendPath: `/boostRush/${path}`,
    upstreamPath: `/showcaseboost/${path}`,
    fields: [],
    response: "",
    dataPath: "",
    document: "需求中已知路径映射（请求方式、字段、返回结构待真实文档补充）",
    raw: "",
  }));
  ElMessage.info("已载入五个路径映射，需导入真实文档补充字段与请求方式");
}
restorePresets();
</script>

<style scoped lang="scss">
.interface-assistant {
  padding: 24px;
  color: var(--el-text-color-primary);
}
.hero {
  display: flex;
  gap: 16px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}
h1 {
  margin: 4px 0 10px;
  font-size: 28px;
}
h2 {
  margin: 0 0 8px;
  font-size: 18px;
}
h3 {
  font-size: 15px;
}
p {
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
.eyebrow {
  font-size: 11px;
  color: var(--el-color-primary);
  letter-spacing: 2px;
}
.workspace {
  display: grid;
  grid-template-columns: minmax(260px, 0.85fr) minmax(300px, 1fr) minmax(360px, 1.3fr);
  gap: 18px;
  align-items: start;
  margin-top: 20px;
}
.workspace > * {
  min-width: 0;
}
.tip {
  font-size: 12px;
  overflow-wrap: anywhere;
}
.actions,
.preset-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 16px 0;
}
.preset-row .el-select {
  width: 100%;
}
.actions .el-button + .el-button,
.preset-row .el-button + .el-button {
  margin-left: 0;
}
.api-item,
.curl-item {
  padding: 14px 0;
  overflow-wrap: anywhere;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.api-item .el-checkbox {
  max-width: 100%;
  margin-right: 8px;
}
.api-item p {
  margin: 6px 0;
}
.field-editor {
  display: grid;
  grid-template-columns: 1fr 1fr auto auto;
  gap: 8px;
  padding: 12px 0;
}
.field-editor > .el-input:nth-last-child(-n + 2) {
  grid-column: span 2;
}
.file-row {
  margin: 4px 0;
  overflow-wrap: anywhere;
}
pre {
  font-size: 12px;
  line-height: 1.7;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.preview :deep(textarea) {
  font-family: ui-monospace, Consolas, monospace;
  font-size: 12px;
}
@media (max-width: 1280px) {
  .workspace {
    grid-template-columns: 1fr 1fr;
  }
  .preview {
    grid-column: 1 / -1;
  }
}
@media (max-width: 760px) {
  .interface-assistant {
    padding: 12px;
  }
  .hero {
    flex-direction: column;
    align-items: start;
  }
  .workspace {
    grid-template-columns: minmax(0, 1fr);
  }
  .field-editor {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
