// Drawings are lists of strokes. A stroke is [x, y, x, y, ...] on a square of 1000 by 1000.
import { INK_MAX } from '../shared/ni-parecido.js';
import { el } from '../ui.js';

const INK = '#1b1a3a';
const PEN = 13;

function paintStroke(ctx, scale, stroke, points = stroke.length) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = PEN * scale;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(stroke[0] * scale, stroke[1] * scale);
  if (points < 4) ctx.lineTo(stroke[0] * scale + 0.01, stroke[1] * scale);
  for (let i = 2; i + 1 < points; i += 2) ctx.lineTo(stroke[i] * scale, stroke[i + 1] * scale);
  ctx.stroke();
}

function paint(canvas, strokes, limit = Infinity) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  let left = limit;
  for (const stroke of strokes) {
    if (left <= 0) break;
    paintStroke(ctx, canvas.width / 1000, stroke, Math.min(stroke.length, left));
    left -= stroke.length;
  }
}

async function load(code, id, options) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(`/api/rooms/${code}/drawings/${id}`, options);
      if (!response.ok) throw new Error(`Drawing ${response.status}`);
      return await response.json();
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((done) => setTimeout(done, 400 * 2 ** attempt));
    }
  }
}

// A finished drawing. `animate` redraws it stroke by stroke over about two seconds.
export function drawingView(code, id, { animate = false, size = 1000 } = {}) {
  const canvas = el('canvas', { className: 'drawing', width: size, height: size, role: 'img', 'aria-label': 'Dibujo' });
  load(code, id).then((strokes) => {
    const total = strokes.reduce((sum, s) => sum + s.length, 0);
    if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return paint(canvas, strokes);
    const began = performance.now();
    const frame = (now) => {
      const part = Math.min(1, Math.max(0, (now - began) / 1800));
      paint(canvas, strokes, Math.ceil((total * part) / 2) * 2);
      if (part < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }, () => canvas.replaceWith(el('p', { className: 'drawing missing', text: 'No se ha podido cargar el dibujo' })));
  return canvas;
}

// Drops points that don't change the line's shape, which keeps drawings small to send.
export function simplify(stroke, tolerance = 2) {
  const keep = new Set([0, stroke.length - 2]);
  const spans = [[0, stroke.length - 2]];
  while (spans.length) {
    const [from, to] = spans.pop();
    const [x, y] = [stroke[from], stroke[from + 1]];
    const [dx, dy] = [stroke[to] - x, stroke[to + 1] - y];
    const length = Math.hypot(dx, dy);
    let far = 0;
    let at = -1;
    for (let i = from + 2; i < to; i += 2) {
      const [px, py] = [stroke[i] - x, stroke[i + 1] - y];
      const off = length ? Math.abs(px * dy - py * dx) / length : Math.hypot(px, py);
      if (off > far) [far, at] = [off, i];
    }
    if (far > tolerance) {
      keep.add(at);
      spans.push([from, at], [at, to]);
    }
  }
  return [...keep].sort((a, b) => a - b).flatMap((i) => [stroke[i], stroke[i + 1]]);
}

// Something to draw on. `onChange` runs after every finished stroke, undo or clear.
export function drawingPad({ onChange }) {
  const canvas = el('canvas', { className: 'drawing pad', width: 1000, height: 1000, 'aria-label': 'Dibuja aquí' });
  let strokes = [];
  let current = null;
  let pointer = null;
  let locked = false;

  const point = (event) => {
    const box = canvas.getBoundingClientRect();
    const fit = (n) => Math.min(1000, Math.max(0, Math.round(n * 1000)));
    return [fit((event.clientX - box.left) / box.width), fit((event.clientY - box.top) / box.height)];
  };
  const ink = () => strokes.reduce((sum, s) => sum + s.length, 0);

  canvas.addEventListener('pointerdown', (event) => {
    if (locked || pointer !== null || event.button > 0) return;
    event.preventDefault();
    if (ink() >= INK_MAX - 400) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    current = point(event);
    paintStroke(canvas.getContext('2d'), 1, current);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer) return;
    for (const step of event.getCoalescedEvents?.() ?? [event]) {
      const [x, y] = point(step);
      const [lastX, lastY] = current.slice(-2);
      if (Math.hypot(x - lastX, y - lastY) < 4) continue;
      current.push(x, y);
      paintStroke(canvas.getContext('2d'), 1, [lastX, lastY, x, y]);
    }
  });
  const lift = (event) => {
    if (event.pointerId !== pointer) return;
    strokes.push(simplify(current));
    current = pointer = null;
    onChange();
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  const redraw = () => paint(canvas, strokes);
  return {
    canvas,
    // Includes a stroke still being drawn, for when time runs out mid-line.
    strokes: () => (current ? [...strokes, simplify(current)] : strokes),
    undo() { strokes.pop(); redraw(); onChange(); },
    clear() { strokes = []; redraw(); onChange(); },
    lock(on) { locked = on; },
    async restore(code, id) {
      const saved = await load(code, id, { cache: 'no-store' });
      strokes = [...saved, ...strokes];
      redraw();
      onChange();
    },
  };
}
