// Letter Loom — the screenshot scenes behind ?shot=start|play|end.
// Each one plays the real rules forward from a fresh world, steered by the
// autopilot (always the best-scoring word the board holds), so the frame is
// what a real round looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER, autopilotPick, snipThread, stepWorld, submitPath } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 42;
const END_LIMIT_SECONDS = 600;
/** The autopilot weaves one word every 2 seconds of play, as a player would. */
const PICK_EVERY_STEPS = 120;

/** Weave the autopilot's best word into the world, snipping when stuck. */
function weaveBest(world) {
  let pick = autopilotPick(world);
  if (pick === null && world.threadTile !== null) {
    snipThread(world);
    pick = autopilotPick(world);
  }
  if (pick === null) return;
  world.path = pick.path.slice();
  submitPath(world);
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const steps = Math.floor(limit / STEP);
  for (let index = 0; index < steps; index += 1) {
    if (world.over) break;
    if (index % PICK_EVERY_STEPS === 0) weaveBest(world);
    if (stepWorld(world, STEP) & EVENT_OVER) break;
  }
  const over = world.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.score };
}
