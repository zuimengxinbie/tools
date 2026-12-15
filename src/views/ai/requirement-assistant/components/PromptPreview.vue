<template>
  <el-card class="workspace-card preview-card" shadow="never">
    <template #header>
      <div class="heading">
        <strong>Prompt 预览</strong>
        <el-tag v-if="text" :type="stale ? 'warning' : 'success'">
          {{ stale ? "需重新生成" : "可导出" }}
        </el-tag>
      </div>
      <small>{{ count }} 份来源 · {{ text.length.toLocaleString() }} 字符</small>
    </template>
    <el-alert v-if="error" type="error" :title="error" :closable="false" />
    <el-input
      v-model="text"
      type="textarea"
      :autosize="{ minRows: 12, maxRows: 28 }"
      :readonly="busy || stale"
      resize="vertical"
      placeholder="生成后可在此微调。资料或配置变化时需要重新生成。"
    />
    <div class="actions">
      <el-button :disabled="!text.trim() || busy || stale" @click="$emit('download')">
        下载 Markdown
      </el-button>
      <el-button :disabled="!text.trim() || busy || stale" type="primary" @click="$emit('copy')">
        复制 Prompt
      </el-button>
    </div>
  </el-card>
</template>
<script setup lang="ts">
const text = defineModel<string>({ required: true });
defineProps<{ count: number; stale: boolean; busy: boolean; error: string }>();
defineEmits<{ download: []; copy: [] }>();
</script>
<style scoped>
.heading,
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}
.actions {
  justify-content: flex-end;
  margin-top: 14px;
}
.actions .el-button {
  margin: 0;
}
small {
  color: var(--el-text-color-secondary);
}
:deep(.el-textarea__inner) {
  font-family: Consolas, "Microsoft YaHei", monospace;
  line-height: 1.7;
}
</style>
