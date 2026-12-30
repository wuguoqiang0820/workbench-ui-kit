export interface StickyOffsetState {
  headerOffset: number;
  subtabsOffset: number;
  tableOffset: number;
}

export interface StickyOffsetOptions {
  headerSelector?: string | HTMLElement | null;
  subtabsEl?: HTMLElement | null;
  cssVar?: string;
  fallbackHeader?: number;
  onChange?: (offsets: StickyOffsetState) => void;
}

export interface StickyOffsetController {
  measure: () => StickyOffsetState;
  getOffsets: () => StickyOffsetState;
  setSubtabsEl: (nextEl: HTMLElement | null) => StickyOffsetState;
  disconnect: () => void;
}

export function observeStickyOffsets(options?: StickyOffsetOptions): StickyOffsetController;
