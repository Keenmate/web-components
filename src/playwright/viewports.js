/**
 * Shared viewport presets (rulebook testing.md → "Writing specs"). A spec that tests a size
 * itself (a breakpoint edge) uses a literal, with a comment.
 */
export const VIEWPORTS = Object.freeze({
  phonePortrait: Object.freeze({ width: 390, height: 844 }),
  phoneLandscape: Object.freeze({ width: 844, height: 390 }),
  tabletPortrait: Object.freeze({ width: 768, height: 1024 }),
  desktop: Object.freeze({ width: 1440, height: 1024 }),
});
