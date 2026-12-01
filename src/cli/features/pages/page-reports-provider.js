/**
 * Provider: one example page loaded in Chromium at one width → what a reader would hit there:
 * page and console errors, failed requests, never-defined elements, horizontal overflow, page
 * CSS that only matches inside a shadow root. The in-page functions run in the browser.
 */
import { CHECK_PAGES_SETTINGS } from './pages-constants.js';

const { VIEWPORT_HEIGHT, PAGE_SETTLE_DURATION_MS, MAX_OFFENDERS, UNDEFINED_ON_PURPOSE_ATTRIBUTE, IGNORED_REQUEST_PATTERN } = CHECK_PAGES_SETTINGS;

/**
 * Runs in the page: page rules whose subject matches nothing in the document but
 * something inside a shadow root → [{ selector, host }]. Page CSS stops at the
 * shadow boundary, so such a rule never applies.
 */
export function findShadowOnlyRules(rules) {
  const getShadowRoots = (root) =>
    [...root.querySelectorAll('*')].filter((element) => element.shadowRoot).flatMap((element) => [element.shadowRoot, ...getShadowRoots(element.shadowRoot)]);
  const shadowRoots = getShadowRoots(document);
  const querySelectorOrNull = (root, selector) => {
    try {
      return root.querySelector(selector);
    } catch (error) {
      // A selector the browser can't parse (a preprocessor leftover, a typo) matches nothing.
      if (error.name !== 'SyntaxError') throw error;
      return null;
    }
  };
  return rules.flatMap(({ selector, subject }) => {
    if (querySelectorOrNull(document, subject)) return [];
    const shadowRoot = shadowRoots.find((root) => querySelectorOrNull(root, subject));
    return shadowRoot ? [{ selector, host: shadowRoot.host.localName }] : [];
  });
}

/**
 * Runs in the page: overflow, undefined custom elements. A culprit is the deepest
 * element — or the text — past the right edge, outside anything that scrolls or
 * clips on purpose (a code block, a table wrapper) and outside hidden or fixed
 * layers (a closed nav panel, a toast), which don't widen the page. Undefined elements
 * carrying `undefinedAttribute` are left undefined on purpose and don't count.
 */
function getPageLayout({ maxOffenders, undefinedAttribute }) {
  const viewportWidth = document.documentElement.clientWidth;
  // Shadow roots count: a component's own internals can widen the page too.
  const getParent = (element) => element.parentElement || element.getRootNode().host || null;
  const getElementLabel = (element) => `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}${[...element.classList].slice(0, 2).map((name) => `.${name}`).join('')}`;
  const getElementPath = (element) => {
    const host = element.getRootNode().host;
    return host ? `${getElementPath(host)} › ${getElementLabel(element)}` : getElementLabel(element);
  };
  const getAllElements = (root) => [...root.querySelectorAll('*')].flatMap((element) => (element.shadowRoot ? [element, ...getAllElements(element.shadowRoot)] : [element]));
  const isContained = (element) => {
    for (let current = element; current && current !== document.body; current = getParent(current)) {
      const style = getComputedStyle(current);
      if (style.position === 'fixed' || style.visibility === 'hidden' || style.display === 'none') return true;
      if (current !== element && ['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowX)) return true;
    }
    return false;
  };
  const allElements = getAllElements(document.body);
  const pastEdge = allElements.filter((element) => {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.right > viewportWidth + 1 && !isContained(element);
  });
  const isInsideOrSelf = (element, other) => {
    for (let current = other; current; current = getParent(current)) if (current === element) return true;
    return false;
  };
  const offenders = pastEdge.filter((element) => !pastEdge.some((other) => other !== element && isInsideOrSelf(element, other))).map(getElementPath);
  // Text past the edge inside a box that fits: a long word with no break opportunity.
  const textRoots = [document.body, ...allElements.filter((element) => element.shadowRoot).map((element) => element.shadowRoot)];
  const textNodes = textRoots.flatMap((root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node);
    return nodes;
  });
  for (const textNode of textNodes) {
    const parent = textNode.parentElement;
    if (!textNode.textContent.trim() || !parent || pastEdge.includes(parent)) continue;
    const range = document.createRange();
    range.selectNodeContents(textNode);
    const box = range.getBoundingClientRect();
    const parentStyle = getComputedStyle(parent);
    if (box.right > viewportWidth + 1 && !['hidden', 'clip', 'auto', 'scroll'].includes(parentStyle.overflowX) && !isContained(parent)) {
      offenders.push(`${getElementPath(parent)} "${textNode.textContent.trim().slice(0, 40)}"`);
    }
  }
  const undefinedElements = [...new Set([...document.querySelectorAll(`:not(:defined):not([${undefinedAttribute}])`)].map((element) => element.localName).filter((name) => name.includes('-')))];
  return {
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: viewportWidth,
    offenders: [...new Set(offenders)].slice(0, maxOffenders),
    undefinedElements,
  };
}

export async function loadPageReport(browser, pageUrl, width, pageRules = []) {
  const page = await browser.newPage({ viewport: { width, height: VIEWPORT_HEIGHT } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(`page error: ${error.message.split('\n')[0]}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console error: ${message.text().split('\n')[0]}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400 && !IGNORED_REQUEST_PATTERN.test(response.url())) errors.push(`HTTP ${response.status()}: ${response.url()}`);
  });
  page.on('requestfailed', (request) => {
    if (!IGNORED_REQUEST_PATTERN.test(request.url())) errors.push(`request failed: ${request.url()} (${request.failure()?.errorText})`);
  });
  try {
    await page.goto(pageUrl, { waitUntil: 'networkidle', timeout: 30_000 });
    await page.waitForTimeout(PAGE_SETTLE_DURATION_MS);
    const inspection = await page.evaluate(getPageLayout, { maxOffenders: MAX_OFFENDERS, undefinedAttribute: UNDEFINED_ON_PURPOSE_ATTRIBUTE });
    const shadowOnlyRules = pageRules.length ? await page.evaluate(findShadowOnlyRules, pageRules) : [];
    return { width, errors: [...new Set(errors)], ...inspection, shadowOnlyRules };
  } catch (error) {
    return { width, errors: [...new Set([...errors, `load failed: ${error.message.split('\n')[0]}`])], scrollWidth: 0, clientWidth: 0, offenders: [], undefinedElements: [] };
  } finally {
    await page.close();
  }
}
