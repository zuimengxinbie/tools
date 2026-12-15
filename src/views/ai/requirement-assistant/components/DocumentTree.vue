<template>
  <el-input v-model="search" placeholder="搜索名称或相对路径" clearable />
  <div class="tools">
    <el-button
      v-for="item in shortcuts"
      :key="item.label"
      link
      type="primary"
      :disabled="!item.paths.length"
      @click="add(item.paths)"
    >
      {{ item.label }}
    </el-button>
    <el-button link @click="chosen = []">清空选择</el-button>
  </div>
  <el-scrollbar max-height="540px">
    <el-checkbox-group v-model="chosen">
      <div v-for="[group, files] in groups" :key="group">
        <h4>{{ group }} · {{ files.length }}</h4>
        <div v-for="doc in files" :key="doc.path" class="entry">
          <el-checkbox :value="doc.path" :aria-label="doc.path" />
          <div>
            <button @click="$emit('preview', doc.path)">{{ doc.path }}</button>
            <div>
              <el-tag v-if="doc.path === base" size="small">基础</el-tag>
              <el-tag v-if="doc.path === current" size="small" type="success">当前</el-tag>
              <el-tag v-if="doc.path === latest" size="small" type="warning">最近修改</el-tag>
              <el-button
                v-if="doc.path !== current"
                link
                size="small"
                @click="$emit('select', doc.path)"
              >
                设为当前
              </el-button>
            </div>
          </div>
        </div>
      </div>
    </el-checkbox-group>
    <div v-if="others.length">
      <h4>其他文件 · 仅列名</h4>
      <p v-for="file in others" :key="file">{{ file }}</p>
    </div>
    <el-empty v-if="!groups.size && !others.length" description="暂无匹配资料" :image-size="50" />
  </el-scrollbar>
</template>
<script setup lang="ts">
import { ref, computed } from "vue";
import type { recommendDocuments } from "@/utils/requirement/documentClassifier";
import type { Workspace } from "@/stores/requirement";
const props = defineProps<{
  documents: ReturnType<typeof recommendDocuments>["documents"];
  base?: string;
  current: string;
  latest?: string;
  space: Workspace;
}>();
const chosen = defineModel<string[]>({ required: true });
defineEmits<{ preview: [path: string]; select: [path: string] }>();
const search = ref("");
function matches(path: string) {
  return path.toLowerCase().includes(search.value.trim().toLowerCase());
}
const others = computed(() =>
  props.space.documents.map((d) => d.path).filter((p) => !p.match(/\.md$/i) && matches(p))
);
const groups = computed(() => {
  const result = new Map<string, typeof props.documents>();
  for (const doc of props.documents) {
    if (!matches(doc.path)) continue;
    if (!result.has(doc.type)) result.set(doc.type, []);
    result.get(doc.type)!.push(doc);
  }
  return result;
});
const shortcuts = computed(() => {
  const byType = (...types: string[]) =>
    props.documents.filter((d) => types.includes(d.type)).map((d) => d.path);
  return [
    { label: "基础资料", paths: byType("基础任务", "产品", "评审", "接口") },
    { label: "当前任务", paths: props.current ? [props.current] : [] },
    {
      label: "最近更新",
      paths: props.documents.filter((d) => props.space.recent.includes(d.path)).map((d) => d.path),
    },
    { label: "全部变更", paths: byType("变更") },
  ];
});
function add(paths: string[]) {
  chosen.value = [...new Set([...chosen.value, ...paths])];
}
</script>
<style scoped>
.tools,
.entry {
  display: flex;
  gap: 6px;
  align-items: flex-start;
  margin: 8px 0;
}
.tools {
  flex-wrap: wrap;
}
.tools .el-button {
  margin: 0;
}
h4 {
  margin: 14px 0 6px;
  color: var(--el-text-color-secondary);
}
.entry {
  padding: 4px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.entry button:not(.el-button) {
  padding: 5px 0;
  color: var(--el-color-primary);
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
  background: none;
  border: none;
}
.entry > div,
p {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
