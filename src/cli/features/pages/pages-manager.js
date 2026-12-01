/**
 * Manager: check every example page — start the dev server (unless a URL is given), load each
 * page at each width in one Chromium, and hand each page's report to `onPageChecked` as it lands.
 */
import { basename, dirname } from 'node:path';
import { DEV_SERVER_HOST } from '../../../constants.js';
import { getRuleSelectors, getSelectorSubject, getStyleElements } from '../../../helpers/css.js';
import { mapToUrlWithoutTrailingSlash } from '../../../helpers/url.js';
import { withChromium } from '../../../providers/browser-provider.js';
import { startDevServer } from '../../../providers/dev-server-provider.js';
import { getPlaywright, loadPeerModule } from '../../../providers/peer-modules-provider.js';
import { getExamplePages } from '../../../vite/index.js';
import { getPageStylesheets } from '../doctor/checks/page-css.js';
import { loadPageReport } from './page-reports-provider.js';
import { getComponentFileText } from '../../../providers/component-files-provider.js';

/** A page's own CSS rules (its `<style>` blocks, examples-local.css and the stylesheets it links) → [{ selector, subject }]. */
export function getPageRules(root, pagePath) {
  const pageText = getComponentFileText(dirname(pagePath), basename(pagePath));
  const styleText = [
    ...getStyleElements(pageText).map(({ cssText }) => cssText),
    ...getPageStylesheets(root, [{ file: basename(pagePath), text: pageText }]).map(({ text }) => text),
  ].join('\n');
  const selectors = [...new Set(getRuleSelectors(styleText))];
  return selectors.map((selector) => ({ selector, subject: getSelectorSubject(selector) })).filter((rule) => rule.subject);
}

/**
 * Load every example page at every width → [{ pageFile, reports: [{ width, … }] }]; `onPageChecked`
 * gets each page's entry as it is done, `onStart` the base URL once the server is up.
 */
export async function checkPages(config, { widths, url, onStart = () => {}, onPageChecked = () => {} }) {
  const pagePaths = Object.values(getExamplePages(config));
  if (!pagePaths.length) return [];
  const { chromium } = getPlaywright(config.root);
  const server = url ? null : await startDevServer(await loadPeerModule(config.root, 'vite'), config);
  const baseUrl = mapToUrlWithoutTrailingSlash(url || `http://${DEV_SERVER_HOST}:${config.ports.dev}`);
  const pageResults = [];
  try {
    await withChromium(chromium, async (browser) => {
      onStart(baseUrl);
      for (const pagePath of pagePaths) {
        const pageFile = basename(pagePath);
        const pageRules = getPageRules(config.root, pagePath);
        const reports = [];
        for (const [widthIndex, width] of widths.entries()) {
          // Shadow-only rules don't depend on the width: check them on the first load only.
          reports.push(await loadPageReport(browser, `${baseUrl}/${pageFile}`, width, widthIndex === 0 ? pageRules : []));
        }
        const pageResult = { pageFile, reports };
        pageResults.push(pageResult);
        onPageChecked(pageResult);
      }
    });
  } finally {
    if (server) await server.close();
  }
  return pageResults;
}
