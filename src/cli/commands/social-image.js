/**
 * kmwc social-image — draw the example site's link-preview card (1200×630) and
 * write it to the repo root as social.png. The config then uses it as
 * examples.socialImage (og:image / twitter:image) and the examples build copies
 * it next to the pages — commit the file.
 *
 * The card: the component's title, tag (a library: its package name) and tagline (three lines at most) on its
 * registry colours (components.json `accent`, or kmwc.theme), the site address
 * and the official Keenmate logo for dark backgrounds on a translucent dark
 * plate. Run it again after the title, tagline or colours change. Uses the
 * component's own @playwright/test (see getPeerModule) — `npx playwright
 * install chromium` once.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEVKIT_ROOT, SOCIAL_IMAGE_FILE, getKmwcConfig, getPeerModule } from '../../config.js';
import { renderTemplate } from '../../template.js';

const CARD_TEMPLATE_PATH = join(DEVKIT_ROOT, 'templates', 'social', 'card.html');
const LOGO_PATH = join(DEVKIT_ROOT, 'templates', 'social', 'keenmate-for-black.svg');
const CARD_SIZE = { width: 1200, height: 630 };
// Used when neither the registry nor kmwc.theme gives the repo colours: Keenmate navy.
const FALLBACK_ACCENT = ['#041e42', '#0b3a7a'];
const XML_PROLOG_PATTERN = /<\?xml[^>]*\?>|<!DOCTYPE[^>]*>/g;
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

const mapToEscapedHtml = (text) => String(text).replace(/[&<>"]/g, (character) => HTML_ESCAPES[character]);

/** The card's HTML for a resolved config. Pure — exported for tests. */
export function renderSocialCardHtml(config, { logoSvg = readFileSync(LOGO_PATH, 'utf8') } = {}) {
  return renderTemplate(readFileSync(CARD_TEMPLATE_PATH, 'utf8'), {
    ACCENT_COLOR: config.theme.accentColor || FALLBACK_ACCENT[0],
    ACCENT_END_COLOR: config.theme.accentEndColor || config.theme.accentColor || FALLBACK_ACCENT[1],
    // An element's tag; a library / showcase has none, so it names its npm package.
    TAG: mapToEscapedHtml(config.kind === 'component' ? `<${config.tag}>` : config.packageName),
    TITLE: mapToEscapedHtml(config.title),
    TAGLINE: mapToEscapedHtml(config.tagline),
    HOST: mapToEscapedHtml(config.examples.canonicalOrigin.replace(/^https?:\/\//, '').replace(/\/$/, '')),
    LOGO_SVG: logoSvg.replace(XML_PROLOG_PATTERN, '').trim(),
  });
}

export async function run(args) {
  const config = getKmwcConfig(args.root);
  let chromium;
  try {
    ({ chromium } = getPeerModule(config.root, '@playwright/test'));
  } catch {
    throw new Error('@playwright/test is not installed in this repo — npm i -D @playwright/test && npx playwright install chromium');
  }
  const outputPath = join(config.root, SOCIAL_IMAGE_FILE);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: CARD_SIZE });
    await page.setContent(renderSocialCardHtml(config));
    await page.screenshot({ path: outputPath });
  } finally {
    await browser.close();
  }
  console.log(`kmwc social-image: wrote ${SOCIAL_IMAGE_FILE} (${CARD_SIZE.width}×${CARD_SIZE.height}) — commit it; pages use it as og:image.`);
  if (!config.examples.canonicalOrigin) console.log('  kmwc.examples.canonicalOrigin is not set: previews need it to turn the image into an absolute URL.');
  return 0;
}
