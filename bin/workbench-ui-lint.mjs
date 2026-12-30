#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { expandGlobs, lintWorkbenchUI, loadConfigFile } from '../lib/lint.mjs';

function printHelp() {
  console.log(`Usage: workbench-ui-lint [options]

Mechanical UI style & responsive contract checker (@wgq/workbench-ui).
Zero LLM context overhead; exits non-zero on contract violations.

Options:
  --css <file>           CSS stylesheet to lint (repeatable)
  --tokens <file>        Token definition CSS file (repeatable; exempt from raw-color check)
  --inline-js <file>     JS file with inline \`const CSS = \`...\`\` (repeatable)
  --markup <file>        HTML/JS/TSX file for prefixed class coverage check (repeatable)
  --prefix <str>         Required class prefix to verify coverage (e.g. wb-, fd-)
  --ignore-class <cls>   Class name to ignore in undefined-class check (repeatable)
  --strict-colors        Treat raw hardcoded colors as errors (default: warning)
  --config <file>        JSON config file (auto-loads .workbench-ui.json if no targets given)
  --json                 Output machine-readable JSON
  --quiet                Print nothing when passing
  -h, --help             Show this help`);
}

function parseArgs(argv) {
  const opts = {
    cssFiles: [],
    tokenFiles: [],
    inlineJsFiles: [],
    markupFiles: [],
    ignoreClasses: [],
    prefix: '',
    strictColors: false,
    config: '',
    json: false,
    quiet: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--css') opts.cssFiles.push(argv[++i]);
    else if (a === '--tokens') opts.tokenFiles.push(argv[++i]);
    else if (a === '--inline-js') opts.inlineJsFiles.push(argv[++i]);
    else if (a === '--markup') opts.markupFiles.push(argv[++i]);
    else if (a === '--prefix') opts.prefix = argv[++i] || '';
    else if (a === '--ignore-class') opts.ignoreClasses.push(argv[++i]);
    else if (a === '--strict-colors') opts.strictColors = true;
    else if (a === '--config') opts.config = argv[++i] || '';
    else if (a === '--json') opts.json = true;
    else if (a === '--quiet') opts.quiet = true;
    else {
      console.error(`workbench-ui-lint: unknown argument "${a}"`);
      process.exit(2);
    }
  }
  return opts;
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  printHelp();
  process.exit(0);
}

let cfg = {
  cssFiles: [],
  tokenFiles: [],
  inlineJsFiles: [],
  markupFiles: [],
  prefix: '',
  ignoreClasses: [],
  strictColors: false,
};

const hasExplicitTargets =
  args.cssFiles.length > 0 || args.inlineJsFiles.length > 0 || args.tokenFiles.length > 0;

const configPath = args.config || (!hasExplicitTargets && fs.existsSync('.workbench-ui.json') ? '.workbench-ui.json' : '');
if (configPath) {
  cfg = loadConfigFile(configPath);
}

const merged = {
  cssFiles: [...new Set([...cfg.cssFiles, ...expandGlobs(args.cssFiles)])],
  tokenFiles: [...new Set([...cfg.tokenFiles, ...expandGlobs(args.tokenFiles)])],
  inlineJsFiles: [...new Set([...cfg.inlineJsFiles, ...expandGlobs(args.inlineJsFiles)])],
  markupFiles: [...new Set([...cfg.markupFiles, ...expandGlobs(args.markupFiles)])],
  prefix: args.prefix || cfg.prefix,
  ignoreClasses: [...cfg.ignoreClasses, ...args.ignoreClasses],
  strictColors: args.strictColors || cfg.strictColors,
};

if (merged.cssFiles.length === 0 && merged.inlineJsFiles.length === 0) {
  console.error('workbench-ui-lint: no --css or --inline-js targets provided (or create .workbench-ui.json)');
  process.exit(2);
}

const result = lintWorkbenchUI(merged);

if (args.json) {
  console.log(JSON.stringify(result, null, 2));
} else if (!result.ok || (!args.quiet && result.warningCount > 0) || !args.quiet) {
  for (const item of result.issues) {
    if (args.quiet && item.severity !== 'error') continue;
    const rel = path.relative(process.cwd(), item.file) || item.file;
    const tag = item.severity === 'error' ? 'ERROR' : 'WARN ';
    console.log(`${tag} [${item.rule}] ${rel}:${item.line} — ${item.message}`);
  }
  if (!args.quiet || !result.ok) {
    const summary = result.ok
      ? `workbench-ui-lint: PASS (${result.warningCount} warnings)`
      : `workbench-ui-lint: FAIL (${result.errorCount} errors, ${result.warningCount} warnings)`;
    console.log(summary);
  }
}

process.exit(result.ok ? 0 : 1);
