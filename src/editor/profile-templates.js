'use strict';

{
  const { element: node } = window.LastraDom;
  const { FIXED_EDITING_KEYS, projectEditingPage, duplicateEditingKey } = window.LastraEditingKeys;
  const { catalog } = window.LastraWidgetLayout;
  const { prepareTemplatePages } = window.LastraProfileTemplateImport;

  function renderBoard(canvas, profile, page, portrait, sheet = 0) {
    const grid = page.grid ?? profile.grid;
    const slots = page.keys.map((key) => !page.fixedGrid && duplicateEditingKey(key, FIXED_EDITING_KEYS) ? null : key);
    const projection = projectEditingPage(grid, slots, page.widgets ?? [], portrait, false, page.fixedGrid);
    canvas.style.setProperty('--template-cols', projection.cols);
    canvas.style.setProperty('--template-rows', projection.rows);
    const tile = ({ column, row, cols, rows }, label, kind) => {
      const element = node('span', 'template-tile', label);
      if (label) element.title = label;
      if (kind) element.dataset.kind = kind;
      element.style.gridColumn = `${column + 1} / span ${cols}`;
      element.style.gridRow = `${row + 1} / span ${rows}`;
      return element;
    };
    const first = projection.sheets[sheet] ?? projection.sheets[0];
    canvas.replaceChildren(
      ...first.keys.map(({ index, layout }) => tile(layout, slots[index]?.label, slots[index] ? 'key' : undefined)),
      ...first.widgets.map(({ type, layout }) => tile(layout, catalog[type].name, 'widget')),
      ...projection.editing.map(({ layout }, index) => tile(layout, FIXED_EDITING_KEYS[index].label, 'fixed')),
    );
    canvas.setAttribute('aria-label', [page.name, ...[...canvas.children].map((cell) => cell.textContent).filter(Boolean)].join(' · '));
    return projection.sheets.length;
  }

  function createTemplatePicker(dialog, read, copy) {
    const select = (id) => dialog.querySelector('#template-' + id);
    const choices = select('choices');
    const detail = select('detail');
    const name = select('name');
    const description = select('description');
    const requirements = select('requirements');
    const pageChoice = select('page');
    const orientation = select('orientation');
    const canvas = select('board');
    const counts = select('counts');
    const message = select('message');
    const add = select('add');
    const one = select('one');
    const next = select('next');
    const compare = select('compare');
    const copies = select('copy');
    const delta = select('delta');
    const t = window.LastraI18n.t;
    let single, reviews = [], sheet = 0;
    const appPack = select('app-pack');
    const appReview = select('app-review');
    const appPreview = select('app-preview');
    const appInstall = select('app-install');
    let reviewId = 0, approval;
    function clearReview() {
      reviewId++;
      approval = undefined;
      appReview.replaceChildren();
      appInstall.hidden = true;
      appPreview.disabled = false;
    }
    appPreview.addEventListener('click',async () => {
      clearReview();
      const request = reviewId;
      const page = pageChoice.value;
      appPreview.disabled = true;
      try {
        const {token,previous,install,shortcuts} = await window.lastraEditor.previewViewPack(page);
        if (request !== reviewId) return;
        for (const view of [...previous,install]) {
          const label = t(view === install ? 'New copy' : 'Installed');
          appReview.append(node('p','',label + ' · ' + view.name + ' · ' + view.app),
            node('p','muted',[...view.commands,...view.widgets.map(type => t(catalog[type]?.name ?? type))].join(' · ')));
        }
        appReview.append(node('p','',shortcuts.map(item => item.label + ' ' + item.keys).join(' · ')),
          node('p','muted',t('Installs immediately in Apps. Existing views and the profile draft stay unchanged.')));
        approval = {page,token};
        appInstall.hidden = false;
        appInstall.disabled = false;
      } catch (error) {
        if (request === reviewId) appReview.textContent = error.message;
      } finally { if (request === reviewId) appPreview.disabled = false; }
    });
    appInstall.addEventListener('click',async () => {
      if (!approval || approval.page !== pageChoice.value) return;
      const request = reviewId;
      appInstall.disabled = appPreview.disabled = true;
      try {
        const result = await window.lastraEditor.installViewPack(approval.page,approval.token);
        if (request === reviewId) appReview.textContent = t('Installed') + ' · ' + result.id;
      } catch (error) {
        if (request === reviewId) appReview.textContent = error.message;
      } finally {
        if (request === reviewId) {
          approval = undefined;
          appInstall.hidden = true;
          appPreview.disabled = false;
        }
      }
    });
    let templates = [];
    let owner;
    let current;
    let plan;
    let version = 0;

    function renderPreview() {
      const review = reviews.find(item => item.page.id === copies.value);
      const profile = review ? owner : current?.profile;
      const page = review?.page ?? profile?.pages.find(({ id }) => id === pageChoice.value);
      if (!page) return;
      const screens = renderBoard(canvas, profile, page, orientation.value === 'portrait', sheet);
      next.hidden = screens < 2;
      next.onclick = () => { sheet = (sheet + 1) % screens; renderPreview(); };
      const keyCount = page.keys.filter(Boolean).length;
      const widgetCount = page.widgets.length;
      const details = [`${keyCount} ${keyCount === 1 ? 'key' : 'keys'}`, `${widgetCount} ${widgetCount === 1 ? 'widget' : 'widgets'}`];
      if (screens > 1) details.push(`Screen ${sheet+1} of ${screens}`);
      counts.textContent = details.join(' · ');
    }

    function reviewPage() {
      const page = current.profile.pages.find(item => item.id === pageChoice.value);
      if (!page) return;
      sheet = 0;
      clearReview();
      appPack.hidden = current.id !== 'sim-racing' || page.id === 'cockpit';
      reviews = window.LastraProfileTemplateImport.compareTemplatePages(owner,page);
      copies.replaceChildren(new Option(t('Included version') + ' · v' + current.version,''),
        ...reviews.map(item => new Option(item.page.name + ' · v' + item.version,item.page.id)));
      compare.hidden = !reviews.length;
      const parts = [];
      for (const review of reviews) {
        const summary = [review.page.name + ' · v' + review.version + ' → v' + current.version];
        if (review.update) summary.push(t('Update available'));
        for (const [kind,label] of [['keys','Keys'],['widgets','Widgets']]) {
          const {added,removed,changed} = review[kind];
          if (added.length + removed.length + changed.length) {
            summary.push(t(label) + ' +' + added.length + ' −' + removed.length + ' Δ' + changed.length);
          }
        }
        parts.push(summary.join(' · '));
      }
      try {
        single = prepareTemplatePages(owner,{grid:current.profile.grid,pages:[page]});
        if (single.collisions.length) parts.push(t('Manual page') + ' · ' + single.collisions.map(item => item.value).join(', '));
      } catch (error) { single = undefined; parts.push(error.message); }
      one.disabled = !single;
      one.textContent = t('Add selected page as a copy') + ' · v' + current.version;
      if (reviews.length) parts.push(t('Your installed copies keep their changes.'));
      delta.textContent = parts.join(' / ');
      renderPreview();
    }

    function choose(template) {
      current = template;
      name.textContent = template.name + ' · v' + template.version;
      description.textContent = t(template.description);
      requirements.replaceChildren(...template.requirements.map((text) => node('li', '', t(text))));
      pageChoice.replaceChildren(...template.profile.pages.map((page) => {
        const option = node('option', '', page.name);
        option.value = page.id;
        return option;
      }));
      detail.hidden = false;
      for (const control of choices.children) control.setAttribute('aria-pressed', String(control.dataset.id === template.id));
      try {
        plan = prepareTemplatePages(owner, template.profile);
        const kept = [...new Set(plan.collisions.map(({ value }) => value))];
        message.textContent = kept.length ? `Your existing pages keep these app matches: ${kept.join(', ')}.` : '';
      } catch (error) {
        plan = undefined;
        message.textContent = error.message;
      }
      const count = template.profile.pages.length;
      add.textContent = `Add ${count} ${count === 1 ? 'page' : 'pages'} to draft`;
      add.disabled = !plan;
      reviewPage();
    }

    async function open(draft,starter) {
      if (dialog.open) return;
      owner = draft;
      const session = ++version;
      detail.hidden = true;
      one.disabled = add.disabled = true;
      choices.replaceChildren();
      message.textContent = window.LastraI18n.t('Loading templates…');
      dialog.showModal();
      try {
        templates = await read(draft.shortcutLanguage);
        if (!dialog.open || session !== version) return;
        choices.replaceChildren(...templates.map((template) => {
          const option = node('button', '', template.name);
          option.type = 'button';
          option.dataset.id = template.id;
          option.addEventListener('click', () => choose(template));
          return option;
        }));
        const chosen = templates.find(item=>item.id===starter) ?? templates[0];
        choose(chosen);
        choices.children[templates.indexOf(chosen)]?.focus();
      } catch {
        if (dialog.open && session === version) message.textContent = window.LastraI18n.t('Templates could not be loaded.');
      }
    }

    select('close').addEventListener('click', () => dialog.close());
    pageChoice.addEventListener('change', reviewPage);
    for (const control of [orientation,copies]) control.addEventListener('change',() => {
      sheet = 0;
      one.disabled = !single || Boolean(copies.value);
      renderPreview();
    });
    one.addEventListener('click',() => {
      if (single && !copies.value && copy(owner,single)) dialog.close();
    });
    add.addEventListener('click', () => {
      if (plan && copy(owner, plan)) dialog.close();
    });
    dialog.addEventListener('close', () => {
      // A quick reopen may precede delivery of the previous close event.
      if (dialog.open) return;
      version++;
      templates = [];
      reviews = [];
      clearReview();
      owner = current = plan = single = undefined;
      document.getElementById('profile-templates-open')?.focus();
    });
    return open;
  }

  window.renderLastraTemplateBoard = renderBoard;
  window.createTemplatePicker = createTemplatePicker;
}
