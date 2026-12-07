/**
 * The builder — one page where the reader sets every attribute of the component, pastes their
 * own data, keeps what they built as a preset, and copies the markup (docs/blocks.md → 8):
 *
 *     <div id="builder">
 *         <web-multiselect id="demo" value-member="value" display-value-member="label"></web-multiselect>
 *     </div>
 *     <script type="module">
 *         import { attachBuilder } from '@keenmate/web-components-devkit/examples';
 *         attachBuilder(document.getElementById('builder'), {
 *             groups: [{ title: 'Behaviour', attributes: ['multiple', 'enable-search'], isOpen: true }],
 *             data: [{ property: 'options', value: DEMO_OPTIONS }],
 *         });
 *     </script>
 *
 * The grid comes from the repo's Custom Elements Manifest (`virtual:kmwc-manifest`): every
 * attribute with its type, default and description (builder-model.js). The page says only what a
 * manifest can't — how to group the attributes, which to leave out, which CSS variables to offer,
 * the demo data, notes for the markup. The container's children (the component, a read-out, a
 * log) become the preview; the kit adds the toolbar, the data boxes, the markup and the grid.
 *
 * - **Data**: a JSON box per data property — type, paste, drop a `.json` file or Load file; it's
 *   applied as the reader types, a mistake is shown and the last good data stays.
 * - **Presets**: kept in localStorage per component tag (`<storagePrefix>:examples:builder:<tag>`);
 *   Save / Delete by name, Export / Import as a JSON file, "with data" decides whether the data
 *   goes along. What the reader is building is saved as they go, so a reload keeps it.
 * - **Reset** puts the component back to the page's markup and data.
 */
import { BUILDER_CLASSES, BUILDER_CONTROL_KINDS, BUILDER_LABELS, BUILDER_STORAGE_KEY_PART, BUILDER_TYPING_DELAY_MS } from './constants.js';
import { createPreset, getAttributeText, getBuilderGroups, getControlValue, parsePresetText, renderBuilderMarkup } from './builder-model.js';
import { attachCopyAction } from './clipboard.js';
import { createButton } from './dom.js';
import { getPageConfig } from './page-config.js';
import { getStoredJson, setStoredItem } from './storage.js';

const BUTTON_CLASS = 'btn-secondary btn-sm';
const TRISTATE_OPTIONS = ['', 'true', 'false'];
const JSON_FILE_ACCEPT = '.json,application/json';
const CODE_SPAN_PATTERN = /`([^`]+)`/;

function createElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** A manifest description as text with its `code spans` — built as nodes, never as HTML. */
function renderDescription(element, text) {
  text.split(CODE_SPAN_PATTERN).forEach((part, index) => element.append(index % 2 ? createElement('code', '', part) : part));
}

/** The control for one spec: a checkbox, a select, a number / text field or a JSON area. */
function createControl(spec, id) {
  let control;
  if (spec.kind === BUILDER_CONTROL_KINDS.boolean) {
    control = createElement('input');
    control.type = 'checkbox';
  } else if (spec.kind === BUILDER_CONTROL_KINDS.enum || spec.kind === BUILDER_CONTROL_KINDS.tristate) {
    control = createElement('select');
    for (const optionValue of spec.kind === BUILDER_CONTROL_KINDS.tristate ? TRISTATE_OPTIONS : spec.options) {
      control.append(new Option(optionValue === '' ? BUILDER_LABELS.unset : optionValue, optionValue));
    }
  } else if (spec.kind === BUILDER_CONTROL_KINDS.json) {
    control = createElement('textarea');
    control.rows = 2;
    control.spellcheck = false;
  } else {
    control = createElement('input');
    control.type = spec.kind === BUILDER_CONTROL_KINDS.number ? 'number' : 'text';
    control.placeholder = spec.defaultHint ?? spec.defaultValue;
  }
  control.id = id;
  return control;
}

const readControl = (spec, control) => (spec.kind === BUILDER_CONTROL_KINDS.boolean ? control.checked : control.value);

function writeControl(spec, control, value) {
  if (spec.kind === BUILDER_CONTROL_KINDS.boolean) control.checked = Boolean(value);
  else control.value = value;
}

/** Download `text` as a file (an exported preset). */
function downloadText(fileName, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

const mapToFileNamePart = (text) => text.trim().toLowerCase().replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'preset';

/** A text status line (role="status") — `isError` colours it. */
function setStatus(element, text, isError = false) {
  element.textContent = text;
  element.classList.toggle(BUILDER_CLASSES.statusError, isError);
}

/** Run `callback` once the reader has stopped typing for BUILDER_TYPING_DELAY_MS. */
function createDebouncedCallback(callback) {
  let timer = null;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(callback, BUILDER_TYPING_DELAY_MS);
  };
}

/**
 * Turn `container` into a builder for the custom element in it (or `builderConfig.target`).
 * Rejects when the element isn't in the manifest or the config names an attribute / CSS variable
 * it doesn't have. Resolves to `{ getMarkup(), reset() }`.
 * @param {HTMLElement} container
 * @param {import('./index.js').BuilderConfig} [builderConfig]
 */
export async function attachBuilder(container, builderConfig = {}) {
  const target = builderConfig.target ?? [...container.children].find((child) => child.localName.includes('-'));
  if (!target) throw new Error('kmwc: attachBuilder — no custom element in the container; pass config.target');
  const tagName = target.localName;
  // A literal id: Vite resolves it to the plugin's virtual module (vite/index.js) — loaded on use, like the spotlight's index.
  const manifestElements = builderConfig.manifestElements ?? (await import('virtual:kmwc-manifest')).default;
  const manifestElement = manifestElements.find((element) => element.tagName === tagName);
  if (!manifestElement) throw new Error(`kmwc: attachBuilder — <${tagName}> is not in the Custom Elements Manifest (package.json#customElements; run the analyzer)`);
  const { groups, cssVariableSpecs } = getBuilderGroups(manifestElement, builderConfig, { other: BUILDER_LABELS.otherGroup, all: BUILDER_LABELS.otherGroup });
  const idPrefix = `${container.id || tagName}-builder`;
  const storageKey = `${getPageConfig().storagePrefix}:${BUILDER_STORAGE_KEY_PART}:${tagName}`;

  /** @type {Array<{ spec, control: HTMLElement, row: HTMLElement, startValue: unknown, isCssVariable: boolean }>} */
  const entries = [];
  const dataEntries = [];

  // ── Layout: toolbar, then the preview (the page's children, data, markup) beside the grid ──
  container.classList.add(BUILDER_CLASSES.root);
  const stage = createElement('div', BUILDER_CLASSES.stage);
  stage.append(...container.childNodes);
  const preview = createElement('div', BUILDER_CLASSES.preview);
  const properties = createElement('div', BUILDER_CLASSES.properties);
  const body = createElement('div', BUILDER_CLASSES.body);
  preview.append(stage);
  body.append(preview, properties);
  const toolbar = createElement('div', BUILDER_CLASSES.toolbar);
  const status = createElement('p', BUILDER_CLASSES.status);
  status.setAttribute('role', 'status');
  container.append(toolbar, status, body);

  // ── Property grid ──
  const filterInput = createElement('input', BUILDER_CLASSES.filter);
  filterInput.type = 'search';
  filterInput.placeholder = BUILDER_LABELS.filter;
  filterInput.setAttribute('aria-label', BUILDER_LABELS.filter);
  properties.append(filterInput);
  const groupElements = [];

  const renderGroup = (title, specs, isOpen, isCssVariable) => {
    const details = createElement('details', BUILDER_CLASSES.group);
    details.open = isOpen;
    const summary = createElement('summary', '', title);
    summary.append(createElement('span', BUILDER_CLASSES.groupCount, String(specs.length)));
    details.append(summary);
    for (const spec of specs) {
      const controlId = `${idPrefix}-${spec.name.replace(/^-+/, '')}`;
      const row = createElement('div', BUILDER_CLASSES.row);
      const label = createElement('label', BUILDER_CLASSES.name);
      label.htmlFor = controlId;
      label.append(createElement('code', '', spec.name));
      const defaultHint = spec.defaultHint ?? (spec.kind === BUILDER_CONTROL_KINDS.boolean ? '' : spec.defaultValue);
      if (defaultHint) label.append(createElement('span', BUILDER_CLASSES.defaultHint, `${BUILDER_LABELS.defaultPrefix} ${defaultHint}`));
      if (spec.isDeprecated) label.append(createElement('span', BUILDER_CLASSES.deprecated, BUILDER_LABELS.deprecated));
      const control = createControl(spec, controlId);
      row.append(label, control);
      if (spec.description) {
        const description = createElement('p', BUILDER_CLASSES.description);
        description.id = `${controlId}-description`;
        description.hidden = true;
        renderDescription(description, spec.description);
        const infoButton = createButton(BUILDER_CLASSES.info);
        infoButton.textContent = 'i';
        infoButton.setAttribute('aria-label', `${BUILDER_LABELS.aboutPrefix} ${spec.name}`);
        infoButton.setAttribute('aria-expanded', 'false');
        infoButton.setAttribute('aria-controls', description.id);
        infoButton.addEventListener('click', () => {
          description.hidden = !description.hidden;
          infoButton.setAttribute('aria-expanded', String(!description.hidden));
        });
        row.append(infoButton, description);
      }
      details.append(row);
      const startValue = isCssVariable ? target.style.getPropertyValue(spec.name).trim() : getControlValue(spec, target.getAttribute(spec.name));
      writeControl(spec, control, startValue);
      const entry = { spec, control, row, startValue, isCssVariable };
      entries.push(entry);
      const handleControlChange = () => {
        applyEntry(entry);
        scheduleSave();
      };
      control.addEventListener('input', handleControlChange);
      control.addEventListener('change', handleControlChange);
    }
    properties.append(details);
    groupElements.push({ details, isOpen });
  };
  for (const group of groups) renderGroup(group.title, group.specs, group.isOpen, false);
  if (cssVariableSpecs.length) renderGroup(BUILDER_LABELS.cssVariablesGroup, cssVariableSpecs, false, true);

  filterInput.addEventListener('input', () => {
    const query = filterInput.value.trim().toLowerCase();
    for (const { spec, row } of entries) row.hidden = Boolean(query) && !`${spec.name} ${spec.description}`.toLowerCase().includes(query);
    for (const { details, isOpen } of groupElements) {
      details.hidden = Boolean(query) && ![...details.querySelectorAll(`.${BUILDER_CLASSES.row}`)].some((row) => !row.hidden);
      details.open = query ? true : isOpen;
    }
  });

  // ── Data boxes ──
  for (const dataConfig of builderConfig.data ?? []) {
    const section = createElement('div', `${BUILDER_CLASSES.section} ${BUILDER_CLASSES.dataField}`);
    const header = createElement('div', BUILDER_CLASSES.sectionHeader);
    const textAreaId = `${idPrefix}-data-${dataConfig.property}`;
    const label = createElement('label', BUILDER_CLASSES.sectionTitle);
    label.htmlFor = textAreaId;
    label.append(`${dataConfig.label ?? BUILDER_LABELS.data} — `, createElement('code', '', dataConfig.property));
    const fileInput = createElement('input');
    fileInput.type = 'file';
    fileInput.accept = JSON_FILE_ACCEPT;
    fileInput.hidden = true;
    const loadButton = createButton(BUTTON_CLASS);
    loadButton.textContent = BUILDER_LABELS.loadFile;
    header.append(label, loadButton, fileInput);
    const textArea = createElement('textarea');
    textArea.id = textAreaId;
    textArea.spellcheck = false;
    const dataStatus = createElement('p', BUILDER_CLASSES.status);
    dataStatus.setAttribute('role', 'status');
    section.append(header, textArea, dataStatus);
    preview.append(section);
    const startText = JSON.stringify(dataConfig.value ?? [], null, 2);
    textArea.value = startText;
    const dataEntry = { property: dataConfig.property, textArea, dataStatus, startText };
    dataEntries.push(dataEntry);
    const applyTypedData = createDebouncedCallback(() => {
      applyDataEntry(dataEntry);
      scheduleSave();
    });
    textArea.addEventListener('input', applyTypedData);
    const loadFile = (file) =>
      file.text().then((text) => {
        textArea.value = text;
        applyDataEntry(dataEntry);
        scheduleSave();
      });
    loadButton.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      if (fileInput.files[0]) loadFile(fileInput.files[0]);
      fileInput.value = '';
    });
    textArea.addEventListener('dragover', (event) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
    });
    textArea.addEventListener('drop', (event) => {
      const file = event.dataTransfer?.files[0];
      if (!file) return;
      event.preventDefault();
      loadFile(file);
    });
  }

  // ── Markup ──
  const markupSection = createElement('div', `${BUILDER_CLASSES.section} ${BUILDER_CLASSES.markup}`);
  const markupHeader = createElement('div', BUILDER_CLASSES.sectionHeader);
  const copyButton = createButton(BUTTON_CLASS);
  copyButton.textContent = BUILDER_LABELS.copy;
  markupHeader.append(createElement('span', BUILDER_CLASSES.sectionTitle, BUILDER_LABELS.markup), copyButton);
  const markupOutput = createElement('pre');
  markupSection.append(markupHeader, markupOutput);
  preview.append(markupSection);
  attachCopyAction(copyButton, {
    getText: () => markupOutput.textContent,
    renderResult: (isCopied) => {
      copyButton.textContent = isCopied ? BUILDER_LABELS.copied : BUILDER_LABELS.copy;
    },
    renderIdle: () => {
      copyButton.textContent = BUILDER_LABELS.copy;
    },
  });

  // ── Applying ──
  function applyEntry(entry) {
    const value = readControl(entry.spec, entry.control);
    if (entry.isCssVariable) {
      if (String(value).trim()) target.style.setProperty(entry.spec.name, String(value).trim());
      else target.style.removeProperty(entry.spec.name);
    } else {
      const attributeText = getAttributeText(entry.spec, value);
      if (attributeText === null) target.removeAttribute(entry.spec.name);
      else target.setAttribute(entry.spec.name, attributeText);
    }
    entry.row.classList.toggle(BUILDER_CLASSES.rowChanged, value !== entry.startValue);
    renderMarkup();
  }

  function applyDataEntry(dataEntry) {
    const text = dataEntry.textArea.value.trim();
    let data;
    try {
      data = JSON.parse(text || 'null');
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      dataEntry.textArea.setAttribute('aria-invalid', 'true');
      setStatus(dataEntry.dataStatus, `✗ ${error.message} — the component keeps the last good data`, true);
      return;
    }
    dataEntry.textArea.removeAttribute('aria-invalid');
    customElements.whenDefined(tagName).then(() => {
      target[dataEntry.property] = data;
    });
    setStatus(dataEntry.dataStatus, Array.isArray(data) ? `✓ ${data.length} item(s) applied` : '✓ applied');
  }

  // The element changing an attribute itself (a click it reflects, a script): the control follows.
  new MutationObserver((mutations) => {
    for (const { attributeName } of mutations) {
      const entry = entries.find((candidate) => !candidate.isCssVariable && candidate.spec.name === attributeName);
      if (!entry) continue;
      const attributeText = target.getAttribute(attributeName);
      if (getAttributeText(entry.spec, readControl(entry.spec, entry.control)) === attributeText) continue;
      writeControl(entry.spec, entry.control, getControlValue(entry.spec, attributeText));
      entry.row.classList.toggle(BUILDER_CLASSES.rowChanged, readControl(entry.spec, entry.control) !== entry.startValue);
      renderMarkup();
    }
  }).observe(target, { attributes: true, attributeFilter: entries.filter((entry) => !entry.isCssVariable).map((entry) => entry.spec.name) });

  function renderMarkup() {
    const attributeTexts = entries
      .filter((entry) => !entry.isCssVariable)
      .map((entry) => [entry.spec.name, getAttributeText(entry.spec, readControl(entry.spec, entry.control))]);
    markupOutput.textContent = renderBuilderMarkup({
      tagName,
      attributes: attributeTexts.filter(([, text]) => text !== null),
      cssVariables: entries.filter((entry) => entry.isCssVariable && entry.control.value.trim()).map((entry) => [entry.spec.name, entry.control.value.trim()]),
      dataProperties: dataEntries.map((dataEntry) => dataEntry.property),
      notes: builderConfig.getMarkupNotes?.(Object.fromEntries(attributeTexts)) ?? [],
    });
  }

  // ── State: what the reader built, presets ──
  /** The current state; the data's text only when `isDataIncluded` (and, for the autosave, only when changed). */
  function getState(isDataIncluded, isChangedDataOnly = false) {
    const pickValues = (isCssVariable) =>
      Object.fromEntries(entries.filter((entry) => entry.isCssVariable === isCssVariable).map((entry) => [entry.spec.name, readControl(entry.spec, entry.control)]));
    const dataTexts = dataEntries
      .filter((dataEntry) => !isChangedDataOnly || dataEntry.textArea.value !== dataEntry.startText)
      .map((dataEntry) => [dataEntry.property, dataEntry.textArea.value]);
    return { attributes: pickValues(false), cssVariables: pickValues(true), data: isDataIncluded && dataTexts.length ? Object.fromEntries(dataTexts) : undefined };
  }

  /** Every control to the state's value (a missing one: the page's start); the data the state carries. */
  function applyState(state) {
    for (const entry of entries) {
      const values = entry.isCssVariable ? state.cssVariables : state.attributes;
      writeControl(entry.spec, entry.control, values?.[entry.spec.name] ?? entry.startValue);
      applyEntry(entry);
    }
    for (const dataEntry of dataEntries) {
      const text = state.data?.[dataEntry.property];
      if (text === undefined || text === dataEntry.textArea.value) continue;
      dataEntry.textArea.value = text;
      applyDataEntry(dataEntry);
    }
  }

  const getStored = () => getStoredJson(storageKey, {});
  const setStored = (stored) => setStoredItem(storageKey, JSON.stringify(stored));

  const scheduleSave = createDebouncedCallback(() => {
    const stored = getStored();
    stored.current = getState(true, true);
    if (setStored(stored)) return;
    stored.current = getState(false);
    setStored(stored);
    setStatus(status, 'The data is too large to remember across a reload — the settings are kept. Export it to keep it.', true);
  });

  // Toolbar: preset select, name, Save, Delete, with data, Export, Import … Reset.
  const presetSelect = createElement('select');
  presetSelect.id = `${idPrefix}-preset`;
  // A label beside the select, not around it: wrapped, its name would take in every option's text.
  const presetLabel = createElement('label', '', BUILDER_LABELS.presetSelect);
  presetLabel.htmlFor = presetSelect.id;
  const presetField = createElement('span', BUILDER_CLASSES.presetField);
  presetField.append(presetLabel, presetSelect);
  const nameInput = createElement('input');
  nameInput.type = 'text';
  nameInput.placeholder = BUILDER_LABELS.presetName;
  nameInput.setAttribute('aria-label', BUILDER_LABELS.presetName);
  const dataCheckbox = createElement('input');
  dataCheckbox.type = 'checkbox';
  dataCheckbox.checked = true;
  const dataLabel = createElement('label');
  dataLabel.append(dataCheckbox, ` ${BUILDER_LABELS.isDataIncluded}`);
  const importInput = createElement('input');
  importInput.type = 'file';
  importInput.accept = JSON_FILE_ACCEPT;
  importInput.hidden = true;
  const createToolbarButton = (text, handleClick) => {
    const button = createButton(BUTTON_CLASS);
    button.textContent = text;
    button.addEventListener('click', handleClick);
    return button;
  };
  const resetButton = createToolbarButton(BUILDER_LABELS.reset, () => {
    applyState({ data: Object.fromEntries(dataEntries.map((dataEntry) => [dataEntry.property, dataEntry.startText])) });
    const stored = getStored();
    delete stored.current;
    setStored(stored);
    presetSelect.value = '';
    nameInput.value = '';
    setStatus(status, 'Back to the page’s start.');
  });
  resetButton.classList.add(BUILDER_CLASSES.reset);
  toolbar.append(
    presetField,
    nameInput,
    createToolbarButton(BUILDER_LABELS.save, handleSave),
    createToolbarButton(BUILDER_LABELS.delete, handleDelete),
    dataLabel,
    createToolbarButton(BUILDER_LABELS.export, handleExport),
    createToolbarButton(BUILDER_LABELS.import, () => importInput.click()),
    importInput,
    resetButton
  );
  if (!dataEntries.length) dataLabel.hidden = true;

  function renderPresetOptions(selectedName = '') {
    const names = Object.keys(getStored().presets ?? {}).sort((first, second) => first.localeCompare(second));
    presetSelect.replaceChildren(new Option(BUILDER_LABELS.presetPlaceholder, ''), ...names.map((name) => new Option(name, name)));
    presetSelect.value = names.includes(selectedName) ? selectedName : '';
  }

  const getPresetNames = () => ({
    tagName,
    attributeNames: entries.filter((entry) => !entry.isCssVariable).map((entry) => entry.spec.name),
    cssVariableNames: entries.filter((entry) => entry.isCssVariable).map((entry) => entry.spec.name),
    dataProperties: dataEntries.map((dataEntry) => dataEntry.property),
  });

  presetSelect.addEventListener('change', () => {
    const name = presetSelect.value;
    if (!name) return;
    const preset = getStored().presets?.[name];
    if (!preset) return;
    applyState(preset);
    nameInput.value = name;
    scheduleSave();
    setStatus(status, `Loaded “${name}”.`);
  });

  function handleSave() {
    const name = nameInput.value.trim() || presetSelect.value;
    if (!name) {
      setStatus(status, 'Name the preset first.', true);
      nameInput.focus();
      return;
    }
    const stored = getStored();
    const isUpdate = Boolean(stored.presets?.[name]);
    stored.presets = { ...stored.presets, [name]: createPreset({ tagName, name, ...getState(dataCheckbox.checked) }) };
    if (!setStored(stored)) {
      setStatus(status, `“${name}” not saved — the browser’s storage is full${dataCheckbox.checked ? '; save it without data, or Export it' : ''}.`, true);
      return;
    }
    renderPresetOptions(name);
    nameInput.value = name;
    setStatus(status, `${isUpdate ? 'Updated' : 'Saved'} “${name}”.`);
  }

  function handleDelete() {
    const name = presetSelect.value;
    if (!name) {
      setStatus(status, 'Choose a preset to delete.', true);
      return;
    }
    const stored = getStored();
    delete stored.presets?.[name];
    setStored(stored);
    renderPresetOptions();
    nameInput.value = '';
    setStatus(status, `Deleted “${name}”.`);
  }

  function handleExport() {
    const name = nameInput.value.trim() || presetSelect.value || tagName;
    const preset = createPreset({ tagName, name, ...getState(dataCheckbox.checked) });
    downloadText(`${tagName}-${mapToFileNamePart(name)}.json`, JSON.stringify(preset, null, 2));
    setStatus(status, `Exported “${name}”.`);
  }

  importInput.addEventListener('change', () => {
    const file = importInput.files[0];
    importInput.value = '';
    if (!file) return;
    file.text().then((text) => {
      let parsed;
      try {
        parsed = parsePresetText(text, getPresetNames());
      } catch (error) {
        setStatus(status, `✗ ${file.name}: ${error.message}`, true);
        return;
      }
      applyState(parsed.preset);
      nameInput.value = parsed.preset.name;
      presetSelect.value = '';
      scheduleSave();
      const skipped = parsed.unknownNames.length ? ` Skipped what this version doesn’t have: ${parsed.unknownNames.join(', ')}.` : '';
      setStatus(status, `Imported “${parsed.preset.name}” — Save to keep it as a preset.${skipped}`);
    });
  });

  // ── Start: the page's markup and data, then what the reader built last time ──
  renderPresetOptions();
  for (const dataEntry of dataEntries) applyDataEntry(dataEntry);
  const savedState = getStored().current;
  if (savedState) applyState(savedState);
  else renderMarkup();

  return {
    getMarkup: () => markupOutput.textContent,
    reset: () => resetButton.click(),
  };
}
