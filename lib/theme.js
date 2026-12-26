/**
 * Tiny zero-dependency browser helpers for @wgq/workbench-ui.
 */

export function initThemeToggle({ storageKey = 'wb_theme', button, onChange } = {}) {
  const docEl = document.documentElement;
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(storageKey) : null;
  if (saved === 'light' || saved === 'dark') {
    docEl.dataset.theme = saved;
  }

  const isDark = () => {
    const cur = docEl.dataset.theme;
    if (cur === 'dark' || cur === 'light') return cur === 'dark';
    return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  };

  const sync = () => {
    const dark = isDark();
    if (button) button.textContent = dark ? '浅色' : '深色';
    if (typeof onChange === 'function') onChange(dark ? 'dark' : 'light');
  };

  sync();

  const toggle = () => {
    const next = isDark() ? 'light' : 'dark';
    docEl.dataset.theme = next;
    try { localStorage.setItem(storageKey, next); } catch {}
    sync();
    return next;
  };

  if (button) button.addEventListener('click', toggle);
  return { isDark, toggle, sync };
}

/**
 * Split a comma/space-separated list (e.g. ports, domains, tags) into
 * fixed-count preview chips plus an overflow count so compact cards never break.
 */
export function sliceOverflowItems(items, maxVisible = 2) {
  const list = Array.isArray(items) ? items : [];
  const visible = list.slice(0, maxVisible);
  const overflow = Math.max(0, list.length - visible.length);
  return { visible, overflow, total: list.length };
}
