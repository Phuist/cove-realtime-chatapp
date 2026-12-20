const schema = (name) => ({ $ref: '#/components/schemas/' + name });
const response = (name) => ({ $ref: '#/components/responses/' + name });
const object = (properties, required = []) => ({
  type: 'object',
  properties,
  ...(required.length ? { required } : {}),
});
const array = (items) => ({ type: 'array', items });
const json = (value) => ({ 'application/json': { schema: value } });
const body = (value, required = true) => ({ required, content: json(value) });
const pathId = (name) => ({ in: 'path', name, required: true, schema: schema('ObjectId') });
const query = (name, value, options = {}) => ({ in: 'query', name, schema: value, ...options });

const text = { type: 'string' };
const boolean = { type: 'boolean' };
const count = { type: 'integer', minimum: 0 };
const dateTime = { type: 'string', format: 'date-time' };
const nullObject = { type: 'object', nullable: true, enum: [null] };
const username = {
  type: 'string', minLength: 3, maxLength: 30, pattern: '^[a-z0-9_.]+$', example: 'minh.anh',
};
const email = { type: 'string', format: 'email', example: 'minh.anh@example.com' };
const refreshBody = body(object({ refreshToken: { ...text, writeOnly: true } }), false);

const errorResponses = {
  400: 'BadRequest',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'NotFound',
  409: 'Conflict',
  413: 'FileTooLarge',
  429: 'RateLimited',
  500: 'InternalError',
  502: 'StorageError',
  503: 'Unavailable',
};

function operation(tag, operationId, summary, {
  data, status = 200, headers, errors = [], security, ...details
}) {
  const codes = security === undefined ? [401, ...errors, 500] : [...errors, 500];
  const responses = Object.fromEntries(codes.map((code) => [code, response(errorResponses[code])]));
  responses[status] = {
    description: status === 201 ? 'Đã tạo thành công' : 'Thành công',
    ...(headers && { headers }),
    content: json(object({
      statusCode: { type: 'integer', example: status },
      success: { ...boolean, example: true },
      message: { ...text, example: 'Success' },
      data,
    }, ['statusCode', 'success', 'message', 'data'])),
  };
  return { tags: [tag], operationId, summary, ...details, ...(security !== undefined && { security }), responses };
}

const errorDescriptions = {
  BadRequest: 'Dữ liệu đầu vào không hợp lệ',
  Unauthorized: 'Thông tin đăng nhập hoặc token không hợp lệ',
  Forbidden: 'Tài khoản không có quyền thực hiện thao tác',
  NotFound: 'Không tìm thấy tài nguyên',
  Conflict: 'Email hoặc username đã được sử dụng',
  FileTooLarge: 'Tệp vượt quá giới hạn 25 MiB',
  RateLimited: 'Quá nhiều lượt thử đăng nhập',
  InternalError: 'Lỗi máy chủ',
  StorageError: 'Kho lưu trữ tệp không phản hồi đúng',
  Unavailable: 'Dịch vụ phụ thuộc tạm thời không khả dụng',
};

const responses = Object.fromEntries(Object.entries(errorDescriptions).map(([name, description]) => [
  name, { description, content: json(schema('ApiError')) },
]));
responses.RateLimited.headers = {
  'Retry-After': { description: 'Số giây cần chờ', schema: { type: 'integer', minimum: 1 } },
};
const cookieHeader = {
  'Set-Cookie': { description: 'Cookie refreshToken được thiết lập hoặc xóa', schema: text },
};
const authData = object({ user: schema('User'), accessToken: text }, ['user', 'accessToken']);
const userData = object({ user: schema('User') }, ['user']);
const conversationData = object({ conversation: schema('Conversation') }, ['conversation']);
const messageData = object({ message: schema('Message') }, ['message']);
const requestData = object({ request: schema('FriendRequest') }, ['request']);
const requestList = array(schema('FriendRequest'));
const memberIds = array(schema('ObjectId'));
const memberErrors = [403, 404];
const groups = 'Hội thoại';
const messages = 'Tin nhắn';
const auth = 'Xác thực';
const profiles = 'Người dùng';
const friends = 'Bạn bè';
const media = 'Tệp đính kèm';

export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'Cove API',
    version: '1.0.0',
    description: 'Tài liệu REST API của Cove. Các sự kiện Socket.IO và luồng WebRTC dùng giao thức riêng.',
  },
  servers: [{ url: '/api', description: 'Backend đang phục vụ Swagger UI' }],
  tags: ['Hệ thống', auth, profiles, friends, groups, messages, media].map((name) => ({ name })),
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: operation('Hệ thống', 'getHealth', 'Kiểm tra HTTP server', {
        security: [], data: object({ status: { ...text, example: 'OK' }, timestamp: dateTime }, ['status', 'timestamp']),
      }),
    },
    '/auth/username-availability': {
      get: operation(auth, 'checkUsernameAvailability', 'Kiểm tra username còn trống', {
        security: [], errors: [400], parameters: [query('username', username, { required: true })],
        data: object({ available: boolean }, ['available']),
      }),
    },
    '/auth/register': {
      post: operation(auth, 'register', 'Tạo tài khoản', {
        security: [], status: 201, errors: [400, 409], data: userData, requestBody: body(schema('RegisterRequest')),
      }),
    },
    '/auth/login': {
      post: operation(auth, 'login', 'Đăng nhập bằng email và mật khẩu', {
        description: 'Dùng accessToken trong header Authorization dạng Bearer cho các API yêu cầu đăng nhập.',
        security: [], errors: [400, 401, 429, 503], headers: cookieHeader,
        data: authData, requestBody: body(schema('LoginRequest')),
      }),
    },
    '/auth/refresh': {
      post: operation(auth, 'refreshSession', 'Cấp access token mới', {
        description: 'Cookie HttpOnly được trình duyệt gửi tự động sau khi đăng nhập cùng origin. Client khác có thể gửi refreshToken trong body.',
        security: [{ refreshCookie: [] }, {}], errors: [401], data: authData, requestBody: refreshBody,
      }),
    },
    '/auth/logout': {
      post: operation(auth, 'logout', 'Kết thúc phiên hiện tại', {
        security: [{ refreshCookie: [] }, {}], headers: cookieHeader, data: nullObject, requestBody: refreshBody,
      }),
    },
    '/auth/me': {
      get: operation(auth, 'getCurrentUser', 'Lấy người dùng của phiên hiện tại', { errors: [404], data: userData }),
    },
    '/users/me': {
      get: operation(profiles, 'getProfile', 'Xem hồ sơ cá nhân', { errors: [404], data: userData }),
      patch: operation(profiles, 'updateProfile', 'Cập nhật hồ sơ cá nhân', {
        errors: [400, 404], data: userData, requestBody: body(object({
          fullName: text, familyName: text, givenName: text,
          avatar: { ...text, description: 'mediaId của ảnh đại diện do bạn tải lên. Gửi chuỗi rỗng để gỡ ảnh.' },
        })),
      }),
    },
    '/users/search': {
      get: operation(profiles, 'searchUsers', 'Tìm người dùng theo username', {
        parameters: [query('q', { ...text, example: '@minh.anh' })],
        data: object({ users: array(schema('User')) }, ['users']),
      }),
    },
    '/friends': {
      get: operation(friends, 'listFriends', 'Lấy danh sách bạn bè', {
        data: object({ friends: array(schema('FriendUser')) }, ['friends']),
      }),
    },
    '/friends/requests': {
      get: operation(friends, 'listFriendRequests', 'Lấy lời mời đã gửi và đã nhận', {
        data: object({ receivedRequests: requestList, sentRequests: requestList }, ['receivedRequests', 'sentRequests']),
      }),
    },
    '/friends/request/{userId}': {
      post: operation(friends, 'sendFriendRequest', 'Gửi lời mời kết bạn', {
        parameters: [pathId('userId')], status: 201, errors: [400, 404], data: requestData,
      }),
    },
    '/friends/request/{requestId}/accept': {
      patch: operation(friends, 'acceptFriendRequest', 'Chấp nhận lời mời kết bạn', {
        parameters: [pathId('requestId')], errors: [400, ...memberErrors], data: requestData,
      }),
    },
    '/friends/request/{requestId}/decline': {
      patch: operation(friends, 'declineFriendRequest', 'Từ chối lời mời kết bạn', {
        parameters: [pathId('requestId')], errors: memberErrors, data: requestData,
      }),
    },
    '/conversations': {
      get: operation(groups, 'listConversations', 'Lấy danh sách hội thoại của bạn', {
        data: object({ conversations: array(schema('Conversation')) }, ['conversations']),
      }),
    },
    '/conversations/direct/{friendId}': {
      post: operation(groups, 'getOrCreateDirectConversation', 'Mở hoặc tạo hội thoại 1-1', {
        parameters: [pathId('friendId')], errors: [400, 404], data: conversationData,
      }),
    },
    '/conversations/group': {
      post: operation(groups, 'createGroup', 'Tạo nhóm chat', {
        status: 201, errors: [400], data: conversationData,
        requestBody: body(object({
          groupName: { ...text, minLength: 1, example: 'Sprint tuần này' },
          memberIds: { ...memberIds, minItems: 2, uniqueItems: true },
          groupAvatar: schema('MediaReference'),
        }, ['groupName', 'memberIds'])),
      }),
    },
    '/conversations/{id}/members': {
      post: operation(groups, 'addGroupMembers', 'Thêm thành viên vào nhóm', {
        parameters: [pathId('id')], errors: [400, ...memberErrors], data: conversationData,
        requestBody: body(object({ memberIds: { ...memberIds, minItems: 1 } }, ['memberIds'])),
      }),
    },
    '/conversations/{id}/members/{userId}': {
      delete: operation(groups, 'removeGroupMember', 'Xóa thành viên hoặc tự rời nhóm', {
        parameters: [pathId('id'), pathId('userId')], errors: [400, ...memberErrors], data: conversationData,
      }),
    },
    '/conversations/{id}/group': {
      patch: operation(groups, 'updateGroup', 'Cập nhật thông tin nhóm', {
        parameters: [pathId('id')], errors: [400, ...memberErrors], data: conversationData,
        requestBody: body(object({
          groupName: { ...text, minLength: 1 },
          groupAvatar: { ...text, description: 'mediaId của ảnh nhóm hoặc chuỗi rỗng để gỡ ảnh.' },
        })),
      }),
    },
    '/conversations/{id}/messages': {
      get: operation(messages, 'listMessages', 'Lấy lịch sử tin nhắn theo trang', {
        parameters: [
          pathId('id'),
          query('cursor', schema('ObjectId'), { description: 'nextCursor từ trang trước' }),
          query('limit', { type: 'integer', minimum: 1, default: 30 }),
        ],
        errors: memberErrors, data: schema('MessagePage'),
      }),
      post: operation(messages, 'sendMessage', 'Gửi tin nhắn qua REST', {
        parameters: [pathId('id')], errors: [400, ...memberErrors], status: 201,
        requestBody: body(schema('SendMessageRequest')),
        data: object({ message: schema('Message'), conversation: schema('Conversation') }, ['message', 'conversation']),
      }),
    },
    '/conversations/{id}/read': {
      patch: operation(messages, 'markConversationRead', 'Đánh dấu hội thoại đã đọc', {
        parameters: [pathId('id')], errors: memberErrors, data: conversationData,
      }),
    },
    '/conversations/messages/{id}/react': {
      post: operation(messages, 'reactToMessage', 'Thêm, đổi hoặc gỡ cảm xúc', {
        parameters: [pathId('id')], errors: [400, ...memberErrors], data: messageData,
        requestBody: body(object({ emoji: { ...text, example: '👍', description: 'Gửi lại cùng emoji để gỡ cảm xúc.' } }, ['emoji'])),
      }),
    },
    '/conversations/messages/{id}': {
      patch: operation(messages, 'editMessage', 'Sửa nội dung tin nhắn của bạn', {
        parameters: [pathId('id')], errors: [400, ...memberErrors], data: messageData,
        requestBody: body(object({ content: { ...text, minLength: 1 } }, ['content'])),
      }),
      delete: operation(messages, 'deleteMessage', 'Thu hồi tin nhắn của bạn', {
        parameters: [pathId('id')], errors: memberErrors, data: messageData,
      }),
    },
    '/upload': {
      post: operation(media, 'uploadFile', 'Tải ảnh hoặc tệp lên', {
        description: 'Giới hạn 25 MiB mỗi tệp. Dùng mediaId trong phản hồi khi gửi tin nhắn hoặc cập nhật ảnh đại diện.',
        errors: [400, 413, 502, 503], data: schema('UploadedMedia'),
        requestBody: {
          required: true,
          content: { 'multipart/form-data': { schema: object({
            file: { type: 'string', format: 'binary' },
            purpose: { type: 'string', enum: ['message', 'avatar', 'group-avatar'] },
          }, ['file', 'purpose']) } },
        },
      }),
    },
    '/upload/{reference}': {
      get: operation(media, 'getMediaLink', 'Tạo liên kết tạm thời để xem hoặc tải tệp', {
        parameters: [{ in: 'path', name: 'reference', required: true, schema: schema('MediaReference') }],
        errors: [404, 502, 503],
        data: object({ url: { ...text, format: 'uri' }, expiresIn: { ...count, example: 300 } }, ['url', 'expiresIn']),
      }),
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      refreshCookie: {
        type: 'apiKey', in: 'cookie', name: 'refreshToken',
        description: 'Cookie HttpOnly do backend cấp khi đăng nhập.',
      },
    },
    responses,
    schemas: {
      ObjectId: { type: 'string', pattern: '^[0-9a-fA-F]{24}$', example: '507f1f77bcf86cd799439011' },
      MediaReference: { type: 'string', pattern: '^media:[0-9a-fA-F]{24}$', example: 'media:507f1f77bcf86cd799439011' },
      ApiError: object({
        statusCode: { type: 'integer', example: 400 },
        success: { ...boolean, example: false },
        message: { ...text, example: 'Validation Error' },
        errors: array(object({ field: text, message: text })),
      }, ['statusCode', 'success', 'message', 'errors']),
      RegisterRequest: object({
        familyName: { ...text, minLength: 1, example: 'Nguyễn' },
        givenName: { ...text, minLength: 1, example: 'Minh Anh' },
        username, email, password: { ...text, format: 'password', minLength: 8, writeOnly: true },
      }, ['familyName', 'givenName', 'username', 'email', 'password']),
      LoginRequest: object({
        email, password: { ...text, format: 'password', minLength: 1, writeOnly: true },
      }, ['email', 'password']),
      User: object({
        _id: schema('ObjectId'), username, fullName: text, familyName: text, givenName: text, email, avatar: text,
        isOnline: boolean, lastSeenAt: dateTime, createdAt: dateTime, updatedAt: dateTime,
      }, ['_id', 'username', 'fullName']),
      FriendUser: {
        allOf: [schema('User'), object({ friendshipId: schema('ObjectId') }, ['friendshipId'])],
      },
      FriendRequest: object({
        _id: schema('ObjectId'),
        sender: { oneOf: [schema('ObjectId'), schema('User')] },
        receiver: { oneOf: [schema('ObjectId'), schema('User')] },
        status: { type: 'string', enum: ['pending', 'accepted', 'declined'] },
        createdAt: dateTime, updatedAt: dateTime,
      }, ['_id', 'sender', 'receiver', 'status']),
      Conversation: object({
        _id: schema('ObjectId'), isGroup: boolean, groupName: text, groupAvatar: text,
        members: array(schema('User')),
        groupAdmin: { oneOf: [schema('ObjectId'), schema('User'), nullObject] },
        lastMessage: { oneOf: [schema('Message'), nullObject] },
        unreadCount: { type: 'object', additionalProperties: count },
        createdAt: dateTime, updatedAt: dateTime,
      }, ['_id', 'members', 'isGroup']),
      SendMessageRequest: object({
        type: { type: 'string', enum: ['text', 'image', 'file'], default: 'text' },
        content: { ...text, example: 'Chào bạn!' },
        mediaUrl: schema('MediaReference'),
      }),
      Message: object({
        _id: schema('ObjectId'),
        conversation: schema('ObjectId'),
        sender: { oneOf: [schema('ObjectId'), schema('User'), nullObject] },
        type: { type: 'string', enum: ['text', 'image', 'file', 'system', 'call'] },
        content: text, mediaUrl: text, fileName: text, fileSize: count,
        seenBy: array(schema('ObjectId')),
        reactions: array(object({ user: { oneOf: [schema('ObjectId'), schema('User'), nullObject] }, emoji: text })),
        isEdited: boolean, isDeleted: boolean,
        callType: { type: 'string', enum: ['video', 'audio'] },
        callStatus: { type: 'string', enum: ['completed', 'missed', 'declined', 'busy'] },
        callDuration: count, createdAt: dateTime, updatedAt: dateTime,
      }, ['_id', 'conversation', 'type']),
      MessagePage: object({
        messages: array(schema('Message')),
        nextCursor: { type: 'string', nullable: true, example: '507f1f77bcf86d799439012' },
        hasMore: boolean,
      }, ['messages', 'nextCursor', 'hasMore']),
      UploadedMedia: object({
        mediaId: schema('MediaReference'), fileName: text, fileSize: count,
        type: { type: 'string', enum: ['image', 'file'] },
      }, ['mediaId', 'fileName', 'fileSize', 'type']),
    },
  },
};
