import './gamepad-controls.css';
import { createPadReader, menuDirection } from './gamepad-input.js';
import { createPadMenu } from './gamepad-menu.js';

const worldButtons = new Map([[0, 'interact'], [2, 'inspect'], [3, 'seeds'], [4, 'toolPrev'], [5, 'toolNext'],
  [8, 'map'], [9, 'book'], [11, 'options'], [12, 'wildlife'], [13, 'talk'], [14, 'quick'], [15, 'careGroup']]);
const down = (mask, button) => Boolean(mask & (1 << button));

function controllerLabels(id = '') {
  if (/dualsense|dualshock|playstation|sony|054c/i.test(id)) return ['×', '○', '□', '△', '공유', '옵션'];
  if (/nintendo|switch|057e/i.test(id)) return ['B', 'A', 'Y', 'X', '−', '+'];
  return ['A', 'B', 'X', 'Y', 'View', 'Menu'];
}

function makeHints(doc) {
  const originals = new Map();
  let last = null, menuHint;
  function show(id) {
    const labels = controllerLabels(id);
    if (last === labels.join('|')) return;
    last = labels.join('|');
    doc.documentElement.classList.remove('using-keyboard-mouse');
    doc.documentElement.classList.add('using-gamepad');
    const [ok, back, inspect, seeds, map, book] = labels;
    doc.documentElement.style.setProperty('--care-pad-hint','"오른쪽 스틱 회전 · 트리거 확대 · '+inspect+' 범위 · '+back+' 뒤로"');
    doc.documentElement.style.setProperty('--care-pad-ground-hint','"십자키 조준 · '+ok+' 흙 선택 · '+back+' 취소"');
    const changes = [['#speak kbd', '↓'], ['#quick-work kbd','←'], ['#world-care-select kbd','→'],
      ['[data-wildlife=record] kbd',ok], ['[data-wildlife=close] kbd',back],
      ['nav [data-panel=map] kbd', map], ['nav [data-panel=book] kbd', book], ['.hotbar [data-panel=seeds] kbd', seeds]];
    for (const [selector, text] of changes) {
      const el = doc.querySelector(selector);
      if (el) { if (!originals.has(el)) originals.set(el, el.textContent); el.textContent = text; }
    }
    for (const key of doc.querySelectorAll('[data-placement-binding]')) {
      key.textContent = key.dataset.placementBinding === 'confirm' ? ok : back;
    }
    if (!menuHint) {
      const heading = doc.querySelector('#panel .sheet-heading > div');
      if (heading) {
        menuHint = doc.createElement('div');
        menuHint.className = 'gamepad-menu-guide';
        heading.append(menuHint);
      }
    }
    if (menuHint) menuHint.textContent = '십자키 이동 · ' + ok + ' 선택 · ' + back + ' 뒤로';
  }
  function hide() {
    if (last === null) return;
    last = null; doc.documentElement.classList.remove('using-gamepad');doc.documentElement.style.removeProperty('--care-pad-hint');
    doc.documentElement.style.removeProperty('--care-pad-ground-hint');
    for (const [el, text] of originals) el.textContent = text;
    originals.clear();
  }
  return { show, hide, dispose() { hide(); menuHint?.remove(); } };
}

/** Poll in the game's existing animation frame, including while a menu is open. */
export function setupGamepad({ move, look, zoom, action, enabled = () => true }, host = window) {
  const doc = host.document, nav = host.navigator;
  const reader = createPadReader(), menus = createPadMenu(doc), hints = makeHints(doc);
  const events = new AbortController(), options = { signal: events.signal };
  let disposed = false, blurred = false, suspended = false, retryIn = 0;
  let lastX = 0, lastY = 0, lastRun = false, modal = null;
  let heldDir = null, repeatIn = 0, blockStick = false, resumeNeutral = false;
  function vector(x, y, run) {
    if (x === lastX && y === lastY && run === lastRun) return;
    lastX = x; lastY = y; lastRun = run; move(x, y, run);
  }
  function reset() {
    reader.reset(); menus.reset(); hints.hide(); vector(0, 0, false);
    modal = null; heldDir = null; repeatIn = 0; blockStick = false; resumeNeutral = false;
  }
  host.addEventListener('blur', () => { blurred = true; reset(); }, options);
  host.addEventListener('focus', () => { blurred = false; retryIn = 0; }, options);
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) reset(); else retryIn = 0; }, options);
  // Menu navigation can send an arrow to the soil reticle using the current pad.
  doc.addEventListener('keydown', e => {
    if (!e.isTrusted) return;
    reset();
    if (!e.target.matches?.('input,textarea,select,[contenteditable]')) doc.documentElement.classList.add('using-keyboard-mouse');
  }, { ...options, capture: true });
  doc.addEventListener('pointerdown', e => {
    reset();
    if (e.pointerType) doc.documentElement.classList.toggle('using-keyboard-mouse',e.pointerType==='mouse');
  }, { ...options, capture: true });
  host.addEventListener('gamepadconnected', () => { retryIn = 0; }, options);
  host.addEventListener('gamepaddisconnected', e => { reader.disconnect(e.gamepad.index); }, options);

  function navigate(dialog, state, dt) {
    vector(0, 0, false);
    const dir = menuDirection(state);
    const placing=dialog.id==='pot-placer',care=dialog.classList.contains('plant-care');
    const moveSelection=direction=>placing?dialog.querySelector('[data-nudge="'+direction+'"]')?.click():menus.move(dialog,direction);
    if (modal !== dialog) {
      modal = dialog;
      const freshArrow=Boolean(state.pressed & (15 << 12));
      blockStick = Boolean(dir) && !freshArrow; heldDir = null;
    }
    if(!placing)menus.prepare(dialog);
    if (down(state.pressed, 1) || down(state.pressed, 8) || down(state.pressed, 9)) {
      if(placing)dialog.querySelector('[data-place-pot=back]').click();
      else if(care)dialog.dispatchEvent(new Event('cancel',{cancelable:true}));
      else menus.back(dialog,down(state.pressed,1));
      return;
    }
    if(care&&down(state.pressed,2)){dialog.querySelector('[data-care="scope"]')?.click();return;}
    if(care&&down(state.pressed,11)){dialog.querySelector('[data-care="center"]')?.click();return;}
    if (down(state.pressed, 0)) {
      if(placing)dialog.querySelector('[data-place-pot=confirm]:not(:disabled)')?.click();else menus.confirm(dialog);return;
    }
    if (!placing && (down(state.pressed, 4) || down(state.pressed, 5))) { menus.move(dialog, down(state.pressed, 5) ? 'next' : 'previous'); return; }
    if (!dir) { heldDir = null; blockStick = false; }
    if (!blockStick && dir) {
      if (heldDir !== dir) { heldDir = dir; repeatIn = .37; moveSelection(dir); }
      else {
        repeatIn -= dt;
        if (repeatIn <= 0) { repeatIn = .13; moveSelection(dir); }
      }
    }
    if (care || dialog.matches('.world-photo')) {
      if (state.axes[2] || state.axes[3]) look(state.axes[2] * dt * 315, state.axes[3] * dt * 245);
      if (state.zoom) zoom(state.zoom * dt * 5.2);
    }
  }

  function update(seconds) {
    if (disposed) return;
    const dt = Number.isFinite(seconds) ? Math.max(0, Math.min(seconds, .13)) : 0;
    if (!enabled() || doc.hidden || blurred) {
      if (!suspended) reset();
      suspended = true; return;
    }
    suspended = false;
    if (typeof nav.getGamepads !== 'function') return;
    if (retryIn > 0) { retryIn -= dt; return; }
    let pads;
    try { pads = nav.getGamepads(); }
    catch { reset(); retryIn = 2; return; }

    const state = reader.poll(pads);
    if (!state) { vector(0, 0, false); hints.hide(); modal = null; menus.reset(); return; }
    hints.show(state.id);
    const dialog = menus.openDialog();
    if (dialog) { navigate(dialog, state, dt); return; }
    if (modal) { modal = null; menus.reset(); heldDir = null; resumeNeutral = true; }
    if (resumeNeutral) {
      if (state.axes.some(value => value !== 0) || state.zoom !== 0) return;
      resumeNeutral = false;
    }
    vector(state.axes[0], state.axes[1], down(state.buttons, 10));
    if (state.axes[2] || state.axes[3]) look(state.axes[2] * dt * 315, state.axes[3] * dt * 245);
    if (state.zoom) zoom(state.zoom * dt * 5.2);
    if (down(state.pressed, 1)) {
      if (action('back') === true) return;
      doc.querySelector('#order-pill:not([hidden])')?.click();
    }
    for (const [button, name] of worldButtons) if (down(state.pressed, button)) { action(name); break; }
  }
  return { update, reset, dispose() { if (!disposed) { disposed = true; reset(); hints.dispose(); events.abort(); } } };
}
