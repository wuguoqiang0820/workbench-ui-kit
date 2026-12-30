#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(KIT_ROOT, 'package.json'), 'utf8'));

function printHelp() {
  console.log(`Usage: workbench-ui-sync <target-dir> [options]

Copies @wgq/workbench-ui stylesheets into a target directory for Go //go:embed,
Rust, Python, or static web projects.

Options:
  --tokens-only   Only copy tokens.css
  --all           Copy tokens.css, workbench.css, layouts.css, components.css, all.css
  --bundle        Generate a single self-contained workbench-all.css (no @import)
  --antd          Also include adapters/antd.css (or append it into --bundle)
  -h, --help      Show this help`);
}

const argv = process.argv.slice(2);
if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
  printHelp();
  process.exit(argv.length === 0 ? 2 : 0);
}

const tokensOnly = argv.includes('--tokens-only');
const syncAll = argv.includes('--all');
const bundle = argv.includes('--bundle');
const includeAntd = argv.includes('--antd');
const targetArg = argv.find(a => !a.startsWith('-'));
if (!targetArg) {
  console.error('workbench-ui-sync: missing <target-dir>');
  process.exit(2);
}

const destDir = path.resolve(targetArg);
fs.mkdirSync(destDir, { recursive: true });

const banner = `/* Synced from @wgq/workbench-ui@${pkg.version} — DO NOT EDIT DIRECTLY */\n`;

if (bundle) {
  const parts = ['tokens.css', 'workbench.css', 'layouts.css', 'components.css'];
  if (includeAntd) parts.push('adapters/antd.css');
  const merged = parts
    .map(rel => `/* ===== ${rel} ===== */\n${fs.readFileSync(path.join(KIT_ROOT, rel), 'utf8').trim()}`)
    .join('\n\n');
  const dst = path.join(destDir, 'workbench-all.css');
  fs.writeFileSync(dst, `${banner}\n${merged}\n`, 'utf8');
  console.log(`bundled ${parts.join(' + ')} -> ${path.relative(process.cwd(), dst) || dst}`);
  process.exit(0);
}

const files = tokensOnly
  ? ['tokens.css']
  : syncAll
    ? ['tokens.css', 'workbench.css', 'layouts.css', 'components.css', 'all.css']
    : ['tokens.css', 'workbench.css'];

if (includeAntd) {
  files.push('adapters/antd.css');
}

for (const rel of files) {
  const src = fs.readFileSync(path.join(KIT_ROOT, rel), 'utf8');
  const outName = path.basename(rel);
  const dst = path.join(destDir, outName);
  fs.writeFileSync(dst, banner + src, 'utf8');
  console.log(`synced ${rel} -> ${path.relative(process.cwd(), dst) || dst}`);
}
