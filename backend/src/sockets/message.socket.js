import { createNewMessage } from '../services/message.service.js';
import { requireConversationMember } from '../services/conversation.service.js';

export const conversationRoom = (id) => `conversation:${String(id).toLowerCase()}`;

export const setupMessageSocket = (io, socket) => {
  const userId = socket.userId;
  const pendingJoins = new Map();

  socket.on('conversation:join', async (payload, callback) => {
    const conversationId = payload?.conversationId;
    if (typeof conversationId !== 'string') return;
    const room = conversationRoom(conversationId);
    const request = Symbol();
    pendingJoins.set(room, request);
    try {
      await requireConversationMember(conversationId, userId);
      if (!socket.connected || pendingJoins.get(room) !== request) return;
      await socket.join(room);
      try {
        await requireConversationMember(conversationId, userId);
      } catch (error) {
        await socket.leave(room);
        throw error;
      }
      if (pendingJoins.get(room) === request && typeof callback === 'function') {
        callback({ status: 'ok' });
      }
    } catch (error) {
      if (pendingJoins.get(room) === request && typeof callback === 'function') {
        callback({ status: 'error', statusCode: error.statusCode ?? 500 });
      }
    } finally {
      if (pendingJoins.get(room) === request) pendingJoins.delete(room);
    }
  });

  socket.on('conversation:leave', ({ conversationId } = {}) => {
    const room = conversationRoom(conversationId);
    pendingJoins.delete(room);
    socket.leave(room);
  });

  // Client gửi tin nhắn realtime qua Socket
  socket.on(
    'message:send',
    async ({ conversationId, content, type, mediaUrl, fileName, fileSize }, callback) => {
      try {
        const { message, conversation } = await createNewMessage({
          conversationId,
          senderId: userId,
          content,
          type,
          mediaUrl,
          fileName,
          fileSize,
        });

        // 1. Phát sóng tin nhắn mới đến room cuộc trò chuyện
        io.to(conversationRoom(conversation._id)).emit('message:new', {
          message,
          conversation,
        });

        // 2. Phát sóng cập nhật danh sách conversation cho từng thành viên
        conversation.members.forEach((member) => {
          const memberId = member._id ? member._id.toString() : member.toString();
          io.to(`user:${memberId}`).emit('conversation:update', {
            conversation,
            message,
          });
        });

        if (typeof callback === 'function') {
          callback({ status: 'ok', message });
        }
      } catch (error) {
        console.error('Lỗi khi gửi tin nhắn qua Socket:', error);
        if (typeof callback === 'function') {
          callback({ status: 'error', message: error.message });
        }
      }
    }
  );

  // Chỉ báo đang gõ (Typing Indicator)
  socket.on('typing:start', ({ conversationId }) => {
    if (socket.rooms.has(conversationRoom(conversationId))) {
      socket.to(conversationRoom(conversationId)).emit('typing:start', {
        conversationId,
        userId,
      });
    }
  });

  socket.on('typing:stop', ({ conversationId }) => {
    if (socket.rooms.has(conversationRoom(conversationId))) {
      socket.to(conversationRoom(conversationId)).emit('typing:stop', {
        conversationId,
        userId,
      });
    }
  });
};
