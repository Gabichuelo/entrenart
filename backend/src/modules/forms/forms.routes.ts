import { Router } from 'express';
import { authenticate } from '../../shared/middleware/auth.middleware';
import { enforceInspectorReadOnly, requireRoles } from '../../shared/middleware/rbac.middleware';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../shared/middleware/validate.middleware';
import {
  convertSubmissionHandler,
  createTemplateHandler,
  deleteTemplateHandler,
  getPublicFormHandler,
  getPublicFormQrHandler,
  getSubmissionHandler,
  listMySubmissionsHandler,
  listSubmissionsHandler,
  listTemplatesHandler,
  submitPublicFormHandler,
  updateSubmissionStatusHandler,
  updateTemplateHandler,
} from './forms.controller';
import {
  convertToClientSchema,
  createFormTemplateSchema,
  idParamSchema,
  listSubmissionsQuerySchema,
  listTemplatesQuerySchema,
  publicQrQuerySchema,
  publicSlugParamSchema,
  publicSubmitSchema,
  updateDemandStatusSchema,
  updateFormTemplateSchema,
} from './forms.schema';

export const formsRouter = Router();

// Rutas públicas (sin autenticación)
formsRouter.get('/public/:slug', validateParams(publicSlugParamSchema), getPublicFormHandler);
formsRouter.get(
  '/public/:slug/qr',
  validateParams(publicSlugParamSchema),
  validateQuery(publicQrQuerySchema),
  getPublicFormQrHandler,
);
formsRouter.post(
  '/public/:slug/submit',
  validateParams(publicSlugParamSchema),
  validateBody(publicSubmitSchema),
  submitPublicFormHandler,
);

// Rutas autenticadas
formsRouter.use(authenticate, enforceInspectorReadOnly);

// Constructor de formularios
formsRouter.get(
  '/templates',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateQuery(listTemplatesQuerySchema),
  listTemplatesHandler,
);
formsRouter.post(
  '/templates',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateBody(createFormTemplateSchema),
  createTemplateHandler,
);
formsRouter.patch(
  '/templates/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  validateBody(updateFormTemplateSchema),
  updateTemplateHandler,
);
formsRouter.delete(
  '/templates/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  deleteTemplateHandler,
);

// Bandeja y pipeline de demandas
formsRouter.get(
  '/submissions',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateQuery(listSubmissionsQuerySchema),
  listSubmissionsHandler,
);
formsRouter.get('/submissions/mine', requireRoles('CLIENTE'), listMySubmissionsHandler);
formsRouter.get(
  '/submissions/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'CLIENTE'),
  validateParams(idParamSchema),
  getSubmissionHandler,
);
formsRouter.patch(
  '/submissions/:id/status',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  validateBody(updateDemandStatusSchema),
  updateSubmissionStatusHandler,
);
formsRouter.post(
  '/submissions/:id/convert-to-client',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  validateBody(convertToClientSchema),
  convertSubmissionHandler,
);
