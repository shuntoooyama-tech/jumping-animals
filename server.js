const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
const GATE_SIZES = [2, 3, 4];
const COLORS = ['#55d6be', '#ffb86b', '#c29bff', '#ff7795', '#74b9ff', '#f6e05e'];
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_req, res) => res.json({ ok: true }));

const players = new Map();
const gates = new Map(GATE_SIZES.map(size => [size, { ids: [], readyAt: 0, required: size }]));
let nextPlayerNumber = 1;
let nextMatchNumber = 1;
let activeMatch = null;

function view(p) {
  return { id: p.id, name: p.name, color: p.color, x: p.x, y: p.y, z: p.z, yaw: p.yaw, frozen: p.frozen, grounded: p.grounded };
}
function snapshot() {
  const gateView = {};
  for (const size of GATE_SIZES) {
    const gate = gates.get(size);
    gateView[size] = { required: size, ready: Boolean(gate.readyAt), slots: gate.ids.map(id => {
      const p = players.get(id); return p ? { id, name: p.name, color: p.color } : null;
    }).filter(Boolean) };
  }
  return {
    lobbyPlayers: [...players.values()].filter(p => p.phase === 'lobby').map(p => ({ id: p.id, name: p.name, color: p.color, gate: p.gate, x: p.x, y: p.y, z: p.z, yaw: p.yaw })),
    gates: gateView,
    activeMatch: activeMatch ? { stage: activeMatch.stage, size: activeMatch.gateSize, count: activeMatch.playerIds.length } : null
  };
}
function broadcastLobby() { io.emit('lobby-state', snapshot()); }
function removeFromGates(id) {
  for (const gate of gates.values()) {
    gate.ids = gate.ids.filter(playerId => playerId !== id);
    if (gate.ids.length < gate.required) gate.readyAt = 0;
  }
}
function updateLobbyGatePresence(p) {
  if (!p.nameSet || p.phase !== 'lobby') return;
  const previousGate = p.gate;
  const positions = { 2: { x: -10, z: -4, r: 1.45 }, 3: { x: 0, z: -4, r: 1.9 }, 4: { x: 10, z: -4, r: 2.35 } };
  const currentGate = p.gate && positions[p.gate];
  if (currentGate && Math.hypot(p.x - currentGate.x, p.z - currentGate.z) >= currentGate.r) {
    removeFromGates(p.id); p.gate = null;
  }
  if (!p.gate) {
    for (const size of GATE_SIZES) {
      const gate = gates.get(size), spot = positions[size];
      if (gate.ids.length < size && Math.hypot(p.x - spot.x, p.z - spot.z) < spot.r) {
        gate.ids.push(p.id); p.gate = size;
        if (gate.ids.length === size) gate.readyAt = Date.now();
        break;
      }
    }
  }
  if (p.gate !== previousGate) { broadcastLobby(); launchNextGate(); }
}
function spawnFor(index) { return { x: -1.2 + (index % 3) * 1.2, y: .9, z: 5 + Math.floor(index / 3) * 1.4, yaw: Math.PI }; }

function launchNextGate() {
  if (activeMatch) return;
  const ready = GATE_SIZES.map(size => ({ size, gate: gates.get(size) }))
    .filter(v => v.gate.readyAt && v.gate.ids.length === v.size)
    .sort((a, b) => a.gate.readyAt - b.gate.readyAt)[0];
  if (!ready) return;
  const ids = ready.gate.ids.splice(0, ready.size);
  ready.gate.readyAt = 0;
  const match = activeMatch = {
    id: `match-${nextMatchNumber}`, room: `stage-${nextMatchNumber++}`, gateSize: ready.size,
    playerIds: ids, stage: 1, timedPadsUntil: 0, energyBridgeOpen: false,
    finalBridgeOpen: false, movingPlatformActive: false, stageFinishing: false
  };
  ids.forEach((id, i) => {
    const p = players.get(id); if (!p) return;
    p.phase = 'stage'; p.gate = null; p.matchId = match.id;
    Object.assign(p, spawnFor(i)); p.frozen = false; p.grounded = true;
    io.sockets.sockets.get(id)?.join(match.room);
  });
  io.to(match.room).emit('stage-start', { stage: 1, players: ids.map(id => players.get(id)).filter(Boolean).map(view), gateSize: ready.size });
  broadcastLobby();
}
function returnToLobby(match, completedStage) {
  if (activeMatch !== match) return;
  io.to(match.room).emit('return-lobby', { completedStage });
  match.playerIds.forEach((id, i) => {
    const p = players.get(id); if (!p) return;
    io.sockets.sockets.get(id)?.leave(match.room);
    p.phase = 'lobby'; p.matchId = null; p.gate = null;
    Object.assign(p, { x: -2 + i * 1.5, y: .9, z: 8, yaw: Math.PI }); p.frozen = false; p.grounded = true;
  });
  activeMatch = null;
  broadcastLobby();
  launchNextGate();
}
function finishIfEveryoneAtGoal(match) {
  if (!match || activeMatch !== match || match.stageFinishing || !match.playerIds.length) return;
  const allThere = match.playerIds.every(id => {
    const p = players.get(id);
    return p && p.x > 56 && p.x < 63 && p.z > -8.5 && p.z < -3 && p.y < 2.5;
  });
  if (!allThere) return;
  match.stageFinishing = true;
  if (match.stage >= 50) {
    io.to(match.room).emit('campaign-complete', { completed: 50 });
    setTimeout(() => returnToLobby(match, 50), 4500);
    return;
  }
  setTimeout(() => {
    if (activeMatch !== match) return;
    match.stage++;
    match.timedPadsUntil = 0; match.energyBridgeOpen = false; match.finalBridgeOpen = false;
    match.movingPlatformActive = false; match.stageFinishing = false;
    match.playerIds.forEach((id, i) => { const p = players.get(id); if (p) { Object.assign(p, spawnFor(i)); p.frozen = false; p.grounded = true; } });
    io.to(match.room).emit('stage-start', { stage: match.stage, players: match.playerIds.map(id => players.get(id)).filter(Boolean).map(view), gateSize: match.gateSize });
  }, 1800);
}

io.on('connection', socket => {
  const n = nextPlayerNumber++;
  const p = { id: socket.id, name: `プレイヤー${n}`, nameSet: false, color: COLORS[(n - 1) % COLORS.length], x: 0, y: .9, z: 8, yaw: Math.PI, frozen: false, grounded: true, phase: 'lobby', gate: null, matchId: null };
  players.set(socket.id, p);
  socket.emit('welcome', { id: p.id, name: p.name, color: p.color });
  broadcastLobby();

  socket.on('set-name', rawName => {
    const current = players.get(socket.id);
    if (!current || current.phase !== 'lobby' || typeof rawName !== 'string') return;
    const clean = rawName.replace(/[<>\u0000-\u001f\u007f]/g, '').trim().slice(0, 14);
    if (!clean) return socket.emit('name-error', '1文字以上のニックネームを入力してください');
    current.name = clean;
    current.nameSet = true;
    socket.emit('name-saved', { name: clean });
    broadcastLobby();
  });

  socket.on('choose-gate', rawSize => {
    const current = players.get(socket.id), size = Number(rawSize), gate = gates.get(size);
    if (!current || current.phase !== 'lobby' || !current.nameSet || !gate) return;
    removeFromGates(socket.id);
    if (gate.ids.length >= size) { current.gate = null; broadcastLobby(); return; }
    gate.ids.push(socket.id); current.gate = size;
    if (gate.ids.length === size) gate.readyAt = Date.now();
    broadcastLobby(); launchNextGate();
  });
  socket.on('leave-gate', () => {
    const current = players.get(socket.id); if (!current || current.phase !== 'lobby') return;
    removeFromGates(socket.id); current.gate = null; broadcastLobby(); launchNextGate();
  });
  socket.on('lobby-move', data => {
    const current = players.get(socket.id);
    if (!current || current.phase !== 'lobby' || !data || ![data.x, data.y, data.z, data.yaw].every(Number.isFinite)) return;
    current.x = Math.max(-17, Math.min(17, data.x)); current.y = .9;
    current.z = Math.max(-12, Math.min(11, data.z)); current.yaw = data.yaw;
    io.emit('lobby-moved', view(current));
    updateLobbyGatePresence(current);
  });
  socket.on('move', data => {
    const current = players.get(socket.id), match = activeMatch;
    if (!current || current.phase !== 'stage' || !match || current.matchId !== match.id || !match.playerIds.includes(socket.id)) return;
    if (!data || ![data.x, data.y, data.z, data.yaw].every(Number.isFinite)) return;
    const frozen = Boolean(data.frozen);
    if (current.frozen && frozen) { current.yaw = data.yaw; io.to(match.room).emit('player-moved', view(current)); return; }
    current.x = Math.max(-30, Math.min(70, data.x)); current.y = Math.max(-8, Math.min(30, data.y)); current.z = Math.max(-30, Math.min(30, data.z));
    current.yaw = data.yaw; current.frozen = frozen; current.grounded = Boolean(data.grounded);
    io.to(match.room).emit('player-moved', view(current));
    const teamThreshold = Math.min(match.gateSize, 2 + ((match.stage - 1) % Math.max(1, match.gateSize - 1)));
    const onStartPlate = match.playerIds.map(id => players.get(id)).filter(q => q && Math.abs(q.x + 4.5) < 1.1 && Math.abs(q.z - 5) < 1.1 && q.y < 2.4).length;
    if (onStartPlate >= teamThreshold && match.timedPadsUntil < Date.now()) {
      match.timedPadsUntil = Date.now() + Math.max(6500, 13000 - match.stage * 100);
      io.to(match.room).emit('timed-pads', { until: match.timedPadsUntil });
    }
    const frozenInValley = match.playerIds.map(id => players.get(id)).filter(q => q && q.frozen && q.x > 11 && q.x < 17 && q.z > -7 && q.z < -1).length;
    if (!match.energyBridgeOpen && frozenInValley >= teamThreshold) { match.energyBridgeOpen = true; io.to(match.room).emit('energy-bridge'); }
    if (!match.finalBridgeOpen && current.x > 37.1 && current.x < 39.5 && current.z > -7.5 && current.z < -5 && current.y < 1.8) { match.finalBridgeOpen = true; io.to(match.room).emit('final-bridge'); }
    finishIfEveryoneAtGoal(match);
  });
  socket.on('lever-pulled', () => {
    const q = players.get(socket.id), match = activeMatch;
    if (!q || q.phase !== 'stage' || !match || q.matchId !== match.id || Math.hypot(q.x - 10, q.z + 3.5) > 3.2) return;
    match.movingPlatformActive = !match.movingPlatformActive;
    io.to(match.room).emit('lever-state', { active: match.movingPlatformActive, by: q.name });
  });
  socket.on('rescue-request', targetId => {
    const rescuer = players.get(socket.id), fallen = players.get(targetId), match = activeMatch;
    if (!rescuer || !fallen || !match || rescuer.matchId !== match.id || fallen.matchId !== match.id || fallen.id === rescuer.id || fallen.y > -3.5) return;
    const position = { x: rescuer.x, y: Math.max(rescuer.y, .9) + 1, z: rescuer.z };
    Object.assign(fallen, position, { frozen: false, grounded: false });
    io.to(match.room).emit('player-rescued', { id: fallen.id, ...position });
  });
  socket.on('goal-check', () => { const q = players.get(socket.id); if (q?.phase === 'stage' && activeMatch?.id === q.matchId) finishIfEveryoneAtGoal(activeMatch); });
  socket.on('disconnect', () => {
    const current = players.get(socket.id);
    if (current?.phase === 'lobby') removeFromGates(socket.id);
    if (current?.phase === 'stage' && activeMatch?.id === current.matchId) {
      io.to(activeMatch.room).emit('player-left', socket.id);
      activeMatch.playerIds = activeMatch.playerIds.filter(id => id !== socket.id);
      if (!activeMatch.playerIds.length) activeMatch = null; else finishIfEveryoneAtGoal(activeMatch);
    }
    players.delete(socket.id); broadcastLobby(); launchNextGate();
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`Game server listening on ${PORT}`));
