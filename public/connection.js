// A socket to one room that survives phones locking and Wi-Fi dropping.
// `hello` is sent first on every connection, so the server knows who came back.
export function connect(code, hello, { onMessage, onOffline }) {
  let socket;
  let stopped = false;
  let retry = 0;
  let timer;
  let lastSeen = 0;

  function open() {
    clearTimeout(timer);
    const url = new URL(`/api/rooms/${code}/ws`, location.href);
    url.protocol = url.protocol.replace('http', 'ws');
    const ws = (socket = new WebSocket(url));
    lastSeen = Date.now();
    ws.onopen = () => ws.send(JSON.stringify(hello));
    ws.onmessage = ({ data }) => {
      if (ws !== socket) return;
      lastSeen = Date.now();
      retry = 0;
      if (data === 'pong') return;
      const msg = JSON.parse(data);
      // These mean the server has let us go, so reconnecting would be wrong.
      if (msg.fatal || ['closed', 'removed', 'replaced'].includes(msg.type)) stop();
      onMessage(msg);
    };
    ws.onclose = () => {
      if (ws === socket) lost();
    };
  }

  function lost() {
    if (stopped) return;
    socket = null;
    onOffline();
    clearTimeout(timer);
    timer = setTimeout(open, Math.min(500 * 2 ** retry++, 8000));
  }

  // A dropped network often leaves the socket looking open, so check that the server answers.
  // The server counts a screen as gone after 12 silent seconds. This has to give up and reconnect sooner.
  const heartbeat = setInterval(() => {
    if (!socket) return;
    if (Date.now() - lastSeen > 8000) {
      const dead = socket;
      lost();
      dead.close();
    } else if (socket.readyState === WebSocket.OPEN) socket.send('ping');
  }, 3000);

  const wake = () => {
    if (document.visibilityState === 'visible' && !socket && !stopped) open();
  };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);

  function stop() {
    stopped = true;
    clearInterval(heartbeat);
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('online', wake);
  }

  open();
  return {
    send(msg) {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(msg));
    },
    stop() {
      stop();
      socket?.close();
    },
  };
}

// Keeps the screen on while this page is showing. Browsers drop the lock whenever the page is hidden.
export function stayAwake() {
  const ask = () => {
    if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').catch(() => {});
  };
  document.addEventListener('visibilitychange', ask);
  // Safari only allows it after a tap.
  document.addEventListener('pointerdown', ask, { once: true });
  ask();
}
