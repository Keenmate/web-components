/**
 * Side layer: the public types of {{PACKAGE_NAME}}. No imports from the other
 * layers — this file could be lifted into its own package tomorrow.
 */

/**
 * Configuration of the framework-agnostic logic class ({{LOGIC_CLASS}}).
 * Add a field here for every row you add to ATTRIBUTE_TABLE.
 */
export interface {{CONFIG_TYPE}} {}

/**
 * The element's inputs: one field per ATTRIBUTE_TABLE row (configKey → value type), nothing else.
 * web-component.ts merges it into the element class, so every input is a typed property.
 */
export interface {{ELEMENT_CLASS}}Config {
  locale: string | null;
  customStyles: string | null;
  getCustomStylesCallback: ((ctx: Record<string, unknown>) => string | null | undefined) | null;
}
