const groundAim = '.care-stage[data-mode="ground"][tabindex="0"]';
const selector = 'button:not(:disabled), input:not(:disabled):not([type=hidden]), select:not(:disabled), textarea:not(:disabled), a[href], details > summary, [data-pad-pan][tabindex="0"], [role=button][tabindex]:not([aria-disabled=true]), '+groundAim;
const closeSelectors = '[data-cmd=close], [data-photo=close], [data-obs=close], [aria-label="닫기"]';

function disclosed(el) {
  for(let closed=el.closest('details:not([open])');closed;closed=closed.parentElement?.closest('details:not([open])')){
    if(!closed.querySelector(':scope > summary')?.contains(el))return false;
  }
  return true;
}

function buttons(dialog) {
  return Array.from(dialog.querySelectorAll(selector)).filter(el => {
    if (el.closest('[hidden], [inert]') || el.getAttribute('aria-disabled') === 'true' || !disclosed(el)) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility === 'visible';
  });
}

export function spatialChoice(rects, index, direction) {
  const from = rects[index];
  if (!from) return -1;
  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'up' || direction === 'left' ? -1 : 1;
  const along = horizontal ? ['left', 'right'] : ['top', 'bottom'];
  const cross = horizontal ? ['top', 'bottom'] : ['left', 'right'];
  const mid = (r, axis) => (r[axis[0]] + r[axis[1]]) * .5;
  let best = -1, bestScore = Infinity;
  rects.forEach((r, i) => {
    const advance = (mid(r, along) - mid(from, along)) * sign;
    if (i === index || advance < 2) return;
    const lateral = Math.abs(mid(r, cross) - mid(from, cross));
    const gap = Math.max(0, r[cross[0]] - from[cross[1]], from[cross[0]] - r[cross[1]]);
    if (gap > 2 && advance < gap * .55) return;
    const edge = sign > 0 ? Math.max(0, r[along[0]] - from[along[1]]) : Math.max(0, from[along[0]] - r[along[1]]);
    const score = edge + advance * .14 + gap * 3.3 + lateral * .44;
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return best;
}

function identity(el) {
  return [el.tagName, el.id, el.dataset.cmd, el.dataset.id, el.dataset.obs, el.dataset.photo,
    el.dataset.ratio, el.getAttribute('aria-label')??(el.tagName==='SUMMARY'?el.textContent.trim():'')].join('|');
}

function adjust(el, direction) {
  if(el.matches(groundAim)){
    const key={up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'}[direction];
    el.dispatchEvent(new KeyboardEvent('keydown',{key,code:key,bubbles:true,cancelable:true}));
    return true;
  }
  if(el.hasAttribute('data-pad-pan')){
    const horizontal=direction==='left'||direction==='right';
    const offset=horizontal?'scrollLeft':'scrollTop',before=el[offset];
    const step=Math.round((horizontal?el.clientWidth:el.clientHeight)*.4);
    const sign=direction==='left'||direction==='up'?-1:1;
    el[offset]=before+sign*step;
    return el[offset]!==before;
  }
  if (direction !== 'left' && direction !== 'right') return false;
  const sign = direction === 'left' ? -1 : 1;
  if (el.matches('input[type=range]')) {
    const step = Number(el.step) || 1;
    const count = Math.max(1, Math.round((Number(el.max || 100) - Number(el.min || 0)) / (20 * step)));
    el.value = String(Math.min(Number(el.max || 100), Math.max(Number(el.min || 0), Number(el.value) + sign * count * step)));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  if (el.matches('select')) {
    const choices = Array.from(el.options).filter(o => !o.disabled);
    const i = choices.indexOf(el.selectedOptions[0]);
    if (choices[i + sign]) {
      el.value = choices[i + sign].value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return true;
  }
  return false;
}

export function createPadMenu(doc) {
  let current = null, focus = null, key = '', position = 0, heading = '';
  function reset() { current = null; focus = null; key = ''; position = 0; heading = ''; }
  function select(el, list) {
    if (!el) return;
    focus = el; key = identity(el); position = Math.max(0, list.indexOf(el));
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }
  function openDialog() {
    const focused = doc.activeElement?.closest?.('dialog[open]');
    return focused ?? Array.from(doc.querySelectorAll('dialog[open]')).at(-1) ?? null;
  }
  function prepare(dialog) {
    const title = dialog.querySelector('h1,h2')?.textContent ?? '';
    const fresh = current !== dialog || heading !== title;
    if (!fresh && focus && focus === doc.activeElement && focus.isConnected && !focus.disabled && focus.matches(selector) && !focus.closest('[hidden]') && disclosed(focus)) return;
    const list = buttons(dialog);
    const remembered = !fresh && key && list.find(el => identity(el) === key);
    const preferred = list.find(el => (el.getAttribute('aria-pressed') === 'true' || el.matches('.tabs .active')) && !el.matches(closeSelectors));
    const first = list.find(el => !el.matches(closeSelectors));
    let next = remembered || (!fresh && list[Math.min(position, list.length - 1)]) || preferred || first || list[0];
    const active=doc.activeElement;
    if (list.includes(active) && (!fresh || !active.matches(closeSelectors))) next=active;
    current = dialog; heading = title;
    select(next, list);
  }
  function move(dialog, direction) {
    const list = buttons(dialog); if (!list.length) return;
    const i = Math.max(0, list.indexOf(doc.activeElement));
    if (direction === 'next' || direction === 'previous') {
      select(list[(i + (direction === 'next' ? 1 : -1) + list.length) % list.length], list);
      return;
    }
    if (adjust(list[i], direction)) return;
    const n = spatialChoice(list.map(el => el.getBoundingClientRect()), i, direction);
    if (n >= 0) select(list[n], list);
  }
  function confirm(dialog) {
    const el = doc.activeElement;
    if (el && dialog.contains(el) && el.matches(selector)) el.click();
  }
  function back(dialog, historyFirst=false) {
    const previous=historyFirst&&dialog.id==='panel'
      ? dialog.querySelector('[data-cmd=fieldbook-back]:not([hidden]):not(:disabled)') : null;
    const button=previous??dialog.querySelector(closeSelectors);
    if (button) button.click();
    else if (typeof dialog.requestClose === 'function') dialog.requestClose();
    else { const event = new Event('cancel', { cancelable: true }); if (dialog.dispatchEvent(event)) dialog.close(); }
    reset();
  }
  return { openDialog, prepare, move, confirm, back, reset };
}
