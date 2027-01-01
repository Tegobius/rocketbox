// "Ni parecido" on the big screen.
import { stampSvg } from '../shared/stamps.js';
import { el } from '../ui.js';
import { drawingView } from './drawing.js';

const TASKS = {
  title: ['Escribid un título', 'Cada uno el suyo, desde el móvil. Si lo dejáis en blanco, os toca uno al azar.'],
  draw: ['A dibujar', 'Mirad vuestro móvil. Sin letras ni números.'],
  guess: ['Adivinad', '¿Qué título hay detrás del dibujo de vuestro móvil?'],
};
const PAUSED = { leader: 'Pausa', empty: 'Esperando a los jugadores', host: 'Pausa' };
const AWARDS = [
  ['bestDrawer', 'Mejor dibujante'],
  ['bestGuesser', 'Mejor adivino'],
  ['worstDrawer', 'Peor dibujante'],
  ['worstGuesser', 'Peor adivino'],
  ['mostLikes', 'Más me gusta'],
];
export const list = new Intl.ListFormat('es', { type: 'conjunction' });
export const points = (n) => (n === 1 ? '1 punto' : `${n} puntos`);

const clock = () => el('p', { className: 'clock', 'data-clock': '', role: 'timer' });

export function createScreen(root, { code, onLobby }) {
  let scene = null; // what is on screen now, so that votes coming in don't restart the animations
  let parts = {};

  return function draw(room) {
    const g = room.game;
    const player = (id) => room.players.find((p) => p.id === id);
    const chip = (id, extra = '') => el('span', { className: `chip ${extra}` },
      el('span', { className: 'chip-stamp', html: stampSvg(player(id).stamp) }), el('span', { text: player(id).name }));
    const chips = (ids, on = () => true) => el('ul', { className: 'chips' }, ...ids.map((id) => el('li', { className: on(id) ? 'on' : '' }, chip(id))));
    const build = (key, make) => {
      if (scene === key) return;
      scene = key;
      parts = {};
      root.replaceChildren(...make());
    };
    const keep = (name, node) => (parts[name] = node);
    const where = () => el('p', { className: 'where', text: `Etapa ${g.stage} de 2${g.category && !['vote', 'chosen'].includes(g.phase) ? ` · ${g.category}` : ''}` });

    root.dataset.phase = g.phase;
    if (g.phase === 'vote') {
      build(`vote ${g.turn}`, () => [
        where(),
        el('h2', { text: '¿Qué categoría jugamos?' }),
        el('div', { className: 'options' }, ...g.options.map((text) => el('p', { className: 'strip', text }))),
        clock(),
        keep('voted', el('div')),
      ]);
      const ids = room.players.filter((p) => p.stamp && (p.online || g.voted.includes(p.id))).map((p) => p.id);
      parts.voted.replaceChildren(chips(ids, (id) => g.voted.includes(id)));
    } else if (g.phase === 'chosen') {
      build(`chosen ${g.turn}`, () => [
        where(),
        el('h2', { text: g.tie ? 'Empate. Decide el azar' : 'Ha ganado' }),
        el('p', { className: 'strip winner', text: g.category }),
      ]);
    } else if (TASKS[g.phase]) {
      const [title, hint] = TASKS[g.phase];
      build(`work ${g.turn}`, () => [
        where(),
        el('h2', { text: title }),
        el('p', { className: 'hint', text: hint }),
        clock(),
        el('p', { className: 'round', text: g.step ? `Ronda ${g.step} de ${g.rounds}` : 'Primero, los títulos' }),
        keep('done', el('div')),
      ]);
      parts.done.replaceChildren(chips(g.order, (id) => g.done.includes(id)));
    } else if (['reveal', 'verdict', 'appeal'].includes(g.phase)) {
      drawReview();
    } else if (g.phase === 'like') {
      build(`like ${g.turn}`, () => [
        el('div', { className: 'like-head' },
          el('div', {},
            el('h2', { text: 'Un me gusta para…' }),
            el('p', { className: 'hint', text: g.perfect ? `¡Todo acertado! Un punto extra para ${player(g.writer).name}` : 'Elegid en el móvil el título, el dibujo o la respuesta que más os haya gustado.' })),
          clock()),
        el('ol', { className: 'gallery', style: `--items:${g.items.length}` }, ...g.items.map((item) => el('li', { className: item.result === 'yes' ? 'hit' : '' },
          body(item), el('div', { className: 'gallery-foot' }, chip(item.by), keep(item.index, el('span', { className: 'likes' })))))),
      ]);
      g.likes.forEach((n, i) => { parts[i].textContent = n ? `♥ ${n}` : ''; });
    } else if (g.phase === 'scores') {
      build(`scores ${g.turn}`, () => [el('h2', { text: g.stage === 1 ? 'Recuento de la primera etapa' : 'Recuento final' }), board(true)]);
    } else if (g.phase === 'final') {
      build(`final ${g.turn}`, () => {
        const winners = g.scores.filter((s) => s.place === 1).map((s) => s.id);
        const top = g.scores[0]?.points ?? 0;
        const again = el('button', { className: 'button big', type: 'button', text: 'Volver a la sala' });
        again.addEventListener('click', onLobby);
        return [
          el('div', { className: 'final' },
            el('section', {},
              el('p', { className: 'hint', text: !top ? 'Nadie ha acertado nada' : winners.length > 1 ? `Empate a ${points(top)}` : `Gana con ${points(top)}` }),
              el('h2', { text: top ? list.format(winners.map((id) => player(id).name)) : 'Ni parecido' }),
              el('ul', { className: 'awards' }, ...AWARDS.filter(([key]) => g.awards[key]).map(([key, label]) => {
                const { ids, value } = g.awards[key];
                return el('li', {},
                  el('span', { className: 'award-stamps' }, ...ids.slice(0, 3).map((id) => el('span', { html: stampSvg(player(id).stamp) }))),
                  el('span', {}, el('strong', { text: label }), el('span', { text: names(ids) }),
                    el('em', { text: key === 'mostLikes' ? `♥ ${value}` : `${Math.round(value * 100)} % ${key.endsWith('Drawer') ? 'de dibujos adivinados' : 'de aciertos'}` })));
              })),
              again),
            board(false)),
        ];
      });
    }

    function names(ids) {
      const shown = ids.map((id) => player(id).name);
      return shown.length > 4 ? `${shown.slice(0, 3).join(', ')} y ${shown.length - 3} más` : list.format(shown);
    }

    function board(gains) {
      return el('ol', { className: `board${g.scores.length > 10 ? ' two' : ''}`, style: `--rows:${g.scores.length > 10 ? Math.ceil(g.scores.length / 2) : g.scores.length}` },
        ...g.scores.map((s, i) => el('li', { style: `--i:${g.scores.length - i}` },
          el('span', { className: 'place', text: s.place }), chip(s.id),
          gains && g.stage === 2 && s.stage ? el('span', { className: 'gain', text: `+${s.stage}` }) : '',
          el('strong', { text: s.points }))));
    }

    function body(item, animate = false) {
      if (item.kind === 'draw') {
        return item.drawing ? drawingView(code, item.drawing, { animate }) : el('p', { className: 'drawing missing', text: 'Dibujo en blanco' });
      }
      if (item.text) return el('p', { className: 'strip', text: item.text });
      return el('p', { className: 'strip blank', text: item.skip ? 'No había dibujo que adivinar' : 'Sin respuesta' });
    }

    function labelled(item, animate) {
      const label = { title: item.filler ? 'Título al azar, le tocó a' : 'Título original de', draw: 'Dibujo de', guess: 'Respuesta de' }[item.kind];
      return el('div', { className: `piece ${item.kind}`, 'data-by': item.by },
        el('p', { className: 'by' }, el('span', { text: label }), chip(item.by)),
        body(item, animate),
        item.carries && !item.skip ? el('p', { className: 'carries', text: `Se siguió con «${item.carries}»` }) : '');
    }

    function drawReview() {
      const at = (index) => g.items.find((item) => item.index === index);
      const top = at(g.top);
      // While a drawing is on show, it sits above its guess. Then the text it came from appears on top.
      const drawing = top.kind === 'draw' ? top : at(g.top + 1);
      const guess = top.kind === 'draw' ? at(g.top + 1) : at(g.top + 2) ?? top;
      const origin = drawing && top !== drawing ? top : null;
      const key = `review ${g.stage} ${g.thread} ${guess.index}`;
      build(key, () => [
        el('aside', { className: 'progress' },
          el('p', { className: 'where', text: `Etapa ${g.stage} de 2` }),
          el('p', { className: 'thread-count', text: `Hilo ${g.thread + 1} de ${g.threads}` }),
          keep('steps', el('ol', { className: 'steps' }))),
        el('div', { className: 'stack' },
          keep('origin', el('div', { className: 'slot-origin' })),
          keep('drawing', el('div', { className: 'slot-drawing' })),
          el('div', { className: 'slot-guess' }, labelled(guess))),
        keep('verdict', el('aside', { className: 'verdict', 'aria-live': 'polite' })),
      ]);
      if (drawing && !parts.drawing.firstChild) parts.drawing.append(labelled(drawing, true));
      if (origin && !parts.origin.firstChild) parts.origin.append(labelled(origin));
      // One mark for each drawing in the thread, lit as its result comes in.
      parts.steps.replaceChildren(...Array.from({ length: g.last / 2 }, (_, i) => at(i * 2 + 1)).map((item) => {
        const shown = item && item.index >= g.top && !(g.phase === 'appeal' && item === drawing) ? item.result : null;
        return el('li', { className: shown ?? '', text: shown === 'yes' ? '✓' : shown === 'no' ? '✗' : shown === 'blank' ? '–' : '' });
      }));

      const stateKey = `${g.turn}`;
      if (parts.verdict.dataset.turn !== stateKey) {
        parts.verdict.dataset.turn = stateKey;
        delete parts.votes;
        const out = [];
        if (g.phase === 'appeal') {
          out.push(el('h2', { text: '¿Y ahora?' }),
            el('p', { className: 'hint', text: g.caller ? `${player(g.caller).name} pide el punto. ¿Se lo dais?` : 'Se parecen. ¿Lo dais por bueno?' }),
            clock(), keep('votes', el('div')));
        } else if (g.phase === 'verdict' && drawing.result === 'yes') {
          out.push(el('h2', { className: 'stampede', text: '¡Clavado!' }));
          if (g.appeal) out.push(el('p', { className: 'hint', text: tally(g.appeal) }));
          out.push(el('ul', { className: 'gains' }, ...[drawing.by, guess.by].map((id) => el('li', {}, chip(id), el('strong', { text: '+1' })))));
          if (g.appeal) out[0].textContent = '¡Vale!';
        } else if (g.phase === 'verdict' && drawing.result === 'no') {
          out.push(el('h2', { className: 'stampede', text: g.appeal ? 'No vale' : 'Ni parecido' }),
            el('p', { className: 'hint', text: g.appeal ? tally(g.appeal) : '¿No estáis de acuerdo? Pulsad «¿Y ahora?» en el móvil.' }));
        }
        parts.verdict.replaceChildren(...out);
      }
      if (parts.votes) parts.votes.replaceChildren(chips(g.voters.filter((id) => player(id).online), (id) => g.voted.includes(id)));
    }

    function tally({ yes, no, tie }) {
      return tie ? 'Empate. Lo ha decidido el azar' : `${yes} a favor y ${no} en contra`;
    }

    let veil = root.querySelector('.paused');
    if (g.paused && !veil) root.append((veil = el('p', { className: 'paused' })));
    if (!g.paused) veil?.remove();
    else veil.textContent = PAUSED[g.paused];
  };
}
