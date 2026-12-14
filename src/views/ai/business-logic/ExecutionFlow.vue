<template>
  <div ref="box" class="sequence">
    <template v-for="(step, i) in steps" :key="i">
      <div v-if="i" class="arrow"></div>
      <div class="step" :class="{ decision: step.branches, terminal: step.end && !step.branches }">
        <strong>{{ step.name }}</strong>
        <small v-if="step.source">{{ step.source }}</small>
        <small v-if="step.end && !step.branches">结束</small>
      </div>
      <div v-if="step.branches" class="fork">
        <div
          v-for="(branch, j) in step.branches"
          :key="j"
          class="lane"
          :class="{ live: !branch.steps[branch.steps.length - 1]?.end }"
        >
          <span>{{ branch.condition }}</span>
          <div class="arrow"></div>
          <ExecutionFlow :steps="branch.steps" />
          <div v-if="!branch.steps[branch.steps.length - 1]?.end" class="tail"></div>
        </div>
      </div>
    </template>
  </div>
</template>
<script setup lang="ts">
import type { Step } from "./logic";
defineProps<{ steps: Step[] }>();
import { ref } from "vue";
import { useResizeObserver } from "@vueuse/core";
const box = ref<HTMLElement>();
useResizeObserver(box, () => {
  box.value?.querySelectorAll<HTMLElement>(":scope > .fork").forEach((fork) => {
    const points = [
      fork.offsetWidth / 2,
      ...Array.from(
        fork.querySelectorAll<HTMLElement>(":scope > .live"),
        (lane) => lane.offsetLeft + lane.offsetWidth / 2
      ),
    ];
    fork.style.setProperty("--start", Math.min(...points) + "px");
    fork.style.setProperty("--span", Math.max(...points) - Math.min(...points) + "px");
  });
});
</script>
<style scoped>
.sequence,
.lane,
.step {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.sequence {
  width: max-content;
  --line: 1.5px solid #97a9bf;
}
.step,
.lane > span {
  width: 205px;
  padding: 12px 16px;
  font-size: 14px;
  color: #164b87;
  text-align: center;
  overflow-wrap: anywhere;
  background: #e7f2ff;
  border: 1px solid #b3d3fa;
  border-radius: 10px;
}
.step small {
  max-width: 100%;
  margin-top: 5px;
  font-size: 12px;
  opacity: 0.83;
}
.step strong {
  max-width: 100%;
}
.decision {
  color: #814900;
  background: #fff1c8;
  border-color: #eabf62;
}
.terminal {
  color: #166052;
  background: #def7ed;
  border-color: #91d8c2;
  border-radius: 24px;
}
.arrow,
.tail {
  position: relative;
  height: 32px;
  border-left: var(--line);
}
.arrow:after {
  position: absolute;
  bottom: 0;
  left: -5px;
  content: "";
  border: 4px solid transparent;
  border-top: 7px solid #879bb6;
  border-bottom: 0;
}
.fork {
  position: relative;
  display: flex;
  padding-top: 24px;
}
.fork:before,
.lane:before {
  position: absolute;
  top: 0;
  left: 50%;
  height: 24px;
  content: "";
  border-left: var(--line);
}
.lane {
  position: relative;
  flex: 1 0 auto;
  padding: 24px 14px 0;
}
.lane:after {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  content: "";
  border-top: var(--line);
}
.lane:first-child:after {
  left: 50%;
}
.lane:last-child:after {
  right: 50%;
}
.lane > span {
  width: auto;
  max-width: 180px;
  padding: 4px 10px;
  font-size: 13px;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  border-color: var(--el-border-color);
}
.lane > .arrow {
  height: 22px;
}
.tail {
  flex: 1 0 28px;
  align-self: stretch;
  background: linear-gradient(#97a9bf, #97a9bf) center/1.5px 100% no-repeat;
  border: 0;
}
.fork:has(> .live):after {
  position: absolute;
  bottom: 0;
  left: var(--start);
  width: var(--span);
  content: "";
  border-top: var(--line);
}
</style>
