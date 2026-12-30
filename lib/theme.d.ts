export interface ThemeToggleOptions {
  storageKey?: string;
  button?: HTMLElement | null;
  onChange?: (mode: 'light' | 'dark') => void;
}

export interface ThemeToggleController {
  isDark: () => boolean;
  toggle: () => 'light' | 'dark';
  sync: () => void;
}

export function initThemeToggle(options?: ThemeToggleOptions): ThemeToggleController;

export function sliceOverflowItems<T>(
  items: T[] | null | undefined,
  maxVisible?: number,
): { visible: T[]; overflow: number; total: number };
