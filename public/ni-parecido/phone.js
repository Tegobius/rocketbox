// "Ni parecido" on a player's phone.
import { stampSvg } from '../shared/stamps.js';
import { TITLE_MAX } from '../shared/ni-parecido.js';
import { setClock } from '../clock.js';
import { el } from '../ui.js';
import { drawingPad, drawingView } from './drawing.js';
import { points } from './screen.js';

const DRAFT_EVERY = 1500;

export function createPhone(root, { send }) {
  let turn = null;
  let parts = {};
  let answer = null; // { read, done, turn }, the work in hand this round
  let timer = null;
  let last = null;

  // Work is sent as it's made, so a phone that locks or drops out still counts.
  function flush() {
    clearTimeout(timer);
    timer = null;
    if (answer) send({ ...answer.read(), turn: answer.turn, done: answer.done });
  }
  const later = () => { timer ??= setTimeout(flush, DRAFT_EVERY); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && timer) flush(); });

  function draw(room, mine, myId) {
    const g = room.game;
    last = { room, mine, myId };
    const me = room.players.find((p) => p.id === myId);
    const player = (id) => room.players.find((p) => p.id === id);
    const leads = room.leader === myId;
    const fresh = turn !== g.turn;
    if (fresh) {
      clearTimeout(timer);
      timer = answer = null;
      parts = {};
      turn = g.turn;
      root.classList.remove('sent');
      root.dataset.phase = g.phase;
      root.replaceChildren(...screen());
      // The leader needs this on every review screen, or a pause could never end.
      if (['reveal', 'verdict', 'appeal', 'like', 'scores'].includes(g.phase)) root.append(pause());
      window.scrollTo(0, 0);
    }
    setClock({ ...g, onEnd: () => answer && !answer.done && flush() });
    refresh();

    function screen() {
      if (g.phase === 'vote') return choice(g.options, '¿Qué categoría jugamos?');
      if (['title', 'draw', 'guess'].includes(g.phase)) {
        if (!mine.playing) return (g.stage === 1
          ? waiting('Ya casi estás', 'Entras en la segunda etapa. De momento, disfruta del espectáculo.')
          : waiting('Esta etapa ya ha empezado', 'Puedes votar y dar me gusta en el repaso.'));
        if (mine.skip) return waiting('Descansa esta ronda', 'No te ha llegado ningún dibujo que adivinar.');
        return g.phase === 'draw' ? drawing() : writing();
      }
      if (g.phase === 'appeal') {
        const [top, , guess] = g.items;
        const given = el('p', { className: 'versus' }, el('span', { text: `«${guess.text}»` }), el('small', { text: 'por' }), el('span', { text: `«${top.text || top.carries}»` }));
        if (!mine.canVote) return [el('h1', { text: '¿Y ahora?' }), given, el('p', { text: 'Hay un punto tuyo en juego, así que deciden los demás.' })];
        return [el('h1', { text: '¿Y ahora?' }), given, ...choice(['No vale', 'Vale'], null, [1, 0])];
      }
      if (g.phase === 'like') return likes();
      if (g.phase === 'scores' || g.phase === 'final') return result();
      if (g.phase === 'chosen') return waiting(g.category, 'Prepárate para escribir un título.');
      return [...waiting('Mira la pantalla grande', `Llevas ${points(mine.points)}.`), call()];
    }

    function waiting(title, text) {
      return [el('div', { className: 'my-stamp small', html: stampSvg(me.stamp) }), el('h1', { text: title }), el('p', { text })];
    }

    function choice(options, title, order = [0, 1]) {
      parts.choices = order.map((value) => {
        const button = el('button', { className: 'choice', type: 'button', text: options[value], 'data-value': value });
        button.addEventListener('click', () => send({ type: 'vote', turn: g.turn, choice: value }));
        return button;
      });
      return [...(title ? [el('h1', { text: title })] : []), el('div', { className: 'choices' }, ...parts.choices)];
    }

    function listo() {
      const button = el('button', { className: 'button big', type: 'button', text: 'Listo' });
      button.addEventListener('click', () => {
        answer.done = true;
        flush();
        sent();
      });
      return (parts.listo = button);
    }

    function sent() {
      root.classList.add('sent');
      document.activeElement?.blur();
      root.replaceChildren(...waiting('¡Enviado!', 'Esperando a los demás…'));
    }
    function writing() {
      const isTitle = g.phase === 'title';
      const input = el('textarea', {
        rows: 2, maxlength: TITLE_MAX, autocomplete: 'off', enterkeyhint: 'done',
        placeholder: isTitle ? 'Escribe aquí' : '¿Qué es?', 'aria-label': isTitle ? 'Tu título' : 'Tu respuesta',
      });
      input.value = mine.draft ?? '';
      answer = { turn: g.turn, done: mine.done, read: () => ({ type: 'text', text: input.value }) };
      const ok = listo();
      const check = () => { ok.disabled = !isTitle && !input.value.trim(); };
      input.addEventListener('input', () => { input.value = input.value.replace(/\n/g, ' '); check(); later(); });
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        input.blur();
      });
      check();
      if (isTitle) {
        const idea = el('button', { className: 'button quiet', type: 'button', text: 'Dame uno' });
        idea.addEventListener('click', () => {
          input.value = mine.ideas[(mine.ideas.indexOf(input.value) + 1) % mine.ideas.length];
          later();
        });
        return [
          el('p', { className: 'category', text: g.category }),
          el('h1', { text: 'Escribe un título' }),
          input,
          el('p', { className: 'small', text: 'Otra persona tendrá que dibujarlo. Si lo dejas en blanco, te toca uno al azar.' }),
          el('div', { className: 'tools two' }, idea, ok),
        ];
      }
      return [
        el('p', { className: 'category', text: g.category }),
        drawingView(room.code, mine.prompt),
        input, ok,
      ];
    }

    function drawing() {
      const pad = drawingPad({ onChange: () => { check(); later(); } });
      answer = { turn: g.turn, done: mine.done, read: () => ({ type: 'draw', strokes: pad.strokes() }) };
      if (mine.draft && !mine.done) pad.restore(room.code, mine.draft).catch(() => {});
      const ok = listo();
      const undo = el('button', { className: 'button quiet', type: 'button', text: 'Deshacer' });
      const clear = el('button', { className: 'button quiet', type: 'button', text: 'Borrar' });
      undo.addEventListener('click', pad.undo);
      clear.addEventListener('click', pad.clear);
      const check = () => { ok.disabled = undo.disabled = clear.disabled = !pad.strokes().length; };
      check();
      return [
        el('h1', { className: 'prompt', text: mine.prompt }),
        pad.canvas,
        el('p', { className: 'small', text: 'Sin letras ni números' }),
        el('div', { className: 'tools' }, undo, clear, ok),
      ];
    }

    function call() {
      parts.call = el('button', { className: 'button big call', type: 'button' }, '¿Y ahora?', el('small', { text: 'Pide que se vote este punto. Una vez por etapa.' }));
      parts.call.addEventListener('click', () => send({ type: 'call', turn: g.turn }));
      return parts.call;
    }

    function pause() {
      parts.pause = el('button', { className: 'button quiet', type: 'button' });
      parts.pause.addEventListener('click', () => send({ type: 'pause', on: last.room.game.paused !== 'leader' }));
      return parts.pause;
    }

    function likes() {
      if (!mine.canVote) return waiting('Mira la pantalla grande', `Llevas ${points(mine.points)}.`);
      parts.choices = g.items.filter((item) => item.by !== myId && !item.filler && (item.text || item.drawing)).map((item) => {
        const button = el('button', { className: `like ${item.kind}`, type: 'button', 'data-value': item.index },
          item.drawing ? drawingView(room.code, item.drawing, { size: 500 }) : el('span', { className: 'strip', text: item.text }),
          el('span', { className: 'like-by', text: player(item.by).name }));
        button.addEventListener('click', () => send({ type: 'vote', turn: g.turn, choice: item.index }));
        return button;
      });
      return [el('h1', { text: '¿A cuál le das un me gusta?' }), el('div', { className: 'like-grid' }, ...parts.choices)];
    }

    function result() {
      const row = g.scores.find((s) => s.id === myId);
      const ending = g.phase === 'final';
      const out = waiting(row ? (ending && row.place === 1 && row.points ? '¡Has ganado!' : `${row.place}.º puesto`) : 'Ya casi estás', row ? `Tienes ${points(row.points)}.` : 'Juegas en la próxima.');
      if (!ending) return out;
      const names = { bestDrawer: 'Mejor dibujante', bestGuesser: 'Mejor adivino', worstDrawer: 'Peor dibujante', worstGuesser: 'Peor adivino', mostLikes: 'Más me gusta' };
      const won = Object.entries(names).filter(([key]) => g.awards[key]?.ids.includes(myId));
      if (won.length) out.push(el('ul', { className: 'my-awards' }, ...won.map(([, text]) => el('li', { text }))));
      parts.again = el('button', { className: 'button big', type: 'button', text: 'Volver a la sala' });
      parts.again.addEventListener('click', () => send({ type: 'lobby' }));
      return [...out, parts.again];
    }

    function refresh() {
      for (const button of parts.choices ?? []) button.setAttribute('aria-pressed', String(Number(button.dataset.value) === mine.vote));
      if (parts.call) parts.call.hidden = !mine.canCall;
      if (parts.pause) {
        parts.pause.hidden = !leads;
        parts.pause.textContent = g.paused === 'leader' ? 'Seguir' : 'Pausar';
      }
      if (parts.again) parts.again.hidden = !leads;
      if (answer && mine.done && !root.classList.contains('sent')) { answer.done = true; sent(); }
    }
  }

  return {
    draw,
    // After a dropped connection, whatever was done meanwhile has to be sent again.
    reconnected() { if (answer) flush(); },
    reset() { turn = answer = null; clearTimeout(timer); timer = null; root.replaceChildren(); },
  };
}
