const { WebSocketServer } = require('ws');

let wss = null;

function initWebSocket(server) {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
    ws.on('error', (err) => {
      console.error('[WS] Client error:', err.message);
    });
    ws.send(
      JSON.stringify({
        type: 'CONNECTION_ACK',
        timestamp: new Date().toISOString(),
      })
    );
  });

  const interval = setInterval(() => {
    if (!wss) return;
    wss.clients.forEach((ws) => {
      if (ws.isAlive === false) return ws.terminate();
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on('close', () => {
    clearInterval(interval);
  });

  return wss;
}

function broadcast(payload) {
  if (!wss) return 0;
  const serialized = JSON.stringify(payload);
  let sent = 0;
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.send(serialized);
      sent++;
    }
  });
  return sent;
}

function getClientCount() {
  if (!wss) return 0;
  let count = 0;
  wss.clients.forEach((client) => {
    if (client.readyState === 1) count++;
  });
  return count;
}

function closeWebSocket() {
  if (wss) {
    wss.close();
    wss = null;
  }
}

module.exports = {
  initWebSocket,
  broadcast,
  getClientCount,
  closeWebSocket,
};
