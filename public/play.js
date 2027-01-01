import { setClock } from './clock.js';
import { connect, stayAwake } from './connection.js';
import { createPhone } from './ni-parecido/phone.js';
import { STAMPS, stampSvg } from './shared/stamps.js';
import { $, codeField, el, notice, show, store } from './ui.js';

let room = null;
let me = null; // { code, name, token }, this phone's seat in the room
let myId = null;
let state = null;
let mine = null;
const game = createPhone($('#game'), { send: (msg) => room.send(msg) });
stayAwake();

codeField($('#code'));
$('#code').value = (new URLSearchParams(location.search).get('code') ?? '').toUpperCase().slice(0, 4);

// Reloading the page returns to the room. A new tab only offers to, so that
// several people can join from one computer.
const here = store.get('sessionStorage', 'seat');
const last = store.get('localStorage', 'seat');
const wanted = $('#code').value;
if (here && (!wanted || wanted === here.code)) enter(here);
else showJoin();

function showJoin() {
  show('join');
  document.body.classList.remove('in-game');
  game.reset();
  $('.room-tag').hidden = true;
  const canRejoin = last && (!$('#code').value || $('#code').value === last.code) && last.token !== me?.token;
  $('#rejoin').hidden = !canRejoin;
  if (canRejoin) $('#rejoin').textContent = `Volver a ${last.code} como ${last.name}`;
  $($('#code').value ? '#name' : '#code').focus();
}

$('#rejoin').addEventListener('click', () => enter(last));
$('#join').addEventListener('submit', (event) => {
  event.preventDefault();
  const code = $('#code').value;
  if (code.length !== 4) return notice('El código tiene 4 letras.');
  // crypto.randomUUID is missing on plain http, which local testing from a phone uses.
  const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  enter({ code, name: $('#name').value, token });
});

function enter(seat) {
  notice(null);
  room?.stop();
  me = seat;
  myId = state = null;
  room = connect(seat.code, { type: 'join', token: seat.token, name: seat.name }, {
    onMessage,
    onOffline: () => notice('Sin conexión. Reconectando…'),
  });
}

function onMessage(msg) {
  if (msg.type === 'joined') {
    myId = msg.id;
    store.set('sessionStorage', 'seat', me);
    store.set('localStorage', 'seat', me);
    game.reconnected();
  } else if (msg.type === 'state') {
    state = msg.room;
    mine = msg.mine;
    notice(state.hostOnline ? null : 'La pantalla grande no tiene conexión. Un momento.');
    draw();
  } else if (msg.type === 'error' && !msg.fatal) {
    notice(msg.message);
  } else {
    // Another tab took this seat over, so the saved copy still belongs to it.
    if (msg.type !== 'replaced') forget();
    showJoin();
    notice(msg.message);
  }
}

function forget() {
  store.set('sessionStorage', 'seat', null);
  if (store.get('localStorage', 'seat')?.token === me?.token) store.set('localStorage', 'seat', null);
}

function draw() {
  const player = state.players.find((p) => p.id === myId);
  if (!player) return;
  $('.room-tag').hidden = false;
  $('.room-tag').textContent = `Sala ${state.code}`;
  const playing = state.phase === 'playing' && Boolean(player.stamp);
  document.body.classList.toggle('in-game', playing);

  if (playing) {
    show('game');
    game.draw(state, mine, myId);
    return;
  }
  game.reset();
  setClock({ left: null });
  if (!player.stamp) {
    drawStamps();
    show('choose');
    return;
  }
  const box = $('.my-stamp');
  if (box.dataset.stamp !== player.stamp) {
    box.dataset.stamp = player.stamp;
    box.replaceChildren(el('div', { className: 'fresh', html: stampSvg(player.stamp, { postmark: state.code }) }));
  }
  $('.my-name').textContent = player.name;
  const leads = state.leader === myId;
  const first = state.players.find((p) => p.id === state.leader);
  $('#start').hidden = !leads;
  $('#start').disabled = Boolean(state.startProblem);
  $('.ready-text').textContent = leads
    ? state.startProblem ?? 'Cuando estéis todos, empiezas tú.'
    : `Ya estás dentro. ${first?.name ?? 'El primero en entrar'} empieza la partida.`;
  show('ready');
}

for (const stamp of STAMPS) {
  const button = el('button', { className: 'stamp-choice', type: 'button', html: stampSvg(stamp.id), 'data-stamp': stamp.id });
  button.addEventListener('click', () => room.send({ type: 'stamp', stamp: stamp.id }));
  $('.stamp-grid').append(button);
}

function drawStamps() {
  delete $('.my-stamp').dataset.stamp;
  for (const button of document.querySelectorAll('.stamp-choice')) {
    const owner = state.players.find((p) => p.stamp === button.dataset.stamp);
    button.disabled = Boolean(owner);
    button.querySelector('.taken')?.remove();
    if (owner) button.append(el('span', { className: 'taken', text: owner.name }));
  }
}

$('#start').addEventListener('click', () => room.send({ type: 'start' }));
$('#change').addEventListener('click', () => room.send({ type: 'stamp', stamp: null }));
$('#leave').addEventListener('click', () => {
  room.send({ type: 'leave' });
  room.stop();
  forget();
  notice(null);
  showJoin();
});
