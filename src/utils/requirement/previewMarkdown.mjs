// 仅生成结构化文本，文档中的 HTML、图片地址和脚本均不交给浏览器解析。
const fence = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const heading = /^ {0,3}(#{1,6})\s+(.+)$/;
const bullet = /^\s*([-+*]|\d+[.)])\s+(.+)$/;
const rule = /^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/;

function cells(line) {
  const parts = [];
  let value = "";
  const row = line.trim();
  for (let i = row.startsWith("|") ? 1 : 0; i < row.length; i++) {
    if (row[i] === "\\" && row[i + 1] === "|") {
      value += "|";
      i++;
    } else if (row[i] === "|") {
      parts.push(value.trim());
      value = "";
    } else value += row[i];
  }
  if (value || !row.endsWith("|")) parts.push(value.trim());
  return parts;
}

function tableHeader(line, next) {
  if (!line.includes("|") || !next?.includes("|")) return;
  const divider = cells(next);
  if (!divider.length || !divider.every((cell) => /^:?-+:?$/.test(cell))) return;
  const titles = cells(line);
  if (titles.length !== divider.length) return;
  return { titles, align: divider.map((cell) =>
    cell.endsWith(":") ? (cell.startsWith(":") ? "center" : "right") : "left"
  ) };
}

export function parseMarkdown(source) {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i++];
    if (!line.trim()) continue;
    const start = line.match(fence);
    if (start) {
      const close = new RegExp("^ {0,3}" + start[1][0] + "{" + start[1].length + ",}\\s*$");
      const from = i;
      while (i < lines.length && !close.test(lines[i])) i++;
      blocks.push({ kind: "code", language: start[2].trim().split(/\s+/)[0], text: lines.slice(from, i).join("\n") });
      if (i < lines.length) i++;
      continue;
    }
    const title = line.match(heading);
    if (title) {
      blocks.push({ kind: "heading", level: title[1].length, text: title[2] });
      continue;
    }
    if (rule.test(line)) {
      blocks.push({ kind: "rule" });
      continue;
    }
    const header = tableHeader(line, lines[i]);
    if (header) {
      i++;
      const rows = [];
      while (i < lines.length && lines[i].includes("|") && !fence.test(lines[i]) && !heading.test(lines[i])) {
        rows.push(cells(lines[i++]));
      }
      blocks.push({ kind: "table", ...header, rows });
      continue;
    }
    const first = line.match(bullet);
    if (first) {
      const ordered = /^\d/.test(first[1]);
      const items = [first[2]];
      while (i < lines.length) {
        const next = lines[i].match(bullet);
        if (!next || /^\d/.test(next[1]) !== ordered) break;
        items.push(next[2]);
        i++;
      }
      blocks.push({ kind: "list", ordered, start: ordered ? parseInt(first[1], 10) : undefined, items });
      continue;
    }
    if (/^\s*>/.test(line)) {
      blocks.push({kind: "quote", text: line.replace(/^\s*> ?/, "")});
      continue;
    }
    blocks.push({kind: "paragraph", text: line});
  }
  return blocks;
}

export function inlineTokens(text) {
  const tokens = [];
  const pattern = /`([^`]+)`|\*\*([^*]+)\*\*|~~([^~]+)~~|\*([^*]+)\*|\[([ xX])\] /g;
  let offset = 0;
  for (const m of text.matchAll(pattern)) {
    if (offset < m.index) tokens.push({ tag: "span", text: text.slice(offset, m.index) });
    const tag = m[1] ? "code" : m[2] ? "strong" : m[3] ? "del" : m[4] ? "em" : "span";
    tokens.push({tag, text: m[5] ? (m[5] === " " ? "☐ " : "☑ ") : m[1] || m[2] || m[3] || m[4]});
    offset = m.index + m[0].length;
  }
  if (offset < text.length) tokens.push({tag:"span",text:text.slice(offset)});
  return tokens;
}
