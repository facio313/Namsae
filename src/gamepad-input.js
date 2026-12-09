const EIGHTH = .125;
const DEADZONE = .18;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export function readStick(axes, start) {
  const x = Number.isFinite(axes?.[start]) ? clamp(axes[start], -1, 1) : 0;
  const y = Number.isFinite(axes?.[start + 1]) ? clamp(axes[start + 1], -1, 1) : 0;
  const radius = Math.hypot(x, y);
  if (radius <= DEADZONE) return [0, 0];
  const scale = (Math.min(1, radius) - DEADZONE) / ((1 - DEADZONE) * radius);
  return [x * scale, y * scale];
}

function snapshot(pad) {
  const axes = [...readStick(pad.axes, 0), ...readStick(pad.axes, 2)];
  let buttons = 0;
  for (let i = 0; i < Math.min(pad.buttons.length, 17); i++) {
    const b = pad.buttons[i];
    if (b?.pressed || Number(b?.value ?? b) >= .55) buttons |= 1 << i;
  }
  const trigger = i => {
    const raw = Number(pad.buttons[i]?.value ?? pad.buttons[i]);
    return Number.isFinite(raw) ? clamp((raw - .12) / .88, 0, 1) : 0;
  };
  return { index: pad.index, id: pad.id, axes, buttons, zoom: trigger(6) - trigger(7),
    stamp: Number.isFinite(pad.timestamp) ? pad.timestamp : 0 };
}

// Browsers may assign the same slot to a replacement controller. Keep both
// the slot and identity, and compare actual fresh input rather than the order
// returned by getGamepads (timestamps are zero on some implementations).
export function createPadReader() {
  const history = new Map();
  const awaitingNeutral = new Set();
  let owner = null, prime = false;
  function reset() { owner = null; prime = true; }
  function disconnect(index) {
    if (history.delete(index)) awaitingNeutral.add(index);
    if (owner === index) owner = null;
  }
  function poll(pads) {
    const seen = new Set();
    let winner = null;
    for (const pad of pads ?? []) {
      if (!pad || pad.connected === false || !pad.buttons || !pad.axes) continue;
      const conventional = !pad.mapping && pad.axes.length === 4 && pad.buttons.length >= 16;
      if (pad.mapping !== 'standard' && !conventional) continue;
      const now = snapshot(pad);
      seen.add(now.index);
      let previous = history.get(now.index);
      if (previous && previous.id !== now.id) {
        disconnect(now.index);
        previous = null;
      }
      const reference = previous?.reference ?? [0, 0, 0, 0, 0];
      const values = [...now.axes, now.zoom];
      const ignore = prime || awaitingNeutral.has(now.index);
      if (awaitingNeutral.has(now.index) && now.buttons === 0 && values.every(v => v === 0)) awaitingNeutral.delete(now.index);
      now.pressed = ignore ? 0 : now.buttons & ~(previous?.buttons ?? 0);
      let changed = false;
      for (let i = 0; i < values.length; i++) {
        if (ignore || values[i] === 0) reference[i] = values[i];
        else if (Math.abs(values[i] - reference[i]) >= EIGHTH) {
          // A spring-loaded stick on the previous pad can take several frames
          // to return to rest. Only purposeful outward input claims control.
          if (Math.sign(values[i]) !== Math.sign(reference[i]) || Math.abs(values[i]) > Math.abs(reference[i])) changed = true;
          reference[i] = values[i];
        }
      }
      now.reference = reference;
      history.set(now.index, now);
      if (ignore || (!changed && !now.pressed)) continue;
      if (!winner || now.stamp > winner.stamp || (now.stamp === winner.stamp && now.index === owner)) winner = now;
    }
    for (const index of history.keys()) if (!seen.has(index)) disconnect(index);
    prime = false;
    if (winner) owner = winner.index;
    return owner === null ? null : history.get(owner) ?? null;
  }
  return { poll, reset, disconnect };
}

export function menuDirection(state) {
  for (const [button, direction] of [[12, 'up'], [13, 'down'], [14, 'left'], [15, 'right']]) {
    if (state.buttons & (1 << button)) return direction;
  }
  const [x, y] = state.axes;
  if (Math.max(Math.abs(x), Math.abs(y)) < .51) return null;
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? 'left' : 'right';
  return y < 0 ? 'up' : 'down';
}
