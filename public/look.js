// Wygląd gracza: numer gotowej postaci (p) + zmiany wprowadzone w kreatorze.
// Ten sam opis rozumieją TV (stage.js), kreator w telefonie (creator.js) i serwer (walidacja).
import { PRESETS, DEFAULT } from '/postac.js';

export const STYLE_KEYS = ['hair', 'hat', 'eyes', 'mouth', 'outfit', 'acc', 'glasses', 'facial', 'cheer'];
export const COLOR_KEYS = ['skin', 'hairC', 'hatC', 'eyeC', 'mouthC', 'outfitC', 'accC'];
export const SIZE_KEYS = { wide: [0.92, 1, 1.08, 1.15], headW: [0.95, 1, 1.08, 1.15] };

export function resolveLook(look) {
  const l = look || {};
  const base = PRESETS[l.p] || PRESETS[0];
  const cfg = { ...DEFAULT, ...base };
  for (const k of [...STYLE_KEYS, ...COLOR_KEYS, ...Object.keys(SIZE_KEYS)]) if (l[k] !== undefined) cfg[k] = l[k];
  return cfg;
}
export const lookKey = look => JSON.stringify(look || {});
