export interface LintIssue {
  rule: string;
  severity: 'error' | 'warn';
  file: string;
  line: number;
  message: string;
}

export interface LintOptions {
  cssFiles?: string[];
  tokenFiles?: string[];
  inlineJsFiles?: string[];
  markupFiles?: string[];
  prefix?: string;
  ignoreClasses?: string[];
  strictColors?: boolean;
}

export interface LintResult {
  ok: boolean;
  errorCount: number;
  warningCount: number;
  issues: LintIssue[];
}

export function expandGlobs(patterns: string[] | null | undefined, baseDir?: string): string[];

export function extractInlineCssFromJs(
  jsSource: string,
  fileLabel?: string,
): Array<{ file: string; css: string; lineOffset: number; matchStart: number; matchEnd: number }>;

export function lintWorkbenchUI(options?: LintOptions): LintResult;

export function loadConfigFile(configPath: string): Required<LintOptions>;
