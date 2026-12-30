/**
 * Zero-dependency shell & overlay helpers for @wgq/workbench-ui.
 * Designed for vanilla HTML, Go/Rust/Python static pages, DSH plugins, or any framework.
 */

export function initSidebar({
  sidebar,
  mask,
  collapseButton,
  mobileMenuButton,
  storageKey = 'wb_sidebar_collapsed',
  onChange,
} = {}) {
  const isCollapsed = () => Boolean(sidebar?.classList.contains('is-collapsed'));
  const isMobileOpen = () => Boolean(sidebar?.classList.contains('is-open'));

  const setCollapsed = (next) => {
    if (!sidebar) return false;
    sidebar.classList.toggle('is-collapsed', Boolean(next));
    try {
      if (storageKey && typeof localStorage !== 'undefined') {
        localStorage.setItem(storageKey, next ? '1' : '0');
      }
    } catch {}
    if (typeof onChange === 'function') onChange({ collapsed: Boolean(next), mobileOpen: isMobileOpen() });
    return Boolean(next);
  };

  const setMobileOpen = (next) => {
    const open = Boolean(next);
    sidebar?.classList.toggle('is-open', open);
    mask?.classList.toggle('wb-hidden', !open);
    if (typeof onChange === 'function') onChange({ collapsed: isCollapsed(), mobileOpen: open });
    return open;
  };

  try {
    if (storageKey && typeof localStorage !== 'undefined' && localStorage.getItem(storageKey) === '1') {
      sidebar?.classList.add('is-collapsed');
    }
  } catch {}

  const onCollapseClick = () => setCollapsed(!isCollapsed());
  const onMobileClick = () => setMobileOpen(true);
  const onMaskClick = () => setMobileOpen(false);
  const onKeyDown = (e) => {
    if (e.key === 'Escape' && isMobileOpen()) setMobileOpen(false);
  };

  collapseButton?.addEventListener('click', onCollapseClick);
  mobileMenuButton?.addEventListener('click', onMobileClick);
  mask?.addEventListener('click', onMaskClick);
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeyDown);

  return {
    isCollapsed,
    isMobileOpen,
    setCollapsed,
    setMobileOpen,
    toggleCollapsed: () => setCollapsed(!isCollapsed()),
    closeMobile: () => setMobileOpen(false),
    destroy() {
      collapseButton?.removeEventListener('click', onCollapseClick);
      mobileMenuButton?.removeEventListener('click', onMobileClick);
      mask?.removeEventListener('click', onMaskClick);
      if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeyDown);
    },
  };
}

export function initDensityToggle({
  storageKey = 'wb_density',
  button,
  target,
  onChange,
} = {}) {
  const el = target || (typeof document !== 'undefined' ? document.documentElement : null);
  try {
    const saved = storageKey && typeof localStorage !== 'undefined' ? localStorage.getItem(storageKey) : null;
    if (saved === 'compact' || saved === 'comfortable') {
      if (el) el.dataset.density = saved;
    }
  } catch {}

  const isCompact = () => el?.dataset?.density === 'compact';

  const sync = () => {
    const compact = isCompact();
    if (button) button.textContent = compact ? '舒适' : '紧凑';
    if (typeof onChange === 'function') onChange(compact ? 'compact' : 'comfortable');
  };

  const setDensity = (mode) => {
    const next = mode === 'compact' ? 'compact' : 'comfortable';
    if (el) el.dataset.density = next;
    try {
      if (storageKey && typeof localStorage !== 'undefined') {
        localStorage.setItem(storageKey, next);
      }
    } catch {}
    sync();
    return next;
  };

  const toggle = () => setDensity(isCompact() ? 'comfortable' : 'compact');
  sync();
  button?.addEventListener('click', toggle);

  return {
    isCompact,
    setDensity,
    toggle,
    sync,
    destroy() {
      button?.removeEventListener('click', toggle);
    },
  };
}

export function bindOverlay({
  mask,
  closeTriggers = [],
  closeOnBackdrop = true,
  closeOnEscape = true,
  onToggle,
} = {}) {
  const isOpen = () => Boolean(mask && !mask.classList.contains('wb-hidden'));

  const open = () => {
    if (!mask) return;
    mask.classList.remove('wb-hidden');
    if (typeof onToggle === 'function') onToggle(true);
  };

  const close = () => {
    if (!mask) return;
    mask.classList.add('wb-hidden');
    if (typeof onToggle === 'function') onToggle(false);
  };

  const onBackdrop = (e) => {
    if (closeOnBackdrop && e.target === mask) close();
  };
  const onKeyDown = (e) => {
    if (closeOnEscape && e.key === 'Escape' && isOpen()) close();
  };

  const triggers = Array.from(closeTriggers || []);
  mask?.addEventListener('click', onBackdrop);
  triggers.forEach(t => t?.addEventListener('click', close));
  if (typeof window !== 'undefined') window.addEventListener('keydown', onKeyDown);

  return {
    isOpen,
    open,
    close,
    destroy() {
      mask?.removeEventListener('click', onBackdrop);
      triggers.forEach(t => t?.removeEventListener('click', close));
      if (typeof window !== 'undefined') window.removeEventListener('keydown', onKeyDown);
    },
  };
}

export function createToast({ container, duration = 2400 } = {}) {
  let timer = null;

  const hide = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    container?.classList.add('wb-hidden');
  };

  const show = (message, { tone = 'ok', ms = duration } = {}) => {
    if (!container) return;
    const dot = container.querySelector('.wb-dot');
    const textEl = container.querySelector('[data-toast-msg]') || container.lastElementChild;
    if (dot) {
      dot.className = `wb-dot is-${tone}`;
    }
    if (textEl) textEl.textContent = String(message ?? '');
    container.classList.remove('wb-hidden');
    if (timer) clearTimeout(timer);
    if (ms > 0) timer = setTimeout(hide, ms);
  };

  return { show, hide };
}

/**
 * Returns a tiny synchronous inline script for <head> to apply persisted
 * theme & density attributes before first paint (prevents dark-mode FOUC).
 */
export function getInitHeadSnippet({
  themeKey = 'wb_theme',
  densityKey = 'wb_density',
} = {}) {
  const tk = JSON.stringify(themeKey);
  const dk = JSON.stringify(densityKey);
  return `(function(){try{var d=document.documentElement,t=localStorage.getItem(${tk}),n=localStorage.getItem(${dk});if(t==='light'||t==='dark')d.dataset.theme=t;if(n==='compact'||n==='comfortable')d.dataset.density=n;}catch(e){}})();`;
}
