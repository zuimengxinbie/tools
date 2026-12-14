<template>
  <el-button :disabled="!tasks.ready" @click="open = true">生成周报</el-button>
  <el-dialog v-model="open" title="任务周报" width="min(640px,94vw)" append-to-body>
    <el-radio-group v-model="offset">
      <el-radio-button :value="0">本周</el-radio-button>
      <el-radio-button :value="-1">上周</el-radio-button>
    </el-radio-group>
    <p>按周一至周日统计，跨周计时分段计算。进行中和下周计划取当前任务状态。</p>
    <el-input type="textarea" readonly :rows="15" :model-value="report" />
    <template #footer><el-button type="primary" @click="copy">复制 Markdown</el-button></template>
  </el-dialog>
</template>
<script setup lang="ts">
import { weekly } from "@/utils/taskTime";
import { useTasks } from "@/stores/tasks";
import { ElMessage } from "element-plus";
const tasks = useTasks();
const open = ref(false),
  offset = ref(0),
  report = ref("");
watch([open, offset], () => {
  if (open.value) report.value = weekly(tasks.todoList, new Date(), offset.value).text;
});
async function copy() {
  try {
    await navigator.clipboard.writeText(report.value);
    ElMessage.success("已复制周报");
  } catch {
    ElMessage.warning("剪贴板不可用，请选中周报手动复制");
  }
}
</script>
