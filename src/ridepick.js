import { RIDES, GARAGE } from './rides.js';

// Changing the ride during play: a panel with a picture and the name of every ride. 1, 2, 3 and 4 open it at the cycle, the bikes, the cars and
// the helicopters; the same key again takes the next of them. The Change ride button opens it too. The pictures (public/rides) are of the game's
// own models and are fetched when the panel is first opened.
const KINDS = [['cycle', 'Cycle'], ['moto', 'Bikes'], ['car', 'Cars'], ['heli', 'Helicopters']];

export function makeRidePick({ bike, ready }) {
  const box = document.getElementById('rides'), btn = document.getElementById('rideBtn'); if (!box) return null;
  const tabs = box.querySelector('.tabs'), row = box.querySelector('.row'); let kind = '', timer = 0;
  const list = (k) => GARAGE[k] || [k], kindOf = (id) => (KINDS.find(([k]) => list(k).includes(id)) || KINDS[0])[0];
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; if (tag === 'button') e.type = 'button'; return e; };
  for (const [k, name] of KINDS) { const t = make('button', '', name); t.dataset.k = k; t.addEventListener('click', () => { show(k); t.blur(); }); tabs.append(t); }
  const shut = make('button', 'x', 'Close'); shut.addEventListener('click', () => close()); tabs.append(shut);
  function close() { box.hidden = true; clearTimeout(timer); }
  function mark() { for (const t of tabs.children) if (t.dataset.k) t.classList.toggle('on', t.dataset.k === kind); for (const c of row.children) { const on = c.dataset.id === bike.rideId; c.setAttribute('aria-pressed', on ? 'true' : 'false'); if (on) c.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }
  function show(k) { if (k !== kind) { kind = k; row.replaceChildren(...list(k).map((id) => { const R = RIDES[id], c = make('button'), im = make('img'); im.src = '/rides/' + id + '.webp'; im.alt = ''; im.width = 240; im.height = 150; im.onerror = () => { im.style.visibility = 'hidden'; }; c.dataset.id = id; c.append(im, make('span', 'nm', R.name), make('span', 'tp', R.top || '')); c.addEventListener('click', () => { bike.garage(k, true, id); if (bike.rideId === id) close(); else mark(); c.blur(); }); return c; })); } box.hidden = false; mark(); }
  const soon = () => { clearTimeout(timer); timer = setTimeout(close, 5000); };
  // a number key. Opened first, so that it can be seen what there is: only a second press changes a helicopter for the other one
  bike.onPick = (k) => { if (!ready()) return; const open = !box.hidden && kind === k, mine = list(k).includes(bike.rideId); if (!mine || open) bike.garage(k); show(k); soon(); };
  if (btn) btn.addEventListener('click', () => { btn.blur(); if (!ready()) return; if (box.hidden) { clearTimeout(timer); show(kindOf(bike.rideId)); } else close(); });
  box.addEventListener('pointerdown', () => clearTimeout(timer)); addEventListener('keydown', (e) => { if (e.code === 'Escape') close(); });
  return { show, close, mark, get open() { return !box.hidden; } };
}
