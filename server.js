const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.use(express.static(path.join(__dirname, 'public')));

const players = new Map();

io.on('connection', (socket) => {
  console.log(`[연결] 소켓 접속: ${socket.id}`);

  socket.on('joinClub', ({ profile, pos, rotY }) => {
    const safeProfile = {
      id: socket.id,
      name: String(profile.name || '익명').slice(0, 12),
      mbti: String(profile.mbti || 'ENFP').slice(0, 6),
      bio: String(profile.bio || '반갑습니다!').slice(0, 40),
      color: String(profile.color || '#00f0ff'),
      tags: Array.isArray(profile.tags) ? profile.tags.slice(0, 3) : [],
      datingOpen: Boolean(profile.datingOpen)
    };

    const playerData = {
      id: socket.id,
      profile: safeProfile,
      pos: pos || { x: 0, z: 8 },
      rotY: rotY || 0
    };

    players.set(socket.id, playerData);

    socket.emit('initPlayers', {
      myId: socket.id,
      players: Array.from(players.values())
    });

    socket.broadcast.emit('playerJoined', playerData);
    console.log(`[입장] ${safeProfile.name} (${socket.id}) | 현재 접속자: ${players.size}명`);
  });

  socket.on('move', ({ pos, rotY }) => {
    const player = players.get(socket.id);
    if (!player) return;

    player.pos = pos;
    player.rotY = rotY;
    socket.broadcast.emit('playerMoved', {
      id: socket.id,
      pos,
      rotY
    });
  });

  socket.on('updateStatus', ({ datingOpen }) => {
    const player = players.get(socket.id);
    if (!player) return;

    player.profile.datingOpen = Boolean(datingOpen);
    socket.broadcast.emit('playerStatusUpdated', {
      id: socket.id,
      datingOpen: player.profile.datingOpen
    });
  });

  socket.on('globalChat', ({ text }) => {
    const player = players.get(socket.id);
    if (!player || !text) return;

    const cleanText = String(text).trim().slice(0, 200);
    if (!cleanText) return;

    socket.broadcast.emit('globalChat', {
      fromId: socket.id,
      fromName: player.profile.name,
      text: cleanText
    });
  });

  socket.on('emote', ({ emote }) => {
    if (!players.has(socket.id)) return;
    socket.broadcast.emit('emote', {
      id: socket.id,
      emote: String(emote).slice(0, 4)
    });
  });

  socket.on('dateRequest', ({ toId }) => {
    const sender = players.get(socket.id);
    const receiver = players.get(toId);
    if (!sender || !receiver) return;

    io.to(toId).emit('dateRequestReceived', {
      fromProfile: sender.profile
    });
  });

  socket.on('dateResponse', ({ toId, accepted }) => {
    const responder = players.get(socket.id);
    const requester = players.get(toId);
    if (!responder || !requester) return;

    io.to(toId).emit('dateResponseResult', {
      accepted: Boolean(accepted),
      partnerProfile: responder.profile
    });
  });

  socket.on('privateChat', ({ toId, text }) => {
    const sender = players.get(socket.id);
    if (!sender || !players.has(toId) || !text) return;

    const cleanText = String(text).trim().slice(0, 200);
    if (!cleanText) return;

    io.to(toId).emit('privateChatReceived', {
      fromId: socket.id,
      fromName: sender.profile.name,
      text: cleanText
    });
  });

  socket.on('disconnect', () => {
    const player = players.get(socket.id);
    if (player) {
      console.log(`[퇴장] ${player.profile.name} (${socket.id})`);
      players.delete(socket.id);
      io.emit('playerLeft', {
        id: socket.id,
        name: player.profile.name
      });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`===========================================`);
  console.log(`🎧 NEON LOUNGE 3D 멀티플레이 서버 가동 중!`);
  console.log(`👉 접속 주소: http://localhost:${PORT}`);
  console.log(`===========================================`);
});
