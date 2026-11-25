import { Router } from 'express';
import { authenticate } from '../../shared/middleware/auth.middleware';
import { enforceInspectorReadOnly, requireRoles } from '../../shared/middleware/rbac.middleware';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../shared/middleware/validate.middleware';
import {
  assignMembershipHandler,
  checkInHandler,
  createClientHandler,
  createDocumentHandler,
  createPlanHandler,
  deleteClientHandler,
  getClientHandler,
  getClientPdfHandler,
  getMyClientHandler,
  listClientsHandler,
  listPlansHandler,
  updateClientHandler,
  updateDocumentHandler,
  updateMembershipHandler,
} from './clients.controller';
import {
  assignMembershipSchema,
  checkInSchema,
  clientIdParamSchema,
  createClientDocumentSchema,
  createClientSchema,
  createMembershipPlanSchema,
  documentIdParamSchema,
  listClientsQuerySchema,
  membershipIdParamSchema,
  updateClientDocumentSchema,
  updateClientSchema,
  updateMembershipSchema,
} from './clients.schema';

export const clientsRouter = Router();

clientsRouter.use(authenticate, enforceInspectorReadOnly);

// Rutas específicas antes de /:id
clientsRouter.get('/me', requireRoles('CLIENTE'), getMyClientHandler);
clientsRouter.get(
  '/plans',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR', 'CLIENTE'),
  listPlansHandler,
);
clientsRouter.post(
  '/plans',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateBody(createMembershipPlanSchema),
  createPlanHandler,
);
clientsRouter.post(
  '/check-in',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateBody(checkInSchema),
  checkInHandler,
);

// CRUD de clientes
clientsRouter.get(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateQuery(listClientsQuerySchema),
  listClientsHandler,
);
clientsRouter.post(
  '/',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateBody(createClientSchema),
  createClientHandler,
);
clientsRouter.get(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR', 'CLIENTE'),
  validateParams(clientIdParamSchema),
  getClientHandler,
);
clientsRouter.get(
  '/:id/pdf',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'CLIENTE'),
  validateParams(clientIdParamSchema),
  getClientPdfHandler,
);
clientsRouter.patch(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(clientIdParamSchema),
  validateBody(updateClientSchema),
  updateClientHandler,
);
clientsRouter.delete(
  '/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(clientIdParamSchema),
  deleteClientHandler,
);

// Documentos y firma digital / papel escaneado
clientsRouter.post(
  '/:id/documents',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'CLIENTE'),
  validateParams(clientIdParamSchema),
  validateBody(createClientDocumentSchema),
  createDocumentHandler,
);
clientsRouter.patch(
  '/:id/documents/:docId',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(documentIdParamSchema),
  validateBody(updateClientDocumentSchema),
  updateDocumentHandler,
);

// Membresías, bonos y congelación
clientsRouter.post(
  '/:id/memberships',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(clientIdParamSchema),
  validateBody(assignMembershipSchema),
  assignMembershipHandler,
);
clientsRouter.patch(
  '/:id/memberships/:membershipId',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(membershipIdParamSchema),
  validateBody(updateMembershipSchema),
  updateMembershipHandler,
);
