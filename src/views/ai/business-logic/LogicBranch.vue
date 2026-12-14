<template>
  <div class="branch" :style="tone ? { '--tone': tone } : {}">
    <div class="node">
      <button v-if="node.children?.length" :aria-expanded="expanded" @click="expanded = !expanded">
        {{ node.name }}
        <span>{{ expanded ? "−" : "＋" + node.children.length }}</span>
      </button>
      <strong v-else>{{ node.name }}</strong>
      <template v-if="details">
        <p v-if="node.detail">{{ node.detail }}</p>
        <small v-if="node.source">{{ node.source }}</small>
      </template>
    </div>
    <div v-if="expanded && node.children?.length" class="kids">
      <LogicBranch
        v-for="(child, i) in node.children"
        :key="i"
        :node="child"
        :level="level + 1"
        :limit="limit"
        :details="details"
        :tone="tone || colors[i % colors.length]"
      />
    </div>
  </div>
</template>
<script setup lang="ts">
import { ref } from "vue";
import type { LogicNode } from "./logic";
const props = defineProps<{
  node: LogicNode;
  level: number;
  limit: number;
  details: boolean;
  tone?: string;
}>();
const colors = ["#07876e", "#d47721", "#546adc", "#b44a92", "#1786b5", "#8054bf"];
const expanded = ref(props.level < props.limit);
</script>
<style scoped>
.branch,
.kids {
  position: relative;
  display: flex;
}
.branch {
  flex-direction: column;
  align-items: center;
  padding: 0 10px;
}
.node {
  width: max-content;
  max-width: 210px;
  padding: 11px 15px;
  font-size: 14px;
  overflow-wrap: anywhere;
  background: color-mix(in srgb, var(--tone) 9%, var(--el-bg-color));
  border: 1px solid color-mix(in srgb, var(--tone) 45%, transparent);
  border-radius: 9px;
  box-shadow: 0 2px 6px #14265009;
}
.branch:not([style]) > .node {
  color: white;
  background: #2857b7;
}
button {
  max-width: 100%;
  padding: 0;
  font: inherit;
  font-weight: 600;
  color: inherit;
  overflow-wrap: anywhere;
  cursor: pointer;
  background: none;
  border: 0;
}
span {
  opacity: 0.75;
}
p {
  margin: 6px 0;
  white-space: pre-wrap;
}
small {
  opacity: 0.8;
}
.kids {
  padding-top: 32px;
}
.kids:before,
.kids > .branch:before,
.kids > .branch:after {
  position: absolute;
  top: 0;
  left: 50%;
  height: 16px;
  content: "";
  border-left: 2px solid var(--tone);
}
.kids > .branch:before {
  top: -16px;
}
.kids > .branch:after {
  top: -16px;
  right: 0;
  left: 0;
  height: 0;
  border-top: 2px solid var(--tone);
}
.kids > .branch:first-child:after {
  left: 50%;
}
.kids > .branch:last-child:after {
  right: 50%;
}
.kids > .branch:only-child:after {
  display: none;
}
</style>
