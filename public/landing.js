import { GAMES } from './shared/games.js';
import { stampSvg } from './shared/stamps.js';
import { $, codeField, el, notice, store } from './ui.js';

codeField($('#code'));

for (const game of GAMES) {
  const box = el('button', { className: 'box', type: 'button', style: `--tape:${game.tape}` },
    el('span', { className: 'box-peek', html: stampSvg(game.peek), 'aria-hidden': 'true' }),
    el('span', { className: 'box-top', 'aria-hidden': 'true' }, el('i'), el('i')),
    el('span', { className: 'box-front' },
      el('span', { className: 'box-label' },
        el('strong', { text: game.name }),
        el('span', { text: game.blurb }),
        el('span', { className: 'box-players', text: `${game.minPlayers} to ${game.maxPlayers} players` }))));
  box.addEventListener('click', () => openBox(game, box));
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
    location.href = `/host?code=${room.code}`;
  } catch {
    box.classList.remove('opening');
    notice('The room did not open. Check your connection and try again.');
  }
}

// Coming back with the browser's Back button can restore the page mid-opening.
window.addEventListener('pageshow', () => document.querySelector('.box.opening')?.classList.remove('opening'));
