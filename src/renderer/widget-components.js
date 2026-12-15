'use strict';

{
  const { element, button } = window.LastraDom;

  function stat() {
    return element('strong', 'widget-stat', 'N/A');
  }

  function badge(text) {
    return element('span', 'widget-badge', text);
  }

  function gauge(label) {
    const meter = element('meter', 'widget-gauge');
    meter.min = 0;
    meter.max = 100;
    meter.setAttribute('aria-label', label);
    return meter;
  }

  function graph(label) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const area = document.createElementNS(ns, 'path');
    const line = document.createElementNS(ns, 'path');
    const overlays = [];
    const { chartPaths } = window.LastraStatsChart;
    svg.classList.add('widget-graph');
    area.classList.add('widget-graph-area');
    line.classList.add('widget-graph-line');
    svg.setAttribute('viewBox', '0 0 150 42');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
    svg.append(area, line);
    return {
      element: svg,
      update(points, high, expiresAfter = 3_000, range, style = 'line') {
        const paths = chartPaths(points, high, expiresAfter, range, style);
        line.setAttribute('d', paths.line);
        area.setAttribute('d', paths.area);
        svg.dataset.chartStyle = style;
      },
      setOverlays(series) {
        while (overlays.length > series.length) overlays.pop().remove();
        for (const [index, { points, high, expiresAfter, range, style, stale }] of series.entries()) {
          let overlay = overlays[index];
          if (!overlay) {
            overlay = document.createElementNS(ns, 'path');
            overlay.classList.add('widget-graph-overlay');
            overlay.dataset.series = String(index + 1);
            svg.append(overlay);
            overlays.push(overlay);
          }
          overlay.dataset.style = style;
          overlay.toggleAttribute('data-stale', stale);
          overlay.setAttribute('d', chartPaths(points, high, expiresAfter, range, style).line);
        }
      },
    };
  }

  function progress(label) {
    const timeline = element('progress', 'widget-progress');
    timeline.setAttribute('aria-label', label);
    return timeline;
  }

  function list() {
    const root = element('ul', 'widget-list');
    return {
      element: root,
      update(values) {
        root.replaceChildren(...values.map((value) => element('li', '', value)));
      },
    };
  }

  function action(label, handler, icon = label) {
    return button(icon, handler, { className: 'widget-action', label, title: label });
  }

  function spotifyIcon(control, name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    const shapes = {
      previous: 'M5 5h2v14H5z M19 4v16L8 12z',
      next: 'M17 5h2v14h-2z M5 4v16l11-8z',
      play: 'M8 4v16l13-8z',
      pause: 'M6 4h4v16H6z M14 4h4v16h-4z',
    };
    path.setAttribute('d', shapes[name]);
    path.setAttribute('fill', 'currentColor');
    svg.append(path);
    control.replaceChildren(svg);
  }

  function spotifyLayout(root, header, source, summary, artwork, details, timeline, controls) {
    root.classList.add('widget-spotify');
    const art = element('div', 'spotify-art');
    const fallback = element('span', 'spotify-art-placeholder', '♫');
    fallback.setAttribute('aria-hidden', 'true');
    art.append(fallback, artwork);
    const meta = element('div', 'spotify-meta');
    meta.append(source, header, details);
    const track = element('div', 'spotify-track');
    const elapsed = element('span', 'spotify-time');
    const duration = element('span', 'spotify-time');
    track.append(elapsed, timeline, duration);
    const layout = element('div', 'spotify-layout');
    layout.append(art, meta, track, controls);
    summary.remove();
    root.append(layout);
    ['previous', 'play', 'next'].forEach((icon, index) => spotifyIcon(controls.children[index], icon));
    controls.children[1].classList.add('spotify-play');
    function format(ms) {
      const total = Math.floor(Math.max(0, ms) / 1000);
      return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
    }
    return {
      setTime(position, length) {
        track.hidden = position === null || !length;
        if (!track.hidden) {
          elapsed.textContent = format(position);
          duration.textContent = format(length);
        }
      },
    };
  }

  function decisionCard(choices, { sample = false } = {}) {
    const { decisionResult } = window.LastraDecisions;
    const root = element('article', 'lastra-widget widget-decision');
    root.append(element('h3', 'widget-title', 'Quick decision'));
    const result = element('output', 'widget-decision-result', sample ? choices[0] : '—');
    result.setAttribute('aria-label', 'Decision result');
    const controls = element('div', 'widget-actions');
    for (const [kind, label, text] of [
      ['coin', 'Flip a coin', 'Coin'], ['die', 'Roll a six-sided die', 'Die'], ['pick', 'Pick an option', 'Pick'],
    ]) {
      const control = action(label, () => {
        result.textContent = decisionResult(kind, choices);
        result.title = result.textContent;
      }, text);
      control.disabled = sample;
      controls.append(control);
    }
    root.append(result, controls);
    return root;
  }

  window.LastraWidgetComponents = { element, stat, badge, gauge, graph, progress, list, action, decisionCard, spotifyLayout, spotifyIcon };
}
