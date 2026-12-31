// Buttons on the screen for phones and tablets: steer under the left thumb, brake and go under the right, a horn above the
// steering. They press the same keys a keyboard would (A D, S, W), so the ride itself is the same on every device. Holding the
// brake at a standstill goes backwards, as S does. On the cycle, pedalling for a moment turns into a sprint (Shift on a keyboard).
export function makeTouchPad({ bike, guns }) {
  const pad = document.getElementById('pad'); if (!pad) return null; pad.hidden = false; bike.pad = true;
  const $ = (id) => document.getElementById(id), steer = $('steer'), L = steer.querySelector('.l'), R = steer.querySelector('.r');
  const quiet = (el) => { el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('click', (e) => e.preventDefault()); };
  // a button that is held: several fingers may be on it; it is up when the last one leaves
  const hold = (el, down, up) => { const ids = new Set();
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); ids.add(e.pointerId); try { el.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ } el.classList.add('on'); down(e); });
    const off = (e) => { if (!ids.delete(e.pointerId) || ids.size) return; el.classList.remove('on'); up(e); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, off); quiet(el); };
  let sprintT = 0;
  hold($('goBtn'), () => { bike.keys.KeyW = true; clearTimeout(sprintT); sprintT = setTimeout(() => { if (bike.keys.KeyW && !bike.ride.heli) bike.keys.ShiftLeft = true; }, 1100); }, () => { clearTimeout(sprintT); bike.keys.KeyW = false; if (!bike.ride.heli) bike.keys.ShiftLeft = false; });
  hold($('brakeBtn'), () => { bike.keys.KeyS = true; }, () => { bike.keys.KeyS = false; });
  hold($('hornBtn'), () => { if (bike.enabled) bike.events.push('bell'); }, () => {});
  if (guns && $('gunBtn')) { hold($('gunBtn'), () => { guns.draw(!guns.out); $('gunBtn').textContent = guns.out ? 'Put away' : 'Gun'; }, () => {}); hold($('fireBtn'), () => guns.trigger(true), () => guns.trigger(false)); hold($('swapBtn'), () => guns.swap(), () => {}); }
  if ($('jumpBtn')) hold($('jumpBtn'), () => { bike.jumpAsk = true; }, () => {});
  if ($('crouchBtn')) hold($('crouchBtn'), () => { bike.crouch = !bike.crouch; }, () => {});
  // the helicopter: Shift takes it down on a keyboard, so sprinting is kept off that key above
  if ($('upBtn')) { hold($('upBtn'), () => { bike.keys.Space = true; }, () => { bike.keys.Space = false; }); hold($('downBtn'), () => { bike.keys.ShiftLeft = true; }, () => { bike.keys.ShiftLeft = false; }); }
  if ($('offBtn')) hold($('offBtn'), () => bike.change(), () => {});
  // steering: one bar, left half and right half; the thumb can slide from one to the other without lifting
  // (the further out the thumb is, the more it steers)
  let sid = null; const set = (s) => { bike.stick = s; bike.keys.KeyA = s < 0; bike.keys.KeyD = s > 0; L.classList.toggle('on', s < 0); R.classList.toggle('on', s > 0); };
  const side = (e) => { const r = steer.getBoundingClientRect(); const q = (e.clientX - r.left) / r.width * 2 - 1, k = Math.min(1, 0.3 + Math.abs(q) * 0.95); return q < 0 ? -k : k; };
  steer.addEventListener('pointerdown', (e) => { e.preventDefault(); sid = e.pointerId; try { steer.setPointerCapture(sid); } catch (err) { /* already gone */ } set(side(e)); });
  steer.addEventListener('pointermove', (e) => { if (e.pointerId === sid) set(side(e)); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) steer.addEventListener(ev, (e) => { if (e.pointerId !== sid) return; sid = null; set(0); }); quiet(steer);
  return { pad };
}
