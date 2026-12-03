// Letter Loom — the world: score, chain, timer, loom meter and the thread rule.
// One round: 90 seconds of weaving words on the board. A word counts when it is
// in the dictionary, at least 3 letters, not woven before, and — after the first —
// starts on the thread tile, the last tile of the previous word.
import {
  BASE_POINTS,
  GOLDEN_SECONDS,
  LOOM_FILL_LETTERS,
  MIN_WORD,
  ROUND_SECONDS,
  WOVEN_TILE_BONUS,
  chainMultiplier,
} from './config.js';
import { createRandom } from './random.js';
import { dealBoard, findWords, wordOfPath } from './grid.js';
import { WORD_SET, isWord } from './words.js';

export const EVENT_NONE = 0;
export const EVENT_WOVEN = 1;
export const EVENT_GOLDEN = 2;
export const EVENT_OVER = 4;
export const EVENT_REJECT = 8;

/** A fresh world for a seed. */
export function createWorld(seed) {
  const rng = createRandom(seed);
  const world = {
    seed,
    letters: dealBoard(rng),
    // Tiles already woven in an accepted word (gold in the render).
    wovenTiles: new Set(),
    usedWords: new Set(),
    found: [],
    path: [],
    score: 0,
    chain: 0,
    bestChain: 0,
    // The tile the next word must start on, or null for "anywhere".
    threadTile: null,
    loomLetters: 0,
    goldenLeft: 0,
    timeLeft: ROUND_SECONDS,
    over: false,
    // Last feedback shown under the board: { text, good }.
    message: { text: 'Spell a word — click tiles, then WEAVE.', good: true },
    lastGain: 0,
    lastWord: '',
  };
  return world;
}

/** Points for a word: base by length, chain multiplier, woven-tile bonus, golden x2. */
export function scoreWord(world, word, path) {
  const base = BASE_POINTS[Math.min(word.length, 8)] ?? BASE_POINTS[8];
  let woven = 0;
  for (const tile of path) if (world.wovenTiles.has(tile)) woven++;
  const mult = chainMultiplier(world.chain + 1) * (world.goldenLeft > 0 ? 2 : 1);
  return (base + woven * WOVEN_TILE_BONUS) * mult;
}

function setMessage(world, text, good) {
  world.message = { text, good };
}

/**
 * Try to weave the current path. Returns an event mask.
 * Rejections explain themselves in world.message so the player learns the rules.
 */
export function submitPath(world) {
  const path = world.path;
  const word = wordOfPath(world.letters, path);
  world.path = [];
  if (path.length < MIN_WORD) {
    setMessage(world, `Too short — words need ${MIN_WORD} letters or more.`, false);
    return EVENT_REJECT;
  }
  if (world.threadTile !== null && path[0] !== world.threadTile) {
    setMessage(world, 'Follow the thread — start on the glowing tile.', false);
    return EVENT_REJECT;
  }
  if (!isWord(word)) {
    setMessage(world, `"${word}" is not in the loom's dictionary.`, false);
    return EVENT_REJECT;
  }
  if (world.usedWords.has(word)) {
    setMessage(world, `"${word}" is already woven. Find a new word.`, false);
    return EVENT_REJECT;
  }
  const gain = scoreWord(world, word, path);
  world.score += gain;
  world.lastGain = gain;
  world.lastWord = word;
  world.usedWords.add(word);
  world.found.push({ word, gain });
  for (const tile of path) world.wovenTiles.add(tile);
  world.threadTile = path[path.length - 1];
  world.chain += 1;
  if (world.chain > world.bestChain) world.bestChain = world.chain;
  const wasGolden = world.goldenLeft > 0;
  world.loomLetters += word.length;
  let events = EVENT_WOVEN;
  if (world.loomLetters >= LOOM_FILL_LETTERS) {
    world.loomLetters = 0;
    world.goldenLeft = GOLDEN_SECONDS;
    events |= EVENT_GOLDEN;
  }
  const mult = chainMultiplier(world.chain) * (wasGolden ? 2 : 1);
  let msg = `"${word}" woven! +${gain} points${mult > 1 ? ` (x${mult})` : ''}${events & EVENT_GOLDEN ? ' — GOLDEN THREAD! Double points!' : ''}`;
  if (autopilotPick(world) === null) msg += ' No word starts here — press N to snip.';
  setMessage(world, msg, true);
  return events;
}

/** Snip the thread: the next word may start anywhere, but the chain resets. */
export function snipThread(world) {
  if (world.threadTile === null) return;
  world.threadTile = null;
  world.chain = 0;
  setMessage(world, 'Thread snipped — start anywhere, chain broken.', true);
}

/** Advance the clock by dt seconds. Returns EVENT_OVER when the round ends. */
export function stepWorld(world, dt) {
  if (world.over) return EVENT_NONE;
  world.timeLeft -= dt;
  if (world.goldenLeft > 0) world.goldenLeft = Math.max(0, world.goldenLeft - dt);
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    world.over = true;
    world.path = [];
    return EVENT_OVER;
  }
  return EVENT_NONE;
}

/** The best word found this round (by points), or null. */
export function bestWord(world) {
  let best = null;
  for (const entry of world.found) {
    if (best === null || entry.gain > best.gain) best = entry;
  }
  return best;
}

/** The autopilot's pick: the best-scoring word on the board from the thread tile. */
export function autopilotPick(world) {
  const words = findWords(world.letters, WORD_SET, world.threadTile);
  const fresh = words.filter((w) => !world.usedWords.has(w.word));
  if (fresh.length === 0) return null;
  fresh.sort((a, b) => {
    const sa = scoreWord(world, a.word, a.path);
    const sb = scoreWord(world, b.word, b.path);
    return sb - sa || b.word.length - a.word.length;
  });
  return fresh[0];
}
