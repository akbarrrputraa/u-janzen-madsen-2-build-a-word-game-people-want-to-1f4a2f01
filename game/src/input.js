// Letter Loom — input: pointer and keyboard, translated into tile picks.
// Click or drag across adjacent tiles to build a word; Enter weaves it,
// Backspace clears it, N snips the thread, P pauses, Esc clears or pauses.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_CLEAR = 'clear';
export const ACTION_SNIP = 'snip';
export const ACTION_PAUSE = 'pause';

/**
 * Wire up the canvas. `tileAt(x, y)` maps canvas pixels to a tile index (-1
 * outside the board); `pickTile(index)` is called for each tile the pointer
 * touches while building a word; `onAction(action)` for buttons and keys.
 * Returns a detach function.
 */
export function createInput(canvas, tileAt, pickTile, onAction) {
  let dragging = false;

  function tileFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    return tileAt(x, y);
  }

  function pointerDown(event) {
    event.preventDefault();
    dragging = true;
    const tile = tileFromEvent(event);
    if (tile >= 0) pickTile(tile);
  }

  function pointerMove(event) {
    if (!dragging) return;
    event.preventDefault();
    const tile = tileFromEvent(event);
    if (tile >= 0) pickTile(tile);
  }

  function pointerUp() {
    dragging = false;
  }

  function keyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      onAction(ACTION_CONFIRM);
    } else if (event.key === 'Backspace') {
      event.preventDefault();
      onAction(ACTION_CLEAR);
    } else if (event.key === 'Escape') {
      onAction(ACTION_CLEAR);
    } else if (event.key === 'n' || event.key === 'N') {
      onAction(ACTION_SNIP);
    } else if (event.key === 'p' || event.key === 'P') {
      onAction(ACTION_PAUSE);
    }
  }

  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  window.addEventListener('pointerup', pointerUp);
  window.addEventListener('keydown', keyDown);

  return () => {
    canvas.removeEventListener('pointerdown', pointerDown);
    canvas.removeEventListener('pointermove', pointerMove);
    window.removeEventListener('pointerup', pointerUp);
    window.removeEventListener('keydown', keyDown);
  };
}
