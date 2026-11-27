// Reads openapi.yaml into what the emitters need: one entry per operation,
// grouped by tag, plus helpers to walk schemas (refs, allOf, nullable types).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import YAML from "yaml";

const METHODS = ["get", "post", "put", "patch", "delete"];
const here = dirname(fileURLToPath(import.meta.url));
export const SPEC_PATH = join(here, "..", "openapi.yaml");

export const refName = (ref) => ref.split("/").pop();

export function loadModel(specPath = SPEC_PATH) {
  const raw = readFileSync(specPath, "utf8");
  const spec = YAML.parse(raw);
  const schemas = spec.components?.schemas ?? {};
  const params = spec.components?.parameters ?? {};
  const deref = (s) => {
    let out = s;
    for (let i = 0; out?.$ref && i < 20; i++) out = schemas[refName(out.$ref)];
    return out;
  };
  const derefParam = (p) => (p.$ref ? params[refName(p.$ref)] : p);

  const operations = [];
  for (const [path, item] of Object.entries(spec.paths ?? {})) {
    for (const http of METHODS) {
      const op = item[http];
      if (!op) continue;
      const id = op.operationId;
      if (!/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/.test(id ?? "")) throw new Error(`${http.toUpperCase()} ${path}: operationId must be <resource>.<method>, got ${id}`);
      const [resource, method] = id.split(".");
      const all = [...(item.parameters ?? []), ...(op.parameters ?? [])].map(derefParam);
      const body = op.requestBody?.content?.["application/json"];
      const [okCode, ok] = Object.entries(op.responses ?? {}).find(([code]) => code.startsWith("2")) ?? [];
      const okJson = ok?.content?.["application/json"];
      const okOther = ok?.content ? Object.keys(ok.content).find((t) => t !== "application/json") : undefined;
      operations.push({
        id,
        resource,
        method,
        http: http.toUpperCase(),
        path,
        summary: op.summary ?? "",
        description: (op.description ?? "").trim(),
        tag: op.tags?.[0] ?? resource,
        deprecated: !!op.deprecated,
        pathParams: all.filter((p) => p.in === "path"),
        query: all.filter((p) => p.in === "query"),
        idempotency: (() => {
          const h = all.find((p) => p.in === "header" && p.name === "Idempotency-Key");
          return h ? (h.required ? "required" : "optional") : null;
        })(),
        body: body ? { schema: body.schema, example: exampleOf(body), required: !!op.requestBody.required } : null,
        okCode: okCode ?? "200",
        okDescription: ok?.description ?? "",
        response: okJson?.schema ?? null,
        responseExample: okJson ? exampleOf(okJson) : undefined,
        responseType: okJson ? "application/json" : okOther ?? null,
        scopes: op["x-hoxly-scopes"] ?? [],
        feature: op["x-hoxly-plan-feature"] ?? null,
        plan: op["x-hoxly-plan"] ?? null,
        rateLimit: op["x-hoxly-rate-limit"] ?? null,
        access: op["x-hoxly-access"] ?? (http === "get" ? "read" : "write"),
        errors: Object.keys(op.responses ?? {}).filter((c) => /^[45]\d\d$/.test(c)),
        notModified: Boolean(op.responses?.["304"]),
      });
    }
  }

  const tagInfo = Object.fromEntries((spec.tags ?? []).map((t) => [t.name, { description: (t.description ?? "").trim(), title: t["x-displayName"] ?? null }]));
  const tagOrder = [...(spec.tags ?? []).map((t) => t.name)];
  for (const op of operations) if (!tagOrder.includes(op.tag)) tagOrder.push(op.tag);
  const groups = tagOrder
    .map((tag) => ({ tag, ...(tagInfo[tag] ?? { description: "", title: null }), operations: operations.filter((o) => o.tag === tag) }))
    .filter((g) => g.operations.length);

  return { raw, spec, version: spec.info.version, server: spec.servers[0].url, schemas, operations, groups, deref, merge: (s) => merge(s, deref) };
}

function exampleOf(content) {
  if (content.example !== undefined) return content.example;
  const first = content.examples && Object.values(content.examples)[0];
  return first?.value;
}

/** Flattens refs and allOf into one schema (properties merged, required joined). */
export function merge(schema, deref) {
  const s = deref(schema);
  if (!s?.allOf) return s;
  const { allOf, ...rest } = s;
  const out = { type: "object", properties: {}, required: [] };
  for (const part of [...allOf, rest]) {
    const m = merge(part, deref) ?? {};
    Object.assign(out.properties, m.properties ?? {});
    for (const r of m.required ?? []) if (!out.required.includes(r)) out.required.push(r);
    if (m.description && !out.description) out.description = m.description;
  }
  if (rest.description) out.description = rest.description;
  return out;
}

/** Variants of a union without the null branch, and whether null is allowed. */
export function nonNull(s) {
  const alts = s?.anyOf ?? s?.oneOf;
  if (alts) {
    const rest = alts.filter((a) => a.type !== "null");
    return { variants: rest, nullable: rest.length < alts.length };
  }
  if (Array.isArray(s?.type) && s.type.includes("null")) return { variants: [{ ...s, type: s.type.filter((t) => t !== "null").length === 1 ? s.type.find((t) => t !== "null") : s.type.filter((t) => t !== "null") }], nullable: true };
  return { variants: [s], nullable: false };
}

/** A short type label: string, integer, enum, object, Order[], string | null… */
export function typeLabel(m, raw) {
  if (!raw) return "any";
  if (raw.$ref) {
    const target = m.deref(raw);
    if (target && (target.properties || target.allOf)) return refName(raw.$ref);
    return typeLabel(m, target);
  }
  const { variants, nullable } = nonNull(raw);
  const one = (s) => {
    if (s.$ref) return typeLabel(m, s);
    if (s.const !== undefined) return JSON.stringify(s.const);
    if (s.enum) return "enum";
    if (s.anyOf || s.oneOf) return typeLabel(m, s);
    const t = Array.isArray(s.type) ? s.type.join(" | ") : s.type;
    if (t === "array") return `${typeLabel(m, s.items)}[]`;
    if (t === "object" || s.properties) return s.properties ? "object" : "map";
    if (t === "string" && s.format && ["date", "date-time", "uuid", "email", "uri"].includes(s.format)) return `string (${s.format})`;
    return t ?? "any";
  };
  const parts = [...new Set(variants.map(one))];
  return parts.join(" | ") + (nullable ? " | null" : "");
}

/** The single object schema behind a property, if any (through refs, nullable and arrays). */
export function objectOf(m, raw) {
  const s = m.merge(raw);
  if (!s) return null;
  const { variants } = nonNull(s);
  if (variants.length !== 1) return null;
  const v = m.merge(variants[0]);
  if (!v) return null;
  if (v.properties) return { schema: v, array: false };
  if (v.type === "array") {
    const it = m.merge(v.items);
    if (it?.properties) return { schema: it, array: true };
  }
  return null;
}

/** Fields of an object schema as rows, nested objects as dotted names (arrays as name[].field). */
export function fieldRows(m, schema, { prefix = "", depth = 0, maxDepth = 3 } = {}) {
  const s = m.merge(schema);
  const out = [];
  const required = s?.required ?? [];
  for (const [name, raw] of Object.entries(s?.properties ?? {})) {
    const r = m.merge(raw) ?? {};
    const full = prefix + name;
    out.push({ name: full, type: typeLabel(m, raw), required: required.includes(name), description: oneLine(raw.description ?? r.description ?? ""), schema: r, raw });
    if (depth + 1 >= maxDepth) continue;
    const inner = objectOf(m, raw);
    if (inner) out.push(...fieldRows(m, inner.schema, { prefix: full + (inner.array ? "[]." : "."), depth: depth + 1, maxDepth }));
  }
  return out;
}

export const oneLine = (t) => (t ?? "").trim().replace(/\s*\n\s*/g, " ");

/** Value used in samples for a parameter or field. */
export function sampleValue(m, raw, name = "") {
  const s = m.merge(raw) ?? {};
  if (raw?.example !== undefined) return raw.example;
  if (s.example !== undefined) return s.example;
  if (s.examples?.length) return s.examples[0];
  if (s.default !== undefined) return s.default;
  if (s.const !== undefined) return s.const;
  if (s.enum) return s.enum.find((v) => v !== null);
  const { variants } = nonNull(s);
  const v = m.merge(variants[0]) ?? {};
  if (v !== s && (v.enum || v.const !== undefined || v.type)) return sampleValue(m, v, name);
  const t = Array.isArray(v.type) ? v.type.find((x) => x !== "null") : v.type;
  if (t === "string") {
    if (v.format === "uuid" || /id$/i.test(name)) return uuidFor(name);
    if (v.format === "date-time" || /(At|Since)$/.test(name)) return "2026-11-27T09:30:00.000Z";
    if (v.format === "date" || /\\d\{4\}-\\d\{2\}-\\d\{2\}/.test(v.pattern ?? "") || v.pattern === "^\\d{4}-\\d{2}-\\d{2}$") return "2026-11-27";
    if (/^\^.*\\d\{2\}:\\d\{2\}/.test(v.pattern ?? "")) return "09:00";
    return name || "text";
  }
  if (t === "integer" || t === "number") return v.minimum !== undefined && v.minimum > 0 ? v.minimum : 1;
  if (t === "boolean") return true;
  if (t === "array") return [sampleValue(m, v.items, name)];
  if (t === "object" || v.properties) {
    const o = {};
    for (const k of v.required ?? []) o[k] = sampleValue(m, v.properties[k], k);
    return o;
  }
  return null;
}

export const HEADER = (version) => `Generated by hoxly-openapi/sdk from openapi.yaml (API version ${version}). Do not edit by hand.`;

/** A stable, made-up UUID per name, so samples don't repeat one id everywhere. */
export function uuidFor(name) {
  const h = createHash("sha256").update(`hoxly:${name}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${"89ab"[parseInt(h[16], 16) % 4]}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
