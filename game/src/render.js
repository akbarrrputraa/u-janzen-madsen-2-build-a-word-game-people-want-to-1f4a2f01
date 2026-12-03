// Letter Loom — the renderer: one canvas paints every screen.
// Title shows the rules, play shows the board with its golden thread, the
// loom meter and the words already woven; game over shows the round's story.
import { GRID_COLS, GRID_ROWS, LOOM_FILL_LETTERS, MIN_WORD, ROUND_SECONDS, chainMultiplier } from './config.js';
import { neighbours } from './grid.js';
import { bestWord } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const INK = '#f5eeda';
const DIM = '#b9aed6';
const GOLD = '#f2b705';
const CORAL = '#ff6b6b';
const GREEN = '#4ade80';
const TILE = '#f5eeda';
const TILE_INK = '#241d45';
const WOVEN = '#f2b705';
const PANEL = 'rgba(255,255,255,0.06)';
const PANEL_LINE = 'rgba(245,238,218,0.18)';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitFont(ctx, text, maxWidth, startSize, weight = '700') {
  let size = startSize;
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  while (size > 10 && ctx.measureText(text).width > maxWidth) {
    size -= 1;
    ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  }
  return size;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let layout = null;

  function computeLayout() {
    const w = canvas.width;
    const h = canvas.height;
    const hudH = 86;
    const boardSize = Math.min(w - 420, h - hudH - 120);
    const boardX = Math.floor((w - 300 - boardSize) / 2) + 10;
    const boardY = hudH + 14;
    const gap = 10;
    const tile = Math.floor((boardSize - gap * (GRID_COLS - 1)) / GRID_COLS);
    const panelX = boardX + boardSize + 24;
    const panelW = w - panelX - 20;
    layout = { w, h, hudH, boardX, boardY, boardSize, tile, gap, panelX, panelW };
    return layout;
  }

  /** Canvas pixels to a tile index, or -1 outside the board. */
  function tileAt(x, y) {
    const L = layout ?? computeLayout();
    const col = Math.floor((x - L.boardX) / (L.tile + L.gap));
    const row = Math.floor((y - L.boardY) / (L.tile + L.gap));
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return -1;
    const withinX = x - L.boardX - col * (L.tile + L.gap);
    const withinY = y - L.boardY - row * (L.tile + L.gap);
    if (withinX > L.tile || withinY > L.tile) return -1;
    return row * GRID_COLS + col;
  }

  function tileCenter(index) {
    const L = layout;
    const col = index % GRID_COLS;
    const row = Math.floor(index / GRID_COLS);
    return {
      x: L.boardX + col * (L.tile + L.gap) + L.tile / 2,
      y: L.boardY + row * (L.tile + L.gap) + L.tile / 2,
    };
  }

  function drawBackground(time) {
    const L = layout;
    const grad = ctx.createLinearGradient(0, 0, 0, L.h);
    grad.addColorStop(0, '#241d45');
    grad.addColorStop(1, '#120e26');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, L.w, L.h);
    // Faint woven threads across the background.
    ctx.strokeStyle = 'rgba(242,183,5,0.05)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const y = 60 + i * 170 + Math.sin(time / 900 + i) * 8;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(L.w * 0.3, y - 24, L.w * 0.7, y + 24, L.w, y);
      ctx.stroke();
    }
  }

  function drawHud(world, best) {
    const L = layout;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = GOLD;
    ctx.font = "700 30px Georgia, 'Times New Roman', serif";
    ctx.fillText('LETTER LOOM', 24, 44);
    ctx.fillStyle = DIM;
    ctx.font = "400 15px Georgia, 'Times New Roman', serif";
    ctx.fillText('weave words · chain the thread', 24, 68);

    // Score (left-centre) and best.
    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.font = "700 34px Georgia, 'Times New Roman', serif";
    ctx.fillText(String(world.score), L.w / 2 - 130, 46);
    ctx.fillStyle = DIM;
    ctx.font = "400 13px Georgia, 'Times New Roman', serif";
    ctx.fillText(`SCORE · best ${best}`, L.w / 2 - 130, 68);

    // Timer bar.
    const barX = L.w / 2 - 40;
    const barW = 260;
    const frac = Math.max(0, world.timeLeft / ROUND_SECONDS);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, barX, 22, barW, 16, 8);
    ctx.fill();
    ctx.fillStyle = frac < 0.2 ? CORAL : GOLD;
    if (frac > 0) {
      roundRect(ctx, barX, 22, Math.max(16, barW * frac), 16, 8);
      ctx.fill();
    }
    ctx.fillStyle = INK;
    ctx.font = "700 20px Georgia, 'Times New Roman', serif";
    ctx.fillText(`${Math.ceil(world.timeLeft)}s`, barX + barW / 2, 62);

    // Chain.
    ctx.textAlign = 'right';
    ctx.fillStyle = world.chain >= 3 ? GOLD : INK;
    ctx.font = "700 30px Georgia, 'Times New Roman', serif";
    ctx.fillText(`CHAIN ${world.chain}`, L.w - 24, 44);
    ctx.fillStyle = DIM;
    ctx.font = "400 13px Georgia, 'Times New Roman', serif";
    const mult = chainMultiplier(Math.max(1, world.chain));
    ctx.fillText(`chain · x${mult} points`, L.w - 24, 68);
  }

  function drawBoard(world, screen) {
    const L = layout;
    const inPath = new Set(world.path);
    for (let i = 0; i < world.letters.length; i++) {
      const col = i % GRID_COLS;
      const row = Math.floor(i / GRID_COLS);
      const x = L.boardX + col * (L.tile + L.gap);
      const y = L.boardY + row * (L.tile + L.gap);
      const isThread = world.threadTile === i;
      const isWoven = world.wovenTiles.has(i);
      const isPicked = inPath.has(i);
      ctx.fillStyle = isPicked ? GOLD : isWoven ? '#e8c85a' : TILE;
      roundRect(ctx, x, y, L.tile, L.tile, 12);
      ctx.fill();
      if (isThread) {
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = 4;
        roundRect(ctx, x - 3, y - 3, L.tile + 6, L.tile + 6, 14);
        ctx.stroke();
        ctx.fillStyle = GOLD;
        ctx.beginPath();
        ctx.arc(x + L.tile - 10, y + 12, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      if (isPicked) {
        ctx.strokeStyle = '#8a6d00';
        ctx.lineWidth = 2;
        roundRect(ctx, x + 2, y + 2, L.tile - 4, L.tile - 4, 10);
        ctx.stroke();
      }
      ctx.fillStyle = isPicked ? '#241d45' : TILE_INK;
      const size = fitFont(ctx, world.letters[i], L.tile - 18, Math.floor(L.tile * 0.52));
      ctx.font = `700 ${size}px Georgia, 'Times New Roman', serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(world.letters[i], x + L.tile / 2, y + L.tile / 2 + 2);
      ctx.textBaseline = 'alphabetic';
    }
    // The path's connecting thread.
    if (world.path.length > 1) {
      ctx.strokeStyle = '#241d45';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      world.path.forEach((tile, n) => {
        const c = tileCenter(tile);
        if (n === 0) ctx.moveTo(c.x, c.y);
        else ctx.lineTo(c.x, c.y);
      });
      ctx.stroke();
    }
    // Current word under the board.
    const word = world.path.map((i) => world.letters[i]).join('');
    const wordY = L.boardY + L.boardSize + 34;
    ctx.textAlign = 'center';
    ctx.fillStyle = word.length > 0 ? GOLD : DIM;
    const wsize = fitFont(ctx, word || '—', L.boardSize, 34);
    ctx.font = `700 ${wsize}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(word || '—', L.boardX + L.boardSize / 2, wordY);
    ctx.fillStyle = world.message.good ? GREEN : CORAL;
    ctx.font = "400 16px Georgia, 'Times New Roman', serif";
    ctx.fillText(world.message.text, L.boardX + L.boardSize / 2, wordY + 28);
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(18,14,38,0.72)';
      ctx.fillRect(0, 0, L.w, L.h);
      ctx.fillStyle = INK;
      ctx.font = "700 44px Georgia, 'Times New Roman', serif";
      ctx.fillText('PAUSED', L.w / 2, L.h / 2 - 10);
      ctx.fillStyle = DIM;
      ctx.font = "400 18px Georgia, 'Times New Roman', serif";
      ctx.fillText('Press P to keep weaving', L.w / 2, L.h / 2 + 28);
    }
  }

  function drawSidePanel(world) {
    const L = layout;
    const x = L.panelX;
    const w = L.panelW;
    // Loom meter.
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = "700 18px Georgia, 'Times New Roman', serif";
    ctx.fillText('THE LOOM', x, L.boardY + 20);
    const meterY = L.boardY + 32;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    roundRect(ctx, x, meterY, w, 14, 7);
    ctx.fill();
    const fillFrac = world.loomLetters / LOOM_FILL_LETTERS;
    if (fillFrac > 0) {
      ctx.fillStyle = GOLD;
      roundRect(ctx, x, meterY, Math.max(14, w * fillFrac), 14, 7);
      ctx.fill();
    }
    ctx.fillStyle = world.goldenLeft > 0 ? GOLD : DIM;
    ctx.font = "700 15px Georgia, 'Times New Roman', serif";
    ctx.fillText(
      world.goldenLeft > 0 ? `✦ GOLDEN THREAD ${Math.ceil(world.goldenLeft)}s — points x2` : `${world.loomLetters}/${LOOM_FILL_LETTERS} letters to a Golden Thread`,
      x,
      meterY + 36,
    );
    ctx.fillStyle = DIM;
    ctx.font = "400 14px Georgia, 'Times New Roman', serif";
    ctx.fillText('Each word fills the loom.', x, meterY + 58);

    // Thread rule reminder.
    ctx.fillStyle = PANEL;
    roundRect(ctx, x, meterY + 76, w, 64, 10);
    ctx.fill();
    ctx.strokeStyle = PANEL_LINE;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = "700 15px Georgia, 'Times New Roman', serif";
    ctx.fillText(world.threadTile === null ? 'Start anywhere.' : 'Follow the thread:', x + 12, meterY + 102);
    ctx.fillStyle = DIM;
    ctx.font = "400 14px Georgia, 'Times New Roman', serif";
    ctx.fillText(
      world.threadTile === null ? 'Your first word can begin on any tile.' : 'Your next word must start on the glowing tile.',
      x + 12,
      meterY + 124,
    );

    // Woven words.
    const listY = meterY + 168;
    ctx.fillStyle = INK;
    ctx.font = "700 18px Georgia, 'Times New Roman', serif";
    ctx.fillText(`WOVEN WORDS (${world.found.length})`, x, listY);
    ctx.font = "400 16px Georgia, 'Times New Roman', serif";
    const shown = world.found.slice(-9);
    shown.forEach((entry, n) => {
      const y = listY + 26 + n * 24;
      ctx.fillStyle = INK;
      ctx.fillText(entry.word, x, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = GOLD;
      ctx.fillText(`+${entry.gain}`, x + w, y);
      ctx.textAlign = 'left';
    });
    if (world.found.length === 0) {
      ctx.fillStyle = DIM;
      ctx.fillText('No words yet — weave your first!', x, listY + 26);
    }
  }

  function drawTitle(world) {
    const L = layout;
    ctx.textAlign = 'center';
    ctx.fillStyle = GOLD;
    ctx.font = "700 72px Georgia, 'Times New Roman', serif";
    ctx.fillText('LETTER LOOM', L.w / 2, 150);
    ctx.fillStyle = INK;
    ctx.font = "400 24px Georgia, 'Times New Roman', serif";
    ctx.fillText('Weave words. Chain the thread. Fill the loom.', L.w / 2, 192);

    // How-to-play panel.
    const panelW = 760;
    const panelX = (L.w - panelW) / 2;
    const panelY = 230;
    const panelH = 330;
    ctx.fillStyle = PANEL;
    roundRect(ctx, panelX, panelY, panelW, panelH, 16);
    ctx.fill();
    ctx.strokeStyle = PANEL_LINE;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = GOLD;
    ctx.font = "700 20px Georgia, 'Times New Roman', serif";
    ctx.fillText('HOW TO PLAY', panelX + 28, panelY + 38);
    const rules = [
      '1 · Click or drag across touching tiles to spell a word (3–8 letters).',
      '2 · Press Enter or WEAVE to weave it. Real words only — the loom knows.',
      '3 · THE THREAD: your next word must start on the glowing tile,',
      '      the last tile of the word you just wove. Chains multiply points.',
      '4 · Woven tiles stay gold: reuse them for +10 points each.',
      '5 · Weave 24 letters to fill the loom — a GOLDEN THREAD doubles',
      '      every point for 15 seconds. You have 90 seconds. N snips the',
      '      thread (chain resets), P pauses, Backspace clears a word.',
    ];
    ctx.fillStyle = INK;
    ctx.font = "400 18px Georgia, 'Times New Roman', serif";
    rules.forEach((line, n) => ctx.fillText(line, panelX + 28, panelY + 72 + n * 26));
    ctx.fillStyle = DIM;
    ctx.font = "400 15px Georgia, 'Times New Roman', serif";
    ctx.fillText('Longer words pay more: 3 letters 30 · 4 letters 50 · 5 letters 80 · 6 letters 120 · 7 letters 170 · 8 letters 250.', panelX + 28, panelY + 300);

    ctx.textAlign = 'center';
    ctx.fillStyle = GOLD;
    ctx.font = "700 26px Georgia, 'Times New Roman', serif";
    ctx.fillText('Click a tile or press Enter to start weaving', L.w / 2, panelY + panelH + 48);
  }

  function drawOver(world, best) {
    const L = layout;
    ctx.textAlign = 'center';
    ctx.fillStyle = GOLD;
    ctx.font = "700 52px Georgia, 'Times New Roman', serif";
    ctx.fillText('TIME’S UP — THE LOOM RESTS', L.w / 2, 118);
    ctx.fillStyle = INK;
    ctx.font = "700 76px Georgia, 'Times New Roman', serif";
    ctx.fillText(String(world.score), L.w / 2, 205);
    ctx.fillStyle = DIM;
    ctx.font = "400 20px Georgia, 'Times New Roman', serif";
    ctx.fillText('points', L.w / 2, 236);

    const bw = bestWord(world);
    const stats = [
      `Words woven: ${world.found.length}`,
      `Best chain: ${world.bestChain} in a row`,
      `Longest word: ${world.found.reduce((m, e) => (e.word.length > m.length ? e.word : m), '') || '—'}`,
      `Best word: ${bw ? `${bw.word} (+${bw.gain})` : '—'}`,
      `Best score: ${best}`,
    ];
    const panelW = 560;
    const panelX = (L.w - panelW) / 2;
    const panelY = 258;
    ctx.fillStyle = PANEL;
    roundRect(ctx, panelX, panelY, panelW, 168, 16);
    ctx.fill();
    ctx.strokeStyle = PANEL_LINE;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = "400 19px Georgia, 'Times New Roman', serif";
    stats.forEach((line, n) => ctx.fillText(line, L.w / 2, panelY + 34 + n * 28));

    const top = [...world.found].sort((a, b) => b.gain - a.gain).slice(0, 5);
    ctx.fillStyle = GOLD;
    ctx.font = "700 18px Georgia, 'Times New Roman', serif";
    ctx.fillText('TOP WEAVES', L.w / 2, 462);
    ctx.fillStyle = INK;
    ctx.font = "400 18px Georgia, 'Times New Roman', serif";
    top.forEach((entry, n) => ctx.fillText(`${n + 1}. ${entry.word}  +${entry.gain}`, L.w / 2, 492 + n * 27));
    ctx.fillStyle = DIM;
    ctx.font = "400 18px Georgia, 'Times New Roman', serif";
    ctx.fillText('Press Enter to weave again', L.w / 2, 640);
  }

  function draw(world, screen, best) {
    const dpr = 1;
    void dpr;
    computeLayout();
    drawBackground(0); // fixed waves, so a screenshot is the same every run
    if (screen === SCREEN_TITLE) {
      drawTitle(world);
      return;
    }
    drawHud(world, best);
    if (screen === SCREEN_OVER) {
      drawOver(world, best);
      return;
    }
    drawBoard(world, screen);
    drawSidePanel(world);
  }

  return { draw, tileAt };
}
