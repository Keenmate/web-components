/**
 * Side layer: the public types of @keenmate/web-playground. No imports from the other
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

export type PlaygroundLabels = typeof DEFAULT_LABELS;

/** Configuration of the framework-agnostic logic class (WebPlayground). */
export interface PlaygroundConfig {
  /** Text shown inside the component. */
  label: string;
  /** Whether the component is in its active (pressed) state. */
  isActive: boolean;
  /** How many times it was toggled; counts up with each click. */
  toggleCount: number;
  /** The UI strings, resolved by the element (core `createLabelsView`). */
  labels: LabelsView<PlaygroundLabels>;
  /** Event: the active state changed. Fire-and-forget — the return value is ignored. */
  onChange?: (detail: PlaygroundEventDetail) => void;
}

/**
 * The element's inputs: one field per ATTRIBUTE_TABLE row (configKey → value type), nothing else.
 * web-component.ts merges it into the element class, so every input is a typed property.
 */
export interface PlaygroundElementConfig {
  label: string;
  isActive: boolean;
  toggleCount: number;
  labels: OwnLabels<PlaygroundLabels>;
  translateCallback: TranslateCallback | null;
  locale: string | null;
  customStyles: string | null;
  getCustomStylesCallback: ((ctx: Record<string, unknown>) => string | null | undefined) | null;
}

/** `detail` payload of the `change` CustomEvent. */
export interface PlaygroundEventDetail {
  isActive: boolean;
  toggleCount: number;
}

/** Event map for the element (`static events`): event name → detail type. */
export interface PlaygroundEvents {
  change: PlaygroundEventDetail;
  [eventName: string]: unknown;
}
