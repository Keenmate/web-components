/**
 * The examples landing page, rendered from a page registry. A component's
 * index.html shrinks to:
 *
 *     <body>
 *       <script type="module">
 *         import { renderExamplesIndex } from '@keenmate/web-components-devkit/examples';
 *         renderExamplesIndex({
 *           pages: [
 *             { href: 'examples-basic.html', icon: '🧩', title: 'Basic Usage', description: '…' },
 *           ],
 *         });
 *       </script>
 *     </body>
 *
 * Title, tagline, version and the GitHub link come from package.json#kmwc via
 * the injected page config. The registry also feeds the cross-page chapter nav.
 */
import { getPageConfig } from './page-config.js';
import { getVersionLabel } from './version-badge.js';
import { CHAPTER_NAV_ITEMS_GLOBAL, INDEX_PAGE_CLASSES, VERSION_BADGE_ATTRIBUTE } from './constants.js';
import { renderFooterLineHtml } from './page-footer.js';
import { mapToEscapedHtml } from '../helpers/html.js';

/**
 * @param {import('./index.js').ExamplesIndexConfig} indexConfig
 * @returns {HTMLElement} the rendered page wrapper
 */
export function renderExamplesIndex(indexConfig) {
  const pageConfig = getPageConfig();
  const pages = indexConfig.pages || [];
  const title = indexConfig.title ?? pageConfig.title;
  const tagline = indexConfig.tagline ?? pageConfig.tagline;
  const classes = INDEX_PAGE_CLASSES;

  document.body.classList.add(classes.body);
  if (!document.title) document.title = `${title} — Examples`;

  // `containerEl`: the name before rc16, still read.
  const containerElement = indexConfig.containerElement || indexConfig.containerEl || document.body;
  const pageElement = document.createElement('div');
  pageElement.className = classes.page;
  pageElement.innerHTML = `
    <header class="${classes.header}">
      <h1>${mapToEscapedHtml(title)}</h1>
      ${tagline ? `<p class="${classes.tagline}">${mapToEscapedHtml(tagline)}</p>` : ''}
      <span class="${classes.version}" ${VERSION_BADGE_ATTRIBUTE}>${mapToEscapedHtml(getVersionLabel(pageConfig))}</span>
    </header>
    <div class="${classes.cards}">
      ${pages
        .map(
          (page) => `
        <a href="${mapToEscapedHtml(page.href)}" class="${classes.card}">
          ${page.icon ? `<div class="${classes.icon}">${mapToEscapedHtml(page.icon)}</div>` : ''}
          <h2 class="${classes.cardTitle}">${mapToEscapedHtml(page.title)}${page.badge ? ` <span class="${classes.badge}">${mapToEscapedHtml(page.badge)}</span>` : ''}</h2>
          ${page.description ? `<p class="${classes.cardDescription}">${mapToEscapedHtml(page.description)}</p>` : ''}
        </a>`
        )
        .join('')}
    </div>
    <footer class="${classes.footer}">
      ${renderFooterLineHtml(pageConfig, { links: indexConfig.links, devkitClass: classes.devkit })}
    </footer>`;
  containerElement.prepend(pageElement);

  window[CHAPTER_NAV_ITEMS_GLOBAL] = pages.map((page) => ({ label: page.title, href: page.href }));
  return pageElement;
}
