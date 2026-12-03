// Letter Loom — boot and the one loop: input is read as it comes, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there.
// The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the board. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { neighbours } from './grid.js';
import { ACTION_CLEAR, ACTION_CONFIRM, ACTION_PAUSE, ACTION_SNIP, createInput } from './input.js';
import { EVENT_OVER, createWorld, snipThread, stepWorld, submitPath } from './world.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const weaveButton = document.getElementById('weave');
const clearButton = document.getElementById('clear');
const snipButton = document.getElementById('snip');

const world = createWorld(seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

/** A tile may join the word when it touches the last tile and is not in it yet. */
function pickTile(index) {
  if (screen !== SCREEN_PLAY) return;
  const path = world.path;
  if (path.length === 0) {
    // The first tile must be the thread tile, when one is set.
    if (world.threadTile !== null && index !== world.threadTile) {
      world.message = { text: 'Follow the thread — start on the glowing tile.', good: false };
      return;
    }
    path.push(index);
    return;
  }
  if (path.includes(index)) {
    // Tapping the last tile again backs up one step.
    if (path[path.length - 1] === index) path.pop();
    return;
  }
  if (!neighbours(path[path.length - 1]).includes(index)) return;
  path.push(index);
}

function weave() {
  if (screen !== SCREEN_PLAY) return;
  if (world.path.length === 0) return;
  submitPath(world);
  announce(world.message.text);
}

function clearWord() {
  if (screen !== SCREEN_PLAY) return;
  world.path = [];
}

let screen = SCREEN_TITLE;
let best = readBest();

function startGame() {
  const fresh = createWorld(Math.floor(Math.random() * 4294967296));
  world.letters = fresh.letters;
  world.wovenTiles = fresh.wovenTiles;
  world.usedWords = fresh.usedWords;
  world.found = fresh.found;
  world.path = fresh.path;
  world.score = fresh.score;
  world.chain = fresh.chain;
  world.bestChain = fresh.bestChain;
  world.threadTile = fresh.threadTile;
  world.loomLetters = fresh.loomLetters;
  world.goldenLeft = fresh.goldenLeft;
  world.timeLeft = fresh.timeLeft;
  world.over = fresh.over;
  world.message = { text: 'Spell a word — click tiles, then WEAVE.', good: true };
  world.lastGain = 0;
  world.lastWord = '';
  screen = SCREEN_PLAY;
  announce(`Playing. ${90} seconds — weave words!`);
}

function onAction(action) {
  if (action === ACTION_CONFIRM) {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
    else weave();
  } else if (action === ACTION_CLEAR) {
    clearWord();
  } else if (action === ACTION_SNIP) {
    if (screen === SCREEN_PLAY) snipThread(world);
  } else if (action === ACTION_PAUSE) {
    if (screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
    else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
  }
}

createInput(canvas, (x, y) => renderer.tileAt(x, y), pickTile, onAction);
weaveButton.addEventListener('click', () => onAction(ACTION_CONFIRM));
clearButton.addEventListener('click', () => onAction(ACTION_CLEAR));
snipButton.addEventListener('click', () => onAction(ACTION_SNIP));

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(320, Math.floor(rect.width * dpr));
  canvas.height = Math.max(320, Math.floor(rect.height * dpr));
}
window.addEventListener('resize', resize);
resize();

function runShot(name) {
  const scene = stageShot(name, world);
  screen = scene.screen;
  best = Math.max(readBest(), world.score);
  let painted = 0;
  function paint() {
    renderer.draw(world, screen, best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();
  const MAX_FRAME = 0.25;

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    if (screen === SCREEN_PLAY) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        if (stepWorld(world, STEP) & EVENT_OVER) {
          screen = SCREEN_OVER;
          if (world.score > best) {
            best = world.score;
            saveBest(best);
          }
          announce(`Time! You scored ${world.score} points.`);
          break;
        }
      }
    }
    renderer.draw(world, screen, best);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot !== null) runShot(shot);
else runGame();
