/**
 * Element layer: the `<{{TAG}}>` custom element. Parses inputs (attribute +
 * property, through the core input table), hosts the lifecycle and owns the
 * shadow root. Talks to {{LOGIC_CLASS}} only — never to service classes directly.
 */
import {
  BlissElement,
  adoptStyles,
  createCustomStyles,
  toFunction,
  toText,
  type CustomStylesCallback,
  type CustomStylesHandle,
  type InputDef,
} from '@keenmate/web-components-core';
import { {{LOGIC_CLASS}} } from './{{FEATURE}}.js';
import type { {{ELEMENT_CLASS}}Config } from './types.js';
import styles from './css/main.css?inline';

/**
 * Every public input is one row: HTML attribute ⇔ config key, converter
 * (parsing + validation), and what a change triggers, e.g.
 *
 *   { configKey: 'isOpen', attribute: 'open', converter: toBool('default-false'), on: 'update', description: '…' },
 *
 * Attribute names read like HTML; config keys read like JavaScript.
 */
export const ATTRIBUTE_TABLE: readonly InputDef[] = [
  // Every component has these three, the same way (rulebook core-adoption C-CA-38, C-CA-15).
  {
    configKey: 'locale',
    attribute: 'locale',
    converter: toText({ isNullable: true }),
    on: 'update',
    description: "BCP-47 locale for the component's labels and number / date formatting, or unset (the page-wide `window.components.locale`, else the browser language).",
  },
  {
    configKey: 'customStyles',
    attribute: 'custom-styles',
    converter: toText({ isNullable: true }),
    on: 'update',
    description: "Extra CSS for this instance's shadow root, after the component CSS and after the page-wide `window.components['{{TAG}}'].customStyles`. `getCustomStylesCallback` wins when both are set.",
  },
  {
    configKey: 'getCustomStylesCallback',
    converter: toFunction(),
    on: 'update',
    description: 'Computed custom CSS for this instance (`ctx` = `controller` / `element`); wins over `custom-styles`.',
  },
];

export class {{ELEMENT_CLASS}} extends BlissElement {
  protected static override inputs = ATTRIBUTE_TABLE;

  #shadow: ShadowRoot | null = null;
  /** The logic class renders here, so it never touches the adopted/fallback <style>. */
  #logicContainer: HTMLElement | null = null;
  #logic: {{LOGIC_CLASS}} | null = null;
  /** Page + instance custom CSS (core `createCustomStyles`), created on the first build. */
  #customStyles: CustomStylesHandle | null = null;

  /** First connect + any `on: 'reinit'` change: (re)build from the full config. */
  protected override reinit(): void {
    this.#shadow ??= this.attachShadow({ mode: 'open' });
    adoptStyles(this.#shadow, styles);
    this.#logicContainer ??= this.#shadow.appendChild(document.createElement('div'));
    this.#logic?.destroy();
    this.#logic = new {{LOGIC_CLASS}}(this.#logicContainer, {});
    this.#reconcileCustomStyles();
    this.log.INIT?.debug('built');
  }

  /** `on: 'update'` changes: patch in place. */
  protected override update(partial: Record<string, unknown>): void {
    this.#logic?.update(partial);
    if ('customStyles' in partial || 'getCustomStylesCallback' in partial) this.#customStyles?.refresh();
  }

  protected override destroyCallback(): void {
    this.#customStyles?.destroy();
    this.#customStyles = null;
  }

  /** Custom CSS, the canonical core adoption (core docs/usage.md "Style injection"). */
  #reconcileCustomStyles(): void {
    if (this.#customStyles) return this.#customStyles.refresh();
    this.#customStyles = createCustomStyles(this, this.#shadow!, {
      cssClass: '{{PREFIX}}-custom-styles',
      getContext: () => this.withContext({}),
      getInstanceStyles: () => ({
        css: this.config.customStyles as string | null,
        callback: this.config.getCustomStylesCallback as CustomStylesCallback | null,
      }),
    });
  }
}

/** Every input row as a typed property (`el.locale`, …) — core installs them at runtime. */
export interface {{ELEMENT_CLASS}} extends {{ELEMENT_CLASS}}Config {}

// Importing this module registers the element. index.ts additionally publishes
// the global API via registerComponent(); both defines are idempotent.
if (typeof customElements !== 'undefined' && !customElements.get('{{TAG}}')) {
  customElements.define('{{TAG}}', {{ELEMENT_CLASS}});
}
