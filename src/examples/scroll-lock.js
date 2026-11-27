/**
 * Body scroll lock — MIRRORS web-components-core overlay/scroll-lock.ts
 * lockBodyScroll() (what web-commandpalette calls), in devkit naming. The
 * state lives on `globalThis[Symbol.for(SCROLL_LOCK_STATE_KEY)]`, so the
 * spotlight and a component's phone sheet share one count: closing one never
 * unlocks the page under the other. The body is pinned (iOS Safari ignores
 * `overflow: hidden`) and the scroll position comes back on release.
 */
import { SCROLL_LOCK_BODY_PROPERTIES, SCROLL_LOCK_ROOT_PROPERTIES, SCROLL_LOCK_STATE_KEY } from './constants.js';

/** The shared lock state core keeps on `globalThis` — one count for every copy of core and the kit. */
function getScrollLockState() {
  const key = Symbol.for(SCROLL_LOCK_STATE_KEY);
  globalThis[key] ??= { count: 0, saved: null };
  return globalThis[key];
}

// mirrors web-components-core overlay/scroll-lock.ts pin()
function pinBody(body) {
  const view = body.ownerDocument.defaultView;
  const scrollX = view?.scrollX ?? 0;
  const scrollY = view?.scrollY ?? 0;
  const style = {};
  for (const property of SCROLL_LOCK_BODY_PROPERTIES) style[property] = body.style.getPropertyValue(property);
  const root = body.ownerDocument.documentElement;
  const rootStyle = {};
  for (const property of SCROLL_LOCK_ROOT_PROPERTIES) rootStyle[property] = root.style.getPropertyValue(property);
  getScrollLockState().saved = { scrollX, scrollY, style, body, rootStyle };

  // The root's width grows by exactly the vertical scrollbar that disappears.
  const widthBefore = root.clientWidth;
  body.style.setProperty('position', 'fixed');
  body.style.setProperty('top', `${-scrollY}px`);
  body.style.setProperty('left', `${-scrollX}px`);
  body.style.setProperty('right', '0');
  body.style.setProperty('width', '100%');
  body.style.setProperty('overflow', 'hidden');
  root.style.setProperty('overflow-x', 'hidden');
  const scrollbarWidth = widthBefore > 0 ? root.clientWidth - widthBefore : 0;
  if (scrollbarWidth > 0 && view) {
    const paddingRight = parseFloat(view.getComputedStyle(body).paddingRight) || 0;
    body.style.setProperty('padding-right', `${paddingRight + scrollbarWidth}px`);
  }
}

// mirrors web-components-core overlay/scroll-lock.ts unpin()
function unpinBody(currentBody) {
  const state = getScrollLockState();
  const saved = state.saved;
  state.saved = null;
  if (!saved) return;
  const body = saved.body ?? currentBody;
  for (const property of SCROLL_LOCK_BODY_PROPERTIES) {
    const value = saved.style[property];
    if (value) body.style.setProperty(property, value);
    else body.style.removeProperty(property);
  }
  if (saved.rootStyle) {
    const root = body.ownerDocument.documentElement;
    for (const property of SCROLL_LOCK_ROOT_PROPERTIES) {
      const value = saved.rootStyle[property];
      if (value) root.style.setProperty(property, value);
      else root.style.removeProperty(property);
    }
  }
  // 'instant' beats a page-level `scroll-behavior: smooth`.
  currentBody.ownerDocument.defaultView?.scrollTo({ left: saved.scrollX, top: saved.scrollY, behavior: 'instant' });
}

/** Lock page scrolling (pins <body>); returns the release (idempotent). */
// mirrors web-components-core overlay/scroll-lock.ts lockBodyScroll()
export function lockBodyScroll() {
  if (!document.body) return () => {};
  const state = getScrollLockState();
  if (state.count === 0) pinBody(document.body);
  state.count++;
  let isReleased = false;
  return () => {
    if (isReleased) return;
    isReleased = true;
    const currentState = getScrollLockState();
    currentState.count = Math.max(0, currentState.count - 1);
    if (currentState.count === 0 && document.body) unpinBody(document.body);
  };
}
