// The globals the scripts a question page loads share with each other and with the page (docs/PROTOCOL.md). Only the scripts in src/host/ see this file's names.

/** The frame the scripts make for a pad, with what they keep on it. */
interface PadFrame extends HTMLIFrameElement {
  /** The student dragged the resize handle: the pad's own height reports are then not applied. */
  __isManuallyResized?: boolean;
  /** Set by the toggle plugin: it sizes the frame and its box together. */
  __updateToggleHeight?: (height: number) => void;
}

interface HTMLElement {
  /** The code a `<pyco-pad>` element held, for the pad to start with. */
  _starterCode?: string;
}

interface TogglePlugin {
  applyToggleOverlay(embed: HTMLElement, textarea: HTMLTextAreaElement | null, height: string | number | null, rows: number, base: string, widgetBg: string, autoload: boolean, starterCode?: string): boolean;
}

interface PycopadSizing {
  readonly least: number;
  readonly fallback: number;
  initialHeight(rows: number): number;
  accepts(height: unknown): height is number;
}

interface Window {
  /** The frame-height numbers (the quiz script makes them; the plugin has a copy of the floor if it is used alone). */
  PYCOPAD_SIZING?: PycopadSizing;
  /** The words the scripts show; a page may set some first and the rest keep the defaults. */
  PYTHON_IDE_STRINGS: Record<string, string>;
  LMS_WIDGET_MANAGER_URL?: string;
  LMSWidgetManager?: unknown;
  loadLMSWidgetManager?: () => Promise<unknown>;
  LmsTogglePlugin?: TogglePlugin;
  PycoPadCodeImages?: { render(): void };
  __pycopadButtonsLoading?: boolean;
  __pycopadImagesLoading?: boolean;
  __pythonIdeHeightListenerAttached?: boolean;
  /** Embeds waiting for the toggle plugin to load; null once it has. */
  _lmsTogglePluginLoading?: Array<(failed?: boolean) => void> | null;
}
