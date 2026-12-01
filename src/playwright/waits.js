/**
 * Waits that replace fixed sleeps (rulebook testing.md → "Waiting"): a spec waits for a state
 * (`expect(…)`, `expect.poll`), for the element's animations (waitForAnimations), or proves that
 * nothing changes for a while (expectUnchanged). `page.waitForTimeout` is never the answer.
 */
import { expect } from './base-test.js';

/** How long "nothing happens" is watched: past a frame, a microtask chain and a short timer. */
export const UNCHANGED_DURATION = 300;
const UNCHANGED_INTERVAL = 25;
/** waitForFrames' default: two frames — the one that schedules the work and the one that runs it. */
const DEFAULT_FRAME_COUNT = 2;

/**
 * Read a value now, keep reading it for `duration` ms, and fail as soon as it differs (deep
 * equality, with expect's diff) — for "the dropdown stays open", "no second event". Returns the
 * value, so `expect(await expectUnchanged(() => isOpen(picker))).toBe(true)` states both.
 *
 * @template TValue
 * @param {() => TValue | Promise<TValue>} read
 * @param {{ duration?: number, message?: string }} [config]
 * @returns {Promise<TValue>}
 */
export async function expectUnchanged(read, { duration = UNCHANGED_DURATION, message } = {}) {
  const initialValue = await read();
  const deadline = Date.now() + duration;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, Math.min(UNCHANGED_INTERVAL, Math.max(0, deadline - Date.now()))));
    const currentValue = await read();
    expect(currentValue, message ?? `value changed within ${duration} ms`).toEqual(initialValue);
  }
  return initialValue;
}

/**
 * `read()` reaches `expected` (polled, like `expect.poll`), then holds it for expectUnchanged's
 * window — "the editor closes and stays closed", "the value commits and no late event reverts it".
 *
 * @template TValue
 * @param {() => TValue | Promise<TValue>} read
 * @param {TValue} expected
 * @param {{ duration?: number, message?: string }} [config]
 */
export async function expectSettled(read, expected, { duration = UNCHANGED_DURATION, message } = {}) {
  await expect.poll(read, { message }).toEqual(expected);
  expect(await expectUnchanged(read, { duration, message }), message).toEqual(expected);
}

/**
 * Wait for `count` animation frames in the page (default 2: the frame a render was scheduled for,
 * and the one after it painted) — for work a component defers to `requestAnimationFrame`
 * (a position, a measured size) that leaves no state to wait for. Wait for the state when there
 * is one; this replaces the double-rAF promise suites wrote inside `page.evaluate`.
 *
 * @param {import('@playwright/test').Page} page
 * @param {number} [count]
 */
export async function waitForFrames(page, count = DEFAULT_FRAME_COUNT) {
  await page.evaluate(
    (frameCount) =>
      new Promise((resolve) => {
        let remainingFrames = frameCount;
        const handleFrame = () => (--remainingFrames <= 0 ? resolve() : requestAnimationFrame(handleFrame));
        requestAnimationFrame(handleFrame);
      }),
    count
  );
}

/**
 * Wait until every CSS transition / animation on the locator's element and inside it — its
 * light-DOM subtree and its shadow trees — has finished (or was cancelled). Call it after the
 * change that starts them; reading them flushes styles, so a transition the change caused is
 * already running.
 *
 * @param {import('@playwright/test').Locator} locator
 */
export async function waitForAnimations(locator) {
  await locator.evaluate(async (element) => {
    const isInside = (node) => {
      for (let current = node; current; current = current.parentNode ?? current.host) {
        if (current === element) return true;
      }
      return false;
    };
    // getAnimations() on a document or shadow root leaves out the shadow trees below it: ask the
    // element's own root and every shadow root inside the element (open ones — closed ones can't
    // be reached).
    const roots = [element.getRootNode()];
    const addShadowRoots = (node) => {
      if (node.shadowRoot) {
        roots.push(node.shadowRoot);
        for (const child of node.shadowRoot.querySelectorAll('*')) addShadowRoots(child);
      }
    };
    addShadowRoots(element);
    for (const descendant of element.querySelectorAll('*')) addShadowRoots(descendant);
    const animations = roots.flatMap((root) => root.getAnimations()).filter((animation) => {
      const target = animation.effect?.target;
      return target && isInside(target) && animation.effect.getComputedTiming().iterations !== Infinity;
    });
    await Promise.all(animations.map((animation) => animation.finished.catch(() => undefined)));
  });
}
