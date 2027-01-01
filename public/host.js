import { connect } from './connection.js';
import { gameById } from './shared/games.js';
import { stampSvg } from './shared/stamps.js';
import { $, el, notice, show, store } from './ui.js';

const code = (new URLSearchParams(location.search).get('code') ?? '').toUpperCase();
const token = store.get('sessionStorage', `host:${code}`);
const seen = new Map(); // player id -> stamp last drawn, so only new stamps animate

if (!/^[A-Z]{4}$/.test(code) || !token) location.replace('/');
else {
  $('.join-url').textContent = `${location.host}/play`;
  $('.room-code').textContent = code;
  $('#qr').src = `/api/rooms/${code}/qr.svg`;

  const room = connect(code, { type: 'host', token }, {
    onMessage(msg) {
      if (msg.type === 'state') draw(msg.room);
      else if (msg.type === 'closed') location.href = '/';
      else if (msg.fatal) ended('This room has expired.');
      else if (msg.type === 'replaced') ended('This room is now open in another window.');
      else notice(msg.message);
    },
    onOffline: () => notice('Connection lost. Reconnecting…'),
  });

  $('#start').addEventListener('click', () => room.send({ type: 'start' }));
  $('#lobby-button').addEventListener('click', () => room.send({ type: 'lobby' }));
  $('#close').addEventListener('click', () => room.send({ type: 'close' }));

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

    const slots = state.players.map((player) => slot(player, state.phase));
    if (state.phase === 'lobby') {
      while (slots.length < game.maxPlayers) slots.push(el('li', { className: 'slot empty' }, el('div', { className: 'slot-stamp' })));
      $('.start-hint').textContent = state.startProblem ?? 'Everyone is ready';
      $('#start').disabled = Boolean(state.startProblem);
    }
    $(`#${state.phase} .slots`).replaceChildren(...slots);
  }

  function slot(player, phase) {
    const fresh = player.stamp && seen.get(player.id) !== player.stamp;
    seen.set(player.id, player.stamp);
    const item = el('li', { className: `slot${player.online ? '' : ' offline'}${fresh ? ' fresh' : ''}` },
      el('div', { className: 'slot-stamp', html: player.stamp ? stampSvg(player.stamp, { postmark: code }) : '' }),
      el('p', { className: 'slot-name', text: player.name }),
      el('p', { className: 'slot-status', text: !player.online ? 'Disconnected' : player.stamp ? '' : 'Choosing…' }));
    if (phase === 'lobby') {
      const remove = el('button', { className: 'slot-remove', type: 'button', text: 'Remove', 'aria-label': `Remove ${player.name}` });
      remove.addEventListener('click', () => room.send({ type: 'remove', id: player.id }));
      item.append(remove);
    }
    return item;
  }
}
