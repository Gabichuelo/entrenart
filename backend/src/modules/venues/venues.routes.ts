import { Router } from 'express';
import { authenticate } from '../../shared/middleware/auth.middleware';
import { enforceInspectorReadOnly, requireRoles } from '../../shared/middleware/rbac.middleware';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../shared/middleware/validate.middleware';
import {
  createVenueHandler,
  deleteVenueHandler,
  getVenueHandler,
  listVenuesHandler,
  updateVenueHandler,
} from './venues.controller';
import {
  createVenueSchema,
  listVenuesQuerySchema,
  updateVenueSchema,
  venueIdParamSchema,
} from './venues.schema';

export const venuesRouter = Router();

venuesRouter.use(authenticate, enforceInspectorReadOnly);

venuesRouter.get(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR', 'CLIENTE'),
  validateQuery(listVenuesQuerySchema),
  listVenuesHandler,
);

venuesRouter.get(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR', 'CLIENTE'),
  validateParams(venueIdParamSchema),
  getVenueHandler,
);

venuesRouter.post(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateBody(createVenueSchema),
  createVenueHandler,
);

venuesRouter.patch(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(venueIdParamSchema),
  validateBody(updateVenueSchema),
  updateVenueHandler,
);

venuesRouter.delete(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(venueIdParamSchema),
  deleteVenueHandler,
);
