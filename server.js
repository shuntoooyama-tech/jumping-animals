const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.json({ ok: true }));

const players = new Map();
let stage = 1;
let timedPadsUntil = 0;
let energyBridgeOpen = false;
let finalBridgeOpen = false;
let movingPlatformActive = false;
let stageFinishing = false;
const colors = ['#55d6be', '#ffb86b', '#c29bff', '#ff7795', '#74b9ff', '#f6e05e'];

function plateCount() {
  return [...players.values()].filter(p => Math.abs(p.x + 4.5) < 1.1 && Math.abs(p.z - 5) < 1.1 && p.y < 2.4).length;
}
function maybeFinishStage() {
  if (stageFinishing || players.size === 0) return;
  const allAtGoal = [...players.values()].every(p => p.x > 29.5 && p.x < 33.5 && p.z > -8.5 && p.z < -3 && p.y < 2.5);
  if (!allAtGoal) return;
  stageFinishing = true;
  const completed = stage;
  if (stage >= 50) {
    io.emit('campaign-complete', { completed });
    return;
  }
  setTimeout(() => {
    stage += 1;
    timedPadsUntil = 0;
    energyBridgeOpen = false;
    finalBridgeOpen = false;
    movingPlatformActive = false;
    stageFinishing = false;
    for (const p of players.values()) {
      p.x = 0; p.y = 0.9; p.z = 5; p.yaw = 0; p.frozen = false; p.grounded = true;
    }
    io.emit('stage-start', { stage, completed, players: [...players.values()] });
  }, 1800);
}

io.on('connection', (socket) => {
  const color = colors[players.size % colors.length];
  const player = { id: socket.id, name: `プレイヤー${players.size + 1}`, color, x: 0, y: 0.9, z: 5, yaw: 0, frozen: false, grounded: true };
  players.set(socket.id, player);
  socket.emit('welcome', { id: socket.id, color, players: [...players.values()], stage, timedPadsUntil, energyBridgeOpen, finalBridgeOpen, movingPlatformActive });
  socket.broadcast.emit('player-joined', player);

  socket.on('move', (data) => {
    const current = players.get(socket.id);
    if (!current || !data || ![data.x, data.y, data.z, data.yaw].every(Number.isFinite)) return;
    current.x = Math.max(-30, Math.min(40, data.x));
    current.y = Math.max(-8, Math.min(30, data.y));
    current.z = Math.max(-30, Math.min(30, data.z));
    current.yaw = data.yaw;
    current.frozen = Boolean(data.frozen);
    current.grounded = Boolean(data.grounded);
    io.emit('player-moved', current);
    if (plateCount() >= 2 && timedPadsUntil < Date.now()) {
      timedPadsUntil = Date.now() + Math.max(6500, 13000 - stage * 100);
      io.emit('timed-pads', { until: timedPadsUntil, duration: timedPadsUntil - Date.now() });
    }
    const frozenInValley = [...players.values()].filter(p => p.frozen && p.x > 11 && p.x < 17 && p.z > -7 && p.z < -1).length;
    if (!energyBridgeOpen && frozenInValley >= 2) {
      energyBridgeOpen = true;
      io.emit('energy-bridge');
    }
    if (!finalBridgeOpen && current.x > 20.1 && current.x < 22.5 && current.z > -7.5 && current.z < -5 && current.y < 1.8) {
      finalBridgeOpen = true;
      io.emit('final-bridge');
    }
    maybeFinishStage();
  });

  socket.on('lever-pulled', () => {
    const p = players.get(socket.id);
    if (!p || Math.hypot(p.x - 10, p.z + 3.5) > 3.2) return;
    movingPlatformActive = !movingPlatformActive;
    io.emit('lever-state', { active: movingPlatformActive, by: p.name });
  });

  socket.on('rescue-request', (targetId) => {
    const rescuer = players.get(socket.id);
    const fallen = players.get(targetId);
    if (!rescuer || !fallen || fallen.id === rescuer.id || fallen.y > -3.5) return;
    const position = { x: rescuer.x, y: Math.max(rescuer.y, 0.9) + 1, z: rescuer.z };
    fallen.x = position.x; fallen.y = position.y; fallen.z = position.z; fallen.frozen = false; fallen.grounded = false;
    io.emit('player-rescued', { id: fallen.id, ...position });
  });

  socket.on('goal-check', () => {
    maybeFinishStage();
  });

  socket.on('disconnect', () => {
    players.delete(socket.id);
    io.emit('player-left', socket.id);
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`Game server listening on ${PORT}`));
