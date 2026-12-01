/**
 * WCAG contrast helpers for specs (rulebook testing.md → "Contrast", color-scheme.md →
 * "Testing strategy"). Computed colours can serialize as `oklch(…)` / `color(srgb …)` /
 * `color-mix(…)` results; the page converts them to sRGB on a probe element (`color(from … srgb
 * r g b / alpha)`), the rest is plain maths. Not on a canvas: Firefox's canvas misreads
 * `color(srgb …)` and `light-dark()` (two component suites found it).
 *
 * A colour here is `[red, green, blue, alpha]`: channels 0–255, alpha 0–1.
 */

const RGB_PATTERN = /^rgba?\(\s*([\d.]+)(%?)[\s,]+([\d.]+)(%?)[\s,]+([\d.]+)(%?)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/i;
const SRGB_PATTERN = /^color\(\s*srgb\s+([\d.]+)(%?)\s+([\d.]+)(%?)\s+([\d.]+)(%?)(?:\s*\/\s*([\d.]+)(%?))?\s*\)$/i;
const HEX_PATTERN = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const WHITE = [255, 255, 255, 1];

function getChannel(value, isPercent, scale) {
  return isPercent ? (Number(value) / 100) * 255 : Number(value) * scale;
}

function getAlpha(value, isPercent) {
  if (value === undefined) return 1;
  return isPercent ? Number(value) / 100 : Number(value);
}

/**
 * `rgb()` / `rgba()` (comma or space syntax), `color(srgb …)` and hex → `[r, g, b, a]`.
 * Anything else (named colours, `oklch()`, …) throws: convert it with getRgbaColors() first.
 *
 * @param {string} colorText
 */
export function parseColor(colorText) {
  const text = colorText.trim();
  if (text === 'transparent') return [0, 0, 0, 0];
  const rgbMatch = text.match(RGB_PATTERN);
  if (rgbMatch) {
    return [getChannel(rgbMatch[1], rgbMatch[2], 1), getChannel(rgbMatch[3], rgbMatch[4], 1), getChannel(rgbMatch[5], rgbMatch[6], 1), getAlpha(rgbMatch[7], rgbMatch[8])];
  }
  const srgbMatch = text.match(SRGB_PATTERN);
  if (srgbMatch) {
    return [getChannel(srgbMatch[1], srgbMatch[2], 255), getChannel(srgbMatch[3], srgbMatch[4], 255), getChannel(srgbMatch[5], srgbMatch[6], 255), getAlpha(srgbMatch[7], srgbMatch[8])];
  }
  const hexMatch = text.match(HEX_PATTERN);
  if (hexMatch) {
    const digits = hexMatch[1].length <= 4 ? [...hexMatch[1]].map((digit) => digit + digit) : hexMatch[1].match(/../g);
    const [red, green, blue, alpha = 'ff'] = digits;
    return [parseInt(red, 16), parseInt(green, 16), parseInt(blue, 16), parseInt(alpha, 16) / 255];
  }
  throw new Error(`parseColor: can't read "${colorText}" — convert it with getRgbaColors() first`);
}

function getColor(color) {
  return typeof color === 'string' ? parseColor(color) : color;
}

/** `foreground` painted over `background` (source-over alpha blending). */
export function getCompositeColor(foreground, background) {
  const [foregroundRed, foregroundGreen, foregroundBlue, foregroundAlpha = 1] = getColor(foreground);
  const [backgroundRed, backgroundGreen, backgroundBlue, backgroundAlpha = 1] = getColor(background);
  const alpha = foregroundAlpha + backgroundAlpha * (1 - foregroundAlpha);
  if (alpha === 0) return [0, 0, 0, 0];
  const blend = (foregroundChannel, backgroundChannel) =>
    (foregroundChannel * foregroundAlpha + backgroundChannel * backgroundAlpha * (1 - foregroundAlpha)) / alpha;
  return [blend(foregroundRed, backgroundRed), blend(foregroundGreen, backgroundGreen), blend(foregroundBlue, backgroundBlue), alpha];
}

/** WCAG 2.x relative luminance of an sRGB colour (alpha ignored). */
export function getRelativeLuminance(color) {
  const [red, green, blue] = getColor(color).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/**
 * The WCAG contrast ratio (1–21) of `foreground` on `background`. A translucent foreground is
 * painted over the background first; a translucent background over white.
 */
export function getContrastRatio(foreground, background) {
  const opaqueBackground = getCompositeColor(background, WHITE);
  const opaqueForeground = getCompositeColor(foreground, opaqueBackground);
  const [lighter, darker] = [getRelativeLuminance(opaqueForeground), getRelativeLuminance(opaqueBackground)].sort((first, second) => second - first);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Any CSS colours (`oklch()`, `color-mix()`, named, `var(--x)`, `light-dark(…)`) → `rgba(r, g, b, a)`
 * strings, resolved in the page on a probe — inside the locator's element, so its custom properties
 * and color-scheme apply (the document root for a Page).
 *
 * @param {import('@playwright/test').Page | import('@playwright/test').Locator} pageOrLocator
 * @param {string[]} colors
 */
export async function getRgbaColors(pageOrLocator, colors) {
  const toByte = (channel) => Math.round(channel);
  return (await getProbedColors(pageOrLocator, colors)).map(([red, green, blue, alpha]) => `rgba(${toByte(red)}, ${toByte(green)}, ${toByte(blue)}, ${alpha})`);
}

/**
 * The one in-page conversion: CSS colours → `[r, g, b, a]` at full precision (channels clamped to
 * 0–255), each read from a probe inside the locator's element (the document root for a Page).
 */
function getProbedColors(pageOrLocator, colors) {
  return pageOrLocator.evaluate((...evaluateArgs) => {
    // page.evaluate passes (arg), locator.evaluate passes (element, arg).
    const [contextElement, colorList] = evaluateArgs.length > 1 ? evaluateArgs : [document.documentElement, evaluateArgs[0]];
    // The probe sits inside the element (next to it for one that can't hold children), so var() and
    // light-dark() resolve where the element would use them.
    const canHoldChildren = !/^(input|img|br|hr|area|base|col|embed|link|meta|source|track|wbr|textarea|select)$/.test(contextElement.localName);
    const probeParent = canHoldChildren ? contextElement : contextElement.parentNode;
    return colorList.map((color) => {
      const probe = document.createElement('i');
      probe.style.color = `color(from ${color} srgb r g b / alpha)`;
      if (!probe.style.color) probe.style.color = color;
      probeParent.append(probe);
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      const numbers = (resolved.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
      const [red, green, blue] = resolved.startsWith('color(') ? numbers.slice(0, 3).map((channel) => channel * 255) : numbers.slice(0, 3);
      const clamp = (channel) => Math.min(255, Math.max(0, channel));
      return [clamp(red), clamp(green), clamp(blue), numbers.length > 3 ? numbers[3] : 1];
    });
  }, colors);
}

/**
 * The colours an element's text is painted with and painted on: `foreground` is its text colour,
 * `background` its own background and those of its ancestors in the flat tree (slots and shadow
 * hosts included) stacked until an opaque one, over the page's canvas — both opaque-composited
 * `[r, g, b, a]`. The canvas is what the browser paints behind a transparent page: its `Canvas`
 * system colour for the root's color-scheme (white in light mode, near-black in dark); pass
 * `canvasColor` to choose. `foregroundProperty` measures another colour of the element than its
 * text — `'outline-color'` for a focus ring, `'border-top-color'` for a border — against the same
 * background. Background images, opacity and filters are not taken into account.
 *
 * @param {import('@playwright/test').Locator} locator
 * @param {{ canvasColor?: string, foregroundProperty?: string }} [config]
 */
export async function getRenderedColors(locator, { canvasColor, foregroundProperty = 'color' } = {}) {
  // The computed colours, in the page: the element's, its flat-tree ancestors' backgrounds (slots and
  // shadow hosts included) and the canvas — the `Canvas` system colour (or `canvasColor`), resolved
  // against the root's color-scheme on a probe there.
  const { colorText, backgroundTexts, canvasText } = await locator.evaluate((element, [requestedCanvasColor, colorProperty]) => {
    const getParent = (node) => node.assignedSlot ?? node.parentElement ?? (node.parentNode instanceof ShadowRoot ? node.parentNode.host : null);
    const probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;width:0;height:0';
    probe.style.backgroundColor = requestedCanvasColor ?? 'Canvas';
    document.documentElement.append(probe);
    const resolvedCanvasText = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const ancestorBackgroundTexts = [];
    for (let node = element; node; node = getParent(node)) ancestorBackgroundTexts.push(getComputedStyle(node).backgroundColor);
    return { colorText: getComputedStyle(element).getPropertyValue(colorProperty), backgroundTexts: ancestorBackgroundTexts, canvasText: resolvedCanvasText };
  }, [canvasColor, foregroundProperty]);
  // Computed colours are absolute (no var(), no light-dark()), so the probe's place doesn't matter.
  const [color, canvas, ...ancestorBackgrounds] = await getProbedColors(locator, [colorText, canvasText, ...backgroundTexts]);
  // Stacked from the element out, until the first opaque one; fully transparent ones paint nothing.
  const opaqueIndex = ancestorBackgrounds.findIndex((layer) => layer[3] === 1);
  const backgrounds = ancestorBackgrounds.slice(0, opaqueIndex === -1 ? undefined : opaqueIndex + 1).filter((layer) => layer[3] > 0);
  const background = backgrounds.reduceRight((painted, layer) => getCompositeColor(layer, painted), getCompositeColor(canvas, WHITE));
  return { foreground: getCompositeColor(color, background), background };
}

/**
 * The WCAG contrast of an element's text (or `foregroundProperty`) against what is painted behind
 * it (getRenderedColors).
 *
 * @param {import('@playwright/test').Locator} locator
 * @param {{ canvasColor?: string, foregroundProperty?: string }} [config]
 */
export async function getRenderedContrast(locator, config) {
  const { foreground, background } = await getRenderedColors(locator, config);
  return getContrastRatio(foreground, background);
}
