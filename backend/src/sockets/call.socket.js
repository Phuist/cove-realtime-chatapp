import { User } from '../models/user.model.js';
import { createNewMessage } from '../services/message.service.js';
import { requireConversationMember } from '../services/conversation.service.js';
import { generateIceServers } from '../services/turn.service.js';
import { conversationRoom } from './message.socket.js';

// Quản lý thông tin cuộc gọi (userId -> CallSession)
const activeCallSessions = new Map();
const ringingTimeoutMs = 30_000;

// Helper định dạng giây thành text mm:ss (ví dụ: 02:15)
const formatDurationText = (seconds) => {
  if (!seconds || seconds <= 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

// Helper lưu tin nhắn nhật ký cuộc gọi vào DB và phát sóng tới room
const saveAndBroadcastCallMessage = async (
  io,
  { conversationId, callerId, callType, callStatus, callDuration = 0 }
) => {
  try {
    const callName = callType === 'audio' ? 'thoại' : 'video';
    let content = `Cuộc gọi ${callName}`;
    if (callStatus === 'missed') {
      content = `Đã nhỡ cuộc gọi ${callName}`;
    } else if (callStatus === 'declined') {
      content += ' bị từ chối';
    } else if (callStatus === 'busy') {
      content += ' bị bận';
    } else if (callStatus === 'completed') {
      content += ` (${formatDurationText(callDuration)})`;
    }

    const { message, conversation } = await createNewMessage({
      conversationId,
      senderId: callerId,
      type: 'call',
      content,
      callType,
      callStatus,
      callDuration,
    });

    // 1. Phát sóng tin nhắn cuộc gọi mới tới room
    io.to(conversationRoom(conversationId)).emit('message:new', {
      message,
      conversation,
    });

    // 2. Cập nhật sidebar conversation cho từng thành viên
    conversation.members.forEach((member) => {
      const memberId = member._id ? member._id.toString() : member.toString();
      io.to(`user:${memberId}`).emit('conversation:update', {
        conversation,
        message,
      });
    });
  } catch (err) {
    console.error('Lỗi khi lưu và phát sóng tin nhắn cuộc gọi:', err);
  }
};

export const setupCallSocket = (io, socket) => {
  const userId = socket.userId;

  const getSessionWithPeer = (toUserId) => {
    const session = activeCallSessions.get(userId);
    if (!session || activeCallSessions.get(toUserId) !== session) return null;
    if (session.callerId === userId) {
      return session.callerSocketId === socket.id && session.calleeId === toUserId ? session : null;
    }
    if (session.calleeSocketId && session.calleeSocketId !== socket.id) return null;
    return session.callerId === toUserId ? session : null;
  };

  const closeSession = (session) => {
    clearTimeout(session.ringingTimer);
    activeCallSessions.delete(session.callerId);
    activeCallSessions.delete(session.calleeId);
  };

  const endSession = async (session, toUserId, reason) => {
    closeSession(session);
    io.to(`user:${toUserId}`).emit('call:ended', { fromUserId: userId, reason });
    if (reason === 'no-answer') {
      io.to(session.callerSocketId).emit('call:ended', { fromUserId: session.calleeId, reason });
    }
    const callDuration = session.connectTime === null
      ? 0 : Math.max(1, Math.floor((Date.now() - session.connectTime) / 1000));
    await saveAndBroadcastCallMessage(io, {
      conversationId: session.conversationId,
      callerId: session.callerId,
      callType: session.callType,
      callStatus: callDuration ? 'completed' : 'missed',
      callDuration,
    });
  };

  socket.on('call:invite', async (payload, callback) => {
    const respond = (result) => {
      if (typeof callback === 'function') callback(result);
    };
    const { toUserId, conversationId, callType = 'video' } = payload ?? {};
    if (typeof toUserId !== 'string' || typeof conversationId !== 'string' || toUserId === userId ||
        (callType !== 'video' && callType !== 'audio')) {
      respond({ ok: false });
      return;
    }

    try {
      const conversation = await requireConversationMember(conversationId, userId);
      if ((callType === 'audio' && conversation.isGroup) ||
          !conversation.members.some((member) => String(member?._id ?? member) === toUserId)) {
        respond({ ok: false });
        return;
      }

      const caller = await User.findById(userId).select('_id fullName avatar username').lean();
      if (!caller || !socket.connected) {
        respond({ ok: false });
        return;
      }
      if (!io.sockets.adapter.rooms.has(`user:${toUserId}`)) {
        respond({ ok: false, reason: 'offline' });
        return;
      }
      if (activeCallSessions.has(userId) || activeCallSessions.has(toUserId)) {
        respond({ ok: false, reason: 'busy' });
        return;
      }

      const session = {
        callerId: userId,
        callerSocketId: socket.id,
        calleeId: toUserId,
        calleeSocketId: null,
        conversationId: String(conversation._id),
        callType,
        connectTime: null,
        iceServersByUser: new Map(),
        ringingTimer: setTimeout(() => {
          if (activeCallSessions.get(userId) !== session || session.connectTime !== null) return;
          void endSession(session, toUserId, 'no-answer');
        }, ringingTimeoutMs).unref(),
      };
      activeCallSessions.set(userId, session);
      activeCallSessions.set(toUserId, session);

      io.to(`user:${toUserId}`).emit('call:incoming', {
        fromUserId: userId,
        conversationId: session.conversationId,
        fromUserInfo: caller,
        callType: session.callType,
      });
      respond({ ok: true });
    } catch (error) {
      if (error.statusCode !== 403 && error.statusCode !== 404) {
        console.error('Lỗi khi gửi call:invite:', error);
      }
      respond({ ok: false });
    }
  });

  socket.on('call:accept', (payload) => {
    const { toUserId, conversationId } = payload ?? {};
    const session = getSessionWithPeer(toUserId);
    if (!session || session.calleeId !== userId || session.conversationId !== conversationId || session.connectTime !== null) return;

    session.calleeSocketId = socket.id;
    session.connectTime = Date.now();
    clearTimeout(session.ringingTimer);
    socket.to(`user:${userId}`).emit('call:ended', { fromUserId: toUserId, reason: 'answered-elsewhere' });
    io.to(session.callerSocketId).emit('call:accepted', {
      fromUserId: userId,
      conversationId: session.conversationId,
    });
  });

  socket.on('call:reject', async (payload) => {
    const { toUserId, conversationId, reason } = payload ?? {};
    const session = getSessionWithPeer(toUserId);
    if (!session || session.calleeId !== userId || session.conversationId !== conversationId || session.connectTime !== null) return;

    const status = reason === 'busy' ? 'busy' : 'declined';
    closeSession(session);
    io.to(session.callerSocketId).emit('call:rejected', {
      fromUserId: userId,
      conversationId: session.conversationId,
      reason: status,
    });
    await saveAndBroadcastCallMessage(io, {
      conversationId: session.conversationId,
      callerId: session.callerId,
      callType: session.callType,
      callStatus: status,
    });
  });

  socket.on('call:signal', (payload) => {
    const { toUserId, signalData } = payload ?? {};
    const session = getSessionWithPeer(toUserId);
    if (!session?.calleeSocketId || !signalData || typeof signalData !== 'object') return;

    const peerSocketId = userId === session.callerId ? session.calleeSocketId : session.callerSocketId;
    io.to(peerSocketId).emit('call:signal', { fromUserId: userId, signalData });
  });

  socket.on('call:ice-servers', async (payload, respond) => {
    if (typeof respond !== 'function') return;
    const { toUserId, conversationId } = payload ?? {};
    const session = getSessionWithPeer(toUserId);
    if (!session || session.conversationId !== conversationId) {
      respond({ ok: false });
      return;
    }

    if (!session.iceServersByUser.has(userId)) {
      session.iceServersByUser.set(userId, generateIceServers().catch(() => {
        console.warn('Không thể cấp thông tin TURN cho cuộc gọi');
        return null;
      }));
    }
    const iceServers = await session.iceServersByUser.get(userId);
    if (!socket.connected) return;
    respond(iceServers && getSessionWithPeer(toUserId) === session ? { ok: true, iceServers } : { ok: false });
  });

  socket.on('call:end', async (payload) => {
    const { toUserId } = payload ?? {};
    const session = getSessionWithPeer(toUserId);
    if (session) await endSession(session, toUserId);
  });

  socket.on('disconnect', async () => {
    const session = activeCallSessions.get(userId);
    if (!session) return;

    const isCaller = session.callerId === userId;
    const activeSocketId = isCaller ? session.callerSocketId : session.calleeSocketId;
    if (activeSocketId ? activeSocketId !== socket.id : io.sockets.adapter.rooms.has(`user:${userId}`)) return;

    await endSession(session, isCaller ? session.calleeId : session.callerId, 'disconnected');
  });
};
