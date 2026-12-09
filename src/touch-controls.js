// A multi-touch gesture stays a camera gesture until every canvas finger lifts.
// A different finger may independently keep holding the movement pad.
export function bindTouchControls(canvas, pad, {enabled, tap, orbit, zoom, move}) {
  const pointers = new Map();
  let multi = false;
  let separation = 0;
  let stick = null;
  const hud = pad?.closest('.hud');
  const actions = new Map(), handled = new WeakMap();

  function spacing() {
    if (pointers.size !== 2) return 0;
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch' || !enabled()) return;
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, {
      x:event.clientX, y:event.clientY, startX:event.clientX, startY:event.clientY, dragged:false,
    });
    if (pointers.size > 1) {
      multi = true;
      separation = spacing();
    }
  });

  canvas.addEventListener('pointermove', event => {
    const point = pointers.get(event.pointerId);
    if (!point || !enabled()) return;
    const dx = event.clientX - point.x, dy = event.clientY - point.y;
    point.x = event.clientX;
    point.y = event.clientY;
    if (multi) {
      const next = spacing();
      if (next > 6 && separation > 6) zoom(separation / next);
      separation = next;
      return;
    }
    if (point.dragged) {
      orbit(dx, dy);
      return;
    }
    const x = point.x - point.startX, y = point.y - point.startY;
    if (Math.hypot(x, y) >= 8) {
      point.dragged = true;
      orbit(x, y);
    }
  });

  function finish(event) {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    const isTap = event.type === 'pointerup' && !multi && !point.dragged && enabled();
    pointers.delete(event.pointerId);
    separation = spacing();
    if (!pointers.size) multi = false;
    if (isTap) tap(event);
  }
  canvas.addEventListener('pointerup', finish);
  canvas.addEventListener('pointercancel', finish);
  canvas.addEventListener('lostpointercapture', finish);

  const knob = pad?.firstElementChild;
  function slide(event) {
    if (event.pointerId !== stick || !enabled()) return;
    const rect = pad.getBoundingClientRect(), radius = rect.width * .37;
    if (!radius) return;
    let x = (event.clientX - rect.left - rect.width / 2) / radius;
    let y = (event.clientY - rect.top - rect.height / 2) / radius;
    const magnitude = Math.max(1, Math.hypot(x, y));
    x /= magnitude; y /= magnitude;
    knob.style.transform = 'translate(' + x * radius * .7 + 'px,' + y * radius * .7 + 'px)';
    move(x, y);
  }
  function release(event) {
    if (stick === null || (event && event.pointerId !== stick)) return;
    stick = null;
    knob.style.transform = '';
    move(0, 0);
  }
  if (knob) {
    pad.addEventListener('pointerdown', event => {
      if (stick !== null || !enabled()) return;
      stick = event.pointerId;
      pad.setPointerCapture(stick);
      slide(event);
    });
    pad.addEventListener('pointermove', slide);
    pad.addEventListener('pointerup', release);
    pad.addEventListener('pointercancel', release);
    pad.addEventListener('lostpointercapture', release);
  }
  // A non-primary touch does not receive a browser click while another finger
  // holds the movement stick or rotates the camera. Forward only a completed tap.
  hud?.addEventListener('pointerdown', event => {
    const control = event.target.closest('button,summary');
    if (!control || control.disabled || event.pointerType !== 'touch') return;
    handled.delete(control);
    if (event.isPrimary || (stick === null && !pointers.size) || !enabled()) return;
    actions.set(event.pointerId, {control, x:event.clientX, y:event.clientY});
  });
  hud?.addEventListener('pointermove', event => {
    const start = actions.get(event.pointerId);
    if (start && Math.hypot(event.clientX - start.x,event.clientY - start.y) > 10) actions.delete(event.pointerId);
  });
  hud?.addEventListener('pointerup', event => {
    const start = actions.get(event.pointerId);
    if (!start) return;
    actions.delete(event.pointerId);
    if (!enabled() || start.control.disabled || !start.control.contains(document.elementFromPoint(event.clientX,event.clientY))) return;
    event.preventDefault();
    handled.set(start.control, {id:event.pointerId,time:event.timeStamp});
    start.control.click();
  });
  hud?.addEventListener('pointercancel', event => actions.delete(event.pointerId));
  hud?.addEventListener('lostpointercapture', event => actions.delete(event.pointerId));
  hud?.addEventListener('click', event => {
    const control = event.target.closest('button,summary');
    const previous = control && handled.get(control);
    if (!previous || !event.isTrusted || !event.detail || event.timeStamp-previous.time>700) return;
    if (event.pointerId>0 && event.pointerId!==previous.id) return;
    handled.delete(control);
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);

  function reset() {
    actions.clear();
    pointers.clear();
    multi = false;
    separation = 0;
    release();
  }
  window.addEventListener('blur', reset);
  window.screen?.orientation?.addEventListener('change', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  return {reset};
}
