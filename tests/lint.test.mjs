import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { lintWorkbenchUI } from '../lib/lint.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('workbench-ui-kit tokens.css and workbench.css pass strict self-lint with zero warnings', () => {
  const res = lintWorkbenchUI({
    tokenFiles: [path.join(ROOT, 'tokens.css')],
    cssFiles: [path.join(ROOT, 'workbench.css')],
    prefix: 'wb-',
    strictColors: true,
  });
  assert.equal(res.ok, true, JSON.stringify(res.issues, null, 2));
  assert.equal(res.errorCount, 0);
  assert.equal(res.warningCount, 0);
});

test('linter catches missing color-mix fallback, missing mobile rules, raw colors, and undefined classes', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-lint-test-'));
  try {
    const badCss = path.join(tmp, 'bad.css');
    const badHtml = path.join(tmp, 'index.html');
    fs.writeFileSync(badCss, `
.app-card {
  color: #123456;
  background: color-mix(in srgb, #2563eb 12%, transparent);
}
.app-modal { width: 500px; }
.app-input { padding: 6px; }
.app-table th { padding: 8px; }
`);
    fs.writeFileSync(badHtml, `<div class="app-card app-ghost"></div>`);

    const res = lintWorkbenchUI({
      cssFiles: [badCss],
      markupFiles: [badHtml],
      prefix: 'app-',
      strictColors: true,
    });

    assert.equal(res.ok, false);
    const rules = new Set(res.issues.map(i => i.rule));
    assert.ok(rules.has('css/color-mix-fallback'), 'should flag color-mix without fallback');
    assert.ok(rules.has('css/no-raw-colors'), 'should flag raw hex color');
    assert.ok(rules.has('css/dual-theme-or-dsh-tokens'), 'should flag missing theme support');
    assert.ok(rules.has('css/mobile-breakpoint'), 'should flag missing mobile breakpoint');
    assert.ok(rules.has('css/mobile-modal-bottom-sheet'), 'should flag modal without mobile bottom sheet');
    assert.ok(rules.has('css/mobile-input-zoom-guard'), 'should flag missing coarse pointer 16px rule');
    assert.ok(rules.has('css/no-undefined-prefixed-classes'), 'should flag .app-ghost');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('linter validates inline CSS inside JS files and checks prefixed class coverage', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-inline-test-'));
  try {
    const jsPath = path.join(tmp, 'plugin.js');
    fs.writeFileSync(jsPath, `
function View() {
  return '<div class="px-box px-missing"><input class="px-input" /></div>';
}
const CSS = \`
.px-box { background: var(--dsw-alias-bg-layer-1, #fff); }
.px-input { font-size: 13px; }
@media (max-width: 640px) { .px-box { padding: 10px; } }
@media (max-width: 640px) and (pointer: coarse) { .px-input { font-size: 16px; } }
\`;
`);
    const res = lintWorkbenchUI({
      inlineJsFiles: [jsPath],
      prefix: 'px-',
    });
    assert.equal(res.ok, false);
    assert.equal(res.issues.length, 1);
    assert.equal(res.issues[0].rule, 'css/no-undefined-prefixed-classes');
    assert.match(res.issues[0].message, /px-missing/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('linter allows fallback colors inside var(--token, fallback) shorthands', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-var-test-'));
  try {
    const okCss = path.join(tmp, 'ok.css');
    fs.writeFileSync(okCss, `
.demo-card {
  border: 1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.2));
  background: rgba(37,99,235,.12);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary, #2563eb) 12%, transparent);
}
@media (max-width: 640px) { .demo-card { padding: 10px; } }
`);
    const res = lintWorkbenchUI({ cssFiles: [okCss], strictColors: true });
    assert.equal(res.ok, true, JSON.stringify(res.issues, null, 2));
    assert.equal(res.warningCount, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('workbench-ui-sync copies tokens.css and workbench.css into target directory', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-sync-test-'));
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'bin/workbench-ui-sync.mjs'), tmp], { encoding: 'utf8' });
    assert.ok(fs.existsSync(path.join(tmp, 'tokens.css')));
    assert.ok(fs.existsSync(path.join(tmp, 'workbench.css')));
    const tokens = fs.readFileSync(path.join(tmp, 'tokens.css'), 'utf8');
    assert.match(tokens, /Synced from @wgq\/workbench-ui/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
