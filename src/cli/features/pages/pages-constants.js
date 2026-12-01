/** check-pages' settings, shared by its command, manager and page-reports provider. */
export const CHECK_PAGES_SETTINGS = {
  DEFAULT_WIDTHS: [1440, 390, 320],
  VIEWPORT_HEIGHT: 900,
  // After networkidle, time for a component's own async first render (a deferred task, a fetch of its
  // data); a page doesn't signal it — fixture pages do (markFixtureReady), example pages don't.
  PAGE_SETTLE_DURATION_MS: 600,
  MAX_OFFENDERS: 3,
  // An element a demo leaves undefined on purpose (registered on a button press) opts out.
  UNDEFINED_ON_PURPOSE_ATTRIBUTE: 'data-kmwc-undefined',
  // Requests a page doesn't control (favicon probes, analytics in a built site).
  IGNORED_REQUEST_PATTERN: /favicon\.ico|stats\.keenmate\.services|plausible/,
};
