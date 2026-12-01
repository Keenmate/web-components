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
 * component's own @playwright/test (see providers/peer-modules-provider.js) — `npx playwright
 * install chromium` once.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getKmwcConfig } from '../../managers/config-manager.js';
import { DEVKIT_ROOT } from '../../devkit-root.js';
import { REGISTRY_KINDS, SOCIAL_IMAGE_FILE } from '../../constants.js';
import { renderTemplate } from '../../helpers/template.js';
import { mapToEscapedHtml } from '../../helpers/html.js';
import { getPlaywright } from '../../providers/peer-modules-provider.js';
import { withChromium } from '../../providers/browser-provider.js';
import { mapToHostText } from '../../helpers/url.js';

const CARD_TEMPLATE_PATH = join(DEVKIT_ROOT, 'templates', 'social', 'card.html');
const LOGO_PATH = join(DEVKIT_ROOT, 'templates', 'social', 'keenmate-for-black.svg');
const CARD_SIZE = { width: 1200, height: 630 };
// Used when neither the registry nor kmwc.theme gives the repo colours: Keenmate navy.
const FALLBACK_ACCENT = ['#041e42', '#0b3a7a'];
const XML_PROLOG_PATTERN = /<\?xml[^>]*\?>|<!DOCTYPE[^>]*>/g;

/** The card's HTML for a resolved config. Pure — exported for tests. */
export function renderSocialCardHtml(config, { logoSvg = readFileSync(LOGO_PATH, 'utf8') } = {}) {
  return renderTemplate(readFileSync(CARD_TEMPLATE_PATH, 'utf8'), {
    ACCENT_COLOR: config.theme.accentColor || FALLBACK_ACCENT[0],
    ACCENT_END_COLOR: config.theme.accentEndColor || config.theme.accentColor || FALLBACK_ACCENT[1],
    // An element's tag; a library / showcase has none, so it names its npm package.
    TAG: mapToEscapedHtml(config.kind === REGISTRY_KINDS.component ? `<${config.tag}>` : config.packageName),
    TITLE: mapToEscapedHtml(config.title),
    TAGLINE: mapToEscapedHtml(config.tagline),
    HOST: mapToEscapedHtml(mapToHostText(config.examples.canonicalOrigin)),
    LOGO_SVG: logoSvg.replace(XML_PROLOG_PATTERN, '').trim(),
  });
}

export async function run(args) {
  const config = getKmwcConfig(args.root);
  const { chromium } = getPlaywright(config.root);
  const outputPath = join(config.root, SOCIAL_IMAGE_FILE);
  await withChromium(chromium, async (browser) => {
    const page = await browser.newPage({ viewport: CARD_SIZE });
    await page.setContent(renderSocialCardHtml(config));
    await page.screenshot({ path: outputPath });
  });
  console.log(`kmwc social-image: wrote ${SOCIAL_IMAGE_FILE} (${CARD_SIZE.width}×${CARD_SIZE.height}) — commit it; pages use it as og:image.`);
  if (!config.examples.canonicalOrigin) console.log('  kmwc.examples.canonicalOrigin is not set: previews need it to turn the image into an absolute URL.');
  return 0;
}
