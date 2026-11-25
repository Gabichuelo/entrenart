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
  listAutomationsHandler,
  listLogsHandler,
  listTemplatesHandler,
  runAutomationsHandler,
  sendDemoTestHandler,
  sendNotificationHandler,
  summaryHandler,
  updateAutomationHandler,
  updateTemplateHandler,
} from './notifications.controller';
import {
  createTemplateSchema,
  listLogsQuerySchema,
  listTemplatesQuerySchema,
  runAutomationsSchema,
  sendDemoTestSchema,
  sendNotificationSchema,
  templateIdParamSchema,
  updateAutomationRuleSchema,
  updateTemplateSchema,
} from './notifications.schema';

export const notificationsRouter = Router();

notificationsRouter.use(
  authenticate,
  enforceInspectorReadOnly,
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
);

notificationsRouter.get('/summary', summaryHandler);
notificationsRouter.get('/automations', listAutomationsHandler);
notificationsRouter.patch(
  '/automations/:id',
  validateParams(templateIdParamSchema),
  validateBody(updateAutomationRuleSchema),
  updateAutomationHandler,
);
notificationsRouter.post(
  '/automations/run',
  validateBody(runAutomationsSchema),
  runAutomationsHandler,
);
notificationsRouter.post('/test', validateBody(sendDemoTestSchema), sendDemoTestHandler);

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
