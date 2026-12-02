import { profiles } from '../profiles/catalog.mjs';
const ids = new Set(profiles.map(profile => profile.id));
export function hasInstrument(id) { return ids.has(id); }
export function loadInstrument(id) {
  if (!hasInstrument(id)) throw new RangeError('Unknown research instrument.');
  return import('./instruments/' + id + '.mjs').then(module => module.default);
}
export function loadScene(id) {
  if (!hasInstrument(id)) throw new RangeError('Unknown research instrument.');
  return import('./scenes/' + id + '.mjs').then(module => module.build);
}
