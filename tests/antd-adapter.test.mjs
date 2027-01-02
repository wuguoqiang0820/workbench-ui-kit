import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { lintWorkbenchUI } from '../lib/lint.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANTD_CSS_PATH = path.join(ROOT, 'adapters/antd.css');
const TOKENS_CSS_PATH = path.join(ROOT, 'tokens.css');
const WORKBENCH_CSS_PATH = path.join(ROOT, 'workbench.css');
const LAYOUTS_CSS_PATH = path.join(ROOT, 'layouts.css');

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function parseRules(css) {
  const clean = stripComments(css);
  const rules = [];
  const stack = [];
  let cursor = 0;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === '{') {
      const header = clean.slice(cursor, i).trim();
      stack.push({ header, bodyStart: i + 1, hasChild: false });
      if (stack.length > 1) stack[stack.length - 2].hasChild = true;
      cursor = i + 1;
    } else if (ch === '}') {
      const top = stack.pop();
      if (top && !top.hasChild) {
        const selectors = top.header
          .split(',')
          .map(s => s.trim().replace(/\s+/g, ' '))
          .filter(Boolean);
        rules.push({
          ancestors: stack.map(s => s.header.replace(/\s+/g, ' ')),
          selectors,
          body: clean.slice(top.bodyStart, i).trim(),
        });
      }
      cursor = i + 1;
    }
  }
  return rules;
}

function specificity(selector) {
  const clean = selector.replace(/:where\([^)]*\)/g, '');
  const ids = (clean.match(/#[a-zA-Z0-9_-]+/g) || []).length;
  const classesAndPseudoClasses =
    (clean.match(/\.[a-zA-Z0-9_-]+/g) || []).length +
    (clean.match(/(?<!:):[a-zA-Z0-9_-]+/g) || []).length +
    (clean.match(/\[[^\]]+\]/g) || []).length;
  const stripped = clean
    .replace(/#[a-zA-Z0-9_-]+/g, ' ')
    .replace(/\.[a-zA-Z0-9_-]+/g, ' ')
    .replace(/::?[a-zA-Z0-9_-]+/g, ' ')
    .replace(/\[[^\]]+\]/g, ' ');
  const elements = (stripped.match(/\b[a-zA-Z][a-zA-Z0-9-]*\b/g) || []).length;
  return [ids, classesAndPseudoClasses, elements];
}

function compareSpecificity(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function findRuleBySelector(rules, targetSelector, mediaFilter = null) {
  return rules.find(r => {
    if (mediaFilter !== null) {
      const inMedia = r.ancestors.some(a => a.includes(mediaFilter));
      if (!inMedia) return false;
    } else if (r.ancestors.length > 0) {
      return false;
    }
    return r.selectors.includes(targetSelector);
  });
}

test('adapters/antd.css does not scope Portal Drawer/Modal overlays to .wb-shell and covers both AntD v5 and v6 with higher specificity than :where(...)', () => {
  const css = fs.readFileSync(ANTD_CSS_PATH, 'utf8');
  const rules = parseRules(css);

  const portalOverlayClasses = [
    '.ant-drawer-content',
    '.ant-drawer-section',
    '.ant-modal-content',
    '.ant-modal-container',
    '.ant-drawer-header',
    '.ant-modal-header',
    '.ant-drawer-title',
    '.ant-modal-title',
    '.ant-drawer-footer',
    '.ant-modal-footer',
    '.ant-drawer-close',
    '.ant-modal-close',
  ];

  // None of the Portal overlay classes may be restricted under .wb-shell.
  for (const rule of rules) {
    for (const sel of rule.selectors) {
      for (const cls of portalOverlayClasses) {
        assert.equal(
          sel.includes('.wb-shell') && sel.includes(cls),
          false,
          `Portal overlay selector must not be scoped under .wb-shell: "${sel}"`,
        );
      }
    }
  }

  // Both AntD v5 (.ant-drawer-content / .ant-modal-content) and v6 (.ant-drawer-section / .ant-modal-container)
  // must be covered and strictly beat AntD's :where(.css-xxx).ant-drawer .ant-drawer-section (0, 2, 0).
  const antdBaseSpecificity = [0, 2, 0];
  const containerSelectors = [
    'body .ant-drawer .ant-drawer-content',
    'body .ant-drawer .ant-drawer-section',
    'body .ant-modal .ant-modal-content',
    'body .ant-modal .ant-modal-container',
  ];
  for (const sel of containerSelectors) {
    const rule = findRuleBySelector(rules, sel);
    assert.ok(rule, `missing Portal container rule for "${sel}"`);
    assert.match(rule.body, /background\s*:\s*var\(--wb-surface-1\)/);
    assert.match(rule.body, /color\s*:\s*var\(--wb-text-1\)/);
    assert.ok(
      compareSpecificity(specificity(sel), antdBaseSpecificity) > 0,
      `selector "${sel}" specificity ${specificity(sel)} must beat AntD (0,2,0)`,
    );
  }

  // Header, title, footer, and close button (base + hover) must all be covered without .wb-shell.
  for (const sel of ['body .ant-drawer .ant-drawer-header', 'body .ant-modal .ant-modal-header']) {
    const rule = findRuleBySelector(rules, sel);
    assert.ok(rule, `missing Portal header rule for "${sel}"`);
    assert.match(rule.body, /background\s*:\s*var\(--wb-surface-1\)/);
    assert.match(rule.body, /color\s*:\s*var\(--wb-text-1\)/);
    assert.match(rule.body, /border-bottom-color\s*:\s*var\(--wb-border-1\)/);
    assert.ok(compareSpecificity(specificity(sel), antdBaseSpecificity) > 0);
  }

  for (const sel of ['body .ant-drawer .ant-drawer-title', 'body .ant-modal .ant-modal-title']) {
    const rule = findRuleBySelector(rules, sel);
    assert.ok(rule, `missing Portal title rule for "${sel}"`);
    assert.match(rule.body, /color\s*:\s*var\(--wb-text-1\)/);
    assert.ok(compareSpecificity(specificity(sel), antdBaseSpecificity) > 0);
  }

  for (const sel of ['body .ant-drawer .ant-drawer-footer', 'body .ant-modal .ant-modal-footer']) {
    const rule = findRuleBySelector(rules, sel);
    assert.ok(rule, `missing Portal footer rule for "${sel}"`);
    assert.match(rule.body, /border-top-color\s*:\s*var\(--wb-border-1\)/);
    assert.ok(compareSpecificity(specificity(sel), antdBaseSpecificity) > 0);
  }

  for (const sel of ['body .ant-drawer .ant-drawer-close', 'body .ant-modal .ant-modal-close']) {
    const rule = findRuleBySelector(rules, sel);
    assert.ok(rule, `missing Portal close rule for "${sel}"`);
    assert.match(rule.body, /color\s*:\s*var\(--wb-text-2\)/);
    assert.ok(compareSpecificity(specificity(sel), antdBaseSpecificity) > 0);
  }

  const antdHoverSpecificity = [0, 3, 0];
  for (const sel of ['body .ant-drawer .ant-drawer-close:hover', 'body .ant-modal .ant-modal-close:hover']) {
    const rule = findRuleBySelector(rules, sel);
    assert.ok(rule, `missing Portal close:hover rule for "${sel}"`);
    assert.match(rule.body, /color\s*:\s*var\(--wb-text-1\)/);
    assert.match(rule.body, /background\s*:\s*var\(--wb-hover\)/);
    assert.ok(compareSpecificity(specificity(sel), antdHoverSpecificity) > 0);
  }
});

test('adapters/antd.css bridges AntD Table inside .wb-shell, .ant-drawer, and .ant-modal including row states and <=640px mobile padding', () => {
  const css = fs.readFileSync(ANTD_CSS_PATH, 'utf8');
  const rules = parseRules(css);

  // Existing .wb-shell card & segmented rules stay intact.
  assert.ok(findRuleBySelector(rules, '.wb-shell .ant-card'), 'missing .wb-shell .ant-card');
  assert.ok(findRuleBySelector(rules, '.wb-shell .ant-card .ant-card-head'), 'missing .wb-shell .ant-card .ant-card-head');
  assert.ok(findRuleBySelector(rules, '.wb-shell .ant-segmented'), 'missing .wb-shell .ant-segmented');

  const scopes = ['.wb-shell', '.ant-drawer', '.ant-modal'];
  for (const scope of scopes) {
    const tableRule = findRuleBySelector(rules, `${scope} .ant-table-wrapper .ant-table`);
    assert.ok(tableRule, `missing table container rule for ${scope}`);
    assert.match(tableRule.body, /background\s*:\s*var\(--wb-surface-1\)/);

    const contentRule = findRuleBySelector(rules, `${scope} .ant-table-wrapper .ant-table-content`);
    assert.ok(contentRule, `missing table horizontal scroll rule for ${scope}`);
    assert.match(contentRule.body, /overflow-x\s*:\s*auto/);

    assert.ok(findRuleBySelector(rules, `${scope} .ant-table-wrapper .ant-table-sticky-holder`), `missing sticky-holder for ${scope}`);
    assert.ok(findRuleBySelector(rules, `${scope} .ant-table-wrapper .ant-table-sticky-scroll`), `missing sticky-scroll for ${scope}`);
    assert.ok(findRuleBySelector(rules, `${scope} .ant-table-wrapper .ant-table-sticky-scroll-bar`), `missing sticky-scroll-bar for ${scope}`);
    assert.ok(findRuleBySelector(rules, `${scope} .ant-table-wrapper .ant-table-sticky-scroll-bar:hover`), `missing sticky-scroll-bar:hover for ${scope}`);
    assert.ok(findRuleBySelector(rules, `${scope} .ant-table-wrapper .ant-table-sticky-scroll-bar-active`), `missing sticky-scroll-bar-active for ${scope}`);

    const thRule = findRuleBySelector(rules, `${scope} .ant-table-wrapper .ant-table-thead > tr > th`);
    assert.ok(thRule, `missing thead th rule for ${scope}`);
    assert.match(thRule.body, /background\s*:\s*var\(--wb-surface-2\)/);
    assert.match(thRule.body, /white-space\s*:\s*nowrap/);

    const tdRule = findRuleBySelector(rules, `${scope} .ant-table-wrapper .ant-table-tbody > tr > td`);
    assert.ok(tdRule, `missing tbody td rule for ${scope}`);
    assert.match(tdRule.body, /border-bottom-color\s*:\s*var\(--wb-border-1\)/);

    const hoverSel = `${scope} .ant-table-wrapper .ant-table-tbody > tr.ant-table-row:hover > td`;
    const hoverRule = findRuleBySelector(rules, hoverSel);
    assert.ok(hoverRule, `missing row hover rule for ${scope}`);
    assert.match(hoverRule.body, /background\s*:\s*var\(--wb-hover\)/);
    const hoverRuleIdx = rules.indexOf(hoverRule);

    const cellHoverRule = findRuleBySelector(
      rules,
      `${scope} .ant-table-wrapper .ant-table-tbody > tr.ant-table-row > td.ant-table-cell-row-hover`,
    );
    assert.ok(cellHoverRule, `missing ant-table-cell-row-hover rule for ${scope}`);
    assert.match(cellHoverRule.body, /background\s*:\s*var\(--wb-hover\)/);

    // .wb-row-active & .wb-row-selected must cover base + :hover + cell-row-hover with higher specificity than normal hover.
    const activeBase = `${scope} .ant-table-wrapper .ant-table-tbody > tr.ant-table-row.wb-row-active > td`;
    const activeHover = `${scope} .ant-table-wrapper .ant-table-tbody > tr.ant-table-row.wb-row-active:hover > td`;
    const activeCellHover = `${scope} .ant-table-wrapper .ant-table-tbody > tr.ant-table-row.wb-row-active > td.ant-table-cell-row-hover`;
    for (const sel of [activeBase, activeHover, activeCellHover]) {
      const rule = findRuleBySelector(rules, sel);
      assert.ok(rule, `missing .wb-row-active rule "${sel}"`);
      assert.match(rule.body, /background\s*:\s*var\(--wb-ok-soft\)/);
      assert.ok(rules.indexOf(rule) > hoverRuleIdx, `"${sel}" must come after normal hover rule`);
    }
    assert.ok(
      compareSpecificity(specificity(activeHover), specificity(hoverSel)) > 0,
      'active row :hover specificity must beat normal row :hover',
    );
    assert.ok(
      compareSpecificity(specificity(activeCellHover), specificity(hoverSel)) > 0,
      'active row cell-row-hover specificity must beat normal row :hover',
    );

    const selectedBase = `${scope} .ant-table-wrapper .ant-table-tbody > tr.ant-table-row.wb-row-selected > td`;
    const selectedHover = `${scope} .ant-table-wrapper .ant-table-tbody > tr.ant-table-row.wb-row-selected:hover > td`;
    const selectedCellHover = `${scope} .ant-table-wrapper .ant-table-tbody > tr.ant-table-row.wb-row-selected > td.ant-table-cell-row-hover`;
    for (const sel of [selectedBase, selectedHover, selectedCellHover]) {
      const rule = findRuleBySelector(rules, sel);
      assert.ok(rule, `missing .wb-row-selected rule "${sel}"`);
      assert.match(rule.body, /background\s*:\s*var\(--wb-brand-soft\)/);
      assert.ok(rules.indexOf(rule) > hoverRuleIdx, `"${sel}" must come after normal hover rule`);
    }
    assert.ok(
      compareSpecificity(specificity(selectedHover), specificity(hoverSel)) > 0,
      'selected row :hover specificity must beat normal row :hover',
    );
    assert.ok(
      compareSpecificity(specificity(selectedCellHover), specificity(hoverSel)) > 0,
      'selected row cell-row-hover specificity must beat normal row :hover',
    );

    const clickableRule = findRuleBySelector(rules, `${scope} .ant-table-wrapper .ant-table-tbody > tr.wb-row-clickable`);
    assert.ok(clickableRule, `missing .wb-row-clickable rule for ${scope}`);
    assert.match(clickableRule.body, /cursor\s*:\s*pointer/);

    // Mobile <= 640px cell padding must cover all 3 scopes.
    const mobileTh = findRuleBySelector(rules, `${scope} .ant-table-wrapper .ant-table-thead > tr > th`, 'max-width: 640px');
    const mobileTd = findRuleBySelector(rules, `${scope} .ant-table-wrapper .ant-table-tbody > tr > td`, 'max-width: 640px');
    assert.ok(mobileTh, `missing <=640px mobile th padding for ${scope}`);
    assert.ok(mobileTd, `missing <=640px mobile td padding for ${scope}`);
    assert.match(mobileTh.body, /padding\s*:\s*8px 9px/);
    assert.match(mobileTd.body, /padding\s*:\s*8px 9px/);
  }
});

test('adapters/antd.css uses zero !important, only defined --wb-* tokens, and passes strict workbench-ui-lint', () => {
  const rawCss = fs.readFileSync(ANTD_CSS_PATH, 'utf8');
  const cleanCss = stripComments(rawCss);

  assert.doesNotMatch(rawCss, /!\s*important\b/i, 'adapters/antd.css must not use !important');
  assert.doesNotMatch(cleanCss, /!\s*important\b/i, 'adapters/antd.css must not use !important');

  // Every CSS custom property referenced in adapters/antd.css must be a --wb-* token defined in tokens.css.
  const tokensCss = stripComments(fs.readFileSync(TOKENS_CSS_PATH, 'utf8'));
  const definedTokens = new Set([...tokensCss.matchAll(/(--wb-[a-z0-9-]+)\s*:/gi)].map(m => m[1]));
  const usedVars = [...cleanCss.matchAll(/var\(\s*(--[a-z0-9-]+)\b/gi)].map(m => m[1]);
  assert.ok(usedVars.length > 0, 'expected adapters/antd.css to consume --wb-* tokens');
  for (const token of usedVars) {
    assert.ok(token.startsWith('--wb-'), `adapters/antd.css should only consume --wb-* tokens, found ${token}`);
    assert.ok(definedTokens.has(token), `undefined token referenced in adapters/antd.css: ${token}`);
  }

  const res = lintWorkbenchUI({
    tokenFiles: [TOKENS_CSS_PATH],
    cssFiles: [WORKBENCH_CSS_PATH, LAYOUTS_CSS_PATH, ANTD_CSS_PATH],
    strictColors: true,
  });
  assert.equal(res.ok, true, JSON.stringify(res.issues, null, 2));
  assert.equal(res.errorCount, 0);
  assert.equal(res.warningCount, 0);
});
