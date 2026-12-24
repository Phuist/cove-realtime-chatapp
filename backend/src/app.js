import path from 'node:path';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { openapi } from './config/openapi.js';
import { errorHandler } from './middlewares/error.middleware.js';
import { ApiResponse } from './utils/apiResponse.js';

const app = express();

// Middlewares
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(cookieParser());

import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import friendRoutes from './routes/friend.routes.js';
import conversationRoutes from './routes/conversation.routes.js';
import uploadRoutes from './routes/upload.routes.js';

// Health check endpoint
app.get('/api/health', (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, { status: 'OK', timestamp: new Date() }, 'Server is healthy'));
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/upload', uploadRoutes);

if (env.SWAGGER_ENABLED ?? (process.env.NODE_ENV !== 'production')) {
  const docsUrl = '/api-docs/openapi.json';
  const options = {
    customSiteTitle: 'Cove API',
    customCss: '.swagger-ui .auth-wrapper, .swagger-ui .authorization__btn { display: none; }',
    swaggerOptions: { url: docsUrl, validatorUrl: null, supportedSubmitMethods: [], persistAuthorization: false },
  };
  app.get(docsUrl, (_req, res) => res.json(openapi));
  app.use('/api-docs', swaggerUi.serveFiles(null, options), swaggerUi.setup(null, options));
}

if (env.FRONTEND_DIST_DIR) {
  const frontendDirectory = path.resolve(env.FRONTEND_DIST_DIR);
  app.use(express.static(frontendDirectory));
  app.get(['/', '/login', '/register', '/auth/complete', '/chat', '/chat/:conversationId'], (_req, res) => {
    res.sendFile(path.join(frontendDirectory, 'index.html'));
  });
}

// Global error handler
app.use(errorHandler);

export default app;
