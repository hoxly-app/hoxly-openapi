// info.description as sections: the text before the first "## " heading is
// the introduction, then one section per heading. Each section is a list of
// blocks: paragraphs, bullet lists, tables and fenced code.

export const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function infoSections(description) {
  const sections = [];
  let cur = { id: "introduction", title: "Introduction", blocks: [] };
  const lines = (description ?? "").split("\n");
  let i = 0;
  const flushPara = (buf) => {
    if (buf.length) cur.blocks.push({ p: buf.join(" ").trim() });
    buf.length = 0;
  };
  const para = [];
  while (i < lines.length) {
    const line = lines[i];
    const h = line.match(/^##\s+(.+)$/);
    if (h) {
      flushPara(para);
      sections.push(cur);
      cur = { id: slug(h[1]), title: h[1].trim(), blocks: [] };
      i++;
      continue;
    }
    if (line.startsWith("```")) {
      flushPara(para);
      const lang = line.slice(3).trim();
      const code = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) code.push(lines[i++]);
      i++;
      cur.blocks.push({ code: { lang, code: code.join("\n") } });
      continue;
    }
    if (line.startsWith("|")) {
      flushPara(para);
      const rows = [];
      while (i < lines.length && lines[i].startsWith("|")) rows.push(lines[i++]);
      const cells = (l) => l.trim().slice(1, -1).split(" | ").map((c) => c.trim());
      cur.blocks.push({ table: { head: cells(rows[0]), rows: rows.slice(2).map(cells) } });
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      flushPara(para);
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        let item = lines[i++].replace(/^[-*]\s+/, "");
        while (i < lines.length && /^\s{2,}\S/.test(lines[i])) item += " " + lines[i++].trim();
        items.push(item);
      }
      cur.blocks.push({ ul: items });
      continue;
    }
    if (!line.trim()) flushPara(para);
    else para.push(line.trim());
    i++;
  }
  flushPara(para);
  sections.push(cur);
  return sections.filter((s) => s.blocks.length);
}
