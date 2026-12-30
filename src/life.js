import { clamp, damp } from './core.js';

// How the player is doing: hurt by fire, falls, crashes and bullets, better again after a while without any. At nothing left he goes down, the
// picture slows and loses its colour, and he wakes outside the nearest hospital (or, if it was the police who had him, the nearest police station).
export function makeLife({ W, bike, places, go }) {
  const $ = (id) => document.getElementById(id), bar = $('life'), fillEl = bar && bar.querySelector('i'), red = $('hurt'), end = $('ending'), T1 = end && end.querySelector('b'), T2 = end && end.querySelector('span'), view = document.getElementById('view');
  let safe = 0, hp = 100, calm = 99, flash = 0, shown = -1, low = 0; const api = { dead: null, slow: 1, get hp() { return hp; }, set hp(v) { hp = v; }, events: [],
    // amount (100 is all he has), where it came from, why; knock: 1 throws him off his feet
    hurt(a, x, z, why = 'hit', knock = 0) { if (api.dead || safe > 0 || bike.sink || !(a > 0) || !bike.enabled) return; hp -= a; calm = 0; if (a > 2) { flash = clamp(flash + a / 40, 0.35, 1); api.events.push({ t: 'hurt', a }); } if (hp <= 0) { hp = 0; api.finish(why, x, z); } else if (knock && bike.ride.foot && !bike.act) bike.thrown(x, z, 3 + a * 0.05, false); },
    finish(why, x = bike.x, z = bike.z) { if (api.dead) return; api.dead = { t: 0, why }; api.events.push({ t: 'end', why }); if (W.guns) W.guns.release(); if (bike.ride.foot && why !== 'arrest') bike.thrown(x, z, why === 'blast' ? 7 : 1.6, true); for (const k in bike.keys) bike.keys[k] = false; bike.enabled = false; if (T1) { T1.textContent = why === 'arrest' ? 'Arrested' : 'You died'; T2.textContent = ''; } } };
  // the nearest place of a kind that the map knows about, or nothing
  const nearest = (word) => { let best = null, bd = 1e9; for (const p of places(bike.x, bike.z, 2600)) { const n = String(p.name || ''), k = String(p.kn || p.trade || ''); if (!word.test(n) && !word.test(k)) continue; const d = Math.hypot(p.x - bike.x, p.z - bike.z); if (d < bd && d > 25) { bd = d; best = p; } } return best; };
  api.update = (dt) => { calm += dt; safe = Math.max(0, safe - dt); if (!api.dead && calm > 5 && hp < 100) hp = Math.min(100, hp + 7 * dt); flash = damp(flash, 0, 2.2, dt); low = damp(low, hp < 35 ? 1 - hp / 35 : 0, 3, dt); if (red) red.style.opacity = clamp(flash * 0.85 + low * 0.45, 0, 1).toFixed(3); const s = Math.round(hp); if (s !== shown && bar) { shown = s; bar.hidden = s >= 100; fillEl.style.width = s + '%'; bar.classList.toggle('low', s < 35); }
    const d = api.dead; if (!d) { api.slow = 1; return; } d.t += dt; api.slow = d.t < 2.6 ? 0.38 : 1; if (end && d.t > 0.7 && end.hidden) { end.hidden = false; requestAnimationFrame(() => end.classList.add('on')); if (view) view.style.filter = 'saturate(.25) contrast(1.08)'; }
    if (d.why === 'arrest' && !d.up) { d.up = 1; if (!bike.ride.foot && !bike.ride.heli) { bike.v = 0; bike.getOff(); } }
    if (d.t > 4.4 && !d.gone) { d.gone = true; const jail = d.why === 'arrest', p = nearest(jail ? /police/i : /hospital|clinic|medical/i); if (T2) T2.textContent = p ? 'Taken to ' + p.name : jail ? 'Let go with a warning' : 'Back on your feet';
      setTimeout(() => { if (W.police) W.police.clear(); if (W.blast) W.blast.clear(); go(p ? p.x : bike.x, p ? p.z : bike.z, () => { hp = 100; calm = 99; safe = 4; api.dead = null; bike.act = null; bike.enabled = true; if (view) view.style.filter = ''; if (end) { end.classList.remove('on'); end.hidden = true; } }); }, 1300); } };
  return api;
}
