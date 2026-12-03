// Letter Loom — the board: a 5x5 grid of letter tiles, dealt from a seed.
// A few dictionary words are laid along snake paths first, so every board has
// words to find; the rest of the tiles are filled from a weighted letter bag.
import { GRID_COLS, GRID_ROWS, LETTER_BAG, MAX_WORD, MIN_WORD, SEED_WORDS } from './config.js';
import { intBelow, shuffled } from './random.js';
import { WORD_LIST, PREFIX_SET } from './words.js';

export const TILE_COUNT = GRID_COLS * GRID_ROWS;

/** The eight neighbours of a tile (row, col), as flat indexes. */
export function neighbours(index) {
  const row = Math.floor(index / GRID_COLS);
  const col = index % GRID_COLS;
  const out = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < GRID_ROWS && c >= 0 && c < GRID_COLS) out.push(r * GRID_COLS + c);
    }
  }
  return out;
}

/** A random snake path of `length` tiles, each step to a neighbour not yet used. */
function snakePath(rng, length) {
  const start = intBelow(rng, TILE_COUNT);
  const path = [start];
  const used = new Set([start]);
  while (path.length < length) {
    const options = neighbours(path[path.length - 1]).filter((i) => !used.has(i));
    if (options.length === 0) return null;
    const next = options[intBelow(rng, options.length)];
    used.add(next);
    path.push(next);
  }
  return path;
}

/** Deal a board: seed words first, then weighted letters for the rest. */
export function dealBoard(rng) {
  const letters = new Array(TILE_COUNT).fill('');
  const seeds = shuffled(rng, WORD_LIST.filter((w) => w.length >= 4 && w.length <= 6));
  let placed = 0;
  let tries = 0;
  while (placed < SEED_WORDS && tries < 200) {
    tries++;
    const word = seeds[placed % seeds.length];
    const path = snakePath(rng, word.length);
    if (path === null) continue;
    // Only lay the word where it does not clash with a letter already placed.
    let clash = false;
    for (let i = 0; i < word.length; i++) {
      const at = letters[path[i]];
      if (at !== '' && at !== word[i]) {
        clash = true;
        break;
      }
    }
    if (clash) continue;
    for (let i = 0; i < word.length; i++) letters[path[i]] = word[i];
    placed++;
  }
  for (let i = 0; i < TILE_COUNT; i++) {
    if (letters[i] === '') letters[i] = LETTER_BAG[intBelow(rng, LETTER_BAG.length)];
  }
  return letters;
}

/** The word spelled by a path of tile indexes, as a string. */
export function wordOfPath(letters, path) {
  return path.map((i) => letters[i]).join('');
}

/** Every word of length MIN_WORD..MAX_WORD the board holds, as { word, path }. */
export function findWords(letters, wordSet, startTile = null) {
  const found = [];
  const seen = new Set();
  const stack = [];
  const starts = startTile === null ? [...Array(TILE_COUNT).keys()] : [startTile];
  for (const start of starts) {
    stack.push({ path: [start], word: letters[start] });
  }
  while (stack.length > 0) {
    const { path, word } = stack.pop();
    if (path.length >= MIN_WORD && wordSet.has(word) && !seen.has(word)) {
      seen.add(word);
      found.push({ word, path: path.slice() });
    }
    if (path.length >= MAX_WORD) continue;
    const last = path[path.length - 1];
    for (const next of neighbours(last)) {
      if (path.includes(next)) continue;
      // Prune: only follow a tile when the longer string is a word or the
      // start of one — otherwise no word can ever grow from this path.
      const nextWord = word + letters[next];
      if (!wordSet.has(nextWord) && !PREFIX_SET.has(nextWord)) continue;
      stack.push({ path: [...path, next], word: nextWord });
    }
  }
  return found;
}
