import { Router } from 'express';
import { authenticate } from '../../shared/middleware/auth.middleware';
import { enforceInspectorReadOnly, requireRoles } from '../../shared/middleware/rbac.middleware';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../shared/middleware/validate.middleware';
import {
  clockTimeEntryHandler,
  createAlertHandler,
  createDocumentHandler,
  createHolidayHandler,
  createLeaveHandler,
  createRectificationHandler,
  createVariationHandler,
  deleteHolidayHandler,
  getAgreementHandler,
  inspectionAuditTrailHandler,
  inspectionExportHandler,
  inspectionRecordsHandler,
  inspectionSummaryHandler,
  leaveBalanceHandler,
  listAlertsHandler,
  listDocumentsHandler,
  listEmployeesHandler,
  listHolidaysHandler,
  listLeavesHandler,
  listRectificationsHandler,
  listTimeEntriesHandler,
  listVariationsHandler,
  myEmployeeProfileHandler,
  resolveAlertHandler,
  reviewLeaveHandler,
  reviewRectificationHandler,
  scanAlertsHandler,
  signDocumentHandler,
  todayTimeEntriesHandler,
  updateAgreementHandler,
} from './hr.controller';
import {
  clockEntrySchema,
  createAlertSchema,
  createHolidaySchema,
  createHrDocumentSchema,
  createLeaveSchema,
  createRectificationSchema,
  createVariationSchema,
  idParamSchema,
  inspectionExportQuerySchema,
  inspectionQuerySchema,
  listAlertsQuerySchema,
  listDocumentsQuerySchema,
  listHolidaysQuerySchema,
  listLeavesQuerySchema,
  listTimeEntriesQuerySchema,
  reviewLeaveSchema,
  reviewRectificationSchema,
  signHrDocumentSchema,
  updateAgreementSchema,
} from './hr.schema';

export const hrRouter = Router();

hrRouter.use(authenticate, enforceInspectorReadOnly);

// Portal Inspección Laboral ITSS (SOLO GET)
hrRouter.get(
  '/inspection/summary',
  requireRoles('INSPECTOR_LABORAL', 'SUPER_ADMIN'),
  inspectionSummaryHandler,
);
hrRouter.get(
  '/inspection/records',
  requireRoles('INSPECTOR_LABORAL', 'SUPER_ADMIN'),
  validateQuery(inspectionQuerySchema),
  inspectionRecordsHandler,
);
hrRouter.get(
  '/inspection/audit-trail',
  requireRoles('INSPECTOR_LABORAL', 'SUPER_ADMIN'),
  validateQuery(inspectionQuerySchema),
  inspectionAuditTrailHandler,
);
hrRouter.get(
  '/inspection/export',
  requireRoles('INSPECTOR_LABORAL', 'SUPER_ADMIN'),
  validateQuery(inspectionExportQuerySchema),
  inspectionExportHandler,
);

// Fichaje Inmutable y Rectificaciones
hrRouter.get(
  '/time-entries/today',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  todayTimeEntriesHandler,
);
hrRouter.get(
  '/time-entries',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateQuery(listTimeEntriesQuerySchema),
  listTimeEntriesHandler,
);
hrRouter.post(
  '/time-entries/clock',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateBody(clockEntrySchema),
  clockTimeEntryHandler,
);
hrRouter.get(
  '/rectifications',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  listRectificationsHandler,
);
hrRouter.post(
  '/rectifications',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateBody(createRectificationSchema),
  createRectificationHandler,
);
hrRouter.patch(
  '/rectifications/:id/review',
  requireRoles('SUPER_ADMIN'),
  validateParams(idParamSchema),
  validateBody(reviewRectificationSchema),
  reviewRectificationHandler,
);

// Plantilla, Convenio, Festivos y Variaciones
hrRouter.get(
  '/employees/me',
  requireRoles('TRABAJADOR', 'SUPER_ADMIN', 'ADMIN_RECEPCION'),
  myEmployeeProfileHandler,
);
hrRouter.get(
  '/employees',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  listEmployeesHandler,
);
hrRouter.get(
  '/employees/:id/variations',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateParams(idParamSchema),
  listVariationsHandler,
);
hrRouter.post(
  '/employees/:id/variations',
  requireRoles('SUPER_ADMIN'),
  validateParams(idParamSchema),
  validateBody(createVariationSchema),
  createVariationHandler,
);

hrRouter.get(
  '/agreement',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  getAgreementHandler,
);
hrRouter.patch(
  '/agreement/:id',
  requireRoles('SUPER_ADMIN'),
  validateParams(idParamSchema),
  validateBody(updateAgreementSchema),
  updateAgreementHandler,
);

hrRouter.get(
  '/holidays',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateQuery(listHolidaysQuerySchema),
  listHolidaysHandler,
);
hrRouter.post(
  '/holidays',
  requireRoles('SUPER_ADMIN'),
  validateBody(createHolidaySchema),
  createHolidayHandler,
);
hrRouter.delete(
  '/holidays/:id',
  requireRoles('SUPER_ADMIN'),
  validateParams(idParamSchema),
  deleteHolidayHandler,
);

// Vacaciones y Ausencias
hrRouter.get(
  '/leaves/balance',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  leaveBalanceHandler,
);
hrRouter.get(
  '/leaves',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateQuery(listLeavesQuerySchema),
  listLeavesHandler,
);
hrRouter.post(
  '/leaves',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateBody(createLeaveSchema),
  createLeaveHandler,
);
hrRouter.patch(
  '/leaves/:id/review',
  requireRoles('SUPER_ADMIN', 'TRABAJADOR'),
  validateParams(idParamSchema),
  validateBody(reviewLeaveSchema),
  reviewLeaveHandler,
);

// Gestor Documental Laboral
hrRouter.get(
  '/documents',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateQuery(listDocumentsQuerySchema),
  listDocumentsHandler,
);
hrRouter.post(
  '/documents',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateBody(createHrDocumentSchema),
  createDocumentHandler,
);
hrRouter.patch(
  '/documents/:id/sign',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateParams(idParamSchema),
  validateBody(signHrDocumentSchema),
  signDocumentHandler,
);

// Alertas Laborales
hrRouter.get(
  '/alerts',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'TRABAJADOR'),
  validateQuery(listAlertsQuerySchema),
  listAlertsHandler,
);
hrRouter.post(
  '/alerts',
  requireRoles('SUPER_ADMIN'),
  validateBody(createAlertSchema),
  createAlertHandler,
);
hrRouter.post(
  '/alerts/scan',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  scanAlertsHandler,
);
hrRouter.patch(
  '/alerts/:id/resolve',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  resolveAlertHandler,
);
