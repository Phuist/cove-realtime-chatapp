import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { trackPresence } from '../services/presence.service.js';

import { setupMessageSocket } from './message.socket.js';
import { setupCallSocket } from './call.socket.js';

export const setupPresenceSocket = (io) => {
  const presence = trackPresence(io);
  // Middleware xác thực JWT cho Socket.io handshake
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.split(' ')[1];

      if (!token) {
        return next(new Error('Authentication error: Token is required'));
      }

      const decoded = jwt.verify(token, env.ACCESS_TOKEN_SECRET);
      socket.userId = decoded.userId;
      next();
    } catch (err) {
      return next(new Error('Authentication error: Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.userId;
    console.log(`🟢 User connected socket: ${userId} (${socket.id})`);

    // Join room cá nhân của user
    const room = `user:${userId}`;
    socket.join(room);
    const activeSockets = () => io.sockets.adapter.rooms.get(room)?.size ?? 0;

    // Thiết lập các sự kiện tin nhắn & cuộc gọi realtime cho socket
    setupMessageSocket(io, socket);
    setupCallSocket(io, socket);

    socket.on('disconnect', () => {
      console.log(`🔴 User disconnected socket: ${userId} (${socket.id})`);
      if (activeSockets() === 0) presence.offline(userId);
    });

    if (activeSockets() === 1) presence.online(userId);
  });
};
