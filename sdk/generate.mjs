#!/usr/bin/env node
// Writes what is generated from openapi.yaml into another checkout:
//   llms  hoxly-web's public/llms.txt, public/llms-full.txt and public/openapi.yaml
//   web   hoxly-web's API reference page data and copy (lib/api-reference.ts)
//
//   node sdk/generate.mjs <llms|web> <path to the checkout>
//
// Only generated files are written; the rest of each checkout is hand-written.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { loadModel } from "./model.mjs";

const emitters = {
  llms: () => import("./llms.mjs"),
  web: () => import("./web/index.mjs"),
};

const [target, dir] = process.argv.slice(2);
if (!emitters[target] || !dir) {
  console.error("Usage: node sdk/generate.mjs <llms|web> <checkout>");
  process.exit(1);
}

const model = loadModel();
const { files } = await emitters[target]();
for (const [rel, content] of Object.entries(files(model))) {
  const path = resolve(dir, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  console.log(`wrote ${rel}`);
}
