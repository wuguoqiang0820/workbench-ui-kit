import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BUILTIN_TOKENS_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'tokens.css');
const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'coverage', '.turbo']);

function expandBraces(pattern) {
  const m = pattern.match(/\{([^{}]+)\}/);
  if (!m) return [pattern];
  const prefix = pattern.slice(0, m.index);
  const suffix = pattern.slice(m.index + m[0].length);
  const out = [];
  for (const part of m[1].split(',')) {
    out.push(...expandBraces(prefix + part.trim() + suffix));
  }
  return out;
}

function globToRegExp(glob) {
  const norm = glob.replace(/\\/g, '/');
  let re = '^';
  for (let i = 0; i < norm.length; i += 1) {
    const ch = norm[i];
    if (ch === '*' && norm[i + 1] === '*') {
      if (norm[i + 2] === '/') {
        re += '(?:.*/)?';
        i += 2;
      } else {
        re += '.*';
        i += 1;
      }
    } else if (ch === '*') {
      re += '[^/]*';
    } else if (ch === '?') {
      re += '[^/]';
    } else if (/[.+^$()|[\]\\]/.test(ch)) {
      re += `\\${ch}`;
    } else {
      re += ch;
    }
  }
  return new RegExp(`${re}$`);
}

function hasGlobMagic(p) {
  return /[*?{]/.test(p);
}

function walkFiles(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (ent.isDirectory()) {
      if (IGNORED_DIRS.has(ent.name)) continue;
      walkFiles(path.join(dir, ent.name), out);
    } else if (ent.isFile()) {
      out.push(path.join(dir, ent.name));
    }
  }
}

export function expandGlobs(patterns, baseDir = process.cwd()) {
  const list = Array.isArray(patterns) ? patterns : [];
  const resolved = new Set();
  let cachedWalk = null;

  for (const raw of list) {
    if (!raw || typeof raw !== 'string') continue;
    if (!hasGlobMagic(raw)) {
      resolved.add(path.resolve(baseDir, raw));
      continue;
    }
    const expanded = expandBraces(raw);
    for (const pat of expanded) {
      const absPat = path.isAbsolute(pat) ? pat : path.resolve(baseDir, pat);
      const normPat = absPat.replace(/\\/g, '/');
      const magicIdx = normPat.search(/[*?]/);
      const staticRoot = magicIdx >= 0
        ? normPat.slice(0, normPat.lastIndexOf('/', magicIdx) + 1) || '/'
        : path.dirname(normPat);
      const regex = globToRegExp(normPat);
      let candidates;
      if (staticRoot === path.resolve(baseDir).replace(/\\/g, '/') + '/') {
        if (!cachedWalk) {
          cachedWalk = [];
          walkFiles(baseDir, cachedWalk);
        }
        candidates = cachedWalk;
      } else {
        candidates = [];
        walkFiles(staticRoot, candidates);
      }
      for (const file of candidates) {
        if (regex.test(file.replace(/\\/g, '/'))) {
          resolved.add(file);
        }
      }
    }
  }
  return [...resolved].sort();
}

const KNOWN_COLOR_TO_TOKEN = {
  '#2563eb': 'var(--wb-brand)',
  '#4f8cff': 'var(--wb-brand)',
  '#1d4ed8': 'var(--wb-btn-primary-hover)',
  '#3b7bff': 'var(--wb-btn-primary-hover)',
  '#16a34a': 'var(--wb-ok)',
  '#22c55e': 'var(--wb-ok)',
  '#d97706': 'var(--wb-warn)',
  '#f59e0b': 'var(--wb-warn)',
  '#dc2626': 'var(--wb-err)',
  '#f87171': 'var(--wb-err)',
  '#7c3aed': 'var(--wb-purple)',
  '#a78bfa': 'var(--wb-purple)',
  '#fff': 'var(--wb-surface-1)',
  '#ffffff': 'var(--wb-surface-1)',
  '#f6f7f9': 'var(--wb-bg)',
  '#0f1218': 'var(--wb-bg)',
  '#171c27': 'var(--wb-surface-1)',
  '#eef1f6': 'var(--wb-surface-2)',
  '#202635': 'var(--wb-surface-2)',
  '#181d27': 'var(--wb-text-1)',
  '#e7ecf5': 'var(--wb-text-1)',
  '#5c667a': 'var(--wb-text-2)',
  '#94a0b8': 'var(--wb-text-2)',
  '#7b869c': 'var(--wb-text-3)',
  '#79859e': 'var(--wb-text-3)',
};

function suggestTokenForRawColor(rawText) {
  const m = rawText.match(/#[0-9a-fA-F]{3,8}\b/);
  if (!m) return '';
  const hit = KNOWN_COLOR_TO_TOKEN[m[0].toLowerCase()];
  return hit ? `（建议改用 ${hit}）` : '';
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function suggestClosestToken(missing, definedTokens) {
  const expanded = missing
    .replace(/-r-/g, '-radius-')
    .replace(/-txt-/g, '-text-')
    .replace(/-surf-/g, '-surface-')
    .replace(/-brd-/g, '-border-')
    .replace(/-bg-/g, '-bg-');
  if (definedTokens.has(expanded)) return expanded;

  let best = '';
  let bestScore = Infinity;
  for (const cand of definedTokens) {
    if (cand.startsWith('--wb-raw-')) continue;
    const d = Math.min(levenshtein(missing, cand), levenshtein(expanded, cand));
    if (d < bestScore) {
      bestScore = d;
      best = cand;
    }
  }
  return bestScore <= 5 ? best : '';
}

/**
 * Zero-dependency mechanical UI linter for @wgq/workbench-ui.
 * Enforces token usage, Light/Dark & DSH compatibility, color-mix fallbacks,
 * desktop+mobile responsive contracts, and prefixed CSS class integrity.
 */

function stripCommentsAndStrings(css) {
  let out = '';
  let i = 0;
  while (i < css.length) {
    const ch = css[i];
    const next = css[i + 1];
    if (ch === '/' && next === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end < 0) break;
      // Preserve newlines so line numbers stay accurate.
      out += css.slice(i, end + 2).replace(/[^\n]/g, ' ');
      i = end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      out += ch;
      i += 1;
      while (i < css.length) {
        if (css[i] === '\\' && i + 1 < css.length) {
          out += '  ';
          i += 2;
          continue;
        }
        if (css[i] === ch) {
          out += ch;
          i += 1;
          break;
        }
        out += css[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

export function extractInlineCssFromJs(jsSource, fileLabel = '<inline>') {
  const blocks = [];
  const patterns = [
    /const\s+CSS\s*=\s*`([\s\S]*?)`/g,
    /\/\*\s*@workbench-css\s*\*\/\s*`([\s\S]*?)`/g,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(jsSource)) !== null) {
      const before = jsSource.slice(0, m.index);
      const lineOffset = before.split('\n').length;
      blocks.push({
        file: fileLabel,
        css: m[1],
        lineOffset,
        matchStart: m.index,
        matchEnd: m.index + m[0].length,
      });
    }
  }
  return blocks;
}

function lineNumberAt(text, idx) {
  return text.slice(0, idx).split('\n').length;
}

function checkBalancedBraces(css, file, lineOffset, issues) {
  const clean = stripCommentsAndStrings(css);
  let depth = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth < 0) {
        issues.push({
          rule: 'css/balanced-braces',
          severity: 'error',
          file,
          line: lineOffset + lineNumberAt(clean, i) - 1,
          message: '多余的右花括号 "}"',
        });
        return;
      }
    }
  }
  if (depth !== 0) {
    issues.push({
      rule: 'css/balanced-braces',
      severity: 'error',
      file,
      line: lineOffset,
      message: `CSS 花括号不平衡：剩余 ${depth} 个未闭合的 "{"`,
    });
  }
}

function parseRuleBlocks(css) {
  // Lightweight selector + declaration block scanner for leaf CSS blocks.
  const clean = stripCommentsAndStrings(css);
  const blocks = [];
  const stack = [];
  let cursor = 0;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === '{') {
      const header = clean.slice(cursor, i).trim();
      stack.push({ header, openIdx: i, bodyStart: i + 1, hasChildBlock: false });
      if (stack.length > 1) stack[stack.length - 2].hasChildBlock = true;
      cursor = i + 1;
    } else if (ch === '}') {
      const top = stack.pop();
      if (top && !top.hasChildBlock) {
        const ancestors = stack.map(s => s.header);
        blocks.push({
          selector: top.header,
          ancestors,
          openIdx: top.openIdx,
          body: css.slice(top.bodyStart, i),
          bodyStart: top.bodyStart,
        });
      }
      cursor = i + 1;
    }
  }
  return blocks;
}

function checkColorMixFallbacks(css, file, lineOffset, issues) {
  const blocks = parseRuleBlocks(css);
  for (const b of blocks) {
    if (!b.body.includes('color-mix(')) continue;
    const rawDecls = b.body.split(';');
    let offset = b.bodyStart;
    let prevProp = '';
    let prevHasColorMix = false;

    for (const seg of rawDecls) {
      const trimmed = seg.trim();
      const segStart = offset;
      offset += seg.length + 1;
      if (!trimmed || trimmed.startsWith('/*')) continue;
      const cleaned = trimmed.replace(/\/\*[\s\S]*?\*\//g, '').trim();
      const colonIdx = cleaned.indexOf(':');
      if (colonIdx <= 0) continue;
      const prop = cleaned.slice(0, colonIdx).trim().toLowerCase();
      const val = cleaned.slice(colonIdx + 1).trim();
      const hasColorMix = /color-mix\s*\(/i.test(val);
      if (hasColorMix) {
        if (!(prevProp === prop && !prevHasColorMix)) {
          issues.push({
            rule: 'css/color-mix-fallback',
            severity: 'error',
            file,
            line: lineOffset + lineNumberAt(css, segStart) - 1,
            message: `属性 "${prop}" 使用了 color-mix()，但前一条缺少同名降级色声明（兼容旧移动端 WebView）`,
          });
        }
      }
      prevProp = prop;
      prevHasColorMix = hasColorMix;
    }
  }
}

const TERMINAL_OR_TOKEN_SELECTOR = /(^|[\s,])(:root|\[data-theme|@keyframes|[.#][a-z0-9_-]*(term|console|code-editor)[a-z0-9_-]*)/i;
const RAW_COLOR_RE = /(#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\s*\()/i;

function stripVarFunctions(val) {
  let out = '';
  let i = 0;
  while (i < val.length) {
    if (val.slice(i, i + 4).toLowerCase() === 'var(') {
      let depth = 1;
      i += 4;
      while (i < val.length && depth > 0) {
        if (val[i] === '(') depth += 1;
        else if (val[i] === ')') depth -= 1;
        i += 1;
      }
      out += ' ';
      continue;
    }
    out += val[i];
    i += 1;
  }
  return out;
}

function checkRawColors(css, file, lineOffset, strictColors, issues) {
  const blocks = parseRuleBlocks(css);
  for (const b of blocks) {
    if (TERMINAL_OR_TOKEN_SELECTOR.test(b.selector)) continue;
    if (b.ancestors.some(a => /^@keyframes\b/i.test(a))) continue;

    const rawDecls = b.body.split(';');
    let offset = b.bodyStart;
    const parsedDecls = [];
    for (const seg of rawDecls) {
      const segStart = offset;
      offset += seg.length + 1;
      const ignore = /wb-lint-ignore/i.test(seg);
      const cleaned = seg.replace(/\/\*[\s\S]*?\*\//g, '').trim();
      const colonIdx = cleaned.indexOf(':');
      if (colonIdx <= 0) continue;
      parsedDecls.push({
        prop: cleaned.slice(0, colonIdx).trim().toLowerCase(),
        val: cleaned.slice(colonIdx + 1).trim(),
        segStart,
        ignore,
      });
    }

    for (let idx = 0; idx < parsedDecls.length; idx += 1) {
      const d = parsedDecls[idx];
      if (d.ignore) continue;
      if (d.prop.startsWith('--')) continue;
      const outsideVars = stripVarFunctions(d.val);
      if (!RAW_COLOR_RE.test(outsideVars)) continue;
      // Allow raw color when it is the immediate fallback right before color-mix().
      const next = parsedDecls[idx + 1];
      if (next && next.prop === d.prop && /color-mix\s*\(/i.test(next.val)) continue;
      // Box-shadow shadows are fine unless strict.
      if (d.prop === 'box-shadow' && !strictColors) continue;

      const suggestion = suggestTokenForRawColor(outsideVars);
      issues.push({
        rule: 'css/no-raw-colors',
        severity: strictColors ? 'error' : 'warn',
        file,
        line: lineOffset + lineNumberAt(css, d.segStart) - 1,
        message: `选择器 "${b.selector}" 的 "${d.prop}" 使用了硬编码色值，建议改用 --wb-* 或 --dsw-alias-* Token${suggestion}（特殊情况可加 /* wb-lint-ignore */）`,
      });
    }
  }
}

function checkResponsiveAndThemeContracts(combinedCss, primaryFile, hasWorkbenchImport, hasTokensImport, issues) {
  const clean = stripCommentsAndStrings(combinedCss);

  // 1. Dual-theme / DSH token support
  const hasThemeSupport =
    hasTokensImport ||
    /prefers-color-scheme\s*:\s*dark/i.test(clean) ||
    /\[data-theme\s*=\s*["']?dark/i.test(clean) ||
    /--dsw-alias-/i.test(clean) ||
    /--wb-/i.test(clean);
  if (!hasThemeSupport) {
    issues.push({
      rule: 'css/dual-theme-or-dsh-tokens',
      severity: 'error',
      file: primaryFile,
      line: 1,
      message: '未检测到明暗双主题或 --wb-* / --dsw-alias-* Token 桥接，请导入 @wgq/workbench-ui/tokens.css 或补齐明暗主题支持',
    });
  }

  if (hasWorkbenchImport) return;

  // 2. Mobile breakpoint (max-width <= 680px)
  const mwMatches = [...clean.matchAll(/@media[^{]*max-width\s*:\s*(\d+)px/gi)];
  const hasMobileBp = mwMatches.some(m => Number(m[1]) <= 680);
  if (!hasMobileBp) {
    issues.push({
      rule: 'css/mobile-breakpoint',
      severity: 'error',
      file: primaryFile,
      line: 1,
      message: '缺少手机端响应式断点（@media (max-width: 640px) 或 <= 680px）',
    });
  }

  // 3. Modal / Drawer bottom-sheet & safe-area check when overlay classes exist
  const hasModal = /\.(?:[a-z0-9_-]*modal(?:-mask)?)\b/i.test(clean);
  if (hasModal) {
    const hasBottomSheet = /align-items\s*:\s*flex-end/i.test(clean);
    const hasSafeArea = /safe-area-inset-bottom/i.test(clean);
    if (!hasBottomSheet || !hasSafeArea) {
      issues.push({
        rule: 'css/mobile-modal-bottom-sheet',
        severity: 'error',
        file: primaryFile,
        line: 1,
        message: '检测到弹窗样式，但缺少移动端底部抽屉（align-items: flex-end）或底部安全区（env(safe-area-inset-bottom)）适配',
      });
    }
  }

  const hasDrawer = /\.(?:[a-z0-9_-]*drawer(?:-mask)?)\b/i.test(clean);
  if (hasDrawer) {
    const hasSafeArea = /safe-area-inset-bottom/i.test(clean);
    if (!hasSafeArea) {
      issues.push({
        rule: 'css/mobile-drawer-safe-area',
        severity: 'error',
        file: primaryFile,
        line: 1,
        message: '检测到侧滑抽屉样式，但缺少移动端底部安全区（env(safe-area-inset-bottom)）适配',
      });
    }
  }

  // 4. Mobile input zoom guard (pointer: coarse + font-size: 16px)
  const hasInputs = /(input|select|textarea|\.wb-input|\.fd-input)/i.test(clean);
  if (hasInputs) {
    const hasCoarseZoomGuard = /pointer\s*:\s*coarse/i.test(clean) && /font-size\s*:\s*16px/i.test(clean);
    if (!hasCoarseZoomGuard) {
      issues.push({
        rule: 'css/mobile-input-zoom-guard',
        severity: 'error',
        file: primaryFile,
        line: 1,
        message: '检测到表单输入样式，但缺少触屏防自动放大规则（@media (max-width: 640px) and (pointer: coarse) { ... font-size: 16px; }）',
      });
    }
  }

  // 5. Table mobile scroll & header nowrap
  const hasTables = /(table-wrap|\.wb-table|\.fd-table|\.table\s+th)/i.test(clean);
  if (hasTables) {
    const hasOverflowX = /overflow-x\s*:\s*auto/i.test(clean);
    const hasThNowrap = /white-space\s*:\s*nowrap/i.test(clean);
    if (!hasOverflowX || !hasThNowrap) {
      issues.push({
        rule: 'css/table-mobile-scroll',
        severity: 'error',
        file: primaryFile,
        line: 1,
        message: '检测到表格样式，但缺少横向滚动容器（overflow-x: auto）或表头防折行（white-space: nowrap）',
      });
    }
  }
}

function checkUndefinedWbTokens(combinedCss, cssSegments, issues) {
  const cleanCombined = stripCommentsAndStrings(combinedCss);
  const definedTokens = new Set(
    [...cleanCombined.matchAll(/(--wb-[a-z0-9-]+)\s*:/gi)].map(m => m[1]),
  );
  if (definedTokens.size === 0) return;

  for (const seg of cssSegments) {
    const cleanSeg = stripCommentsAndStrings(seg.css);
    const seen = new Set();
    const useRe = /var\(\s*(--wb-[a-z0-9-]+)\b/gi;
    let m;
    while ((m = useRe.exec(cleanSeg)) !== null) {
      const token = m[1];
      if (!definedTokens.has(token) && !seen.has(token)) {
        seen.add(token);
        const closest = suggestClosestToken(token, definedTokens);
        const hint = closest ? `（最接近的可用 Token: ${closest}）` : '（请核对 tokens.css 中的变量名）';
        issues.push({
          rule: 'css/no-undefined-wb-tokens',
          severity: 'error',
          file: seg.file,
          line: seg.lineOffset + lineNumberAt(cleanSeg, m.index) - 1,
          message: `引用了未定义的 Token "${token}"${hint}`,
        });
      }
    }
  }
}

function checkInlineRawColors(markupEntries, strictColors, issues) {
  if (markupEntries.length === 0) return;

  const htmlStyleRe = /\bstyle\s*=\s*(["'])([\s\S]*?)\1/gi;
  const jsxStyleRe = /\bstyle\s*=\s*\{\{([\s\S]*?)\}\}/g;
  const quotedRawColorRe = /(["'`])([^"'`]*?(?:#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\s*\()[^"'`]*?)\1/gi;

  for (const entry of markupEntries) {
    const src = entry.content;
    const reportedLines = new Set();

    const flagAt = (idx, rawColorSample) => {
      const line = lineNumberAt(src, idx);
      if (reportedLines.has(line)) return;
      const lineStart = src.lastIndexOf('\n', idx) + 1;
      const lineEnd = src.indexOf('\n', idx);
      const fullLine = src.slice(lineStart, lineEnd < 0 ? src.length : lineEnd);
      if (/wb-lint-ignore/i.test(fullLine)) return;
      reportedLines.add(line);
      const suggestion = suggestTokenForRawColor(rawColorSample);
      issues.push({
        rule: 'markup/no-inline-raw-colors',
        severity: strictColors ? 'error' : 'warn',
        file: entry.file,
        line,
        message: `内联 style 使用了硬编码色值，请改用 var(--wb-*) 或语义类${suggestion}（特殊情况可加 /* wb-lint-ignore */）`,
      });
    };

    let m;
    while ((m = htmlStyleRe.exec(src)) !== null) {
      const body = stripVarFunctions(m[2]);
      if (RAW_COLOR_RE.test(body)) {
        flagAt(m.index, body);
      }
    }

    while ((m = jsxStyleRe.exec(src)) !== null) {
      const body = m[1];
      quotedRawColorRe.lastIndex = 0;
      let qm;
      while ((qm = quotedRawColorRe.exec(body)) !== null) {
        const outside = stripVarFunctions(qm[2]);
        if (RAW_COLOR_RE.test(outside)) {
          flagAt(m.index + qm.index, outside);
        }
      }
    }
  }
}

function checkPrefixedClassCoverage(combinedCss, markupEntries, prefix, ignoreClasses, issues) {
  if (!prefix || markupEntries.length === 0) return;
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const defRe = new RegExp(`\\.(${escaped}[a-z0-9-]+)`, 'g');
  const defined = new Set([...combinedCss.matchAll(defRe)].map(m => m[1]));
  const ignoreSet = new Set(ignoreClasses || []);

  const useRe = new RegExp(`\\b(${escaped}[a-z0-9-]+)`, 'g');
  for (const entry of markupEntries) {
    const seenMissing = new Set();
    let m;
    while ((m = useRe.exec(entry.content)) !== null) {
      const cls = m[1];
      // Ignore CSS custom properties (e.g. --wb-bg), template literal prefixes ending with '-'
      // (e.g. `fd-toast-${kind}`), and non-CSS radio/input names like `name: 'fd-target'`.
      if (cls.endsWith('-')) continue;
      if (entry.content.slice(Math.max(0, m.index - 2), m.index) === '--') continue;
      if (ignoreSet.has(cls)) continue;
      const beforeCtx = entry.content.slice(Math.max(0, m.index - 24), m.index);
      if (/name\s*[:=]\s*["'`]?$/i.test(beforeCtx)) continue;
      if (!defined.has(cls) && !seenMissing.has(cls)) {
        seenMissing.add(cls);
        issues.push({
          rule: 'css/no-undefined-prefixed-classes',
          severity: 'error',
          file: entry.file,
          line: lineNumberAt(entry.content, m.index),
          message: `引用了未在 CSS 中定义的类名 ".${cls}"`,
        });
      }
    }
  }
}

export function lintWorkbenchUI(options = {}) {
  const {
    cssFiles = [],
    tokenFiles = [],
    inlineJsFiles = [],
    markupFiles = [],
    prefix = '',
    ignoreClasses = [],
    strictColors = false,
  } = options;

  const issues = [];
  const cssSegments = [];
  const markupEntries = [];
  let hasWorkbenchImport = false;
  let hasTokensImport = false;
  let allTokenCss = '';

  for (const tf of tokenFiles) {
    const content = fs.readFileSync(tf, 'utf8');
    allTokenCss += `\n${content}`;
    checkBalancedBraces(content, tf, 1, issues);
  }

  for (const cf of cssFiles) {
    const content = fs.readFileSync(cf, 'utf8');
    if (/@import\s+["'][^"']*(?:workbench|layouts|all)\.css["']/.test(content)) {
      hasWorkbenchImport = true;
    }
    if (/@import\s+["'][^"']*(?:tokens|all)\.css["']/.test(content)) {
      hasTokensImport = true;
    }
    cssSegments.push({ file: cf, css: content, lineOffset: 1 });
  }

  // Auto-load built-in tokens.css when a stylesheet imports @wgq/workbench-ui
  // and no explicit tokenFiles were passed, so css/no-undefined-wb-tokens works out of the box.
  if (tokenFiles.length === 0 && (hasTokensImport || hasWorkbenchImport) && fs.existsSync(BUILTIN_TOKENS_PATH)) {
    allTokenCss += `\n${fs.readFileSync(BUILTIN_TOKENS_PATH, 'utf8')}`;
  }

  for (const jf of inlineJsFiles) {
    const js = fs.readFileSync(jf, 'utf8');
    const blocks = extractInlineCssFromJs(js, jf);
    if (blocks.length === 0) {
      issues.push({
        rule: 'css/inline-block-missing',
        severity: 'error',
        file: jf,
        line: 1,
        message: '未在 JS 文件中找到内联 CSS 块（const CSS = `...` 或 /* @workbench-css */ `...`）',
      });
      continue;
    }
    let strippedJs = js;
    for (const blk of blocks) {
      cssSegments.push({ file: jf, css: blk.css, lineOffset: blk.lineOffset });
      // Replace CSS block with spaces/newlines so class scan doesn't match selectors inside CSS.
      strippedJs =
        strippedJs.slice(0, blk.matchStart) +
        strippedJs.slice(blk.matchStart, blk.matchEnd).replace(/[^\n]/g, ' ') +
        strippedJs.slice(blk.matchEnd);
    }
    markupEntries.push({ file: jf, content: strippedJs });
  }

  for (const mf of markupFiles) {
    markupEntries.push({ file: mf, content: fs.readFileSync(mf, 'utf8') });
  }

  for (const seg of cssSegments) {
    checkBalancedBraces(seg.css, seg.file, seg.lineOffset, issues);
    checkColorMixFallbacks(seg.css, seg.file, seg.lineOffset, issues);
    checkRawColors(seg.css, seg.file, seg.lineOffset, strictColors, issues);
  }

  const combinedCss = `${allTokenCss}\n${cssSegments.map(s => s.css).join('\n')}`;
  const primaryFile = cssSegments[0]?.file || tokenFiles[0] || '<unknown>';

  if (cssSegments.length > 0) {
    checkResponsiveAndThemeContracts(combinedCss, primaryFile, hasWorkbenchImport, hasTokensImport, issues);
    checkUndefinedWbTokens(combinedCss, cssSegments, issues);
    checkPrefixedClassCoverage(combinedCss, markupEntries, prefix, ignoreClasses, issues);
  }
  checkInlineRawColors(markupEntries, strictColors, issues);

  const errors = issues.filter(i => i.severity === 'error');
  const warnings = issues.filter(i => i.severity === 'warn');

  return {
    ok: errors.length === 0,
    errorCount: errors.length,
    warningCount: warnings.length,
    issues,
  };
}

export function loadConfigFile(configPath) {
  const full = path.resolve(configPath);
  const raw = JSON.parse(fs.readFileSync(full, 'utf8'));
  const baseDir = path.dirname(full);
  return {
    cssFiles: expandGlobs(raw.css, baseDir),
    tokenFiles: expandGlobs(raw.tokens, baseDir),
    inlineJsFiles: expandGlobs(raw.inlineJs, baseDir),
    markupFiles: expandGlobs(raw.markup, baseDir),
    prefix: raw.prefix || '',
    ignoreClasses: Array.isArray(raw.ignoreClasses) ? raw.ignoreClasses : [],
    strictColors: Boolean(raw.strictColors),
  };
}
