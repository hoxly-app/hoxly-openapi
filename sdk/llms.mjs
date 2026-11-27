// The API reference as plain Markdown for AI agents and other tools, served
// by hoxly-web: public/llms.txt (an index), public/llms-full.txt (the whole
// reference) and public/openapi.yaml (the spec as is).
import { fieldRows, typeLabel, oneLine } from "./model.mjs";
import { TAG_ORDER, TAG_TITLES, PLAN_NAMES, EXTRA } from "./web/copy.mjs";

const SITE = "https://www.hoxly.app";

export function files(m) {
  return {
    "public/llms.txt": index(m),
    "public/llms-full.txt": full(m),
    "public/openapi.yaml": m.raw,
  };
}

const mcp = (m) => `${m.server}/mcp`;
const fill = (m, t) => t.replaceAll("{base}", m.server).replaceAll("{mcp}", mcp(m)).replace(/\]\(\/(?!\/)/g, `](${SITE}/`);
const tags = (m) => [...TAG_ORDER.filter((t) => m.groups.some((g) => g.tag === t)), ...m.groups.map((g) => g.tag).filter((t) => !TAG_ORDER.includes(t))];

function index(m) {
  return [
    `# Hoxly API`,
    ``,
    `> Hoxly runs restaurants and bars: QR and NFC cards on the tables, digital menus, ordering, kitchen display, POS, invoices, private feedback and staff shifts. Its API gives integrations, scripts and AI agents the same data as the dashboard. Base URL ${m.server}.`,
    ``,
    `Every request carries an API key (\`Authorization: Bearer hxk_…\`), created in the dashboard under Settings › API. Keys are read-only unless created with write access, and only work at api.hoxly.app. The MCP server for AI assistants is at \`${mcp(m)}\`, with the same key.`,
    ``,
    `## Reference`,
    ``,
    `- [Full reference in Markdown](${SITE}/llms-full.txt): authentication, errors, idempotency, limits, and every operation with its parameters and fields.`,
    `- [OpenAPI description](${SITE}/openapi.yaml): OpenAPI 3.1, the source of the reference (also at https://github.com/hoxly-app/hoxly-openapi).`,
    `- [API reference](${SITE}/en/developers/api): the same reference as a web page.`,
    ``,
    `## CLI`,
    ``,
    `The \`hoxly\` CLI has a command for every operation (\`hoxly <resource> <operation>\`), with a flag for each field. Binaries for macOS, Linux and Windows: https://github.com/hoxly-app/hoxly-cli/releases. With Go: \`go install github.com/hoxly-app/hoxly-cli/cmd/hoxly@latest\`.`,
    ``,
    `## Operations`,
    ``,
    ...tags(m).flatMap((tag) => m.groups.find((g) => g.tag === tag).operations.map((o) => `- \`${o.http} ${o.path}\` (\`${o.id}\`): ${o.summary}`)),
    ``,
  ].join("\n");
}

function full(m) {
  const out = [`# Hoxly API (version ${m.version})`, ``, `Base URL: ${m.server}. MCP server: ${mcp(m)}.`, ``, m.spec.info.description.trim(), ``];
  // Paragraphs the website adds to some of those sections (sdk/web/copy.mjs).
  out.push(`## More on pagination, MCP and the CLI`, ``);
  for (const id of Object.keys(EXTRA)) for (const p of EXTRA[id].en) out.push(fill(m, p), ``);
  out.push(`# Operations`, ``);
  for (const tag of tags(m)) {
    const g = m.groups.find((x) => x.tag === tag);
    out.push(`## ${TAG_TITLES[tag]?.en ?? tag}`, ``);
    if (g.description) out.push(oneLine(g.description), ``);
    for (const o of g.operations) out.push(...operation(m, o));
  }
  return out.join("\n");
}

function operation(m, o) {
  const out = [`### ${o.summary}`, ``, `\`${o.http} ${o.path}\` · operationId \`${o.id}\` · MCP tool \`${o.id.replace(".", "_")}\``, ``];
  if (o.description) out.push(oneLine(o.description), ``);
  const meta = [];
  if (o.scopes.length) meta.push(`Permission: ${o.scopes.map((s) => `\`${s}\``).join(", ")}.`);
  if (o.plan) meta.push(`Plan: ${PLAN_NAMES[o.plan]?.en ?? o.plan} or higher.`);
  meta.push(o.access === "read" ? "Read keys can call it." : "Needs a write key.");
  if (o.rateLimit) meta.push(`Limit: ${o.rateLimit.max} per ${o.rateLimit.windowSeconds} s per key.`);
  if (o.idempotency) meta.push(`\`Idempotency-Key\` header ${o.idempotency}.`);
  if (meta.length) out.push(meta.join(" "), ``);
  const rows = [
    ...o.pathParams.map((p) => ({ name: p.name, where: "path", type: "string", required: true, description: oneLine(p.description) })),
    ...o.query.map((p) => ({ name: p.name, where: "query", type: typeLabel(m, p.schema), required: !!p.required, description: oneLine(p.description) })),
  ];
  if (rows.length) out.push(`Parameters:`, ``, ...table(rows, true), ``);
  if (o.errors.length) out.push(`Errors: ${o.errors.join(", ")}.`, ``);
  if (o.body) out.push(`Body (JSON):`, ``, ...table(fieldRows(m, o.body.schema)), ``);
  if (o.responseType && o.responseType !== "application/json") out.push(`Returns: a \`${o.responseType}\` file.`, ``);
  else if (o.response) {
    const r = fieldRows(m, o.response);
    if (r.length) out.push(`Returns (${o.okCode}):`, ``, ...table(r), ``);
  }
  if (o.notModified) out.push(`Sends an \`ETag\`; with a matching \`If-None-Match\` it answers \`304\` with no body.`, ``);
  return out;
}

function table(rows, where = false) {
  const esc = (s) => String(s ?? "").replace(/\|/g, "\\|");
  return [
    `| Name |${where ? " In |" : ""} Type | Required | Description |`,
    `| --- |${where ? " --- |" : ""} --- | --- | --- |`,
    ...rows.map((r) => `| \`${r.name}\` |${where ? ` ${r.where} |` : ""} ${esc(r.type)} | ${r.required ? "yes" : "no"} | ${esc(r.description)} |`),
  ];
}
