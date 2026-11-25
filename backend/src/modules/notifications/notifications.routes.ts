import { Router } from 'express';
import { authenticate } from '../../shared/middleware/auth.middleware';
import { enforceInspectorReadOnly, requireRoles } from '../../shared/middleware/rbac.middleware';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../shared/middleware/validate.middleware';
import {
  createTemplateHandler,
  deleteTemplateHandler,
  listLogsHandler,
  listTemplatesHandler,
  sendNotificationHandler,
  updateTemplateHandler,
} from './notifications.controller';
import {
  createTemplateSchema,
  listLogsQuerySchema,
  listTemplatesQuerySchema,
  sendNotificationSchema,
  templateIdParamSchema,
  updateTemplateSchema,
} from './notifications.schema';

export const notificationsRouter = Router();

notificationsRouter.use(
  authenticate,
  enforceInspectorReadOnly,
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
);

notificationsRouter.get('/templates', validateQuery(listTemplatesQuerySchema), listTemplatesHandler);
notificationsRouter.post('/templates', validateBody(createTemplateSchema), createTemplateHandler);
notificationsRouter.patch(
  '/templates/:id',
  validateParams(templateIdParamSchema),
  validateBody(updateTemplateSchema),
  updateTemplateHandler,
);
notificationsRouter.delete(
  '/templates/:id',
  validateParams(templateIdParamSchema),
  deleteTemplateHandler,
);

notificationsRouter.get('/logs', validateQuery(listLogsQuerySchema), listLogsHandler);
notificationsRouter.post('/send', validateBody(sendNotificationSchema), sendNotificationHandler);
