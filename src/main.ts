import { Plugin } from 'obsidian';
import { BetterMermaidSettings, DEFAULT_SETTINGS, BetterMermaidSettingTab } from './settings';
import { MermaidImageModal } from './modal';

declare global {
  interface Document {
    adoptedStyleSheets: CSSStyleSheet[];
  }
}

declare global {
  interface CSSStyleSheet {
    replaceSync(text: string): void;
  }
}

export default class BetterMermaidPlugin extends Plugin {
  settings: BetterMermaidSettings;
  private cssSheet: CSSStyleSheet | null = null;

  async onload() {
    await this.loadSettings();

    this.addSettingTab(new BetterMermaidSettingTab(this.app, this));

    this.injectCSS();

    this.registerDomEvent(
      this.app.workspace.containerEl,
      'click',
      (evt: MouseEvent) => {
        if (!this.settings.enableClickToZoom) return;

        const target = evt.target as HTMLElement;

        const mermaidContainer = target.closest('div.mermaid');
        if (!mermaidContainer) return;

        const mermaidSvg = mermaidContainer.querySelector('svg');
        if (!mermaidSvg) return;

        new MermaidImageModal(
          this.app,
          mermaidSvg,
          this.settings,
        ).open();
      },
      true,
    );
  }

  onunload() {
    this.removeCSS();
  }

  async loadSettings() {
    this.settings = Object.assign(
      {},
      DEFAULT_SETTINGS,
      await this.loadData(),
    ) as BetterMermaidSettings;
  }

  async saveSettings() {
    await this.saveData(this.settings);
    this.injectCSS();
  }

  injectCSS() {
    this.removeCSS();

    const sizing = `
.better-mermaid-modal-size {
  width: ${this.settings.modalWidthPercent}vw;
  max-width: ${this.settings.modalWidthPercent}vw;
  height: ${this.settings.modalHeightPercent}vh;
  max-height: ${this.settings.modalHeightPercent}vh;
}`;
    // An explicit height is required: an auto-height modal lets the viewport
    // track the (zoom-dependent) SVG size, which feeds back into the
    // fit-to-viewport calculation and makes the diagram collapse when
    // zooming out.

    // Optional readability enhancements for the zoom modal.  The modal shows
    // a clone of the reading-view SVG (colors baked in), so with this off
    // the modal matches reading view exactly.  !important is required:
    // mermaid bakes stroke styles into inline style attributes.
    const readability = this.settings.enhanceReadability
      ? `
.better-mermaid-viewport path,
.better-mermaid-viewport line,
.better-mermaid-viewport polyline {
  stroke-width: 2.5px !important;
}
.theme-dark .better-mermaid-viewport path,
.theme-dark .better-mermaid-viewport line,
.theme-dark .better-mermaid-viewport polyline {
  stroke: var(--text-normal) !important;
}
/* Direct-child selectors keep node rects inside clusters untouched. */
.theme-dark .better-mermaid-viewport g.cluster > rect,
.theme-dark .better-mermaid-viewport g.cluster > polygon {
  fill: rgba(255, 255, 255, 0.05) !important;
  stroke: var(--text-muted) !important;
}
.theme-dark .better-mermaid-viewport g.cluster .cluster-label text {
  fill: var(--text-normal) !important;
}
.theme-dark .better-mermaid-viewport g.cluster .cluster-label div,
.theme-dark .better-mermaid-viewport g.cluster .cluster-label span {
  color: var(--text-normal) !important;
}`
      : '';

    const allCss =
      sizing + '\n' + readability + '\n' + (this.settings.customCss || '');

    if (!allCss.trim()) return;

    try {
      this.cssSheet = new CSSStyleSheet();
      this.cssSheet.replaceSync(allCss);
      const doc = this.app.workspace.containerEl.ownerDocument;
      doc.adoptedStyleSheets = [
        ...doc.adoptedStyleSheets,
        this.cssSheet,
      ];
    } catch {
      // CSSStyleSheet not supported in older environments
    }
  }

  private removeCSS() {
    if (this.cssSheet) {
      const doc = this.app.workspace.containerEl.ownerDocument;
      doc.adoptedStyleSheets = Array.from(
        doc.adoptedStyleSheets,
      ).filter((s) => s !== this.cssSheet);
      this.cssSheet = null;
    }
  }
}
