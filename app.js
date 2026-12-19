/* Bundled build of the mission sources. No libraries, no network requests. */

/* ==== assets/js/lib/dom.js ==== */
/** Tiny DOM helpers. No innerHTML anywhere: text goes in as text. */

/** @returns {Element|null} */
const $ = (sel, root = document) => root.querySelector(sel);

/** @returns {Element[]} */
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/**
 * Create an element.
 * @param {string} tag
 * @param {Record<string, any>} [props] attributes; `class`, `text`, `html` are special-cased
 *   (html only for trusted static markup, never for user input)
 * @param {(Node|string|number|false|null|undefined)[]} [children]
 */
function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = String(value);
    else if (key === 'html') node.innerHTML = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  for (const child of children) {
    if (child === false || child === null || child === undefined) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** Event delegation: one listener on a container for many children. */
function on(root, type, selector, handler, options) {
  const listener = (event) => {
    const match = event.target instanceof Element ? event.target.closest(selector) : null;
    if (match && root.contains(match)) handler(event, match);
  };
  root.addEventListener(type, listener, options);
  return () => root.removeEventListener(type, listener, options);
}

function setText(node, value) {
  const next = String(value ?? '');
  if (node && node.textContent !== next) node.textContent = next;
}

function clear(node) {
  while (node && node.firstChild) node.removeChild(node.firstChild);
}

function show(node, visible = true) {
  if (node) node.hidden = !visible;
}


/* ==== assets/js/lib/a11y.js ==== */
/** Accessibility helpers: focus trap, roving tabindex, live announcements. */

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** Trap Tab focus inside a dialog. Returns a release function. */
function trapFocus(container) {
  const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const previouslyFocused = document.activeElement;

  const onKeydown = (event) => {
    if (event.key !== 'Tab') return;
    const items = Array.from(container.querySelectorAll(selector)).filter((node) => node.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  container.addEventListener('keydown', onKeydown);
  const firstFocusable = container.querySelector(selector);
  (firstFocusable ?? container).focus?.();

  return () => {
    container.removeEventListener('keydown', onKeydown);
    if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus();
  };
}

/** Arrow-key navigation across a group (tabs, menus, grids). */
function rovingTabIndex(items, { orientation = 'horizontal', onSelect } = {}) {
  const list = Array.from(items);
  const nextKey = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight';
  const prevKey = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft';

  const focusAt = (index) => {
    const target = list[(index + list.length) % list.length];
    list.forEach((node) => node.setAttribute('tabindex', node === target ? '0' : '-1'));
    target.focus();
    onSelect?.(target);
  };

  const handlers = list.map((node, index) => {
    const handler = (event) => {
      if (event.key === nextKey || event.key === prevKey || event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        if (event.key === 'Home') focusAt(0);
        else if (event.key === 'End') focusAt(list.length - 1);
        else focusAt(index + (event.key === nextKey ? 1 : -1));
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onSelect?.(node);
      }
    };
    node.addEventListener('keydown', handler);
    node.setAttribute('tabindex', index === 0 ? '0' : '-1');
    return handler;
  });

  return {
    focusAt,
    destroy() {
      list.forEach((node, i) => node.removeEventListener('keydown', handlers[i]));
    },
  };
}

/** Announce to screen readers without stealing focus. */
function announce(message, { politeness = 'polite' } = {}) {
  let region = document.getElementById('live-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'live-region';
    region.className = 'visually-hidden';
    document.body.append(region);
  }
  region.setAttribute('aria-live', politeness);
  region.textContent = '';
  setTimeout(() => { region.textContent = String(message); }, 30);
}

/** Wire the standard ARIA tabs pattern. */
function initTabs(root) {
  const tabs = Array.from(root.querySelectorAll('[role="tab"]'));
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute('aria-controls'))).filter(Boolean);

  const activate = (tab) => {
    tabs.forEach((node) => {
      const selected = node === tab;
      node.setAttribute('aria-selected', String(selected));
      node.setAttribute('tabindex', selected ? '0' : '-1');
    });
    panels.forEach((panel) => {
      panel.hidden = panel.id !== tab.getAttribute('aria-controls');
    });
  };

  const onClick = (event) => {
    const tab = event.target.closest?.('[role="tab"]');
    if (tab && root.contains(tab)) activate(tab);
  };

  const onKeydown = (event) => {
    const tab = event.target.closest?.('[role="tab"]');
    if (!tab) return;
    const index = tabs.indexOf(tab);
    const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const next = tabs[(keys[event.key] + tabs.length) % tabs.length];
    next.focus();
    activate(next);
  };

  root.addEventListener('click', onClick);
  root.addEventListener('keydown', onKeydown);

  if (tabs[0]) activate(tabs[0]);
  return {
    destroy() {
      root.removeEventListener('click', onClick);
      root.removeEventListener('keydown', onKeydown);
    },
  };
}


/* ==== assets/js/lib/storage.js ==== */
/** JSON storage that never throws (private mode, quota, corrupt data). */

const memory = new Map();

function backend(kind) {
  try {
    const store = kind === 'session' ? window.sessionStorage : window.localStorage;
    const probe = '__probe__';
    store.setItem(probe, '1');
    store.removeItem(probe);
    return store;
  } catch {
    return null;
  }
}

function createStorage(kind = 'local', prefix = 'sw:') {
  const store = backend(kind);
  return {
    get(key, fallback = null) {
      const full = prefix + key;
      try {
        const raw = store ? store.getItem(full) : memory.get(full);
        if (raw === null || raw === undefined) return fallback;
        return JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      const full = prefix + key;
      const raw = JSON.stringify(value);
      try {
        if (store) store.setItem(full, raw);
        else memory.set(full, raw);
        return true;
      } catch {
        return false;
      }
    },
    remove(key) {
      const full = prefix + key;
      try {
        if (store) store.removeItem(full);
        else memory.delete(full);
      } catch { /* ignore */ }
    },
  };
}


/* ==== assets/js/lib/format.js ==== */
/** Pure helpers: safe to unit test in Node. */

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const lerp = (a, b, t) => a + (b - a) * t;
const pad2 = (n) => String(Math.trunc(Math.abs(n))).padStart(2, '0');

let seq = 0;
const uid = (prefix = 'id') => `${prefix}-${(++seq).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

function fmtInt(n, locale = 'en-IN') {
  return new Intl.NumberFormat(locale).format(Number(n) || 0);
}

function fmtBytes(bytes) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = Math.abs(Number(bytes) || 0);
  let i = 0;
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i += 1; }
  return `${value >= 10 || i === 0 ? Math.round(value) : value.toFixed(1)} ${units[i]}`;
}

/** ms -> "mm:ss.mmm" (drops hours unless needed). */
function fmtClock(ms) {
  const total = Math.max(0, Math.floor(ms));
  const hours = Math.floor(total / 3_600_000);
  const minutes = Math.floor(total / 60_000) % 60;
  const seconds = Math.floor(total / 1000) % 60;
  const millis = total % 1000;
  const head = hours > 0 ? `${hours}:${pad2(minutes)}` : `${pad2(minutes)}`;
  return `${head}:${pad2(seconds)}.${String(millis).padStart(3, '0')}`;
}

/** ms -> "1h 04m" style for coarse labels. */
function fmtDuration(ms) {
  const s = Math.round(Math.max(0, ms) / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${pad2(s % 60)}s`;
  return `${Math.floor(m / 60)}h ${pad2(m % 60)}m`;
}


/* ==== assets/js/mission.js ==== */
/**
 * GateCraft (Lite) — digital logic simulator.
 *
 * Three checkpoints:
 *  1. Workspace and wiring: place/drag/delete gates, click output pin -> input pin to wire,
 *     click a wire to delete it, HIGH/LOW shown on pins, wires and LEDs.
 *  2. Feedback-safe tick engine: a double-buffered simulation step. Every gate reads the
 *     PREVIOUS tick's outputs and writes the next buffer, so an SR-Latch settles without
 *     recursion and without a stack overflow. Play / Pause / Step / speed.
 *  3. Save, load and preset: JSON export and import, localStorage autosave, and two presets.
 *
 * No recursion anywhere in the evaluation path.
 */


const GATES = {
  AND: { label: 'AND', ins: 2 },
  OR: { label: 'OR', ins: 2 },
  NOT: { label: 'NOT', ins: 1 },
  XOR: { label: 'XOR', ins: 2 },
  TOGGLE: { label: 'TOGGLE', ins: 0 },
  LED: { label: 'LED', ins: 1 },
};
const NODE_W = 132;
const SMALL_W = 104;
const OUT_Y = 40;
const IN_Y = [40, 68];
const STORAGE_KEY = 'gatecraft:circuit';

const evaluate = (type, inputs) => {
  const [a = 0, b = 0] = inputs;
  switch (type) {
    case 'AND': return a && b ? 1 : 0;
    case 'OR': return a || b ? 1 : 0;
    case 'NOT': return a ? 0 : 1;
    case 'XOR': return a !== b ? 1 : 0;
    default: return 0;
  }
};

function mount(root, ctx) {
  let nodes = [];
  let wires = [];
  let pending = null;
  let selected = null;
  let playing = false;
  let timer = 0;
  let speed = 4;          // ticks per second
  let nextId = 1;
  let drag = null;

  const id = (prefix) => `${prefix}${nextId++}`;

  /* ---------------- markup ---------------- */
  const palette = el('div', { class: 'palette', role: 'toolbar', 'aria-label': 'Components' },
    Object.entries(GATES).map(([type, gate]) =>
      el('button', { class: 'palette__btn', type: 'button', 'data-add': type }, [
        el('span', { text: gate.label }),
        el('small', { text: gate.ins === 0 ? 'source' : `${gate.ins} in` }),
      ]),
    ),
  );

  const playBtn = el('button', { class: 'btn btn--sm', type: 'button', 'aria-pressed': 'false' }, ['Play']);
  const stepBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, ['Step']);
  const speedSelect = el('select', { class: 'input', id: 'speed', 'aria-label': 'Tick speed' });
  for (const hz of [1, 2, 4, 8, 16]) {
    const opt = el('option', { value: String(hz), text: `${hz} Hz` });
    if (hz === 4) opt.selected = true;
    speedSelect.append(opt);
  }

  const exportBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, ['Export JSON']);
  const importInput = el('input', { class: 'file-input', type: 'file', accept: '.json,application/json', 'aria-label': 'Import circuit JSON' });
  const clearBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, ['Clear']);
  const halfAdderBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, ['Load Half Adder']);
  const latchBtn = el('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, ['Load SR-Latch']);

  const board = el('div', { class: 'board' });
  const wireLayer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const boardWrap = el('div', { class: 'board-wrap', 'data-empty': 'true' }, [board]);
  board.append(wireLayer);

  const nodeOut = el('b', { text: '0' });
  const wireOut = el('b', { text: '0' });
  const tickOut = el('b', { text: '0' });
  const meta = el('div', { class: 'craft-meta' }, [
    el('span', {}, ['components ', nodeOut]),
    el('span', {}, ['wires ', wireOut]),
    el('span', {}, ['ticks ', tickOut]),
    el('span', { class: 'muted', text: 'click an output pin, then an input pin; click a wire to delete it' }),
  ]);

  const leftPanel = el('section', { class: 'panel', 'aria-labelledby': 'palette-heading' }, [
    el('div', { class: 'panel__bar' }, [el('h2', { id: 'palette-heading', text: 'Components' })]),
    el('div', { class: 'panel__body stack' }, [palette]),
  ]);

  const boardPanel = el('section', { class: 'panel', 'aria-labelledby': 'board-heading' }, [
    el('div', { class: 'panel__bar' }, [
      el('h2', { id: 'board-heading', text: 'Circuit' }),
      el('span', { class: 'badge', text: 'tick simulation' }),
    ]),
    el('div', { class: 'panel__body stack' }, [
      el('div', { class: 'sim-controls' }, [playBtn, stepBtn, speedSelect, el('span', { class: 'muted small', text: 'ticks' })]),
      boardWrap,
      meta,
      el('div', { class: 'json-row' }, [
        el('span', { class: 'muted small', text: 'Save / load:' }),
        exportBtn, importInput, clearBtn, halfAdderBtn, latchBtn,
      ]),
    ]),
  ]);

  root.append(el('div', { class: 'craft-layout' }, [leftPanel, boardPanel]));

  /* ---------------- model ---------------- */
  let ticks = 0;

  const inputWires = (nodeId, port) => wires.find((w) => w.to === nodeId && w.port === port);
  const outValue = (nodeId) => {
    const node = nodes.find((n) => n.id === nodeId);
    return node && node.on ? 1 : 0;
  };

  /** One double-buffered tick: read the previous outputs, write the next buffer, swap. */
  const step = () => {
    const previous = new Map(nodes.map((n) => [n.id, n.on ? 1 : 0]));
    const next = new Map();
    for (const node of nodes) {
      if (node.type === 'TOGGLE') { next.set(node.id, node.on ? 1 : 0); continue; }
      const inputs = [];
      for (let port = 0; port < GATES[node.type].ins; port += 1) {
        const wire = inputWires(node.id, port);
        inputs.push(wire ? (previous.get(wire.from) ?? 0) : 0);
      }
      if (node.type === 'LED') next.set(node.id, inputs[0] ?? 0);
      else next.set(node.id, evaluate(node.type, inputs));
    }
    for (const node of nodes) node.on = Boolean(next.get(node.id));
    /* LEDs are pure sinks with no output pin, so they can show their input immediately
       instead of lagging one tick behind the buffer swap. */
    for (const node of nodes) {
      if (node.type !== 'LED') continue;
      const wire = inputWires(node.id, 0);
      node.on = wire ? Boolean(outValue(wire.from)) : false;
    }
    ticks += 1;
    setText(tickOut, String(ticks));
    paint();
  };

  const start = () => {
    if (playing) return;
    playing = true;
    playBtn.textContent = 'Pause';
    playBtn.setAttribute('aria-pressed', 'true');
    const loop = () => { step(); timer = window.setTimeout(loop, 1000 / speed); };
    loop();
  };
  const stop = () => {
    playing = false;
    playBtn.textContent = 'Play';
    playBtn.setAttribute('aria-pressed', 'false');
    clearTimeout(timer);
  };

  /* ---------------- persistence ---------------- */
  const serialise = () => ({
    version: 1,
    ticks,
    nodes: nodes.map(({ id: nodeId, type, x, y, on }) => ({ id: nodeId, type, x, y, on: Boolean(on) })),
    wires: wires.map(({ id: wireId, from, to, port }) => ({ id: wireId, from, to, port })),
  });

  const applyCircuit = (data, { announce = true } = {}) => {
    if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.wires)) throw new Error('not a GateCraft circuit');
    const valid = data.nodes.filter((n) => GATES[n.type]);
    nodes = valid.map((n) => ({
      id: String(n.id), type: n.type, x: Number(n.x) || 0, y: Number(n.y) || 0, on: Boolean(n.on),
    }));
    const ids = new Set(nodes.map((n) => n.id));
    wires = data.wires
      .filter((w) => ids.has(String(w.from)) && ids.has(String(w.to)))
      .map((w) => ({ id: String(w.id), from: String(w.from), to: String(w.to), port: Number(w.port) || 0 }));
    /* imported ids must never collide with the next generated id */
    nextId = nodes.length + wires.length + 1;
    for (const item of [...nodes, ...wires]) {
      const match = /^[a-z]+(\d+)$/i.exec(item.id);
      if (match) nextId = Math.max(nextId, Number(match[1]) + 1);
    }
    pending = null;
    selected = null;
    ticks = Number(data.ticks) || 0;
    setText(tickOut, String(ticks));
    paint();
    save();
    if (announce) ctx?.announce?.('Circuit loaded.');
  };

  const save = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(serialise())); } catch { /* private mode */ }
  };

  const load = () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) applyCircuit(JSON.parse(raw), { announce: false });
    } catch { /* ignore a broken save */ }
  };

  /* ---------------- rendering ---------------- */
  const portCenter = (node, kind, index = 0) => {
    const width = node.type === 'TOGGLE' || node.type === 'LED' ? SMALL_W : NODE_W;
    return kind === 'out'
      ? { x: node.x + width, y: node.y + OUT_Y }
      : { x: node.x, y: node.y + IN_Y[index] };
  };

  const wirePath = (a, b) => {
    const dx = Math.max(36, Math.abs(b.x - a.x) * 0.5);
    return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
  };

  const paintWires = () => {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const paths = wires.map((wire) => {
      const from = byId.get(wire.from);
      const to = byId.get(wire.to);
      if (!from || !to) return null;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('class', 'wire');
      path.setAttribute('d', wirePath(portCenter(from, 'out'), portCenter(to, 'in', wire.port)));
      path.dataset.high = String(Boolean(from.on));
      path.dataset.wire = wire.id;
      path.setAttribute('role', 'button');
      path.setAttribute('tabindex', '0');
      path.setAttribute('aria-label', `Wire from ${from.type} to ${to.type}. Press Delete to remove.`);
      path.addEventListener('click', (event) => { event.stopPropagation(); removeWire(wire.id); });
      path.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ' || event.key === 'Delete') { event.preventDefault(); removeWire(wire.id); }
      });
      return path;
    }).filter(Boolean);

    if (pending) {
      const from = byId.get(pending);
      if (from) {
        const start = portCenter(from, 'out');
        const stub = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        stub.setAttribute('class', 'wire');
        stub.dataset.pending = 'true';
        stub.setAttribute('d', `M ${start.x} ${start.y} L ${start.x + 50} ${start.y + 30}`);
        paths.push(stub);
      }
    }
    wireLayer.replaceChildren(...paths);
  };

  const paintNodes = () => {
    boardWrap.dataset.empty = String(nodes.length === 0);
    const existing = new Map([...board.querySelectorAll('.node')].map((n) => [n.dataset.id, n]));

    for (const node of nodes) {
      let nodeEl = existing.get(node.id);
      if (!nodeEl) {
        nodeEl = el('div', { class: 'node', 'data-id': node.id, 'data-type': node.type, tabindex: '0' });
        nodeEl.append(
          el('div', { class: 'node__head' }, [
            el('span', { class: 'node__title', text: node.type }),
            el('button', { class: 'node__del', type: 'button', 'aria-label': `Delete ${node.type}`, text: '×' }),
          ]),
          el('div', { class: 'node__body' }),
        );
        nodeEl.querySelector('.node__del').addEventListener('click', (event) => { event.stopPropagation(); removeNode(node.id); });
        nodeEl.addEventListener('pointerdown', (event) => {
          if (event.target.closest('.port, .node__del, .toggle-btn')) return;
          const rect = boardWrap.getBoundingClientRect();
          drag = { id: node.id, dx: event.clientX - rect.left - node.x, dy: event.clientY - rect.top - node.y };
          nodeEl.setPointerCapture(event.pointerId);
          selected = node.id;
        });
        nodeEl.addEventListener('click', () => { selected = node.id; });
        board.append(nodeEl);
      }

      nodeEl.style.left = `${node.x}px`;
      nodeEl.style.top = `${node.y}px`;
      nodeEl.dataset.on = String(Boolean(node.on));
      nodeEl.dataset.selected = String(selected === node.id);

      const body = nodeEl.querySelector('.node__body');
      const gate = GATES[node.type];
      const children = [];

      for (let port = 0; port < gate.ins; port += 1) {
        const pin = el('button', { class: 'port port--in', type: 'button', 'aria-label': `${node.type} input ${port + 1}` });
        pin.style.top = `${IN_Y[port] - 18}px`;
        const wire = inputWires(node.id, port);
        pin.dataset.high = String(Boolean(wire && outValue(wire.from)));
        pin.addEventListener('click', (event) => {
          event.stopPropagation();
          if (pending) connect(pending, node.id, port);
        });
        children.push(pin);
      }

      if (node.type === 'TOGGLE') {
        const toggle = el('button', { class: 'toggle-btn', type: 'button', 'data-on': String(Boolean(node.on)), 'aria-pressed': String(Boolean(node.on)), 'aria-label': 'Toggle input' }, [node.on ? 'HIGH 1' : 'LOW 0']);
        toggle.addEventListener('click', (event) => {
          event.stopPropagation();
          node.on = !node.on;
          paint();
          save();
          ctx?.announce?.(`${node.id} set to ${node.on ? 1 : 0}`);
        });
        children.push(toggle);
        const out = el('button', { class: 'port port--out', type: 'button', 'aria-label': 'Toggle output' });
        out.style.top = `${OUT_Y - 18}px`;
        out.dataset.high = String(Boolean(node.on));
        out.addEventListener('click', (event) => { event.stopPropagation(); pending = node.id; paint(); });
        children.push(out);
      } else if (node.type === 'LED') {
        children.push(el('span', { class: 'node__state', 'data-on': String(Boolean(node.on)) }, [
          el('span', { class: 'lamp' }), node.on ? 'ON' : 'OFF',
        ]));
      } else {
        children.push(el('span', { class: 'node__state', 'data-on': String(Boolean(node.on)), text: `${node.type} → ${node.on ? 1 : 0}` }));
        const out = el('button', { class: 'port port--out', type: 'button', 'aria-label': `${node.type} output` });
        out.style.top = `${OUT_Y - 18}px`;
        out.dataset.high = String(Boolean(node.on));
        out.addEventListener('click', (event) => { event.stopPropagation(); pending = node.id; paint(); });
        children.push(out);
      }

      body.replaceChildren(...children);
    }

    for (const [nodeId, nodeEl] of existing) if (!nodes.some((n) => n.id === nodeId)) nodeEl.remove();
  };

  const paint = () => {
    paintNodes();
    paintWires();
    setText(nodeOut, String(nodes.length));
    setText(wireOut, String(wires.length));
  };

  /* ---------------- mutations ---------------- */
  const addNode = (type, x, y) => {
    if (!GATES[type]) return null;
    const node = {
      id: id('n'),
      type,
      x: Math.max(4, Math.min(x, boardWrap.clientWidth - NODE_W - 4)),
      y: Math.max(4, Math.min(y, boardWrap.clientHeight - 96)),
      on: false,
    };
    nodes = [...nodes, node];
    paint();
    save();
    return node;
  };

  const removeNode = (nodeId) => {
    nodes = nodes.filter((n) => n.id !== nodeId);
    wires = wires.filter((w) => w.from !== nodeId && w.to !== nodeId);
    if (pending === nodeId) pending = null;
    paint();
    save();
  };

  const removeWire = (wireId) => {
    wires = wires.filter((w) => w.id !== wireId);
    paint();
    save();
    ctx?.announce?.('Wire removed.');
  };

  const connect = (from, to, port) => {
    if (from === to) { pending = null; paint(); return; }
    wires = wires.filter((w) => !(w.to === to && w.port === port));
    wires = [...wires, { id: id('w'), from, to, port }];
    pending = null;
    paint();
    save();
  };

  /* ---------------- presets ---------------- */
  const loadHalfAdder = () => {
    nodes = []; wires = []; nextId = 1;
    const a = addNode('TOGGLE', 20, 30);
    const b = addNode('TOGGLE', 20, 150);
    const xor = addNode('XOR', 220, 24);
    const and = addNode('AND', 220, 160);
    const sum = addNode('LED', 400, 24);
    const carry = addNode('LED', 400, 160);
    connect(a.id, xor.id, 0);
    connect(b.id, xor.id, 1);
    connect(a.id, and.id, 0);
    connect(b.id, and.id, 1);
    connect(xor.id, sum.id, 0);
    connect(and.id, carry.id, 0);
    step();
    save();
    ctx?.announce?.('Half adder loaded. Toggle A and B to see sum and carry.');
  };

  const loadLatch = () => {
    nodes = []; wires = []; nextId = 1;
    const s = addNode('TOGGLE', 16, 24);
    const r = addNode('TOGGLE', 16, 210);
    const orS = addNode('OR', 176, 24);
    const notS = addNode('NOT', 330, 24);
    const orR = addNode('OR', 176, 210);
    const notR = addNode('NOT', 330, 210);
    const q = addNode('LED', 480, 24);
    const qbar = addNode('LED', 480, 210);
    /* Q = NOR(R, Qbar) built from OR + NOT; Qbar = NOR(S, Q) */
    connect(s.id, orS.id, 0);
    connect(notR.id, orS.id, 1);
    connect(orS.id, notS.id, 0);
    connect(r.id, orR.id, 0);
    connect(notS.id, orR.id, 1);
    connect(orR.id, notR.id, 0);
    connect(notR.id, q.id, 0);
    connect(notS.id, qbar.id, 0);
    step(); step(); step();
    save();
    ctx?.announce?.('SR latch loaded. Pulse S, then R, and watch Q hold its state.');
  };

  /* ---------------- interaction ---------------- */
  const widthOf = (type) => (type === 'TOGGLE' || type === 'LED' ? SMALL_W : NODE_W);
  const freeSpot = (type) => {
    const w = widthOf(type);
    const limitX = Math.max(0, boardWrap.clientWidth - w - 4);
    const limitY = Math.max(0, boardWrap.clientHeight - 92);
    for (let y = 16; y <= limitY; y += 84) {
      for (let x = 16; x <= limitX; x += 148) {
        const clash = nodes.some((n) => {
          const nw = widthOf(n.type);
          return x < n.x + nw + 8 && x + w + 8 > n.x && y < n.y + 88 && y + 88 > n.y;
        });
        if (!clash) return { x, y };
      }
    }
    return { x: 16 + (nodes.length * 16) % Math.max(1, limitX), y: 16 + (nodes.length * 24) % Math.max(1, limitY) };
  };

  palette.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-add]');
    if (!btn) return;
    const spot = freeSpot(btn.dataset.add);
    addNode(btn.dataset.add, spot.x, spot.y);
    ctx?.announce?.(`${btn.dataset.add} added.`);
  });

  boardWrap.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const rect = boardWrap.getBoundingClientRect();
    const node = nodes.find((n) => n.id === drag.id);
    if (!node) return;
    const width = node.type === 'TOGGLE' || node.type === 'LED' ? SMALL_W : NODE_W;
    node.x = Math.max(0, Math.min(event.clientX - rect.left - drag.dx, rect.width - width));
    node.y = Math.max(0, Math.min(event.clientY - rect.top - drag.dy, rect.height - 92));
    paintNodes();
    paintWires();
  });
  const endDrag = () => { if (drag) { drag = null; save(); } };
  boardWrap.addEventListener('pointerup', endDrag);
  boardWrap.addEventListener('pointercancel', endDrag);
  boardWrap.addEventListener('click', (event) => {
    if (event.target === boardWrap || event.target === board || event.target === wireLayer) { pending = null; paint(); }
  });

  playBtn.addEventListener('click', () => (playing ? stop() : start()));
  stepBtn.addEventListener('click', () => { stop(); step(); });
  speedSelect.addEventListener('change', () => {
    speed = Number(speedSelect.value) || 4;
    if (playing) { stop(); start(); }
  });

  exportBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(serialise(), null, 2)], { type: 'application/json' });
    const link = el('a', { href: URL.createObjectURL(blob), download: `gatecraft-${Date.now()}.json` });
    link.click();
    URL.revokeObjectURL(link.href);
    ctx?.announce?.('Circuit exported.');
  });

  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      applyCircuit(data);
      ctx?.toast?.('Circuit imported');
    } catch (error) {
      ctx?.toast?.('That file is not a GateCraft circuit');
      ctx?.announce?.(`Import failed: ${error.message}`);
    }
    importInput.value = '';
  });

  clearBtn.addEventListener('click', () => {
    stop();
    nodes = []; wires = []; pending = null; nextId = 1; ticks = 0;
    setText(tickOut, '0');
    paint();
    save();
    ctx?.toast?.('Board cleared');
  });

  halfAdderBtn.addEventListener('click', () => { stop(); loadHalfAdder(); });
  latchBtn.addEventListener('click', () => { stop(); loadLatch(); });

  window.addEventListener('keydown', (event) => {
    const tag = event.target instanceof HTMLElement ? event.target.tagName : '';
    if (event.key === 'Escape') { pending = null; paint(); }
    if ((event.key === 'Delete' || event.key === 'Backspace') && selected && !['INPUT', 'TEXTAREA'].includes(tag)) {
      event.preventDefault();
      removeNode(selected);
      selected = null;
    }
    if (event.key === ' ' && !['INPUT', 'TEXTAREA', 'BUTTON'].includes(tag)) {
      event.preventDefault();
      playing ? stop() : start();
    }
  });

  const onResize = () => {
    const maxX = Math.max(0, boardWrap.clientWidth - NODE_W - 4);
    const maxY = Math.max(0, boardWrap.clientHeight - 92);
    let changed = false;
    for (const node of nodes) {
      const x = Math.min(node.x, maxX);
      const y = Math.min(node.y, maxY);
      if (x !== node.x || y !== node.y) { node.x = x; node.y = y; changed = true; }
    }
    if (changed) { paintNodes(); paintWires(); }
  };
  window.addEventListener('resize', onResize);

  load();
  if (!nodes.length) loadHalfAdder();
  paint();

  return {
    destroy() {
      stop();
      window.removeEventListener('resize', onResize);
      root.replaceChildren();
    },
  };
}


/* ==== assets/js/main.js ==== */
/**
 * Boot file. Keep mission logic out of here: write it in mission.js.
 * This file owns the error banner, the theme switch, toasts and the live region.
 */




const storage = createStorage('local', 'sw:');

/* ---------- error banner: any uncaught error becomes visible, not just console noise ---------- */
const errorBox = document.getElementById('app-error');

function showError(message) {
  if (!errorBox) return;
  errorBox.hidden = false;
  errorBox.textContent = `Runtime error: ${message}`;
}

window.addEventListener('error', (event) => {
  // Browsers emit a benign "ResizeObserver loop" event when a resize handler changes layout.
  // It is not an application error, so keep it out of the banner and the console.
  if (String(event.message || '').includes('ResizeObserver loop')) {
    event.preventDefault();
    return;
  }
  showError(event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  showError(event.reason?.message ?? String(event.reason));
});

/* ---------- theme ---------- */
const THEMES = ['auto', 'light', 'dark', 'brutal'];
const themeToggle = document.getElementById('theme-toggle');

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  storage.set('theme', theme);
  if (themeToggle) themeToggle.setAttribute('aria-label', `Theme: ${theme}. Switch theme`);
  announce(`Theme ${theme}`);
}

applyTheme(storage.get('theme', 'auto'));

themeToggle?.addEventListener('click', () => {
  const current = document.documentElement.dataset.theme || 'auto';
  const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
  applyTheme(next);
});

/* ---------- toasts ---------- */
let toastHost = document.querySelector('.toast-host');
if (!toastHost) {
  toastHost = el('div', { class: 'toast-host', 'aria-live': 'off' });
  document.body.append(toastHost);
}

function toast(message, { timeout = 2200 } = {}) {
  const node = el('div', { class: 'toast', role: 'status', text: message });
  toastHost.append(node);
  setTimeout(() => node.remove(), timeout);
}

/* ---------- mount the mission ---------- */
const target = document.querySelector('[data-mission-root]');
if (target) {
  const app = mount(target, { toast, announce, storage });
  // Handy while debugging in the console; remove before submitting if you prefer.
  window.__mission = app;
}
