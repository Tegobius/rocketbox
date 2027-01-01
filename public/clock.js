// The game's countdown, shown in every element with `data-clock`.
// The server sends the time left instead of an end time, because phone clocks disagree.
let clock = null;
let ended = null;

export function setClock({ left, speed, paused, onEnd }) {
  clock = left === null ? null : { end: performance.now() + left, left, speed, paused: Boolean(paused) };
  ended = onEnd ?? null;
  paint();
}

export function paint() {
  const left = clock && (clock.paused ? clock.left : Math.max(0, clock.end - performance.now()));
  for (const node of document.querySelectorAll('[data-clock]')) {
    const seconds = left === null ? '' : String(Math.ceil((left * clock.speed) / 1000));
    if (node.textContent !== seconds) node.textContent = seconds;
    node.classList.toggle('fast', Boolean(clock) && clock.speed > 1);
    node.classList.toggle('urgent', left !== null && !clock.paused && left * clock.speed <= 10000);
  }
  if (clock && !clock.paused && left === 0 && ended) {
    const run = ended;
    ended = null;
    run();
  }
}

setInterval(paint, 100);
