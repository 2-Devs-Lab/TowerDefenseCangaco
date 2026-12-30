/**
 * Controle (Xbox/PlayStation/Steam Deck) sem dependências.
 * D-pad/analógico navega pelos botões visíveis; A confirma, B volta,
 * X chama o herói, Y inicia a onda, Start pausa e Back esconde menus.
 */
const BUTTON_ACTIONS = new Map([
  [0, 'confirm'],
  [1, 'back'],
  [2, 'hero'],
  [3, 'wave'],
  [4, 'previous'],
  [5, 'next'],
  [8, 'menus'],
  [9, 'pause'],
  [12, 'up'],
  [13, 'down'],
  [14, 'left'],
  [15, 'right'],
]);

export function gamepadActions(previous = [], gamepad) {
  if (!gamepad?.buttons) return [];
  const actions = [];
  gamepad.buttons.forEach((button, index) => {
    if (button?.pressed && !previous[index] && BUTTON_ACTIONS.has(index)) {
      actions.push(BUTTON_ACTIONS.get(index));
    }
  });
  const [x = 0, y = 0] = gamepad.axes || [];
  const previousAxes = previous.axes || [0, 0];
  if (Math.abs(x) > 0.65 && Math.abs(previousAxes[0] || 0) <= 0.65) {
    actions.push(x > 0 ? 'right' : 'left');
  }
  if (Math.abs(y) > 0.65 && Math.abs(previousAxes[1] || 0) <= 0.65) {
    actions.push(y > 0 ? 'down' : 'up');
  }
  return actions;
}

function visibleFocusable(documentLike) {
  return [
    ...documentLike.querySelectorAll(
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    ),
  ].filter((el) => {
    const rect = el.getBoundingClientRect?.();
    const style = documentLike.defaultView?.getComputedStyle?.(el);
    return (
      rect?.width > 0 &&
      rect?.height > 0 &&
      style?.visibility !== 'hidden' &&
      style?.display !== 'none'
    );
  });
}

function moveFocus(documentLike, direction) {
  const items = visibleFocusable(documentLike);
  if (!items.length) return false;
  const current = documentLike.activeElement;
  const index = items.indexOf(current);
  if (index === -1) {
    (items.find((el) => el.classList?.contains('primary')) || items[0]).focus();
    return true;
  }
  const rect = current.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const candidates = items
    .filter((el) => el !== current)
    .map((el) => {
      const r = el.getBoundingClientRect();
      const dx = r.left + r.width / 2 - cx;
      const dy = r.top + r.height / 2 - cy;
      const aligned = direction === 'left' || direction === 'right' ? Math.abs(dy) : Math.abs(dx);
      const forward =
        direction === 'left' ? -dx : direction === 'right' ? dx : direction === 'up' ? -dy : dy;
      return { el, forward, score: forward + aligned * 2 };
    })
    .filter((item) => item.forward > 4)
    .sort((a, b) => a.score - b.score);
  const next =
    candidates[0]?.el ||
    items[
      (index + (direction === 'up' || direction === 'left' ? -1 : 1) + items.length) % items.length
    ];
  next.focus();
  next.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  return true;
}

function dispatchKey(windowLike, key, code = key) {
  windowLike.dispatchEvent(new windowLike.KeyboardEvent('keydown', { key, code, bubbles: true }));
}

export function installGamepadSupport({ windowLike, documentLike, onAction } = {}) {
  const win = windowLike || (typeof window !== 'undefined' ? window : undefined);
  const doc = documentLike || win?.document;
  if (!win?.navigator?.getGamepads || !doc) return () => {};
  let previous = [];
  let frame = 0;
  let stopped = false;
  let towerShortcut = 1;

  const handle = (action) => {
    onAction?.(action);
    if (['up', 'down', 'left', 'right'].includes(action)) moveFocus(doc, action);
    else if (action === 'confirm') {
      const active = doc.activeElement;
      if (active && active !== doc.body && typeof active.click === 'function') active.click();
      else moveFocus(doc, 'down');
    } else if (action === 'back') dispatchKey(win, 'Escape');
    else if (action === 'hero') dispatchKey(win, 'g', 'KeyG');
    else if (action === 'wave') dispatchKey(win, 'n', 'KeyN');
    else if (action === 'menus') dispatchKey(win, 'h', 'KeyH');
    else if (action === 'pause') dispatchKey(win, ' ', 'Space');
    else if (action === 'previous' || action === 'next') {
      towerShortcut = ((towerShortcut - 1 + (action === 'next' ? 1 : 9)) % 10) + 1;
      dispatchKey(
        win,
        towerShortcut === 10 ? '0' : String(towerShortcut),
        `Digit${towerShortcut === 10 ? 0 : towerShortcut}`
      );
    }
  };

  const poll = () => {
    if (stopped) return;
    const gamepad = [...win.navigator.getGamepads()].find(Boolean);
    if (gamepad) {
      for (const action of gamepadActions(previous, gamepad)) handle(action);
      previous = gamepad.buttons.map((button) => Boolean(button.pressed));
      previous.axes = [...(gamepad.axes || [])];
    } else {
      previous = [];
    }
    frame = win.requestAnimationFrame(poll);
  };
  frame = win.requestAnimationFrame(poll);
  return () => {
    stopped = true;
    win.cancelAnimationFrame(frame);
  };
}
