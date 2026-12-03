// Letter Loom — configuration: one place for every number the game plays by.
// The loom is a 5x5 board. A round lasts 90 seconds. Words are 3 to 8 letters.
// The twist: after a word is woven, the next word must start on its last tile —
// the golden thread. Snipping the thread costs the chain, not points.
export const GRID_COLS = 5;
export const GRID_ROWS = 5;
export const MIN_WORD = 3;
export const MAX_WORD = 8;
export const ROUND_SECONDS = 90;
export const STEP = 1 / 60;

/** Base points by word length. Longer words pay much better than short ones. */
export const BASE_POINTS = { 3: 30, 4: 50, 5: 80, 6: 120, 7: 170, 8: 250 };
/** Extra points for each tile in the word that was already woven once. */
export const WOVEN_TILE_BONUS = 10;
/** Chain multiplier: the chain is how many words in a row started on the thread. */
export function chainMultiplier(chain) {
  if (chain >= 5) return 3;
  if (chain >= 3) return 2;
  return 1;
}
/** Letters woven to fill the loom and start a Golden Thread. */
export const LOOM_FILL_LETTERS = 24;
/** How long a Golden Thread lasts, in seconds: every point doubled. */
export const GOLDEN_SECONDS = 15;

/** Letter frequencies for filling the board (English, weighted). */
export const LETTER_BAG =
  'EEEEEEEEEEEEAAAAAAAAAIIIIIIIIIOOOOOOOONNNNNNRRRRRRTTTTTTLLLLSSSSUUUUDDDDGGGBBCCMMPPFFHHVVWWYYKJXQZ';

/** The board is seeded with this many dictionary words laid along paths, so a round always has words to find. */
export const SEED_WORDS = 3;

export const BEST_KEY = 'letter-loom-best';
