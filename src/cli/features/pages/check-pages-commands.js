/**
 * kmwc check-pages — load every example page in a real browser and report what
 * a reader would hit: page errors, console errors, failed requests, custom
 * elements that never get defined, a page wider than the viewport (a fixed
 * width or a long word that pushes a phone sideways), and page CSS that can
 * never apply because what it targets lives only inside a shadow root (classes
 * a render callback puts into the component).
 *
 * Runs against the repo's own dev server (started here on kmwc.ports.dev), or a
 * server you already have (--url, e.g. the built site on the preview port).
 * Widths default to desktop + two phones. Uses the component's own
 * @playwright/test (see providers/peer-modules-provider.js) — `npx playwright install chromium` once.
 */
import { getKmwcConfig } from '../../../managers/config-manager.js';
import { getExamplePages } from '../../../vite/index.js';
import { CHECK_PAGES_SETTINGS } from './pages-constants.js';
import { checkPages } from './pages-manager.js';

const { DEFAULT_WIDTHS, UNDEFINED_ON_PURPOSE_ATTRIBUTE } = CHECK_PAGES_SETTINGS;
export { DEFAULT_WIDTHS };

/** `--widths 1440,390` → [1440, 390]. Pure. */
export function parseWidths(widthsText) {
  if (!widthsText) return DEFAULT_WIDTHS;
  const widths = String(widthsText).split(',').map((width) => Number(width.trim()));
  if (!widths.length || widths.some((width) => !Number.isInteger(width) || width < 200)) throw new Error(`--widths: "${widthsText}" is not a list of pixel widths ≥ 200`);
  return widths;
}

/**
 * Problems in one page load's report → [string]. Pure — exported for tests.
 * @param {{ width: number, errors: string[], undefinedElements: string[], scrollWidth: number, clientWidth: number, offenders: string[], shadowOnlyRules?: { selector: string, host: string }[] }} pageReport
 */
export function getPageProblems(pageReport) {
  const problems = [...pageReport.errors];
  for (const { selector, host } of pageReport.shadowOnlyRules || []) {
    problems.push(`page CSS "${selector}" only matches inside <${host}>'s shadow root — page styles can't reach it (use a CSS variable, ::part or the component's styles hook)`);
  }
  if (pageReport.undefinedElements.length) problems.push(`never defined: <${pageReport.undefinedElements.join('>, <')}> (left undefined on purpose? add ${UNDEFINED_ON_PURPOSE_ATTRIBUTE})`);
  if (pageReport.scrollWidth > pageReport.clientWidth) {
    const offenderText = pageReport.offenders.length ? ` — widest: ${pageReport.offenders.join(', ')}` : '';
    problems.push(`page is ${pageReport.scrollWidth}px wide in a ${pageReport.clientWidth}px viewport${offenderText}`);
  }
  return problems;
}

export async function run(args) {
  const config = getKmwcConfig(args.root);
  const widths = parseWidths(args.widths);
  const pageCount = Object.keys(getExamplePages(config)).length;
  if (!pageCount) {
    console.log('kmwc check-pages: no example pages — nothing to check.');
    return 0;
  }
  let problemCount = 0;
  await checkPages(config, {
    widths,
    url: args.url,
    onStart: (baseUrl) => console.log(`kmwc check-pages — ${pageCount} page(s) × ${widths.join(' / ')}px on ${baseUrl}\n`),
    onPageChecked: ({ pageFile, reports }) => {
      const pageProblems = reports.flatMap((report) => getPageProblems(report).map((problem) => `@${report.width}px ${problem}`));
      problemCount += pageProblems.length;
      console.log(`${pageProblems.length ? '✗' : '✓'} ${pageFile}${pageProblems.map((problem) => `\n    ${problem}`).join('')}`);
    },
  });
  console.log(`\n${problemCount ? '✗' : '✓'} ${problemCount} problem(s)`);
  return problemCount ? 1 : 0;
}
