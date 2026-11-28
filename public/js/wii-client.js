(function (global) {
  function getOrCreatePin() {
    const params = new URLSearchParams(global.location.search);
    const fromUrl = params.get('pin');
    if (fromUrl && /^\d{4}$/.test(fromUrl)) {
      return fromUrl;
    }
    const generated = String(Math.floor(1000 + Math.random() * 9000));
    params.set('pin', generated);
    const nextUrl = global.location.pathname + '?' + params.toString();
    global.history.replaceState(null, '', nextUrl);
    return generated;
  }

  function createClient(options) {
    const opts = options || {};
    const pin = getOrCreatePin();
    let ws = null;
    let reconnectTimer = null;
    let peer = null;
    let peerConn = null;
    let connected = false;
    let lastSensorAt = 0;

    function notifyStatus(val) {
      if (connected !== val) {
        connected = val;
        if (typeof opts.onStatus === 'function') {
          opts.onStatus(connected);
        }
      }
    }

    function handleIncoming(raw) {
      let msg;
      try {
        msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } catch (err) {
        return;
      }
      if (!msg || typeof msg !== 'object') {
        return;
      }

      const now = performance.now();

      if (msg.type === 'ping') {
        lastSensorAt = now;
        notifyStatus(true);
      } else if (msg.type === 'sensor_frame') {
        lastSensorAt = now;
        notifyStatus(true);
        if (typeof opts.onSensor === 'function') {
          opts.onSensor(msg);
        }
      } else if (msg.type === 'swing') {
        lastSensorAt = now;
        notifyStatus(true);
        if (typeof opts.onSwing === 'function') {
          opts.onSwing(msg.power || msg.swing || 22);
        }
      } else if (msg.type === 'button' || msg.type === 'action') {
        lastSensorAt = now;
        notifyStatus(true);
        const btn = msg.btn || msg.button || 'A';
        const btnState = msg.state || 'down';
        if (typeof opts.onButton === 'function') {
          opts.onButton(btn, btnState);
        }
      } else if (msg.type === 'controller_status' || msg.type === 'status') {
        notifyStatus(Boolean(msg.connected));
        if (msg.connected) {
          lastSensorAt = now;
        }
      }
    }

    function getWsUrl() {
      if (global.location.protocol === 'http:' || global.location.protocol === 'https:') {
        const proto = global.location.protocol === 'https:' ? 'wss:' : 'ws:';
        return proto + '//' + global.location.host;
      }
      return 'ws://localhost:3000';
    }

    function connectWs() {
      try {
        ws = new WebSocket(getWsUrl());
      } catch (err) {
        scheduleReconnect();
        return;
      }
      ws.addEventListener('open', function () {
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        ws.send(JSON.stringify({ type: 'register_host', pin: pin }));
      });
      ws.addEventListener('message', function (e) {
        handleIncoming(e.data);
      });
      ws.addEventListener('close', function () {
        if (!(peerConn && peerConn.open)) {
          notifyStatus(false);
        }
        scheduleReconnect();
      });
      ws.addEventListener('error', function () {
        if (ws) {
          ws.close();
        }
      });
    }

    function scheduleReconnect() {
      if (reconnectTimer) {
        return;
      }
      reconnectTimer = setTimeout(function () {
        reconnectTimer = null;
        connectWs();
      }, 2500);
    }

    function initPeer() {
      if (typeof global.Peer === 'undefined') {
        return;
      }
      try {
        if (peer) {
          peer.destroy();
        }
        peer = new global.Peer('move-phone-' + pin);
        peer.on('connection', function (conn) {
          peerConn = conn;
          conn.on('open', function () {
            lastSensorAt = performance.now();
            notifyStatus(true);
            conn.send(JSON.stringify({ type: 'joined', pin: pin }));
          });
          conn.on('data', function (data) {
            handleIncoming(data);
          });
          conn.on('close', function () {
            if (peerConn === conn) {
              peerConn = null;
              notifyStatus(false);
            }
          });
        });
        peer.on('error', function (err) {
          if (err && err.type === 'unavailable-id') {
            setTimeout(initPeer, 1200);
          }
        });
      } catch (err) {}
    }

    global.addEventListener('beforeunload', function () {
      if (peer) {
        try { peer.destroy(); } catch (e) {}
      }
    });

    connectWs();
    initPeer();

    setInterval(function () {
      if (connected && performance.now() - lastSensorAt > 10000 && !(peerConn && peerConn.open)) {
        notifyStatus(false);
      }
    }, 2000);

    return {
      getPin: function () {
        return pin;
      },
      isConnected: function () {
        return connected;
      },
      sendHit: function () {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send('{"type":"hit"}');
        }
        if (peerConn && peerConn.open) {
          peerConn.send('{"type":"hit"}');
        }
      },
      navigateTo: function (relativePath) {
        if (peer) {
          try { peer.destroy(); } catch (e) {}
        }
        if (ws) {
          try { ws.close(); } catch (e) {}
        }
        const sep = relativePath.indexOf('?') >= 0 ? '&' : '?';
        global.location.href = relativePath + sep + 'pin=' + encodeURIComponent(pin);
      }
    };
  }

  global.WiiClient = { create: createClient };
})(window);
