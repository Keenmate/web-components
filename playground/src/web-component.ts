/**
 * Element layer: the `<web-playground>` custom element. Parses inputs (attribute +
 * property, through the core input table), hosts the lifecycle, owns the
 * shadow root and turns the logic class's `on*` events into DOM CustomEvents.
 * Talks to WebPlayground only — never to service classes directly.
 */
import {
  BlissElement,
  adoptStyles,
  createCustomStyles,
  toBool,
  toFunction,
  toInt,
  toObject,
  toText,
  type CustomStylesCallback,
  type CustomStylesHandle,
  type InputDef,
} from '@keenmate/web-components-core';
import { createLabels, createLabelsView, type OwnLabels } from '@keenmate/web-components-core/locale';
import { WebPlayground } from './playground.js';
import { DEFAULT_LABELS, type PlaygroundElementConfig, type PlaygroundEventDetail, type PlaygroundEvents, type PlaygroundLabels } from './types.js';
import styles from './css/main.css?inline';

/**
 * Every public input is one row: HTML attribute ⇔ config key, converter
 * (parsing + validation), and what a change triggers. Attribute names read like
 * HTML (`active`); config keys read like JavaScript (`isActive`).
 */
export const ATTRIBUTE_TABLE: readonly InputDef[] = [
  {
    configKey: 'label',
    attribute: 'label',
    converter: toText({ default: 'Hello from web-playground' }),
    on: 'update',
    description: 'Text shown inside the component.',
  },
  {
    configKey: 'isActive',
    attribute: 'active',
    converter: toBool('default-false'),
    on: 'update',
    description: 'Whether the component is in its active (pressed) state. Toggled by clicking; fires `change`.',
  },
  {
    configKey: 'toggleCount',
    attribute: 'toggle-count',
    converter: toInt({ min: 0, default: 0 }),
    on: 'update',
    description: 'How many times it was toggled: counts up with each click (reflected), shown by `labels.toggleCount` and formatted for the locale.',
  },
  // UI strings through core /locale (rulebook D-NC-24, C-CA-36).
  {
    configKey: 'labels',
    attribute: 'labels',
    converter: toObject(),
    on: 'update',
    description: "UI strings (`DEFAULT_LABELS`), flat `<elementType>.<name>` keys (`labels.on`) or full ones (`web-playground.labels.on`). Per key: these → the element's `translateCallback` → the page-wide `window.components.locale` → English. Property (object) or JSON attribute.",
  },
  {
    configKey: 'translateCallback',
    converter: toFunction(),
    on: 'update',
    description: "This element's translation hook: `({ component, key, template, params, locale }) => string | null | undefined`, asked for every key `labels` did not set, before the page-wide one. `null` = not mine.",
  },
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
    description: "Extra CSS for this instance's shadow root, after the component CSS and after the page-wide `window.components['web-playground'].customStyles`. `getCustomStylesCallback` wins when both are set.",
  },
  {
    configKey: 'getCustomStylesCallback',
    converter: toFunction(),
    on: 'update',
    description: 'Computed custom CSS for this instance (`ctx` = `controller` / `element`); wins over `custom-styles`.',
  },
];

/** The inputs the logic class takes as they are; the rest (labels, locale, custom CSS) stay the element's. */
const LOGIC_INPUT_KEYS: readonly string[] = ['label', 'isActive', 'toggleCount'];

export class PlaygroundElement extends BlissElement<PlaygroundEvents> {
  protected static override inputs = ATTRIBUTE_TABLE;
  protected static override events = ['change'];

  #shadow: ShadowRoot | null = null;
  /** The logic class renders here, so it never touches the adopted/fallback <style>. */
  #logicContainer: HTMLElement | null = null;
  #logic: WebPlayground | null = null;
  /** Page + instance custom CSS (core `createCustomStyles`), created on the first build. */
  #customStyles: CustomStylesHandle | null = null;
  /** The UI strings: instance `labels` → `translateCallback`s → page dictionary → English. */
  #labels = createLabels(this, DEFAULT_LABELS, () => this.config.labels as OwnLabels<PlaygroundLabels>, {
    tag: 'web-playground',
    getLocale: () => this.config.locale as string | null,
  });

  /** First connect + any `on: 'reinit'` change: (re)build from the full config. */
  protected override reinit(): void {
    this.#shadow ??= this.attachShadow({ mode: 'open' });
    adoptStyles(this.#shadow, styles);
    this.#logicContainer ??= this.#shadow.appendChild(document.createElement('div'));
    this.#logic?.destroy();
    this.#logic = new WebPlayground(this.#logicContainer, {
      label: String(this.config.label ?? ''),
      isActive: Boolean(this.config.isActive),
      toggleCount: Number(this.config.toggleCount ?? 0),
      labels: createLabelsView(this.#labels),
      onChange: (detail) => this.handleLogicChange(detail),
    });
    this.#reconcileCustomStyles();
    this.log.INIT?.debug('built');
  }

  /** `on: 'update'` changes: patch in place (a labels / locale change re-renders the texts with them). */
  protected override update(partial: Record<string, unknown>): void {
    this.#logic?.update(Object.fromEntries(Object.entries(partial).filter(([key]) => LOGIC_INPUT_KEYS.includes(key))));
    if ('customStyles' in partial || 'getCustomStylesCallback' in partial) this.#customStyles?.refresh();
  }

  /** The page-wide locale, dictionary or escaping changed: re-render the texts, keep the state. */
  protected override localeChanged(): void {
    this.#logic?.update({});
  }

  protected override destroyCallback(): void {
    this.#customStyles?.destroy();
    this.#customStyles = null;
  }

  /** Custom CSS, the canonical core adoption (core docs/usage.md "Style injection"). */
  #reconcileCustomStyles(): void {
    if (this.#customStyles) return this.#customStyles.refresh();
    this.#customStyles = createCustomStyles(this, this.#shadow!, {
      cssClass: 'pg-custom-styles',
      getContext: () => this.withContext({}),
      getInstanceStyles: () => ({
        css: this.config.customStyles as string | null,
        callback: this.config.getCustomStylesCallback as CustomStylesCallback | null,
      }),
    });
  }

  /** The logic class's `onChange` event → reflect + dispatch the `change` CustomEvent. */
  private handleLogicChange(detail: PlaygroundEventDetail): void {
    this.toggleAttribute('active', detail.isActive);
    this.setAttribute('toggle-count', String(detail.toggleCount));
    this.emit('change', detail);
  }
}

/** Every input row as a typed property (`el.label`, `el.isActive`, …) — core installs them at runtime. */
export interface PlaygroundElement extends PlaygroundElementConfig {}

// Importing this module registers the element. index.ts additionally publishes
// the global API via registerComponent(); both defines are idempotent.
if (typeof customElements !== 'undefined' && !customElements.get('web-playground')) {
  customElements.define('web-playground', PlaygroundElement);
}
