import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../../shared/middleware/auth.middleware';
import { enforceInspectorReadOnly, requireRoles } from '../../shared/middleware/rbac.middleware';
import { validateBody } from '../../shared/middleware/validate.middleware';
import {
  createUserHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  refreshHandler,
} from './auth.controller';
import { createUserSchema, loginSchema, logoutSchema, refreshSchema } from './auth.schema';

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Demasiadas solicitudes de autenticación. Inténtalo de nuevo más tarde.',
    },
  },
});

export const authRouter = Router();

authRouter.post('/login', authRateLimiter, validateBody(loginSchema), loginHandler);
authRouter.post('/refresh', authRateLimiter, validateBody(refreshSchema), refreshHandler);
authRouter.post('/logout', validateBody(logoutSchema), logoutHandler);
authRouter.get('/me', authenticate, enforceInspectorReadOnly, meHandler);
authRouter.post(
  '/users',
  authenticate,
  enforceInspectorReadOnly,
  requireRoles('SUPER_ADMIN'),
  validateBody(createUserSchema),
  createUserHandler,
);
