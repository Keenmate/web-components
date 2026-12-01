/**
 * Side layer: the public types of {{PACKAGE_NAME}}. No imports from the other
 * layers — this file could be lifted into its own package tomorrow.
 */
import type { LabelsView, OwnLabels, TranslateCallback } from '@keenmate/web-components-core/locale';

/**
 * Every UI string, in English (rulebook D-NC-24): flat `<elementType>.<name>` keys, resolved by core
 * `/locale` — the instance `labels`, the page-wide dictionary or a `translateCallback` replace them.
 * `{ctx.label}` / `{ctx.count}` read the text's context; a number is formatted for the locale.
 */
export const DEFAULT_LABELS = {
  /** The state shown after the label. */
  'labels.on': 'On',
  'labels.off': 'Off',
  /** The button's tooltip. A translated `labels.on` / `labels.off` carries over to it when it isn't set. */
  'tooltips.on': 'Switched on — click to switch off',
  'tooltips.off': 'Switched off — click to switch on',
  /** The counter after the state. */
  'labels.toggleCount': 'Toggles: {ctx.count}',
};

export type {{LABELS_TYPE}} = typeof DEFAULT_LABELS;

/** Configuration of the framework-agnostic logic class ({{LOGIC_CLASS}}). */
export interface {{CONFIG_TYPE}} {
  /** Text shown inside the component. */
  label: string;
  /** Whether the component is in its active (pressed) state. */
  isActive: boolean;
  /** How many times it was toggled; counts up with each click. */
  toggleCount: number;
  /** The UI strings, resolved by the element (core `createLabelsView`). */
  labels: LabelsView<{{LABELS_TYPE}}>;
  /** Event: the active state changed. Fire-and-forget — the return value is ignored. */
  onChange?: (detail: {{EVENT_DETAIL_TYPE}}) => void;
}

/**
 * The element's inputs: one field per ATTRIBUTE_TABLE row (configKey → value type), nothing else.
 * web-component.ts merges it into the element class, so every input is a typed property.
 */
export interface {{ELEMENT_CLASS}}Config {
  label: string;
  isActive: boolean;
  toggleCount: number;
  labels: OwnLabels<{{LABELS_TYPE}}>;
  translateCallback: TranslateCallback | null;
  locale: string | null;
  customStyles: string | null;
  getCustomStylesCallback: ((ctx: Record<string, unknown>) => string | null | undefined) | null;
}

/** `detail` payload of the `change` CustomEvent. */
export interface {{EVENT_DETAIL_TYPE}} {
  isActive: boolean;
  toggleCount: number;
}

/** Event map for the element (`static events`): event name → detail type. */
export interface {{EVENTS_TYPE}} {
  change: {{EVENT_DETAIL_TYPE}};
  [eventName: string]: unknown;
}
