'use strict';

{
  const api = window.lastraEditor;
  const panel = document.getElementById('widget-source-settings');
  const list = document.getElementById('widget-source-list');
  const status = document.getElementById('widget-source-status');
  const form = document.getElementById('widget-source-form');
  const add = document.getElementById('widget-source-add');
  const reload = document.getElementById('widget-source-reload');
  let revision, dirty = false, busy = false;

  function field(name, label, input) {
    input.name = name;
    const wrapper = document.createElement('label');
    wrapper.className = 'field';
    wrapper.textContent = label;
    wrapper.append(input);
    return wrapper;
  }
  function input(value, placeholder, maxLength, type = 'text') {
    const control = document.createElement('input');
    control.type = type;
    control.value = value ?? '';
    control.placeholder = placeholder;
    control.maxLength = maxLength;
    return control;
  }
  function select(values, value) {
    const control = document.createElement('select');
    for (const [id, label] of Object.entries(values)) control.add(new Option(label, id));
    control.value = value;
    return control;
  }
  function update() {
    add.disabled = busy || !revision || list.children.length >= 12;
    form.inert = busy || !revision;
    reload.disabled = busy;
    document.getElementById('widget-source-save').disabled = busy || !dirty;
  }
  function changed() { dirty = true; status.textContent = 'Unsaved changes'; update(); }
  function renderRow(source) {
    const row = document.createElement('fieldset');
    row.className = 'source-editor-row';
    row.dataset.slot = String(source.slot);
    const legend = document.createElement('legend');
    legend.textContent = 'Source slot ' + source.slot;
    const label = input(source.label, 'Service or feed name', 60);
    label.required = true;
    const url = input(source.url, 'https://example.com/status.json', 2048, 'url');
    url.required = true;
    const kind = select({ json: 'JSON value', rss: 'RSS / Atom feed' }, source.kind);
    const format = select({ text: 'Text', number: 'Number', percent: 'Percent (fraction)', bytes: 'Bytes (MiB)' }, source.format || 'text');
    const jsonField = input(source.field, 'status.build', 487);
    const filter = input(source.filter, 'Optional headline filter', 80);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove source';
    remove.addEventListener('click', () => { row.remove(); changed(); });
    const fieldWrap = field('field', 'JSON field path', jsonField);
    const formatWrap = field('format', 'Format', format);
    const filterWrap = field('filter', 'Headline contains', filter);
    function toggle() {
      const json = kind.value === 'json';
      fieldWrap.hidden = formatWrap.hidden = !json;
      filterWrap.hidden = json;
      jsonField.required = json;
    }
    kind.addEventListener('change', toggle);
    row.append(legend, field('label', 'Name', label), field('kind', 'Data type', kind), field('url', 'HTTPS source URL', url), fieldWrap, formatWrap, filterWrap, remove);
    toggle();
    list.append(row);
  }
  function show(settings) {
    revision = settings.revision;
    list.replaceChildren();
    settings.sources.forEach(renderRow);
    dirty = false;
  }
  function report(message, error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }
  async function load() {
    if (busy || (dirty && !window.confirm('Discard unsaved widget source changes?'))) return;
    busy = true; update();
    try { show(await api.getWidgetSources()); report(''); }
    catch (error) { revision = undefined; report(error.message, true); }
    finally { busy = false; update(); }
  }
  panel.addEventListener('settings:open', () => { if (!revision && !busy) void load(); });
  reload.addEventListener('click', load);
  add.addEventListener('click', () => {
    const occupied = new Set([...list.children].map(item => Number(item.dataset.slot)));
    const slot = Array.from({ length: 12 }, (_, i) => i + 1).find(i => !occupied.has(i));
    if (!slot) return;
    renderRow({ slot, kind: 'json' });
    changed();
    list.lastElementChild.querySelector('input').focus();
  });
  form.addEventListener('input', changed);
  form.addEventListener('change', changed);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!revision || busy) return;
    const sources = [...list.children].map(row => {
      const get = name => row.querySelector('[name="' + name + '"]').value.trim();
      return { slot: Number(row.dataset.slot), label: get('label'), url: get('url'), kind: get('kind'),
        ...(get('kind') === 'json' ? { field: get('field'), format: get('format') } : { filter: get('filter') }) };
    });
    busy = true; update();
    try { show(await api.setWidgetSources({ revision, sources })); report('Widget sources saved.'); }
    catch (error) { report(error.message, true); }
    finally { busy = false; update(); }
  });
  document.getElementById('widget-source-advanced').addEventListener('click', () => {
    void api.editWidgetSources().catch(error => report(error.message, true));
  });
  update();
}
