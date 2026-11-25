import { Router } from 'express';
import { authenticate } from '../../shared/middleware/auth.middleware';
import { enforceInspectorReadOnly, requireRoles } from '../../shared/middleware/rbac.middleware';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../shared/middleware/validate.middleware';
import {
  cancelBookingHandler,
  cancelSessionHandler,
  createBookingHandler,
  createGroupHandler,
  createSessionHandler,
  deleteGroupHandler,
  generateSessionsHandler,
  getSessionHandler,
  listGroupsHandler,
  listInstructorsHandler,
  listMyBookingsHandler,
  listSessionsHandler,
  monitorTodayHandler,
  updateAttendanceHandler,
  updateGroupHandler,
  updateSessionHandler,
} from './bookings.controller';
import {
  cancelSessionSchema,
  createBookingSchema,
  createGroupSchema,
  createSessionSchema,
  generateSessionsSchema,
  idParamSchema,
  listSessionsQuerySchema,
  monitorTodayQuerySchema,
  updateAttendanceSchema,
  updateGroupSchema,
  updateSessionSchema,
} from './bookings.schema';

export const bookingsRouter = Router();

bookingsRouter.use(authenticate, enforceInspectorReadOnly);

// Monitores
bookingsRouter.get(
  '/instructors',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR', 'CLIENTE'),
  listInstructorsHandler,
);

// Grupos recurrentes
bookingsRouter.get(
  '/groups',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  listGroupsHandler,
);
bookingsRouter.post(
  '/groups',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateBody(createGroupSchema),
  createGroupHandler,
);
bookingsRouter.patch(
  '/groups/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  validateBody(updateGroupSchema),
  updateGroupHandler,
);
bookingsRouter.delete(
  '/groups/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  deleteGroupHandler,
);
bookingsRouter.post(
  '/groups/:id/generate-sessions',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  validateBody(generateSessionsSchema),
  generateSessionsHandler,
);

// Sesiones del calendario
bookingsRouter.get(
  '/sessions',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR', 'CLIENTE'),
  validateQuery(listSessionsQuerySchema),
  listSessionsHandler,
);
bookingsRouter.get(
  '/sessions/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR', 'CLIENTE'),
  validateParams(idParamSchema),
  getSessionHandler,
);
bookingsRouter.post(
  '/sessions',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateBody(createSessionSchema),
  createSessionHandler,
);
bookingsRouter.patch(
  '/sessions/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  validateBody(updateSessionSchema),
  updateSessionHandler,
);
bookingsRouter.post(
  '/sessions/:id/cancel',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  validateBody(cancelSessionSchema),
  cancelSessionHandler,
);

// Vista móvil del monitor
bookingsRouter.get(
  '/monitor/today',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateQuery(monitorTodayQuerySchema),
  monitorTodayHandler,
);

// Reservas y asistencia
bookingsRouter.get('/mine', requireRoles('CLIENTE'), listMyBookingsHandler);
bookingsRouter.post(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'CLIENTE'),
  validateBody(createBookingSchema),
  createBookingHandler,
);
bookingsRouter.post(
  '/:id/cancel',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'CLIENTE'),
  validateParams(idParamSchema),
  cancelBookingHandler,
);
bookingsRouter.patch(
  '/:id/attendance',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateParams(idParamSchema),
  validateBody(updateAttendanceSchema),
  updateAttendanceHandler,
);
