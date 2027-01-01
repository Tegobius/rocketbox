import { setClock } from './clock.js';
import { connect, stayAwake } from './connection.js';
import { createScreen } from './ni-parecido/screen.js';
import { gameById } from './shared/games.js';
import { stampSvg } from './shared/stamps.js';
import { $, el, notice, show, store } from './ui.js';

const code = (new URLSearchParams(location.search).get('code') ?? '').toUpperCase();
const last = store.get('localStorage', 'host');
const token = store.get('sessionStorage', `host:${code}`) ?? (last?.code === code ? last.token : null);
let nudge;
const seen = new Map(); // player id -> stamp last drawn, so only new stamps animate

if (!/^[A-Z]{4}$/.test(code) || !token) location.replace('/');
else {
  $('.join-url').textContent = `${location.host}/play`;
  $('.room-code').textContent = code;
  $('#qr').src = `/api/rooms/${code}/qr.svg`;

  const room = connect(code, { type: 'host', token }, {
    onMessage(msg) {
      if (msg.type === 'state') draw(msg.room);
      else if (msg.type === 'closed') {
        forget();
        location.href = '/';
      } else if (msg.fatal) {
        forget();
        ended('Esta sala ha caducado.');
      }
      else if (msg.type === 'replaced') ended('La sala está abierta en otra ventana.');
      else notice(msg.message);
    },
    onOffline: () => notice('Sin conexión. Reconectando…'),
  });

  const drawGame = createScreen($('#playing'), { code, onLobby: () => room.send({ type: 'lobby' }) });
  stayAwake();

  for (const input of document.querySelectorAll('[name=length]')) {
    input.addEventListener('change', () => room.send({ type: 'length', long: input.value === 'long' }));
  }
  // A game in progress is easy to lose to a stray click, so closing takes two.
  let sure;
  $('#close').addEventListener('click', () => {
    if (sure) return room.send({ type: 'close' });
    $('#close').textContent = '¿Cerrar del todo?';
    sure = setTimeout(() => {
      sure = null;
      $('#close').textContent = 'Cerrar sala';
    }, 4000);
  });

  function forget() {
    if (last?.code === code) store.set('localStorage', 'host', null);
  }

  function ended(message) {
    notice(message);
    $('#lobby').hidden = $('#playing').hidden = $('#close').hidden = true;
  }

  function draw(state) {
    const game = gameById(state.gameId);
    notice(null);
    $('#close').hidden = false;
    $('.game-name').textContent = game.name;
    show(state.phase === 'lobby' ? 'lobby' : 'playing');

    if (state.phase === 'playing') {
      drawGame(state);
      // If the next step is late, ask for it. Nobody should be left looking at a zero.
      clearInterval(nudge);
      setClock({ ...state.game, onEnd: () => { nudge = setInterval(() => room.send({ type: 'nudge' }), 2000); } });
      return;
    }

    // Stamps shrink as the room fills up, so that 20 still fit on one screen.
    const columns = state.players.length <= 8 ? 4 : state.players.length <= 15 ? 5 : 7;
    const size = Math.min(game.maxPlayers, { 4: 8, 5: 15, 7: 20 }[columns]);
    const slots = state.players.map(slot);
    while (slots.length < size) slots.push(el('li', { className: 'slot empty' }, el('div', { className: 'slot-stamp' })));
    $('.slots').classList.toggle('crowd', columns > 4);
    $('.slots').style.setProperty('--columns', columns);
    $('.slots').replaceChildren(...slots);
    const first = state.players.find((p) => p.id === state.leader);
    $('.start-hint').textContent = state.startProblem ?? `¿Estáis todos? ${first.name} pulsa «Imos aló» en su móvil.`;
    $('.length').hidden = !state.canChooseLength;
    $(`[name=length][value=${state.long ? 'long' : 'short'}]`).checked = true;
  }

  function slot(player) {
    const fresh = player.stamp && seen.get(player.id) !== player.stamp;
    seen.set(player.id, player.stamp);
    const item = el('li', { className: `slot${player.online ? '' : ' offline'}${fresh ? ' fresh' : ''}` },
      el('div', { className: 'slot-stamp', html: player.stamp ? stampSvg(player.stamp, { postmark: code }) : '' }),
      el('p', { className: 'slot-name', text: player.name }),
      el('p', { className: 'slot-status', text: !player.online ? 'Sin conexión' : player.stamp ? '' : 'Eligiendo…' }));
    const remove = el('button', { className: 'slot-remove', type: 'button', text: 'Sacar', 'aria-label': `Sacar a ${player.name}` });
    remove.addEventListener('click', () => room.send({ type: 'remove', id: player.id }));
    item.append(remove);
    return item;
  }
}
