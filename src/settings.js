// What the player has chosen in Settings, kept between visits. Other modules read SET as they go and need no telling;
// those that must act on a change (the sound level, the police) ask to be told with onOpt.
const KEY = 'ride.settings';
export const DEFAULTS = { volume: 0.9, mute: false, sens: 1, invertY: false, fov: 0, units: 'kmh', police: true, blood: true, chai: true, cards: true, hints: true };
const read = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'), r = {}; for (const k in DEFAULTS) if (typeof o[k] === typeof DEFAULTS[k]) r[k] = o[k]; return r; } catch (e) { return {}; } };
export const SET = { ...DEFAULTS, ...read() };
SET.volume = Math.min(1, Math.max(0, SET.volume)); SET.sens = Math.min(3, Math.max(0.2, SET.sens)); SET.fov = Math.min(20, Math.max(-12, SET.fov)); if (SET.units !== 'mph') SET.units = 'kmh';
const subs = [];
export const onOpt = (f) => { subs.push(f); };
export function setOpt(k, v) { if (!(k in DEFAULTS) || SET[k] === v) return; SET[k] = v; try { localStorage.setItem(KEY, JSON.stringify(SET)); } catch (e) { /* private window: it lasts for this visit */ } for (const f of subs) f(k, v); }
export function resetOpts() { for (const k in DEFAULTS) setOpt(k, DEFAULTS[k]); }
