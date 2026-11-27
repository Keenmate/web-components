/**
 * Side layer: DOM helpers the kit's features share.
 */

/** Run `handler` once the DOM is parsed (immediately if it already is). */
export function attachDomReadyHandler(handler) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', handler, { once: true });
  else handler();
}

/** The focused element, through open shadow roots (a component's inner input, not its host). */
// mirrors web-components-core dom/active-element.ts deepActiveElement()
export function getDeepActiveElement() {
  let activeElement = document.activeElement;
  while (activeElement?.shadowRoot?.activeElement) activeElement = activeElement.shadowRoot.activeElement;
  return activeElement;
}

/** A `<button type="button">` with the kit's class — never a form's submit button. */
export function createButton(className) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  return button;
}
