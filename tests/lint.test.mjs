import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { expandGlobs, lintWorkbenchUI, loadConfigFile } from '../lib/lint.mjs';
import { observeStickyOffsets } from '../lib/sticky.js';
import {
  bindOverlay,
  createToast,
  getInitHeadSnippet,
  initDensityToggle,
  initSidebar,
} from '../lib/shell.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('all workbench-ui-kit stylesheets and showcase markup pass strict self-lint with zero warnings', () => {
  const res = lintWorkbenchUI({
    tokenFiles: [path.join(ROOT, 'tokens.css')],
    cssFiles: [
      path.join(ROOT, 'workbench.css'),
      path.join(ROOT, 'layouts.css'),
      path.join(ROOT, 'components.css'),
      path.join(ROOT, 'adapters/antd.css'),
    ],
    markupFiles: [path.join(ROOT, 'preview/showcase.html')],
    prefix: 'wb-',
    strictColors: true,
  });
  assert.equal(res.ok, true, JSON.stringify(res.issues, null, 2));
  assert.equal(res.errorCount, 0);
  assert.equal(res.warningCount, 0);
});

test('linter catches missing color-mix fallback, missing mobile rules, raw colors, drawer safe-area, and undefined classes', () => {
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
.app-drawer { width: 420px; }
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
    assert.ok(rules.has('css/mobile-drawer-safe-area'), 'should flag drawer without safe-area');
    assert.ok(rules.has('css/mobile-input-zoom-guard'), 'should flag missing coarse pointer 16px rule');
    assert.ok(rules.has('css/no-undefined-prefixed-classes'), 'should flag .app-ghost');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('linter catches undefined --wb-* token references against tokens.css', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-token-test-'));
  try {
    const cssPath = path.join(tmp, 'app.css');
    fs.writeFileSync(cssPath, `
@import "@wgq/workbench-ui/all.css";
.my-box {
  border-radius: var(--wb-r-md);
  background: var(--wb-surface-1);
}
`);
    const res = lintWorkbenchUI({
      tokenFiles: [path.join(ROOT, 'tokens.css')],
      cssFiles: [cssPath],
      strictColors: true,
    });
    assert.equal(res.ok, false);
    assert.equal(res.issues.length, 1);
    assert.equal(res.issues[0].rule, 'css/no-undefined-wb-tokens');
    assert.match(res.issues[0].message, /--wb-r-md/);
    assert.match(res.issues[0].message, /--wb-radius-md/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('linter catches inline raw colors in JSX/HTML style and suggests semantic tokens', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-inline-color-test-'));
  try {
    const cssPath = path.join(tmp, 'app.css');
    const tsxPath = path.join(tmp, 'View.tsx');
    const htmlPath = path.join(tmp, 'page.html');
    fs.writeFileSync(cssPath, '@import "@wgq/workbench-ui/all.css";\n.app-ok { color: var(--wb-text-1); }\n');
    fs.writeFileSync(tsxPath, `
export function View({ dynamicColor }: { dynamicColor: string }) {
  return (
    <div style={{ color: '#2563eb', backgroundColor: dynamicColor }}>
      <span style={{ color: 'var(--wb-ok)' }}>ok</span>
      <span style={{ color: '#123456' /* wb-lint-ignore */ }}>ignored</span>
    </div>
  );
}
`);
    fs.writeFileSync(htmlPath, `<div style="background: rgba(0, 0, 0, 0.5)">bad</div>\n`);

    const res = lintWorkbenchUI({
      cssFiles: [cssPath],
      markupFiles: [tsxPath, htmlPath],
      strictColors: true,
    });
    assert.equal(res.ok, false);
    assert.equal(res.issues.length, 2, JSON.stringify(res.issues, null, 2));
    assert.ok(res.issues.every(i => i.rule === 'markup/no-inline-raw-colors'));
    assert.match(res.issues[0].message, /var\(--wb-brand\)/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('expandGlobs and loadConfigFile resolve nested ** and brace globs while skipping node_modules/dist', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-glob-test-'));
  try {
    fs.mkdirSync(path.join(tmp, 'src/domains/a'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'node_modules/pkg'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'index.html'), '<div class="my-a"></div>');
    fs.writeFileSync(path.join(tmp, 'src/domains/a/Page.tsx'), '<div class="my-b"></div>');
    fs.writeFileSync(path.join(tmp, 'src/app.css'), '@import "@wgq/workbench-ui/all.css";\n.my-a { color: var(--wb-text-1); }\n.my-b { color: var(--wb-brand); }\n');
    fs.writeFileSync(path.join(tmp, 'node_modules/pkg/Bad.tsx'), '<div style={{ color: "#123456" }}></div>');
    fs.writeFileSync(path.join(tmp, 'dist/out.html'), '<div class="my-ghost"></div>');
    fs.writeFileSync(path.join(tmp, '.workbench-ui.json'), JSON.stringify({
      css: ['src/**/*.css'],
      markup: ['index.html', 'src/**/*.{tsx,html}'],
      prefix: 'my-',
      strictColors: true,
    }));

    const files = expandGlobs(['index.html', 'src/**/*.{tsx,html}'], tmp);
    assert.equal(files.length, 2);

    const cfg = loadConfigFile(path.join(tmp, '.workbench-ui.json'));
    const res = lintWorkbenchUI(cfg);
    assert.equal(res.ok, true, JSON.stringify(res.issues, null, 2));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('workbench-ui-init scaffolds minimal glob config, wires package.json, and installs git pre-commit hook', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-init-test-'));
  try {
    fs.mkdirSync(path.join(tmp, '.git/hooks'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'index.html'), '<!doctype html>');
    fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({
      name: 'demo-app',
      dependencies: { antd: '^6.0.0' },
      scripts: { test: 'vitest run' },
    }, null, 2));

    const out = execFileSync(
      process.execPath,
      [path.join(ROOT, 'bin/workbench-ui-init.mjs'), tmp, '--prefix', 'dm-', '--hook'],
      { encoding: 'utf8' },
    );
    assert.match(out, /adapters\/antd\.css/);

    const cfg = JSON.parse(fs.readFileSync(path.join(tmp, '.workbench-ui.json'), 'utf8'));
    assert.deepEqual(cfg.css, ['src/**/*.css']);
    assert.deepEqual(cfg.markup, ['index.html', 'src/**/*.{tsx,jsx,html}']);
    assert.equal(cfg.prefix, 'dm-');
    assert.equal(cfg.strictColors, true);

    const pkg = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8'));
    assert.equal(pkg.scripts['lint:ui'], 'workbench-ui-lint');
    assert.equal(pkg.scripts.test, 'npm run lint:ui && vitest run');

    const hook = fs.readFileSync(path.join(tmp, '.git/hooks/pre-commit'), 'utf8');
    assert.match(hook, /workbench-ui-lint-gate/);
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

test('workbench-ui-sync supports default, --all, --bundle, and --antd modes', () => {
  const tmpDefault = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-sync-default-'));
  const tmpAll = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-sync-all-'));
  const tmpBundle = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-sync-bundle-'));
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'bin/workbench-ui-sync.mjs'), tmpDefault], { encoding: 'utf8' });
    assert.ok(fs.existsSync(path.join(tmpDefault, 'tokens.css')));
    assert.ok(fs.existsSync(path.join(tmpDefault, 'workbench.css')));

    execFileSync(process.execPath, [path.join(ROOT, 'bin/workbench-ui-sync.mjs'), tmpAll, '--all', '--antd'], { encoding: 'utf8' });
    for (const f of ['tokens.css', 'workbench.css', 'layouts.css', 'components.css', 'all.css', 'antd.css']) {
      assert.ok(fs.existsSync(path.join(tmpAll, f)), `missing synced file ${f}`);
    }

    execFileSync(process.execPath, [path.join(ROOT, 'bin/workbench-ui-sync.mjs'), tmpBundle, '--bundle', '--antd'], { encoding: 'utf8' });
    const bundlePath = path.join(tmpBundle, 'workbench-all.css');
    assert.ok(fs.existsSync(bundlePath));
    const bundleCss = fs.readFileSync(bundlePath, 'utf8');
    assert.match(bundleCss, /Synced from @wgq\/workbench-ui/);
    assert.match(bundleCss, /\.wb-sidebar/);
    assert.match(bundleCss, /\.wb-scope-bar/);
    assert.match(bundleCss, /\.ant-table/);
    assert.doesNotMatch(bundleCss, /@import\s+/);
  } finally {
    fs.rmSync(tmpDefault, { recursive: true, force: true });
    fs.rmSync(tmpAll, { recursive: true, force: true });
    fs.rmSync(tmpBundle, { recursive: true, force: true });
  }
});

test('observeStickyOffsets degrades safely outside browser DOM', () => {
  const obs = observeStickyOffsets({ fallbackHeader: 60 });
  assert.deepEqual(obs.getOffsets(), { headerOffset: 60, subtabsOffset: 0, tableOffset: 60 });
  obs.disconnect();
});

test('importing all.css satisfies theme and responsive contracts and auto-loads tokens for undefined-token check', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wb-all-import-test-'));
  try {
    const okPath = path.join(tmp, 'minimal.css');
    fs.writeFileSync(okPath, `
@import "@wgq/workbench-ui/all.css";
.my-wrapper { gap: var(--wb-space-gap); }
`);
    const okRes = lintWorkbenchUI({ cssFiles: [okPath], strictColors: true });
    assert.equal(okRes.ok, true, JSON.stringify(okRes.issues, null, 2));
    assert.equal(okRes.warningCount, 0);

    const badPath = path.join(tmp, 'typo.css');
    fs.writeFileSync(badPath, `
@import "@wgq/workbench-ui/all.css";
.my-wrapper { border-radius: var(--wb-r-typo); }
`);
    const badRes = lintWorkbenchUI({ cssFiles: [badPath], strictColors: true });
    assert.equal(badRes.ok, false);
    assert.equal(badRes.issues[0].rule, 'css/no-undefined-wb-tokens');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('shell helpers degrade safely outside browser DOM and all package exports exist', () => {
  const sb = initSidebar();
  assert.equal(sb.isCollapsed(), false);
  sb.destroy();

  const dn = initDensityToggle();
  assert.equal(dn.isCompact(), false);
  dn.destroy();

  const ov = bindOverlay();
  assert.equal(ov.isOpen(), false);
  ov.destroy();

  const toast = createToast();
  toast.show('ok');
  toast.hide();

  const snippet = getInitHeadSnippet({ themeKey: 'k_t', densityKey: 'k_d' });
  assert.match(snippet, /k_t/);
  assert.match(snippet, /k_d/);

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  for (const val of Object.values(pkg.exports)) {
    const paths = typeof val === 'string' ? [val] : Object.values(val);
    for (const rel of paths) {
      assert.ok(fs.existsSync(path.join(ROOT, rel)), `missing export target ${rel}`);
    }
  }
});
