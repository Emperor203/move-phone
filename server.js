const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

const server = http.createServer((req, res) => {
  const reqPath = req.url.split('?')[0];
  const filePath = path.join(PUBLIC_DIR, reqPath === '/' ? 'index.html' : reqPath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
const rooms = new Map();

function sendJson(ws, payload) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

wss.on('connection', (ws) => {
  ws.role = null;
  ws.pin = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') {
      return;
    }

    if (msg.type === 'register_host' && msg.pin) {
      const pin = String(msg.pin);
      ws.role = 'host';
      ws.pin = pin;
      const existing = rooms.get(pin);
      if (existing && existing.cleanupTimer) {
        clearTimeout(existing.cleanupTimer);
      }
      rooms.set(pin, { host: ws, controller: existing ? existing.controller : null, cleanupTimer: null });
      if (existing && existing.controller && existing.controller.readyState === 1) {
        sendJson(ws, { type: 'controller_status', connected: true });
      }
      return;
    }

    if (msg.type === 'join_controller' && msg.pin) {
      const pin = String(msg.pin).trim();
      const room = rooms.get(pin);
      if (!room || !room.host || room.host.readyState !== 1) {
        sendJson(ws, { type: 'error', message: 'Комната с таким PIN не найдена' });
        return;
      }
      ws.role = 'controller';
      ws.pin = pin;
      room.controller = ws;
      sendJson(ws, { type: 'joined', pin });
      sendJson(room.host, { type: 'controller_status', connected: true });
      return;
    }

    if (!ws.pin) {
      return;
    }
    const room = rooms.get(ws.pin);
    if (!room) {
      return;
    }

    if (ws.role === 'controller' && room.host) {
      sendJson(room.host, msg);
    } else if (ws.role === 'host' && room.controller) {
      sendJson(room.controller, msg);
    }
  });

  ws.on('close', () => {
    if (!ws.pin) {
      return;
    }
    const room = rooms.get(ws.pin);
    if (!room) {
      return;
    }
    if (ws.role === 'controller' && room.controller === ws) {
      room.controller = null;
      sendJson(room.host, { type: 'controller_status', connected: false });
    } else if (ws.role === 'host' && room.host === ws) {
      room.host = null;
      const pin = ws.pin;
      room.cleanupTimer = setTimeout(() => {
        const current = rooms.get(pin);
        if (current && !current.host) {
          if (current.controller) {
            sendJson(current.controller, { type: 'error', message: 'Игра на ноутбуке закрыта' });
          }
          rooms.delete(pin);
        }
      }, 10000);
    }
  });
});

function getLocalIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

server.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIps();
  console.log('Server running:');
  console.log('  Laptop: http://localhost:' + PORT);
  for (const ip of ips) {
    console.log('  Phone:  http://' + ip + ':' + PORT + '/controller.html');
  }
});
