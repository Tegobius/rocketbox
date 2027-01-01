import { GAMES } from './shared/games.js';
import { stampSvg } from './shared/stamps.js';
import { $, codeField, el, notice, store } from './ui.js';

codeField($('#code'));

// A big screen closed by accident can be opened again.
const last = store.get('localStorage', 'host');
if (last) {
  $('.reopen').hidden = false;
  $('.reopen').href = `/host?code=${last.code}`;
  $('.reopen').textContent = `Volver a la sala ${last.code}`;
}

for (const game of GAMES) {
  const box = el('button', { className: 'box', type: 'button', style: `--tape:${game.tape}` },
    el('span', { className: 'box-top', 'aria-hidden': 'true' }, el('i'), el('i')),
    el('span', { className: 'box-front' },
      el('span', { className: 'box-label' }, el('strong', { text: game.name }))));
  if (game.minPlayers) {
    box.prepend(el('span', { className: 'box-peek', html: stampSvg(game.peek), 'aria-hidden': 'true' }));
    box.querySelector('.box-label').append(
      el('span', { text: game.blurb }),
      el('span', { className: 'box-players', text: `De ${game.minPlayers} a ${game.maxPlayers} jugadores` }));
    box.addEventListener('click', () => openBox(game, box));
  } else {
    box.disabled = true;
  }
  $('.boxes').append(el('li', {}, box));
}

async function openBox(game, box) {
  if (document.querySelector('.box.opening')) return;
  notice(null);
  box.classList.add('opening');
  try {
    const response = await fetch('/api/rooms', { method: 'POST', body: JSON.stringify({ gameId: game.id }) });
    const room = await response.json();
    if (!response.ok) throw new Error(room.error);
    store.set('sessionStorage', `host:${room.code}`, room.hostToken);
    store.set('localStorage', 'host', { code: room.code, token: room.hostToken });
    location.href = `/host?code=${room.code}`;
  } catch {
    box.classList.remove('opening');
    notice('No se ha abierto la sala. Revisa tu conexión y prueba otra vez.');
  }
}

// Coming back with the browser's Back button can restore the page mid-opening.
window.addEventListener('pageshow', () => document.querySelector('.box.opening')?.classList.remove('opening'));
