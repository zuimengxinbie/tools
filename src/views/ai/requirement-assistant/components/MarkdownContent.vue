<template>
  <article class="markdown-content">
    <template v-for="(block, index) in blocks" :key="index">
      <section v-if="block.kind === 'code'" class="code-block">
        <header>
          <span>{{ block.language || "代码" }}</span>
          <el-button link type="primary" @click="copyCode(block.text ?? '')">复制代码</el-button>
        </header>
        <pre tabindex="0"><code>{{ block.text }}</code></pre>
      </section>
      <div
        v-else-if="block.kind === 'table' && 'rows' in block"
        class="table-scroll"
        tabindex="0"
        aria-label="表格，可横向滚动"
      >
        <table>
          <thead>
            <tr>
              <th v-for="(title, col) in block.titles" :key="col" :class="block.align?.[col]">
                <InlineText :text="title" />
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, n) in block.rows" :key="n">
              <td v-for="(value, col) in row" :key="col" :class="block.align?.[col]">
                <InlineText :text="value" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <component
        :is="block.ordered ? 'ol' : 'ul'"
        v-else-if="block.kind === 'list'"
        :start="block.start"
      >
        <li v-for="(item, n) in block.items" :key="n"><InlineText :text="item" /></li>
      </component>
      <hr v-else-if="block.kind === 'rule'" />
      <component
        :is="
          block.kind === 'heading' ? 'h' + block.level : block.kind === 'quote' ? 'blockquote' : 'p'
        "
        v-else
      >
        <InlineText :text="block.text ?? ''" />
      </component>
    </template>
  </article>
</template>

<script setup lang="ts">
import { computed, h } from "vue";
import { ElMessage } from "element-plus";
import { writeClipboard } from "@/views/ai/assistant/clipboard";
import { parseMarkdown, inlineTokens } from "@/utils/requirement/previewMarkdown.mjs";

const props = defineProps<{ source: string }>();
const blocks = computed(() => parseMarkdown(props.source));

function InlineText({ text }: { text: string }) {
  return h(
    "span",
    inlineTokens(text).map((part) => h(part.tag, part.text))
  );
}

async function copyCode(code: string) {
  try {
    await writeClipboard(code);
    ElMessage.success("代码已复制");
  } catch {
    ElMessage.error("复制失败，请手动选择代码复制");
  }
}
</script>

<style scoped>
.markdown-content {
  padding: 12px 8px 36px 0;
  font-size: 13px;
  line-height: 1.8;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}
.markdown-content :is(h1, h2, h3, h4, h5, h6) {
  margin: 1.3em 0 0.55em;
  font-size: 14px;
  line-height: 1.45;
  color: var(--el-text-color-primary);
}
.markdown-content h1 {
  font-size: 19px;
}
.markdown-content h2 {
  font-size: 17px;
}
.markdown-content h3 {
  font-size: 15px;
}
.markdown-content :is(h1, h2) {
  padding-bottom: 6px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.markdown-content p {
  margin: 0.5em 0;
}
.markdown-content :is(ul, ol) {
  padding-left: 1.6em;
}
.markdown-content ul {
  list-style: disc;
}
.markdown-content ol {
  list-style: decimal;
}
blockquote {
  padding: 8px 14px;
  margin: 12px 0;
  background: var(--el-fill-color-light);
  border-left: 3px solid var(--el-color-primary);
}
.markdown-content :deep(span > code) {
  padding: 2px 5px;
  font-size: 12px;
  background: var(--el-fill-color);
  border-radius: 4px;
}
.code-block,
.table-scroll {
  margin: 16px 0;
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
}
.table-scroll,
pre {
  max-width: 100%;
  overflow-x: auto;
}
table {
  width: max-content;
  min-width: 100%;
  font-size: 13px;
  border-collapse: collapse;
}
td,
th {
  max-width: 34em;
  padding: 8px 12px;
  border: 1px solid var(--el-border-color-lighter);
}
th,
header {
  background: var(--el-fill-color-light);
}
th {
  white-space: nowrap;
}
.left {
  text-align: left;
}
.center {
  text-align: center;
}
.right {
  text-align: right;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  font-size: 13px;
}
pre {
  padding: 14px;
  margin: 0;
  font:
    12px/1.7 Consolas,
    monospace;
  white-space: pre;
}
</style>
