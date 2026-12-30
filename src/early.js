import { THREE } from './core.js';
import SMALL from './small.json';

// What is fetched, and when. The pieces of the city are set up one after another, so without this the pictures of the people would not even be
// asked for until the trees are done. Here everything the opening needs is asked for at once, into the browser's own store, and is there when
// its turn comes. light: a phone or a slow computer gets the big pictures at half the size (public/small, made by tools/small_pictures.py).
export const NET = { light: false };
// the faces a light visit does without: nine different people walk about instead of fourteen
const SPARE = ['Male_Adult_17', 'Business_Male_05', 'Female_Adult_08', 'Female_Adult_09', 'Business_Female_04'];
export const cast = (list) => (NET.light ? list.filter((a) => !SPARE.includes(a.name)) : list);

export function early(light) {
  NET.light = light; const small = new Set(SMALL), url = (u) => (light && small.has(u) ? '/small' + u : u); THREE.DefaultLoadingManager.setURLModifier(url);
  const get = (u, json) => fetch(url(u), { priority: 'low' }).then((r) => (json ? r.json() : r.arrayBuffer())).catch(() => null);
  get('/trees/index.json', true).then((ix) => { if (!ix) return; for (const s of ix.species) { get('/trees/' + s.bin); for (const k in s.tex) get('/trees/' + s.tex[k]); } });
  get('/people/index.json', true).then((ix) => { if (!ix) return; for (const a of cast(ix.avatars)) for (const e of ['.bin', '.jpg', '_n.jpg']) get('/people/' + a.name + e); });
  get('/people/moves.json'); get('/people/joints.json'); get('/rider/rider.json'); get('/rider/rider.bin');
}
