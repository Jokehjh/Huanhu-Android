#!/usr/bin/env node
// dev/architecture/layer-check.mjs
// 目录级依赖边界检查：按 docs/architecture-layering.md 第 2 节的分层规则，扫描 src 内部
// import/export 边，报告越层与反向依赖。脚本只做结构扫描，不改动任何源码。
//
// 用法：
//   node dev/architecture/layer-check.mjs          // 仅报告 error/warn 明细，退出码恒为 0
//   node dev/architecture/layer-check.mjs --check  // 存在 error 时退出码 1（可挂 CI/预检）
//
// 分层（自底向上）：
//   L0 基础      types · utils · i18n · platform · nativeBridge
//   L1 领域核心  library/core
//   L2 服务/状态 services · stores · hooks
//   L3 模块扩展  mods
//   L4 界面套件  library/suites
//   L5 装配/UI   library/app · components
//
// 规则：
//   L0 只能依赖 L0（不得向上到 services/stores/hooks/components/mods/library）。
//   L1 只能依赖 L0、L1（不得直连 services/stores/hooks/components/mods，业务适配经端口注入）。
//   L2 可依赖 L0/L1/L2；禁止依赖 components；引用 mods 记为 warn（应只依赖 contract 类型）。
//   L3 可向下依赖 L0/L1/L2/L3。
//   L4 可依赖 L0/L1/L2/L4；引用 components 记为 warn（边界待评估）。
//   L5 为顶层装配，不约束。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(__dirname, '../../src');

const L0 = new Set(['types', 'utils', 'i18n', 'platform', 'nativeBridge']);
const L1 = new Set(['library/core']);
const L2 = new Set(['services', 'stores', 'hooks']);
const L3 = new Set(['mods']);
const L4 = new Set(['library/suites']);
const L5 = new Set(['library/app', 'components']);

const checkMode = process.argv.includes('--check');

function layerOf(file) {
  const rel = path.relative(SRC, file).split(path.sep);
  if (rel.length === 1) {
    // 根目录下的文件：types.ts 归到 types 层，其余根文件归 root（不约束）。
    const base = rel[0].replace(/\.(ts|tsx)$/, '');
    return base === 'types' ? 'types' : 'root';
  }
  if (rel[0] === 'library') return 'library/' + (rel[1] || '');
  return rel[0];
}

function isSrc(spec) {
  return spec.startsWith('./') || spec.startsWith('../') || spec.startsWith('@/');
}

function resolve(spec, fromFile) {
  let p;
  if (spec.startsWith('@/')) p = path.join(SRC, spec.slice(2));
  else p = path.join(path.dirname(fromFile), spec);
  return path.normalize(p);
}

// 解析到实际文件（去掉扩展名后尝试 .ts/.tsx）。
function resolveFile(p) {
  if (fs.existsSync(p) && fs.statSync(p).isFile()) return p;
  for (const ext of ['.ts', '.tsx']) {
    if (fs.existsSync(p + ext)) return p + ext;
  }
  // 目录索引
  for (const ext of ['.ts', '.tsx']) {
    const idx = path.join(p, 'index' + ext);
    if (fs.existsSync(idx)) return idx;
  }
  return null;
}

const IMPORT_RE = /(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;

function classify(srcLayer, tgtLayer) {
  if (srcLayer === tgtLayer) return null;

  if (L0.has(srcLayer) && !L0.has(tgtLayer)) return 'error';
  if (L1.has(srcLayer)) {
    if (L2.has(tgtLayer) || L3.has(tgtLayer) || L4.has(tgtLayer) || L5.has(tgtLayer)) return 'error';
    return null;
  }
  if (L2.has(srcLayer)) {
    if (L5.has(tgtLayer)) return 'error';
    if (L3.has(tgtLayer)) return 'warn';
    return null;
  }
  if (L4.has(srcLayer) && L5.has(tgtLayer)) return 'warn';
  return null;
}

const errors = [];
const warns = [];
let edgeCount = 0;

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) out.push(full);
  }
  return out;
}

for (const file of walk(SRC)) {
  const text = fs.readFileSync(file, 'utf8');
  const srcLayer = layerOf(file);
  let match;
  IMPORT_RE.lastIndex = 0;
  while ((match = IMPORT_RE.exec(text))) {
    const spec = match[1];
    if (!isSrc(spec)) continue;
    const tgtFile = resolveFile(resolve(spec, file));
    if (!tgtFile || !tgtFile.startsWith(SRC)) continue;
    const tgtLayer = layerOf(tgtFile);
    edgeCount++;
    const level = classify(srcLayer, tgtLayer);
    if (!level) continue;
    const row = {
      from: path.relative(SRC, file),
      to: path.relative(SRC, tgtFile),
      spec,
    };
    (level === 'error' ? errors : warns).push(row);
  }
}

function printGroup(title, rows) {
  if (!rows.length) return;
  console.log(`\n${title}（${rows.length}）`);
  const byPair = new Map();
  for (const r of rows) {
    const key = `${r.from} -> ${r.to}`;
    if (!byPair.has(key)) byPair.set(key, r);
  }
  for (const r of byPair.values()) {
    console.log(`  ${r.from}\n      └─ ${r.to}  (${r.spec})`);
  }
}

console.log(`扫描 ${walk(SRC).length} 个源文件，${edgeCount} 条 src 内部边。`);
printGroup('ERROR 越层/反向依赖', errors);
printGroup('WARN 待评估跨层引用', warns);

const summary = `\n汇总：error ${errors.length}，warn ${warns.length}。`;
console.log(summary);

if (checkMode && errors.length > 0) process.exit(1);
