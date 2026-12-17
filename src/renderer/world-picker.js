'use strict';

// A button-backed list rendered entirely inside the deck. Native <select>
// popups are unreliable on the non-focusable Windows touchscreen window.
{
  function create(trigger, menu, { onSelect, onOpenChange = () => {} }) {
    const doc = trigger.ownerDocument;
    const label = trigger.querySelector('span');
    const accessibleLabel = trigger.getAttribute('aria-label');
    let items = [], selected = '', signature = '';
    let buttons = [];

    function close() {
      if (menu.hidden) return;
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      onOpenChange(false);
    }

    function open(focus = false) {
      if (trigger.disabled || !items.length || !menu.hidden) return;
      menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      delete menu.dataset.placement;
      if (doc.documentElement) {
        const rect = trigger.getBoundingClientRect();
        const below = doc.documentElement.clientHeight - rect.bottom;
        if (menu.getBoundingClientRect().height > below && rect.top > below) menu.dataset.placement = 'above';
      }
      menu.scrollTop = 0;
      const current = buttons[items.findIndex(item => item.value === selected)] ?? buttons[0];
      if (current) menu.scrollTop = Math.max(0, current.offsetTop + current.offsetHeight - menu.clientHeight);
      if (focus) current?.focus({ preventScroll: true });
      onOpenChange(true);
    }

    function select(value) {
      if (trigger.disabled || menu.hidden || !items.some(item => item.value === value)) return;
      close();
      if (value !== selected) onSelect(value);
    }

    function setOptions(options, value) {
      const next = options.map(item => ({ value: String(item.value), label: String(item.label) }));
      const nextSignature = JSON.stringify(next);
      selected = String(value);
      if (nextSignature !== signature) {
        items = next;
        signature = nextSignature;
        buttons = items.map(item => {
          const button = doc.createElement('button');
          button.type = 'button';
          button.setAttribute('role', 'option');
          button.textContent = item.label;
          button.addEventListener('click', () => select(item.value));
          return button;
        });
        menu.replaceChildren(...buttons);
        if (!items.length) close();
      }
      label.textContent = items.find(item => item.value === selected)?.label ?? items[0]?.label ?? '';
      if (accessibleLabel) trigger.setAttribute('aria-label', accessibleLabel + (label.textContent ? ': ' + label.textContent : ''));
      for (const [index, item] of items.entries()) {
        buttons[index].setAttribute('aria-selected', String(item.value === selected));
      }
    }

    function setDisabled(disabled) {
      trigger.disabled = Boolean(disabled);
      if (trigger.disabled) close();
    }

    const toggle = () => { if (menu.hidden) open(); else close(); };
    const triggerKey = event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        open(true);
      }
    };
    const menuKey = event => {
      const index = buttons.indexOf(event.target);
      if (index < 0) return;
      const next = event.key === 'ArrowDown' ? Math.min(index + 1, buttons.length - 1)
        : event.key === 'ArrowUp' ? Math.max(index - 1, 0)
          : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault();
      buttons[next].focus();
    };
    trigger.addEventListener('click', toggle);
    trigger.addEventListener('keydown', triggerKey);
    menu.addEventListener('keydown', menuKey);
    const outside = event => {
      if (!trigger.contains(event.target) && !menu.contains(event.target)) close();
    };
    const escape = event => {
      if (event.key === 'Escape' && !menu.hidden) {
        event.preventDefault();
        close();
        trigger.focus({ preventScroll: true });
      }
    };
    doc.addEventListener('pointerdown', outside, true);
    doc.addEventListener('keydown', escape);

    function destroy() {
      close();
      trigger.removeEventListener('click', toggle);
      trigger.removeEventListener('keydown', triggerKey);
      menu.removeEventListener('keydown', menuKey);
      doc.removeEventListener('pointerdown', outside, true);
      doc.removeEventListener('keydown', escape);
    }
    return { setOptions, setDisabled, close, destroy };
  }

  if (typeof module === 'object') module.exports = { create };
  else window.LastraWorldPicker = { create };
}
