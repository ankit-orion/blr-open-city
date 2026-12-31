// The game menu: Esc (or the Menu button) stops the ride and brings it up. Resume, the map, a change of ride, and two pages,
// Settings and Controls. The same Settings page opens from the start screen. Everything in it is built here; index.html only holds the box.
import { SET, DEFAULTS, setOpt, onOpt, resetOpts } from './settings.js';

const h = (tag, at = {}, ...kids) => { const e = document.createElement(tag); for (const k in at) { if (k === 'class') e.className = at[k]; else if (k === 'text') e.textContent = at[k]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), at[k]); else e.setAttribute(k, at[k]); } for (const c of kids) if (c) e.append(c); return e; };
const KEYS = [
  ['On a cycle, motorbike or in a car', [['W', 'pedal or throttle'], ['S', 'brake, hold to go back'], ['A D', 'steer'], ['Shift', 'sprint (cycle)'], ['Space', 'bell or horn'], ['Enter', 'get off or out']]],
  ['On foot', [['W A S D', 'walk'], ['Shift', 'run'], ['Enter', 'get on or into the vehicle beside you'], ['G', 'gun out, gun away'], ['Q', 'next gun'], ['Click', 'fire'], ['Right-click', 'aim closer'], ['R', 'reload']]],
  ['In a helicopter', [['Space', 'up'], ['Shift', 'down'], ['W S', 'fly forward and back'], ['A D', 'turn'], ['Q E', 'slide sideways'], ['Enter', 'land, then get out']]],
  ['Any time', [['V', 'view from the eyes or from behind'], ['Drag', 'look around'], ['T', 'the map: click a place to go there'], ['1 2 3 4', 'change ride'], ['B', 'chai sutta break'], ['M', 'sound on and off'], ['Esc', 'this menu']]],
];

export function makeMenu({ state, bike, guns, audio, quality, bigmap, picker, chai }) {
  const box = document.getElementById('menu'); if (!box) return null; let open = false, page = 'settings', fromCover = false; const fresh = [];
  // ---- the parts of a settings page
  const row = (label, note, control) => h('div', { class: 'srow' }, h('div', { class: 'sl' }, h('b', { text: label }), note ? h('span', { text: note }) : null), h('div', { class: 'sc' }, control));
  const seg = (get, set, opts) => { const g = h('div', { class: 'seg', role: 'radiogroup' }), bs = opts.map(([v, t]) => h('button', { type: 'button', role: 'radio', text: t, onclick: () => { set(v); show(); } })); const show = () => bs.forEach((b, i) => b.setAttribute('aria-checked', String(opts[i][0] === get()))); g.append(...bs); fresh.push(show); show(); return g; };
  const tog = (k) => seg(() => SET[k], (v) => setOpt(k, v), [[true, 'On'], [false, 'Off']]);
  const slide = (get, set, min, max, step, fmt) => { const out = h('output'), inp = h('input', { type: 'range', min, max, step }), show = () => { inp.value = get(); out.textContent = fmt(get()); inp.style.setProperty('--p', ((get() - min) / (max - min)) * 100 + '%'); }; inp.addEventListener('input', () => { set(+inp.value); show(); }); fresh.push(show); show(); return h('div', { class: 'sld' }, inp, out); };
  const head = (t) => h('h3', { text: t });
  const settings = h('div', { class: 'mpage', 'data-page': 'settings' },
    head('Graphics'),
    row('Quality', 'Lower runs better on a slow computer or phone. Auto picks for this one.', seg(() => quality.mode, (v) => quality.set(v), [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])),
    row('Field of view', 'How wide the picture is.', slide(() => SET.fov, (v) => setOpt('fov', v), -12, 20, 1, (v) => (v > 0 ? '+' : '') + v + '°')),
    row('Speed shown in', '', seg(() => SET.units, (v) => setOpt('units', v), [['kmh', 'km/h'], ['mph', 'mph']])),
    head('Sound'),
    row('Volume', '', slide(() => Math.round(SET.volume * 100), (v) => setOpt('volume', v / 100), 0, 100, 1, (v) => v + '%')),
    row('Sound', 'M turns it on and off while you play.', seg(() => !SET.mute, (v) => setOpt('mute', !v), [[true, 'On'], [false, 'Off']])),
    head('Controls'),
    row('Mouse speed', 'For looking around and for aiming.', slide(() => Math.round(SET.sens * 100), (v) => setOpt('sens', v / 100), 20, 300, 5, (v) => v + '%')),
    row('Look up and down', 'Reversed: pull the mouse back to look up.', seg(() => SET.invertY, (v) => setOpt('invertY', v), [[false, 'Normal'], [true, 'Reversed']])),
    row('Keys on the screen', 'The line of keys at the bottom of the picture.', tog('hints')),
    head('Game'),
    row('Police', 'Off: no stars and nobody chases you.', tog('police')),
    row('Blood', '', tog('blood')),
    row('Shop names', 'The card for the real place you are passing.', tog('cards')),
    row('Chai Sutta reminders', 'The button and the B key work either way.', tog('chai')),
    h('div', { class: 'srow last' }, h('button', { type: 'button', class: 'ghost', text: 'Reset to defaults', onclick: () => { resetOpts(); quality.set('auto'); fresh.forEach((f) => f()); } })));
  const controls = h('div', { class: 'mpage', 'data-page': 'controls' }, ...KEYS.flatMap(([t, list]) => [head(t), h('dl', { class: 'keys' }, ...list.flatMap(([k, what]) => [h('dt', {}, ...k.split(' ').map((x) => h('kbd', { text: x }))), h('dd', { text: what })]))]));
  const pane = h('section', { class: 'mpane' }, settings, controls);
  const item = (text, key, act, id) => h('button', { type: 'button', class: 'mi', 'data-id': id || '', onclick: act }, h('span', { text }), key ? h('kbd', { text: key }) : null);
  const title = h('div', { class: 'mtitle' }), where = h('div', { class: 'mwhere' });
  const playing = [item('Resume', 'Esc', () => close()), item('Map', 'T', () => { close(); if (bigmap) bigmap.toggle(); }), item('Change ride', '1-4', () => { close(); if (picker) picker.show(); }), item('Chai Sutta', 'B', () => { close(); if (chai) chai.go(); })];
  const pages = [item('Settings', '', () => show('settings'), 'settings'), item('Controls', '', () => show('controls'), 'controls')];
  const quit = item('Quit to the start', '', () => { location.href = location.pathname; }), back = item('Back', 'Esc', () => close());
  const nav = h('nav', { class: 'mnav' }, title, where, back, ...playing, h('hr'), ...pages, h('hr'), quit);
  box.append(h('div', { class: 'mbox' }, nav, pane));
  function show(p) { page = p; for (const e of pane.children) e.hidden = e.dataset.page !== p; for (const b of pages) b.classList.toggle('on', b.dataset.id === p); pane.scrollTop = 0; }
  function openMenu(p, cover) { if (open) return; open = true; fromCover = !!cover; for (const c in bike.keys) bike.keys[c] = false; if (guns) guns.release(); if (audio && audio.hush) audio.hush(true); title.textContent = fromCover ? 'Settings' : 'Paused'; const st = document.getElementById('street'), ar = document.getElementById('area'); where.textContent = fromCover ? '' : [st && st.textContent, ar && ar.textContent].filter(Boolean).join(' · '); for (const b of playing) b.hidden = fromCover; quit.hidden = fromCover; back.hidden = !fromCover; fresh.forEach((f) => f()); show(p || page); box.hidden = false; document.body.classList.add('paused'); (fromCover ? back : playing[0]).focus({ preventScroll: true }); }
  function close() { if (!open) return; open = false; box.hidden = true; document.body.classList.remove('paused'); if (audio && audio.hush) audio.hush(false); window.focus(); }
  const can = () => state.mode === 'ride' && !(bigmap && bigmap.open) && !(picker && picker.open);
  addEventListener('keydown', (e) => { if (e.code !== 'Escape' && !(e.code === 'KeyP' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey)) return; if (open) { if (e.code === 'Escape' || !/INPUT|SELECT/.test((e.target && e.target.tagName) || '')) close(); } else if (can()) openMenu(); });
  /* with a gun out the mouse belongs to the game, and Esc only gives it back: the browser keeps that key press to itself, so the menu opens when the mouse comes free */
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && guns && guns.out && can() && !open && document.hasFocus()) openMenu(); });
  box.addEventListener('pointerdown', (e) => { if (e.target === box) close(); });
  const mb = document.getElementById('menuBtn'); if (mb) mb.addEventListener('click', () => { mb.blur(); if (can()) openMenu(); });
  for (const [id, page] of [['setCover', 'settings'], ['keysCover', 'controls']]) { const cb = document.getElementById(id); if (cb) cb.addEventListener('click', () => { cb.blur(); const cv = document.getElementById('cover'); if (cv && !cv.classList.contains('gone')) openMenu(page, true); }); }
  // ---- what the settings do
  const hud = document.getElementById('hud'), hints = () => { if (hud) hud.classList.toggle('nohints', !SET.hints); }; hints(); onOpt((k) => { if (k === 'hints') hints(); });
  return { get open() { return open; }, show: openMenu, close, DEFAULTS };
}
