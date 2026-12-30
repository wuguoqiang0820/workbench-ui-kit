export interface SidebarOptions {
  sidebar?: HTMLElement | null;
  mask?: HTMLElement | null;
  collapseButton?: HTMLElement | null;
  mobileMenuButton?: HTMLElement | null;
  storageKey?: string;
  onChange?: (state: { collapsed: boolean; mobileOpen: boolean }) => void;
}

export interface SidebarController {
  isCollapsed: () => boolean;
  isMobileOpen: () => boolean;
  setCollapsed: (next: boolean) => boolean;
  setMobileOpen: (next: boolean) => boolean;
  toggleCollapsed: () => boolean;
  closeMobile: () => boolean;
  destroy: () => void;
}

export function initSidebar(options?: SidebarOptions): SidebarController;

export type DensityMode = 'comfortable' | 'compact';

export interface DensityToggleOptions {
  storageKey?: string;
  button?: HTMLElement | null;
  target?: HTMLElement | null;
  onChange?: (mode: DensityMode) => void;
}

export interface DensityToggleController {
  isCompact: () => boolean;
  setDensity: (mode: DensityMode) => DensityMode;
  toggle: () => DensityMode;
  sync: () => void;
  destroy: () => void;
}

export function initDensityToggle(options?: DensityToggleOptions): DensityToggleController;

export interface OverlayOptions {
  mask?: HTMLElement | null;
  closeTriggers?: Iterable<HTMLElement | null> | ArrayLike<HTMLElement | null>;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  onToggle?: (open: boolean) => void;
}

export interface OverlayController {
  isOpen: () => boolean;
  open: () => void;
  close: () => void;
  destroy: () => void;
}

export function bindOverlay(options?: OverlayOptions): OverlayController;

export interface ToastOptions {
  container?: HTMLElement | null;
  duration?: number;
}

export interface ToastController {
  show: (message: string, options?: { tone?: 'ok' | 'warn' | 'err' | 'info' | 'subtle'; ms?: number }) => void;
  hide: () => void;
}

export function createToast(options?: ToastOptions): ToastController;

export function getInitHeadSnippet(options?: { themeKey?: string; densityKey?: string }): string;
