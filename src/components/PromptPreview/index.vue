<template>
  <el-input
    :model-value="modelValue"
    type="textarea"
    :autosize="{ minRows: 12, maxRows: 28 }"
    @update:model-value="$emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
defineProps<{ modelValue: string }>();
defineEmits<{ "update:modelValue": [value: string] }>();
</script>
