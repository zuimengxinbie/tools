<template>
  <div v-loading="loading" class="app-container skills">
    <header>
      <h2>Skill 库</h2>
      <el-tag type="info">源文件只读 · {{ catalog?.items.length ?? 0 }}</el-tag>
      <el-button :loading="loading" @click="refresh">刷新目录</el-button>
    </header>
    <el-alert v-if="error" type="error" :title="error" :closable="false" />
    <template v-else-if="catalog">
      <p>{{ catalog.root }} · 个人设置和案例仅保存在当前浏览器</p>
      <el-alert
        v-if="catalog.skipped.length"
        type="warning"
        :closable="false"
        :title="
          '已跳过缺失、空白、不可读或超过 512 KB 的 SKILL.md 所在目录：' +
          catalog.skipped.join('、')
        "
      />
      <div class="layout">
        <el-card shadow="never">
          <el-input v-model="query" clearable placeholder="搜索名称、标签、描述或路径" />
          <div class="row">
            <el-select
              v-model="tag"
              clearable
              placeholder="全部标签"
              style="flex: 1; min-width: 100px"
            >
              <el-option v-for="label in tags" :key="label" :value="label" />
            </el-select>
            <el-checkbox v-model="favorites">仅收藏</el-checkbox>
          </div>
          <nav>
            <button
              v-for="entry in filtered"
              :key="entry.path"
              :aria-pressed="entry.path === skill?.path"
              @click="selected = entry.path"
            >
              <el-tag v-if="entry.pinned" size="small">置顶</el-tag>
              <strong>{{ entry.favorite ? "★ " : "" }}{{ entry.alias || entry.name }}</strong>
              <small v-if="entry.alias">{{ entry.name }}</small>
              <el-tag v-for="label in entry.tags" :key="label" type="info" size="small">
                {{ label }}
              </el-tag>
              <small>{{ entry.description || "暂无描述" }}</small>
            </button>
          </nav>
        </el-card>
        <el-card shadow="never">
          <el-empty
            v-if="!skill"
            :description="catalog.items.length ? '未找到匹配的 Skill' : '目录下暂无可用的 Skill'"
          />
          <template v-else>
            <header>
              <h3>{{ skill.alias || skill.name }}</h3>
              <el-button
                size="small"
                :type="skill.favorite ? 'warning' : 'default'"
                @click="save({ favorite: !skill.favorite })"
              >
                {{ skill.favorite ? "★ 已收藏" : "☆ 收藏" }}
              </el-button>
              <el-button size="small" @click="save({ pinned: !skill.pinned })">
                {{ skill.pinned ? "取消置顶" : "置顶" }}
              </el-button>
              <el-button size="small" @click="editProfile">名称与标签</el-button>
              <small>更新于 {{ new Date(skill.updated).toLocaleString("zh-CN") }}</small>
            </header>
            <div class="row">
              <code v-if="skill.alias">{{ skill.name }}</code>
              <el-tag v-for="label in skill.tags" :key="label" size="small">{{ label }}</el-tag>
            </div>
            <p>{{ skill.description }}</p>
            <code>{{ skill.path }}</code>
            <el-button link type="primary" @click="copy(skill.path)">复制路径</el-button>
            <section>
              <el-input
                v-model="drafts[skill.path]"
                type="textarea"
                :autosize="{ minRows: 2, maxRows: 7 }"
                placeholder="补充需求编号或使用要求（选填）"
              />
              <header>
                <code class="command">{{ command }}</code>
                <el-button @click="editExample()">保存为案例</el-button>
                <el-button type="primary" @click="copy(command)">复制调用指令</el-button>
              </header>
            </section>
            <el-collapse v-if="skill.examples.length" :key="skill.path" :model-value="['cases']">
              <el-collapse-item
                name="cases"
                :title="'常用调用案例（' + skill.examples.length + '）'"
              >
                <div
                  v-for="(example, i) in skill.examples"
                  :key="example.title"
                  class="row example"
                >
                  <div>
                    <strong>{{ example.title }}</strong>
                    <small>{{ example.args }}</small>
                  </div>
                  <el-button link type="primary" @click="drafts[skill.path] = example.args">
                    填入
                  </el-button>
                  <el-button
                    link
                    type="primary"
                    @click="copy(formatCommand(skill.name, example.args))"
                  >
                    复制指令
                  </el-button>
                  <el-button link @click="editExample(i)">编辑</el-button>
                  <el-popconfirm
                    title="确定删除这个案例？"
                    @confirm="save({ examples: skill.examples.filter((_, index) => index !== i) })"
                  >
                    <template #reference><el-button link type="danger">删除</el-button></template>
                  </el-popconfirm>
                </div>
              </el-collapse-item>
            </el-collapse>
            <el-radio-group v-model="mode" size="small">
              <el-radio-button value="preview">文档预览</el-radio-button>
              <el-radio-button value="raw">原始文本</el-radio-button>
            </el-radio-group>
            <div :key="skill.path + mode" class="reader">
              <pre v-if="mode === 'raw'">{{ skill.raw }}</pre>
              <MarkdownContent v-else :source="skill.body.trim() || skill.raw" />
            </div>
          </template>
        </el-card>
      </div>
    </template>
    <el-dialog
      v-model="visible"
      :title="editingProfile ? '名称与标签' : exampleIndex < 0 ? '保存调用案例' : '编辑调用案例'"
      width="min(480px,92vw)"
      append-to-body
    >
      <el-form label-position="top" @submit.prevent="submit">
        <template v-if="editingProfile">
          <el-form-item label="中文名称">
            <el-input
              v-model="title"
              maxlength="40"
              clearable
              placeholder="如：提测文档助手，留空恢复原名"
            />
          </el-form-item>
          <el-form-item label="分类标签">
            <el-select
              v-model="labels"
              multiple
              filterable
              allow-create
              default-first-option
              :reserve-keyword="false"
              placeholder="选择已有标签或输入后按回车"
            >
              <el-option v-for="label in tags" :key="label" :value="label" />
            </el-select>
          </el-form-item>
        </template>
        <template v-else>
          <el-form-item label="案例名称">
            <el-input v-model="title" maxlength="40" placeholder="如：活动提测（500 字内）" />
          </el-form-item>
          <el-form-item :label="'调用参数 · $' + skill?.name">
            <el-input
              v-model="args"
              type="textarea"
              :rows="6"
              placeholder="填写需求编号、要求等，无需重复输入指令名"
            />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" @click="submit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>
<script setup lang="ts">
import { computed, ref, onMounted } from "vue";
import { ElMessage } from "element-plus";
import { loadSkills, type SkillCatalog } from "@/api/ai/skills";
import { writeClipboard } from "@/views/ai/assistant/clipboard";
import MarkdownContent from "@/views/ai/requirement-assistant/components/MarkdownContent.vue";

defineOptions({ name: "SkillLibrary" });
const catalog = ref<SkillCatalog>();
const loading = ref(false);
const error = ref("");
const query = ref("");
const selected = ref("");
const mode = ref("preview");
const drafts = ref<Record<string, string>>({});
interface Profile {
  alias: string;
  tags: string[];
  favorite: boolean;
  pinned: boolean;
  examples: { title: string; args: string }[];
}
const profiles = ref<Record<string, Profile>>({});
const tag = ref("");
const favorites = ref(false);
const storageKey = (path: string) => "skills.profile.v1:" + path;
function readProfiles(items: SkillCatalog["items"]) {
  const result: Record<string, Profile> = {};
  let failed = false;
  for (const { path } of items) {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey(path)) ?? "{}");
      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        (data.tags !== undefined &&
          (!Array.isArray(data.tags) || !data.tags.every((t: unknown) => typeof t === "string"))) ||
        (data.examples !== undefined &&
          (!Array.isArray(data.examples) ||
            !data.examples.every(
              (e: Profile["examples"][number]) =>
                typeof e?.title === "string" && typeof e.args === "string"
            )))
      )
        throw new Error();
      result[path] = {
        ...data,
        alias: typeof data.alias === "string" ? data.alias : "",
        tags: data.tags ?? [],
        favorite: data.favorite === true,
        pinned: data.pinned === true,
        examples: data.examples ?? [],
      };
    } catch {
      failed = true;
    }
  }
  profiles.value = result;
  if (failed) ElMessage.warning("部分个人配置无法读取，已暂停对应项目的保存，请检查浏览器存储。");
}
const tags = computed(() =>
  Array.from(new Set(Object.values(profiles.value).flatMap((p) => p.tags)))
);
const filtered = computed(() => {
  const keyword = query.value.trim().toLowerCase();
  return (catalog.value?.items ?? [])
    .map((item) => ({
      ...item,
      ...(profiles.value[item.path] ?? {
        alias: "",
        tags: [],
        favorite: false,
        pinned: false,
        examples: [],
      }),
    }))
    .filter(
      (item) =>
        (!favorites.value || item.favorite) &&
        (!tag.value || item.tags.includes(tag.value)) &&
        [item.name, item.description, item.path, ...item.tags, item.alias].some((value) =>
          value.toLowerCase().includes(keyword)
        )
    )
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated);
});
const skill = computed(
  () => filtered.value.find((item) => item.path === selected.value) ?? filtered.value[0]
);
function formatCommand(name: string, params = "") {
  return ["$" + name, params.trim()].filter(Boolean).join(" ");
}
const command = computed(() =>
  skill.value ? formatCommand(skill.value.name, drafts.value[skill.value.path]) : ""
);
function save(change: Partial<Profile>) {
  const path = skill.value?.path;
  if (!path || !profiles.value[path]) {
    ElMessage.error("配置不可用，请刷新目录后重试");
    return false;
  }
  const next = { ...profiles.value[path], ...change };
  try {
    localStorage.setItem(storageKey(path), JSON.stringify(next));
  } catch {
    ElMessage.error("保存失败，请检查浏览器存储权限和剩余空间");
    return false;
  }
  selected.value = path;
  profiles.value[path] = next;
  if (tag.value && !tags.value.includes(tag.value)) tag.value = "";
  return true;
}
const visible = ref(false),
  editingProfile = ref(false),
  title = ref(""),
  labels = ref<string[]>([]),
  args = ref(""),
  exampleIndex = ref(-1);
function editProfile() {
  if (!skill.value) return;
  title.value = skill.value.alias;
  labels.value = [...skill.value.tags];
  editingProfile.value = true;
  visible.value = true;
}
function editExample(i = -1) {
  if (!skill.value) return;
  const example = skill.value.examples[i];
  title.value = example?.title ?? "";
  args.value = example?.args ?? drafts.value[skill.value.path] ?? "";
  exampleIndex.value = i;
  editingProfile.value = false;
  visible.value = true;
}
function submit() {
  if (!visible.value || !skill.value) return;
  const name = title.value.trim();
  if (editingProfile.value) {
    const values = [...new Set(labels.value.map((t) => t.trim()).filter(Boolean))];
    if (!save({ alias: name, tags: values })) return;
  } else {
    const examples = [...skill.value.examples];
    const i = exampleIndex.value;
    if (!name || !args.value.trim()) return ElMessage.warning("请填写案例名称和调用参数");
    if (examples.some((e, index) => index !== i && e.title === name))
      return ElMessage.warning("该案例名称已存在");
    const example = { title: name, args: args.value.trim() };
    if (i < 0) examples.push(example);
    else examples[i] = example;
    if (!save({ examples })) return;
  }
  visible.value = false;
  ElMessage.success("已保存");
}
async function refresh() {
  if (loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    catalog.value = await loadSkills();
    readProfiles(catalog.value.items);
    if (!tags.value.includes(tag.value)) tag.value = "";
    selected.value = skill.value?.path ?? "";
  } catch (e) {
    error.value = e instanceof Error ? e.message : "加载失败，请刷新目录";
  } finally {
    loading.value = false;
  }
}
async function copy(value: string) {
  try {
    await writeClipboard(value);
    ElMessage.success("已复制");
  } catch {
    ElMessage.error("复制失败，请手动复制");
  }
}
onMounted(refresh);
</script>
<style scoped>
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-top: 10px;
}
.example > div,
.command {
  flex: 1;
  min-width: 140px;
  white-space: pre-wrap;
}
.skills .command {
  white-space: pre-wrap;
}
.el-collapse {
  margin-bottom: 16px;
}
.el-tag {
  margin: 3px 5px 0 0;
}
.skills {
  box-sizing: border-box;
  padding: 20px 24px;
  overflow-wrap: anywhere;
}
header {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}
header > :last-child {
  margin-left: auto;
}
h2,
h3 {
  margin: 0;
}
p,
small {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
.layout {
  display: grid;
  grid-template-columns: minmax(260px, 29%) minmax(0, 1fr);
  gap: 16px;
  margin-top: 14px;
}
nav,
.reader {
  max-height: 65vh;
  margin-top: 12px;
  overflow: auto;
}
nav button {
  width: 100%;
  padding: 12px;
  color: inherit;
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 6px;
}
nav button:hover {
  background: var(--el-fill-color-light);
}
nav button[aria-pressed="true"] {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
small {
  display: -webkit-box;
  margin-top: 5px;
  overflow: hidden;
  -webkit-line-clamp: 2;
  line-height: 1.55;
  -webkit-box-orient: vertical;
}
section {
  padding: 14px;
  margin: 16px 0;
  background: var(--el-fill-color-light);
  border-radius: 8px;
}
section header {
  margin-top: 10px;
}
code,
pre,
.reader {
  font-size: 13px;
  white-space: normal;
}
pre {
  line-height: 1.65;
  white-space: pre-wrap;
}
@media (max-width: 850px) {
  .skills {
    padding: 12px;
  }
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
  nav {
    max-height: 24vh;
  }
}
</style>
