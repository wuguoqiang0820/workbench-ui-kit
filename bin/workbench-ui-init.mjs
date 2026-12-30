#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function printHelp() {
  console.log(`Usage: workbench-ui-init [target-dir] [options]

Zero-prose decoupled onboarding for @wgq/workbench-ui:
Generates a minimal glob-based .workbench-ui.json, wires "lint:ui" into package.json,
and optionally installs a Git pre-commit hard gate.

Options:
  --prefix <str>    Business CSS class prefix to enforce (e.g. app-, wc-)
  --no-strict       Disable strictColors (default: true)
  --hook            Install/append Git pre-commit hook when .git exists
  --force           Overwrite existing .workbench-ui.json
  --dry-run         Show planned changes without writing files
  -h, --help        Show this help`);
}

function parseArgs(argv) {
  const opts = {
    targetDir: '.',
    prefix: '',
    strictColors: true,
    hook: false,
    force: false,
    dryRun: false,
    help: false,
  };
  let positionalSet = false;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--prefix') opts.prefix = argv[++i] || '';
    else if (a === '--no-strict') opts.strictColors = false;
    else if (a === '--strict-colors') opts.strictColors = true;
    else if (a === '--hook') opts.hook = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (!a.startsWith('-') && !positionalSet) {
      opts.targetDir = a;
      positionalSet = true;
    } else {
      console.error(`workbench-ui-init: unknown argument "${a}"`);
      process.exit(2);
    }
  }
  return opts;
}

function findGitRoot(startDir) {
  let dir = path.resolve(startDir);
  while (true) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return '';
    dir = parent;
  }
}

function detectCssGlob(dir) {
  if (fs.existsSync(path.join(dir, 'src'))) return ['src/**/*.css'];
  if (fs.existsSync(path.join(dir, 'styles'))) return ['styles/**/*.css'];
  if (fs.existsSync(path.join(dir, 'static'))) return ['static/**/*.css'];
  return ['**/*.css'];
}

function detectMarkupGlobs(dir) {
  const globs = [];
  if (fs.existsSync(path.join(dir, 'index.html'))) globs.push('index.html');
  if (fs.existsSync(path.join(dir, 'src'))) {
    globs.push('src/**/*.{tsx,jsx,html}');
  } else if (fs.existsSync(path.join(dir, 'static'))) {
    globs.push('static/**/*.{html,js}');
  } else {
    globs.push('**/*.{html,tsx,jsx}');
  }
  return globs;
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  printHelp();
  process.exit(0);
}

const targetDir = path.resolve(args.targetDir);
const pkgPath = path.join(targetDir, 'package.json');
const hasPkg = fs.existsSync(pkgPath);
const pkg = hasPkg ? JSON.parse(fs.readFileSync(pkgPath, 'utf8')) : null;
const hasAntd = Boolean(pkg?.dependencies?.antd || pkg?.devDependencies?.antd);

const configObj = {
  css: detectCssGlob(targetDir),
  markup: detectMarkupGlobs(targetDir),
  ...(args.prefix ? { prefix: args.prefix } : {}),
  strictColors: args.strictColors,
};

const configPath = path.join(targetDir, '.workbench-ui.json');
const actions = [];

if (!fs.existsSync(configPath) || args.force) {
  actions.push(`write ${path.relative(process.cwd(), configPath) || '.workbench-ui.json'}`);
  if (!args.dryRun) {
    fs.writeFileSync(configPath, `${JSON.stringify(configObj, null, 2)}\n`, 'utf8');
  }
} else {
  actions.push(`skip existing .workbench-ui.json (use --force to overwrite)`);
}

if (hasPkg) {
  pkg.scripts = pkg.scripts || {};
  let pkgChanged = false;
  if (!pkg.scripts['lint:ui']) {
    pkg.scripts['lint:ui'] = 'workbench-ui-lint';
    pkgChanged = true;
    actions.push('add scripts["lint:ui"] = "workbench-ui-lint" to package.json');
  }
  if (pkg.scripts.test && !pkg.scripts.test.includes('lint:ui') && !pkg.scripts.test.includes('workbench-ui-lint')) {
    pkg.scripts.test = `npm run lint:ui && ${pkg.scripts.test}`;
    pkgChanged = true;
    actions.push('prepend "npm run lint:ui &&" to scripts["test"] in package.json');
  }
  if (pkgChanged && !args.dryRun) {
    fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
  }
}

if (args.hook) {
  const gitRoot = findGitRoot(targetDir);
  if (!gitRoot) {
    actions.push('skip --hook: no .git directory found');
  } else {
    const hookPath = path.join(gitRoot, '.git', 'hooks', 'pre-commit');
    const relTarget = path.relative(gitRoot, targetDir) || '.';
    const marker = '# workbench-ui-lint-gate';
    const lintBin = hasPkg
      ? `(cd "${relTarget}" && npx --no-install workbench-ui-lint --quiet)`
      : `(cd "${relTarget}" && node "${path.join(KIT_ROOT, 'bin/workbench-ui-lint.mjs')}" --quiet)`;
    const snippet = `\n${marker}\nif git diff --cached --name-only | grep -qE '\\.(css|html|jsx?|tsx?)$'; then\n  ${lintBin}\nfi\n`;

    const existing = fs.existsSync(hookPath) ? fs.readFileSync(hookPath, 'utf8') : '';
    if (existing.includes(marker)) {
      actions.push('skip pre-commit hook (already installed)');
    } else {
      actions.push(`install pre-commit gate -> ${path.relative(process.cwd(), hookPath) || hookPath}`);
      if (!args.dryRun) {
        fs.mkdirSync(path.dirname(hookPath), { recursive: true });
        const nextContent = existing
          ? `${existing.trimEnd()}\n${snippet}`
          : `#!/usr/bin/env bash\nset -euo pipefail\n${snippet}`;
        fs.writeFileSync(hookPath, nextContent, { mode: 0o755 });
      }
    }
  }
}

for (const a of actions) console.log(`workbench-ui-init: ${a}`);
const imports = hasAntd
  ? '@import "@wgq/workbench-ui/all.css";\n@import "@wgq/workbench-ui/adapters/antd.css";'
  : '@import "@wgq/workbench-ui/all.css";';
console.log(`\nEntry CSS imports:\n${imports}`);
