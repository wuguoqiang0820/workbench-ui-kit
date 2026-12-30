/**
 * Zero-dependency sticky header & subtabs offset observer for @wgq/workbench-ui.
 * Measures .wb-header and optional .wb-sticky-subtabs via ResizeObserver,
 * updates --wb-header-h on :root, and notifies callers for table sticky headers.
 */

export function observeStickyOffsets({
  headerSelector = '.wb-header',
  subtabsEl = null,
  cssVar = '--wb-header-h',
  fallbackHeader = 56,
  onChange,
} = {}) {
  let activeSubtabs = subtabsEl;
  let last = { headerOffset: fallbackHeader, subtabsOffset: 0, tableOffset: fallbackHeader };

  const measure = () => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return last;

    const headerEl = typeof headerSelector === 'string'
      ? document.querySelector(headerSelector)
      : headerSelector;
    const rawH = headerEl ? Math.round(headerEl.getBoundingClientRect().height) : fallbackHeader;
    const headerOffset = rawH > 0 ? rawH : fallbackHeader;

    if (cssVar && document.documentElement) {
      document.documentElement.style.setProperty(cssVar, `${headerOffset}px`);
    }

    let subtabsOffset = 0;
    if (activeSubtabs) {
      const isSticky = window.getComputedStyle(activeSubtabs).position === 'sticky';
      subtabsOffset = isSticky ? Math.round(activeSubtabs.getBoundingClientRect().height) : 0;
    }

    const tableOffset = headerOffset + subtabsOffset;
    if (
      tableOffset !== last.tableOffset ||
      headerOffset !== last.headerOffset ||
      subtabsOffset !== last.subtabsOffset
    ) {
      last = { headerOffset, subtabsOffset, tableOffset };
      if (typeof onChange === 'function') onChange(last);
    }
    return last;
  };

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;

  const bindObservers = () => {
    if (!ro || typeof document === 'undefined') return;
    ro.disconnect();
    const headerEl = typeof headerSelector === 'string'
      ? document.querySelector(headerSelector)
      : headerSelector;
    if (headerEl) ro.observe(headerEl);
    if (activeSubtabs) ro.observe(activeSubtabs);
  };

  bindObservers();
  measure();

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', measure, { passive: true });
  }

  return {
    measure,
    getOffsets: () => last,
    setSubtabsEl(nextEl) {
      activeSubtabs = nextEl || null;
      bindObservers();
      return measure();
    },
    disconnect() {
      ro?.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', measure);
      }
    },
  };
}
