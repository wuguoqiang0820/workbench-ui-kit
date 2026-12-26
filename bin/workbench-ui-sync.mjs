#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(KIT_ROOT, 'package.json'), 'utf8'));

function printHelp() {
  console.log(`Usage: workbench-ui-sync <target-dir> [--tokens-only]

Copies tokens.css (and workbench.css unless --tokens-only) from @wgq/workbench-ui
into a target directory for Go //go:embed, Rust, Python, or static web projects.`);
}

const argv = process.argv.slice(2);
if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
  printHelp();
  process.exit(argv.length === 0 ? 2 : 0);
}

const tokensOnly = argv.includes('--tokens-only');
const targetArg = argv.find(a => !a.startsWith('-'));
if (!targetArg) {
  console.error('workbench-ui-sync: missing <target-dir>');
  process.exit(2);
}

const destDir = path.resolve(targetArg);
fs.mkdirSync(destDir, { recursive: true });

const files = tokensOnly ? ['tokens.css'] : ['tokens.css', 'workbench.css'];
const banner = `/* Synced from @wgq/workbench-ui@${pkg.version} — DO NOT EDIT DIRECTLY */\n`;

for (const name of files) {
  const src = fs.readFileSync(path.join(KIT_ROOT, name), 'utf8');
  const dst = path.join(destDir, name);
  fs.writeFileSync(dst, banner + src, 'utf8');
  console.log(`synced ${name} -> ${path.relative(process.cwd(), dst) || dst}`);
}
