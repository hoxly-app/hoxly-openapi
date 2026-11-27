// hoxly-web's API reference page (/developers/api and /en/developers/api),
// from openapi.yaml, into one file: lib/api-reference.ts. It holds the
// structure (groups, sections, parameters, response fields, cURL samples) and
// the copy in English and Spanish. English comes from the spec (info.description
// for the general sections, then each operation) plus a little of copy.mjs;
// Spanish from es.json, which maps every English string taken from the spec
// to its Spanish, and copy.mjs. A new or changed string stops the emitter
// with the list of strings missing from es.json.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fieldRows, sampleValue, typeLabel, oneLine, HEADER } from "../model.mjs";
import { TAG_ORDER, TAG_TITLES, PLAN_NAMES, END_SECTIONS, EXTRA, SAMPLES } from "./copy.mjs";
import { infoSections } from "../info.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const dict = JSON.parse(readFileSync(join(here, "es.json"), "utf8"));
const missing = new Set();
const used = new Set();
function es(en) {
  if (!en) return en;
  used.add(en);
  if (dict[en]) return dict[en];
  missing.add(en);
  return en;
}

export const anchor = (opId) => opId.replace(/[._]/g, "-");

export function files(m) {
  const MCP = m.server + "/mcp";
  const fill = (t) => t.replaceAll("{base}", m.server).replaceAll("{mcp}", MCP);
  
  // Operation ids named in prose become links to their section, titled with the summary.
  const ids = m.operations.map((o) => o.id).sort((a, b) => b.length - a.length);
  const summaries = { en: Object.fromEntries(m.operations.map((o) => [o.id, o.summary])), es: {} };
  const link = (text, lang, self) =>
    text.replace(/`?\b([a-z][a-z0-9_]*\.[a-z][a-z0-9_]*)\b`?/g, (whole, id) => {
      if (!ids.includes(id) || id === self) return whole;
      return `[${summaries[lang][id]}](#${anchor(id)})`;
    });

  const tags = [...TAG_ORDER.filter((t) => m.groups.some((g) => g.tag === t)), ...m.groups.map((g) => g.tag).filter((t) => !TAG_ORDER.includes(t))];
  for (const t of tags) if (!TAG_TITLES[t]) throw new Error(`sdk/web/copy.mjs: no title for tag "${t}" (TAG_TITLES)`);
  for (const o of m.operations) summaries.es[o.id] = es(o.summary);

  const reference = [];
  const copy = { en: { groups: {}, sections: {} }, es: { groups: {}, sections: {} } };

  // General sections, from info.description: code blocks go to the sample panel.
  const info = infoSections(m.spec.info.description);
  const cellNeedsText = (c) => /[A-Za-z]{2,}/.test(c.replace(/`[^`]*`/g, ""));
  const handSection = (s) => {
    const pretty = (c) => {
      if (c.lang !== "json") return c.code;
      try {
        return JSON.stringify(JSON.parse(c.code), null, 2);
      } catch {
        return c.code;
      }
    };
    const codes = s.blocks.filter((b) => b.code).map((b) => ({ label: b.code.lang || "text", code: pretty(b.code) }));
    const samples = codes.length ? codes : SAMPLES[s.id] ? [{ label: SAMPLES[s.id].label, code: fill(SAMPLES[s.id].code) }] : [];
    const blocks = { en: [], es: [] };
    for (const b of s.blocks) {
      if (b.p) {
        blocks.en.push({ p: link(b.p, "en") });
        blocks.es.push({ p: link(es(b.p), "es") });
      } else if (b.ul) {
        blocks.en.push({ ul: b.ul.map((t) => link(t, "en")) });
        blocks.es.push({ ul: b.ul.map((t) => link(es(t), "es")) });
      } else if (b.table) {
        const tr = (c) => (cellNeedsText(c) ? es(c) : c);
        blocks.en.push({ table: b.table });
        blocks.es.push({ table: { head: b.table.head.map(tr), rows: b.table.rows.map((r) => r.map(tr)) } });
      }
    }
    for (const lang of ["en", "es"]) for (const t of EXTRA[s.id]?.[lang] ?? []) blocks[lang].push({ p: link(fill(t), lang) });
    copy.en.sections[s.id] = { title: s.title, blocks: blocks.en };
    copy.es.sections[s.id] = { title: es(s.title), blocks: blocks.es };
    return { id: s.id, ...(samples.length ? { samples } : {}) };
  };
  for (const id of Object.keys(EXTRA)) if (!info.some((s) => s.id === id)) throw new Error(`sdk/web/copy.mjs: EXTRA.${id} names no section of info.description`);
  reference.push({ id: "start", sections: info.filter((s) => !END_SECTIONS.includes(s.id)).map(handSection) });
  copy.en.groups.start = "Getting started";
  copy.es.groups.start = "Primeros pasos";

  for (const tag of tags) {
    const g = m.groups.find((x) => x.tag === tag);
    copy.en.groups[tag] = TAG_TITLES[tag].en;
    copy.es.groups[tag] = TAG_TITLES[tag].es;
    const group = { id: tag, sections: [] };
    if (g.description) {
      group.intro = true;
      copy.en.sections[`group-${tag}`] = { title: TAG_TITLES[tag].en, body: [link(oneLine(g.description), "en")] };
      copy.es.sections[`group-${tag}`] = { title: TAG_TITLES[tag].es, body: [link(es(oneLine(g.description)), "es")] };
    }
    for (const o of g.operations) {
      const id = anchor(o.id);
      const params = { en: {}, es: {} };
      const put = (key, desc) => {
        if (!desc) return;
        params.en[key] = link(desc, "en", o.id);
        params.es[key] = link(es(desc), "es", o.id);
      };
      const list = (rows, prefix) =>
        rows.map((r) => {
          put(`${prefix}:${r.name}`, r.description);
          const extra = extras(r.schema, r.description);
          if (extra) {
            params.en[`${prefix}:${r.name}`] = [params.en[`${prefix}:${r.name}`], extra.en].filter(Boolean).join(" ");
            params.es[`${prefix}:${r.name}`] = [params.es[`${prefix}:${r.name}`], extra.es].filter(Boolean).join(" ");
          }
          return { name: r.name, type: r.type, ...(r.required ? { required: true } : {}) };
        });

      const pathRows = o.pathParams.map((p) => ({ name: p.name, type: "string", required: true, description: oneLine(p.description), schema: p.schema ?? {} }));
      const queryRows = o.query.map((p) => ({ name: p.name, type: typeLabel(m, p.schema), required: !!p.required, description: oneLine(p.description), schema: m.merge(p.schema) ?? {} }));
      const bodyRows = o.body ? fieldRows(m, o.body.schema) : [];
      const respRows = o.response ? fieldRows(m, o.response) : [];

      const def = { id, operationId: o.id, endpoint: { method: o.http, path: "/v1" + o.path } };
      if (pathRows.length) def.path = list(pathRows, "p");
      if (queryRows.length) def.query = list(queryRows, "q");
      if (bodyRows.length) def.body = list(bodyRows, "b");
      if (respRows.length) def.response = list(respRows, "r");
      if (o.scopes.length) def.scopes = o.scopes;
      if (o.plan) {
        if (!PLAN_NAMES[o.plan]) throw new Error(`sdk/web/copy.mjs: no name for plan "${o.plan}" (PLAN_NAMES)`);
        def.plan = o.plan;
      }
      def.access = o.access;
      if (o.rateLimit) def.rateLimit = o.rateLimit;
      if (o.idempotency) def.idempotency = o.idempotency;
      if (o.errors.length) def.errors = o.errors;
      if (o.notModified) def.notModified = true;
      def.samples = [{ label: "cURL", code: curl(m, o) }];
      if (o.responseExample !== undefined) def.responseSample = { label: o.okCode, code: JSON.stringify(o.responseExample, null, 2) };
      group.sections.push(def);

      const body = o.description ? o.description.split(/\n\s*\n/).map(oneLine) : [];
      const returns = returnsText(o);
      copy.en.sections[id] = {
        title: o.summary,
        ...(body.length ? { body: body.map((t) => link(t, "en", o.id)) } : {}),
        ...(returns ? { returns: returns.en } : {}),
        params: params.en,
      };
      copy.es.sections[id] = {
        title: summaries.es[o.id],
        ...(body.length ? { body: body.map((t) => link(es(t), "es", o.id)) } : {}),
        ...(returns ? { returns: returns.es } : {}),
        params: params.es,
      };
    }
    reference.push(group);
  }

  reference.push({ id: "more", sections: info.filter((s) => END_SECTIONS.includes(s.id)).map(handSection) });
  copy.en.groups.more = "Agents and tools";
  copy.es.groups.more = "Agentes y herramientas";

  if (missing.size) {
    const out = [...missing].map((t) => `  ${JSON.stringify(t)}: ""`).join(",\n");
    throw new Error(`sdk/web/es.json has no Spanish for ${missing.size} string(s) from the spec; add them:\n${out}`);
  }
  const unused = Object.keys(dict).filter((k) => !used.has(k));
  if (unused.length) console.warn(`sdk/web/es.json: ${unused.length} entr${unused.length === 1 ? "y is" : "ies are"} no longer used; delete them:\n${unused.map((k) => "  " + JSON.stringify(k)).join("\n")}`);

  const plans = Object.fromEntries(Object.entries(PLAN_NAMES).map(([k, v]) => [k, v]));
  const ts = `// ${HEADER(m.version)}
// In hoxly-openapi: node sdk/generate.mjs web ../hoxly-web

/**
 * The API reference at /developers/api: structure, parameters, response
 * fields and cURL samples, plus its copy in Spanish and English. Parameter
 * copy is keyed "<where>:<name>": p (path), q (query), b (body), r (response).
 */

export const BASE_URL = ${JSON.stringify(m.server)}
export const MCP_URL = ${JSON.stringify(MCP)}
export const API_VERSION = ${JSON.stringify(m.version)}

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
export type Param = { name: string; type: string; required?: boolean }
export type Sample = { label: string; code: string }
export type Plan = ${Object.keys(PLAN_NAMES).map((k) => JSON.stringify(k)).join(" | ")}
export type SectionDef = {
  id: string
  operationId?: string
  endpoint?: { method: Method; path: string }
  path?: Param[]
  query?: Param[]
  body?: Param[]
  response?: Param[]
  scopes?: string[]
  plan?: Plan
  access?: "read" | "write"
  rateLimit?: { max: number; windowSeconds: number }
  idempotency?: "required" | "optional"
  errors?: string[]
  notModified?: boolean
  samples?: Sample[]
  responseSample?: Sample
}
export type GroupDef = { id: string; intro?: boolean; sections: SectionDef[] }
export type Table = { head: string[]; rows: string[][] }
export type Block = { p: string } | { ul: string[] } | { table: Table }
export type SectionCopy = { title: string; blocks?: Block[]; body?: string[]; returns?: string; params?: Record<string, string> }
export type ApiCopy = { groups: Record<string, string>; sections: Record<string, SectionCopy> }

export const PLAN_NAMES: Record<Plan, { es: string; en: string }> = ${JSON.stringify(plans, null, 2)}

export const reference: GroupDef[] = ${JSON.stringify(reference, null, 2)}

export const apiCopy: { es: ApiCopy; en: ApiCopy } = ${JSON.stringify({ es: copy.es, en: copy.en }, null, 2)}
`;
  return { "lib/api-reference.ts": ts };
}

/** Enum values, ranges and defaults not already in the description. */
function extras(s, desc = "") {
  if (!s) return null;
  const en = [];
  const es = [];
  const vals = s.enum ?? (s.anyOf ?? s.oneOf)?.flatMap((v) => v.enum ?? (v.const !== undefined ? [v.const] : [])) ?? [];
  const list = vals.filter((v) => v !== null);
  if (list.length && !list.every((v) => desc.includes("`" + v + "`") || desc.includes(String(v)))) {
    const l = list.map((v) => "`" + v + "`").join(", ");
    en.push(`One of ${l}.`);
    es.push(`Uno de ${l}.`);
  }
  if (s.minimum !== undefined && s.maximum !== undefined && !/\d/.test(desc)) {
    en.push(`From ${s.minimum} to ${s.maximum}.`);
    es.push(`De ${s.minimum} a ${s.maximum}.`);
  }
  if (s.default !== undefined && !/default/i.test(desc)) {
    en.push(`Default \`${JSON.stringify(s.default)}\`.`);
    es.push(`Por defecto, \`${JSON.stringify(s.default)}\`.`);
  }
  return en.length ? { en: en.join(" "), es: es.join(" ") } : null;
}

function returnsText(o) {
  if (o.responseType && o.responseType !== "application/json") {
    const t = o.responseType.split(";")[0];
    return { en: `A \`${t}\` file.`, es: `Un archivo \`${t}\`.` };
  }
  if (o.okCode === "204") return { en: "Nothing (`204`).", es: "Nada (`204`)." };
  if (o.okCode === "201") return { en: "`201` with what was created:", es: "`201` con lo creado:" };
  return null;
}

function curl(m, o) {
  const path = o.path.replace(/\{(\w+)\}/g, (_, n) => {
    const p = o.pathParams.find((x) => x.name === n);
    return String(sampleValue(m, p?.schema ?? { type: "string" }, n === "id" ? `${o.resource}Id` : n));
  });
  const q = o.query.filter((p) => p.required).map((p) => `${p.name}=${encodeURIComponent(String(sampleValue(m, p.schema, p.name)))}`);
  const url = `${m.server}${path}${q.length ? "?" + q.join("&") : ""}`;
  const lines = [`curl${o.http === "GET" ? "" : ` -X ${o.http}`} ${q.length ? `"${url}"` : url}`, `  -H "Authorization: Bearer hxk_…"`];
  if (o.idempotency) lines.push(`  -H "Idempotency-Key: ${o.resource}-${o.method}-2026-11-27-0001"`);
  if (o.body) {
    const body = o.body.example ?? sampleValue(m, o.body.schema);
    lines.push(`  -H "Content-Type: application/json"`);
    lines.push(`  -d '${JSON.stringify(body, null, 2).replace(/'/g, "'\\''").replace(/\n/g, "\n  ")}'`);
  }
  return lines.join(" \\\n");
}
