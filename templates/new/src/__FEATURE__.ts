/**
 * Logic class: framework-agnostic state + rendering for {{PACKAGE_NAME}}.
 * Knows nothing about custom elements — it renders into the container it is
 * given and reports back through the `on*` events in its config. The Element
 * layer (web-component.ts) owns attribute parsing and DOM events.
 */
import type { {{CONFIG_TYPE}} } from './types.js';

const CSS_CLASSES = {
  root: '{{PREFIX}}__root',
  rootActive: '{{PREFIX}}__root--active',
  label: '{{PREFIX}}__label',
  state: '{{PREFIX}}__state',
  count: '{{PREFIX}}__count',
} as const;

export class {{LOGIC_CLASS}} {
  #container: HTMLElement;
  #config: {{CONFIG_TYPE}};
  #rootElement: HTMLButtonElement | null = null;
  #labelElement: HTMLSpanElement | null = null;
  #stateElement: HTMLSpanElement | null = null;
  #countElement: HTMLSpanElement | null = null;

  constructor(container: HTMLElement, config: {{CONFIG_TYPE}}) {
    this.#container = container;
    this.#config = { ...config };
    this.render();
  }

  /** Build the markup once. */
  render(): void {
    this.#container.innerHTML =
      `<button type="button" class="${CSS_CLASSES.root}" part="root">` +
      `<span class="${CSS_CLASSES.label}" part="label"></span>` +
      `<span class="${CSS_CLASSES.state}" part="state"></span>` +
      `<span class="${CSS_CLASSES.count}" part="count"></span>` +
      `</button>`;
    this.#rootElement = this.#container.querySelector(`.${CSS_CLASSES.root}`);
    this.#labelElement = this.#container.querySelector(`.${CSS_CLASSES.label}`);
    this.#stateElement = this.#container.querySelector(`.${CSS_CLASSES.state}`);
    this.#countElement = this.#container.querySelector(`.${CSS_CLASSES.count}`);
    this.#rootElement?.addEventListener('click', this.handleRootClick);
    this.update(this.#config);
  }

  /** Patch the rendered DOM to a (partial) new config. Texts are re-read every time (a locale change passes `{}`). */
  update(partialConfig: Partial<{{CONFIG_TYPE}}>): void {
    this.#config = { ...this.#config, ...partialConfig };
    const { label, isActive, toggleCount, labels } = this.#config;
    const ctx = { label, count: toggleCount };
    if (this.#labelElement) this.#labelElement.textContent = label;
    // html(): the template may hold markup; the {ctx.*} values are escaped (they are data).
    if (this.#stateElement) this.#stateElement.innerHTML = labels.html(isActive ? 'labels.on' : 'labels.off', { ctx });
    if (this.#countElement) this.#countElement.innerHTML = labels.html('labels.toggleCount', { ctx });
    this.#rootElement?.setAttribute('title', labels.text(isActive ? 'tooltips.on' : 'tooltips.off', { ctx }));
    this.#rootElement?.classList.toggle(CSS_CLASSES.rootActive, isActive);
    this.#rootElement?.setAttribute('aria-pressed', String(isActive));
  }

  toggle(): void {
    this.update({ isActive: !this.#config.isActive, toggleCount: this.#config.toggleCount + 1 });
    this.#config.onChange?.({ isActive: this.#config.isActive, toggleCount: this.#config.toggleCount });
  }

  destroy(): void {
    this.#rootElement?.removeEventListener('click', this.handleRootClick);
    this.#container.innerHTML = '';
  }

  private handleRootClick = (): void => this.toggle();
}
