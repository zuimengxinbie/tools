<template>
  <main v-loading="busy" class="ideas">
    <header class="heading">
      <div class="identity">
        <span class="logo">
          <el-icon><MagicStick /></el-icon>
        </span>
        <div>
          <h1>个人灵感库</h1>
          <small>共 {{ rows.length }} 条灵感 · {{ tags.length }} 个标签</small>
        </div>
      </div>
      <el-button
        type="primary"
        :icon="Plus"
        size="large"
        :disabled="!ready || busy"
        @click="open()"
      >
        记录灵感
      </el-button>
    </header>
    <el-result v-if="!ready && !busy" icon="warning" title="灵感加载失败">
      <template #extra><el-button @click="load()">重新加载</el-button></template>
    </el-result>
    <template v-if="ready">
      <section class="filters">
        <nav aria-label="灵感分类">
          <button
            v-for="section in sections"
            :key="section.key"
            :aria-pressed="tab === section.key"
            @click="tab = section.key"
          >
            {{ section.name }}
            <span>{{ section.count }}</span>
          </button>
        </nav>
        <div class="tools">
          <el-input
            v-model="query"
            :prefix-icon="Search"
            clearable
            placeholder="搜索标题、正文或标签"
          />
          <el-select v-model="tag" clearable placeholder="全部标签">
            <el-option v-for="t in tags" :key="t" :label="t" :value="t" />
          </el-select>
          <el-button :icon="Refresh" title="刷新" aria-label="刷新" @click="load()" />
        </div>
      </section>
      <el-empty
        v-if="!visible.length"
        :description="rows.length ? '没有符合条件的灵感' : '把刚想到的点子记下来吧'"
      >
        <el-button v-if="rows.length" @click="reset">查看未归档</el-button>
      </el-empty>
      <section class="grid">
        <article v-for="item in visible" :key="item.id" :style="{ '--tone': tone(item.tags[0]) }">
          <header class="card-top">
            <div class="labels">
              <button
                v-for="t in item.tags"
                :key="t"
                :style="{ '--tone': tone(t) }"
                :aria-pressed="tag === t"
                @click="tag = tag === t ? '' : t"
              >
                # {{ t }}
              </button>
              <small v-if="!item.tags.length">未分类</small>
              <small v-if="item.archived">已归档</small>
            </div>
            <el-button
              text
              circle
              :class="{ saved: item.favorite }"
              :icon="item.favorite ? StarFilled : Star"
              :aria-pressed="item.favorite"
              :title="item.favorite ? '取消收藏' : '收藏'"
              :aria-label="item.favorite ? '取消收藏' : '收藏'"
              @click="act(item, 'favorite')"
            />
          </header>
          <button class="body" @click="open(item)">
            <strong v-if="item.title">{{ item.title }}</strong>
            <p>{{ item.content }}</p>
          </button>
          <footer>
            <time :title="item.updatedAt ? new Date(item.updatedAt).toLocaleString('zh-CN') : ''">
              {{ formatTime(item.updatedAt) }}
            </time>
            <el-button
              text
              circle
              :icon="EditPen"
              title="查看 / 编辑"
              aria-label="查看或编辑"
              @click="open(item)"
            />
            <el-button
              text
              circle
              :icon="item.archived ? RefreshLeft : FolderChecked"
              :aria-label="item.archived ? '恢复' : '归档'"
              :title="item.archived ? '恢复' : '归档'"
              @click="act(item, 'archive')"
            />
            <el-popconfirm title="永久删除这条灵感？" @confirm="act(item, 'delete')">
              <template #reference>
                <el-button
                  text
                  circle
                  class="remove"
                  :icon="Delete"
                  title="删除"
                  aria-label="删除"
                />
              </template>
            </el-popconfirm>
          </footer>
        </article>
      </section>
    </template>
    <el-dialog
      v-model="shown"
      :title="editing ? '编辑灵感' : '记录灵感'"
      width="min(560px,94vw)"
      :close-on-click-modal="false"
      :show-close="!busy"
      :close-on-press-escape="!busy"
    >
      <el-form label-position="top" :disabled="busy" @submit.prevent>
        <el-form-item label="标题">
          <el-input v-model="draft.title" maxlength="80" placeholder="选填" />
        </el-form-item>
        <el-form-item label="灵感内容" required>
          <el-input
            v-model="draft.content"
            type="textarea"
            :rows="8"
            maxlength="10000"
            show-word-limit
            placeholder="写下想法，或记录下一步打算…"
          />
        </el-form-item>
        <el-form-item label="标签">
          <el-select
            v-model="draft.tags"
            multiple
            filterable
            allow-create
            default-first-option
            :reserve-keyword="false"
            :multiple-limit="12"
            placeholder="输入后按回车添加，最多 12 个"
          >
            <el-option v-for="t in tags" :key="t" :label="t" :value="t" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button :disabled="busy" @click="shown = false">取消</el-button>
        <el-button type="primary" :loading="busy" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </main>
</template>
<script setup lang="ts">
import {
  MagicStick,
  Plus,
  Refresh,
  Search,
  Star,
  StarFilled,
  EditPen,
  FolderChecked,
  RefreshLeft,
  Delete,
} from "@element-plus/icons-vue";
import { useTasks } from "@/stores/tasks";
import { computed, ref, onMounted, watch } from "vue";
import { ElMessage } from "element-plus";
import {
  listIdeas,
  changeIdea,
  type Inspiration,
  type Change,
  type Draft,
} from "@/api/ai/inspirations";
defineOptions({ name: "InspirationLibrary" });
const rows = ref<Inspiration[]>([]);
const busy = ref(false),
  ready = ref(false),
  shown = ref(false);
const editing = ref<Inspiration>();
const draft = ref<Draft>({ title: "", content: "", tags: [] });
const query = ref(""),
  tag = ref(""),
  tab = ref("active");
const tags = computed(() => [...new Set(rows.value.flatMap((r) => r.tags))]);
const sections = computed(() => [
  { key: "active", name: "未归档", count: rows.value.filter((r) => !r.archived).length },
  { key: "favorite", name: "收藏", count: rows.value.filter((r) => r.favorite).length },
  { key: "archived", name: "已归档", count: rows.value.filter((r) => r.archived).length },
]);
const palette = ["#436bdd", "#098471", "#9956c2", "#bd6917", "#c45376"];
function tone(label: string) {
  return palette[Math.max(0, tags.value.indexOf(label)) % palette.length];
}
const stamp = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
function formatTime(value: string) {
  return value ? stamp.format(new Date(value)) : "时间未知";
}
const visible = computed(() =>
  rows.value
    .filter((r) => {
      const match =
        tab.value === "favorite" ? r.favorite : r.archived === (tab.value === "archived");
      return (
        match &&
        (!tag.value || r.tags.includes(tag.value)) &&
        [r.title, r.content, ...r.tags].some((s) =>
          s.toLowerCase().includes(query.value.trim().toLowerCase())
        )
      );
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
);
function reset() {
  query.value = "";
  tag.value = "";
  tab.value = "active";
}
function open(row?: Inspiration) {
  editing.value = row;
  draft.value = {
    title: row?.title ?? "",
    content: row?.content ?? "",
    tags: [...(row?.tags ?? [])],
  };
  shown.value = true;
}
async function load(change?: Change) {
  if (busy.value) return;
  busy.value = true;
  try {
    rows.value = await (change ? changeIdea(change) : listIdeas());
    ready.value = true;
    if (tag.value && !tags.value.includes(tag.value)) tag.value = "";
    if (change) {
      if (change.action === "create") reset();
      shown.value = false;
      ElMessage.success(change.action === "delete" ? "已删除" : "已保存");
    }
  } catch {
    // 请求拦截器已提示错误，保留表单内容供重试。
  } finally {
    busy.value = false;
  }
}
function act({ id, updatedAt }: Inspiration, action: "archive" | "favorite" | "delete") {
  return load({ id, updatedAt, action });
}
function save() {
  const d = draft.value;
  if (!d.content.trim()) return ElMessage.warning("请填写灵感内容");
  if (d.tags.some((t) => !t.trim() || t.length > 20))
    return ElMessage.warning("标签不能为空或超过 20 字");
  const r = editing.value;
  return load(
    r
      ? { action: "edit", id: r.id, updatedAt: r.updatedAt, draft: d }
      : { action: "create", draft: d }
  );
}
const tasks = useTasks();
watch(
  () => tasks.ideaVersion,
  () => load()
);
onMounted(() => load());
</script>
<style scoped>
.ideas {
  box-sizing: border-box;
  max-width: 1216px;
  padding: clamp(18px, 3vw, 40px) clamp(14px, 3vw, 32px);
  margin: auto;
  container-type: inline-size;
  color: var(--el-text-color-primary);
}
.heading,
.identity,
.filters,
nav,
.tools,
.card-top,
.labels,
footer {
  display: flex;
  align-items: center;
}
.heading,
.filters,
.card-top {
  gap: 12px;
  justify-content: space-between;
}
.identity {
  gap: 14px;
}
.logo {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  font-size: 24px;
  color: white;
  background: linear-gradient(135deg, var(--el-color-primary), #7266e9);
  border-radius: 14px;
  box-shadow: 0 5px 14px #426adb26;
}
h1 {
  margin: 0 0 3px;
  font-size: 23px;
  line-height: 1.3;
  letter-spacing: 0.02em;
}
small,
time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.heading .el-button {
  padding: 0 18px;
  font-weight: 500;
  border-radius: 10px;
  box-shadow: 0 4px 12px #426adb20;
}
.filters {
  flex-wrap: wrap;
  padding-bottom: 12px;
  margin: 26px 0 20px;
  border-bottom: 1px solid var(--el-border-color);
}
nav {
  gap: 22px;
}
button:not(.el-button) {
  padding: 0;
  font: inherit;
  color: inherit;
  cursor: pointer;
  background: none;
  border: 0;
}
nav button:not(.el-button) {
  position: relative;
  font-size: 14px;
  line-height: 36px;
  color: var(--el-text-color-regular);
}
nav span {
  display: inline-block;
  padding: 0 6px;
  margin-left: 3px;
  font-size: 12px;
  line-height: 18px;
  background: var(--el-fill-color-darker);
  border-radius: 6px;
}
nav button[aria-pressed="true"]:not(.el-button) {
  font-weight: 600;
  color: var(--el-color-primary);
}
nav button[aria-pressed="true"] span {
  background: var(--el-color-primary-light-9);
}
nav button[aria-pressed="true"]::after {
  position: absolute;
  inset: auto 0 -13px;
  height: 3px;
  content: "";
  background: currentColor;
  border-radius: 3px;
}
.tools {
  gap: 8px;
}
.tools .el-input {
  width: 246px;
}
.tools .el-select {
  width: 136px;
}
.tools :deep(.el-input__wrapper),
.tools :deep(.el-select__wrapper),
.tools .el-button {
  min-height: 36px;
  border-radius: 9px;
}
.tools .el-button {
  width: 36px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}
article {
  display: flex;
  flex-direction: column;
  padding: 16px 20px 12px;
  background:
    linear-gradient(155deg, color-mix(in srgb, var(--tone) 6%, transparent), transparent 48%),
    var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 16px;
  box-shadow: 0 3px 12px #15224605;
  transition:
    box-shadow 0.2s,
    border-color 0.2s;
}
article:hover,
article:focus-within {
  border-color: color-mix(in srgb, var(--tone) 26%, var(--el-border-color-lighter));
  box-shadow: 0 6px 20px #1522460d;
}
.card-top {
  align-items: flex-start;
}
.labels {
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
  padding-top: 4px;
}
.labels button:not(.el-button) {
  padding: 4px 9px;
  font-size: 12px;
  color: color-mix(in srgb, var(--tone) 80%, var(--el-text-color-primary));
  overflow-wrap: anywhere;
  background: color-mix(in srgb, var(--tone) 10%, transparent);
  border-radius: 7px;
}
.labels button:hover,
.labels button[aria-pressed="true"] {
  outline: 1px solid var(--tone);
}
article .el-button {
  margin: 0;
  font-size: 16px;
  color: var(--el-text-color-secondary);
}
.card-top .el-button {
  margin-right: -6px;
  font-size: 19px;
}
.card-top .el-button:hover,
.card-top .saved {
  color: #e9a121;
}
.body:not(.el-button) {
  padding: 12px 0 20px;
  text-align: left;
  overflow-wrap: anywhere;
}
strong,
p {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
strong {
  margin-bottom: 6px;
  -webkit-line-clamp: 2;
  font-size: 18px;
  line-height: 1.5;
}
.body:hover strong,
footer .el-button:hover {
  color: var(--el-color-primary);
}
p {
  margin: 0;
  -webkit-line-clamp: 5;
  font-size: 14px;
  line-height: 1.75;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
}
footer {
  padding-top: 9px;
  margin-top: auto;
  border-top: 1px solid var(--el-border-color-lighter);
}
time {
  margin-right: auto;
}
footer .remove:hover {
  color: var(--el-color-danger);
}
@container (max-width:950px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@container (max-width:760px) {
  .filters {
    gap: 20px;
    padding: 0;
    border: 0;
  }
  .tools {
    width: 100%;
  }
  .tools .el-input {
    flex: 1;
    min-width: 0;
  }
  .tools .el-select {
    width: 112px;
  }
  nav button[aria-pressed="true"]::after {
    bottom: -3px;
  }
}
@container (max-width:590px) {
  .grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }
  .logo {
    display: none;
  }
  h1 {
    font-size: 20px;
  }
  .heading .el-button {
    padding: 0 12px;
  }
  nav {
    gap: 15px;
  }
  .filters {
    margin: 18px 0;
  }
}
</style>
