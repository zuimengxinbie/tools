<template>
  <main v-loading="busy" class="ideas">
    <header>
      <div>
        <h1>个人灵感库</h1>
        <span>共 {{ rows.length }} 条灵感</span>
      </div>
      <el-button type="primary" size="large" :disabled="!ready || busy" @click="open()">
        ＋ 记录灵感
      </el-button>
    </header>
    <el-result v-if="!ready && !busy" icon="warning" title="灵感加载失败">
      <template #extra><el-button @click="load()">重新加载</el-button></template>
    </el-result>
    <template v-if="ready">
      <section class="filters">
        <el-radio-group v-model="tab">
          <el-radio-button value="active">未归档</el-radio-button>
          <el-radio-button value="favorite">收藏</el-radio-button>
          <el-radio-button value="archived">已归档</el-radio-button>
        </el-radio-group>
        <el-input
          v-model="query"
          clearable
          placeholder="搜索标题、正文或标签"
          style="width: 240px"
        />
        <el-select v-model="tag" clearable placeholder="全部标签" style="width: 150px">
          <el-option v-for="t in tags" :key="t" :label="t" :value="t" />
        </el-select>
        <el-button @click="load()">刷新</el-button>
      </section>
      <el-empty
        v-if="!visible.length"
        :description="rows.length ? '没有符合条件的灵感' : '把刚想到的点子记下来吧'"
      >
        <el-button v-if="rows.length" @click="reset">查看未归档</el-button>
      </el-empty>
      <section class="grid">
        <article v-for="item in visible" :key="item.id">
          <header>
            <small>
              {{ item.updatedAt ? new Date(item.updatedAt).toLocaleString("zh-CN") : "时间未知" }}
              {{ item.archived ? " · 已归档" : "" }}
            </small>
            <el-button
              text
              :type="item.favorite ? 'warning' : 'default'"
              @click="act(item, 'favorite')"
            >
              {{ item.favorite ? "★ 已收藏" : "☆ 收藏" }}
            </el-button>
          </header>
          <button class="body" @click="open(item)">
            <strong v-if="item.title">{{ item.title }}</strong>
            <p>{{ item.content }}</p>
          </button>
          <div class="labels">
            <el-tag v-for="t in item.tags" :key="t" @click="tag = t">{{ t }}</el-tag>
          </div>
          <footer>
            <el-button link type="primary" @click="open(item)">查看 / 编辑</el-button>
            <el-button link @click="act(item, 'archive')">
              {{ item.archived ? "恢复" : "归档" }}
            </el-button>
            <el-popconfirm title="永久删除这条灵感？" @confirm="act(item, 'delete')">
              <template #reference><el-button link type="danger">删除</el-button></template>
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
import { computed, ref, onMounted } from "vue";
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
onMounted(() => load());
</script>
<style scoped>
.ideas {
  max-width: 1400px;
  padding: clamp(12px, 3vw, 36px);
  margin: auto;
}
header,
.filters,
.labels,
footer {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}
header {
  justify-content: space-between;
  color: var(--el-text-color-secondary);
}
h1 {
  margin: 0 0 6px;
  font-size: 26px;
  color: var(--el-text-color-primary);
}
.filters {
  margin: 24px 0;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
  gap: 16px;
}
article {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 18px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 16px;
}
.body {
  padding: 12px 0;
  font: inherit;
  color: var(--el-text-color-primary);
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
  background: none;
  border: none;
}
strong,
p {
  display: -webkit-box;
  overflow: hidden;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
strong {
  font-size: 18px;
}
p {
  margin: 8px 0;
  -webkit-line-clamp: 5;
  line-height: 1.75;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
}
.labels {
  margin-top: auto;
  cursor: pointer;
}
footer {
  padding-top: 14px;
  margin-top: 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}
footer > :last-child {
  margin-left: auto;
}
</style>
