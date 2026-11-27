/**
 * Width readouts for container-responsive demos: a `.width-readout` carrying
 * `data-kmwc-width-readout` shows the live border-box width of the element it
 * names (or of the `.resize-frame` it sits in) in its `<strong>`, and turns
 * `width-readout--narrow` below `data-kmwc-narrow-below`. Display only — the
 * component does its own observing; the readout makes the cause (the box
 * narrowing) visible next to the effect. Styles: css/resize-frame.css.
 */
import { NARROW_BELOW_ATTRIBUTE, RESIZE_FRAME_CLASSES, WIDTH_READOUT_ATTRIBUTE } from './constants.js';

const observedReadouts = new WeakSet();

/** The element a readout measures: the id it names, else its `.resize-frame`; null when neither exists. */
function getMeasuredElement(readout) {
  const elementId = readout.getAttribute(WIDTH_READOUT_ATTRIBUTE);
  return elementId ? document.getElementById(elementId) : readout.closest(`.${RESIZE_FRAME_CLASSES.frame}`);
}

/** The readout's value element — its `<strong>`, added when the page wrote none. */
function getValueElement(readout) {
  return readout.querySelector('strong') ?? readout.appendChild(document.createElement('strong'));
}

function renderWidth(readout, width) {
  getValueElement(readout).textContent = `${width}px`;
  const narrowBelow = Number(readout.getAttribute(NARROW_BELOW_ATTRIBUTE));
  readout.classList.toggle(RESIZE_FRAME_CLASSES.readoutNarrow, narrowBelow > 0 && width < narrowBelow);
}

/** Keep every width readout under `root` current. Idempotent: a readout already watched is skipped. */
export function attachWidthReadouts(root = document) {
  for (const readout of root.querySelectorAll(`[${WIDTH_READOUT_ATTRIBUTE}]`)) {
    if (observedReadouts.has(readout)) continue;
    const measuredElement = getMeasuredElement(readout);
    if (!measuredElement) continue;
    observedReadouts.add(readout);
    new ResizeObserver(([entry]) => {
      const width = Math.round(entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width);
      renderWidth(readout, width);
    }).observe(measuredElement);
  }
}
