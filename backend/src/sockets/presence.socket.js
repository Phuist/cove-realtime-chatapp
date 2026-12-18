import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/user.model.js';
import { trackPresence } from '../services/presence.service.js';
import { logPresence, showSocketDebugLogs } from '../utils/presenceLog.js';

import { setupMessageSocket } from './message.socket.js';
import { setupCallSocket } from './call.socket.js';

export const setupPresenceSocket = (io) => {
  const presence = trackPresence(io);
  const identities = new Map();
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

    // Join room cá nhân của user
    const room = `user:${userId}`;
    socket.join(room);
    const activeSockets = () => io.sockets.adapter.rooms.get(room)?.size ?? 0;
    const socketsAtConnect = activeSockets();

    if (showSocketDebugLogs && !identities.has(userId)) {
      const identity = { username: undefined };
      identities.set(userId, identity);
      // The username is optional and the lookup must not delay presence or socket events.
      void User.findById(userId).select('username').lean().maxTimeMS(1500).exec()
        .then((user) => { identity.username = user?.username; })
        .catch(() => {});
    }

    const identity = identities.get(userId);
    const logDetails = () => ({ userId, socketId: socket.id, username: identity?.username });
    logPresence('debug', 'socket.connected', { ...logDetails(), activeSockets: socketsAtConnect });

    // Thiết lập các sự kiện tin nhắn & cuộc gọi realtime cho socket
    setupMessageSocket(io, socket);
    setupCallSocket(io, socket);

    socket.on('disconnect', (reason) => {
      const socketsLeft = activeSockets();
      const disconnectDetails = () => ({ ...logDetails(), reason, socketsLeft });
      logPresence('debug', 'socket.disconnected', disconnectDetails());
      if (socketsLeft === 0) {
        identities.delete(userId);
        presence.offline(userId, disconnectDetails);
      }
    });

    if (socketsAtConnect === 1) {
      presence.online(userId, () => ({ ...logDetails(), activeSockets: activeSockets() }));
    }
  });
};
