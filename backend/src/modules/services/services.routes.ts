import { Router } from 'express';
import { authenticate } from '../../shared/middleware/auth.middleware';
import { enforceInspectorReadOnly, requireRoles } from '../../shared/middleware/rbac.middleware';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../shared/middleware/validate.middleware';
import {
  createServiceHandler,
  deleteServiceHandler,
  getPublicServiceHandler,
  getServiceHandler,
  listServicesHandler,
  updateServiceHandler,
} from './services.controller';
import {
  createServiceSchema,
  listServicesQuerySchema,
  serviceIdParamSchema,
  servicePublicSlugParamSchema,
  updateServiceSchema,
} from './services.schema';

export const servicesRouter = Router();

servicesRouter.get(
  '/public/:slug',
  validateParams(servicePublicSlugParamSchema),
  getPublicServiceHandler,
);

servicesRouter.use(authenticate, enforceInspectorReadOnly);

servicesRouter.get(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR', 'CLIENTE'),
  validateQuery(listServicesQuerySchema),
  listServicesHandler,
);

servicesRouter.get(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR', 'CLIENTE'),
  validateParams(serviceIdParamSchema),
  getServiceHandler,
);

servicesRouter.post(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateBody(createServiceSchema),
  createServiceHandler,
);

servicesRouter.patch(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(serviceIdParamSchema),
  validateBody(updateServiceSchema),
  updateServiceHandler,
);

servicesRouter.delete(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(serviceIdParamSchema),
  deleteServiceHandler,
);
