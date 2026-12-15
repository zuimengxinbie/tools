<template>
  <el-alert type="info" :closable="false">
    <template #title>
      {{
        space?.id ? "#" + space.id + " · 本机开发服务只读访问" : "浏览器手选目录 · 文件仅在本页读取"
      }}
      <span v-if="space">· {{ space.documents.length }} 份资料 · 已选 {{ count }} 份</span>
      <el-button v-if="space?.id" link type="primary" :disabled="busy" @click="$emit('reload')">
        重新加载
      </el-button>
    </template>
    <div v-if="space">
      {{
        current
          ? "当前任务 · " + current
          : space.documents.length
            ? "请从资料中指定当前任务"
            : "目录中暂无资料"
      }}
    </div>
  </el-alert>
</template>
<script setup lang="ts">
import type { Workspace } from "@/stores/requirement";
defineProps<{ space?: Workspace; count: number; current: string; busy: boolean }>();
defineEmits<{ reload: [] }>();
</script>
