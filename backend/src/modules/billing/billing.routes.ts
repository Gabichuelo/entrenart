import { Router } from 'express';
import { authenticate } from '../../shared/middleware/auth.middleware';
import { enforceInspectorReadOnly, requireRoles } from '../../shared/middleware/rbac.middleware';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../../shared/middleware/validate.middleware';
import {
  convertQuoteHandler,
  createExpenseHandler,
  createInvoiceHandler,
  createPaymentHandler,
  createSepaRemittanceHandler,
  createSupplierHandler,
  deleteExpenseHandler,
  deleteSupplierHandler,
  executiveAnalyticsHandler,
  getInvoiceHandler,
  getInvoicePdfHandler,
  getInvoiceXmlHandler,
  getSepaRemittanceXmlHandler,
  immutableInvoiceHandler,
  listExpensesHandler,
  listFiscalEventsHandler,
  listInvoicesHandler,
  listPaymentsHandler,
  listSepaRemittancesHandler,
  listSeriesHandler,
  listSuppliersHandler,
  rectifyInvoiceHandler,
  updateExpenseHandler,
  updatePaymentStatusHandler,
  updateSupplierHandler,
} from './billing.controller';
import {
  createExpenseSchema,
  createInvoiceSchema,
  createPaymentSchema,
  createSepaRemittanceSchema,
  createSupplierSchema,
  executiveAnalyticsQuerySchema,
  idParamSchema,
  listExpensesQuerySchema,
  listInvoicesQuerySchema,
  listPaymentsQuerySchema,
  rectifyInvoiceSchema,
  updateExpenseSchema,
  updatePaymentStatusSchema,
  updateSupplierSchema,
} from './billing.schema';

export const billingRouter = Router();

billingRouter.use(authenticate, enforceInspectorReadOnly);

// Series y Facturación VERI*FACTU
billingRouter.get('/series', requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'), listSeriesHandler);
billingRouter.get(
  '/fiscal-events',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  listFiscalEventsHandler,
);

billingRouter.get(
  '/invoices',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'CLIENTE'),
  validateQuery(listInvoicesQuerySchema),
  listInvoicesHandler,
);
billingRouter.post(
  '/invoices',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateBody(createInvoiceSchema),
  createInvoiceHandler,
);
billingRouter.get(
  '/invoices/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'CLIENTE'),
  validateParams(idParamSchema),
  getInvoiceHandler,
);
billingRouter.get(
  '/invoices/:id/pdf',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION', 'CLIENTE'),
  validateParams(idParamSchema),
  getInvoicePdfHandler,
);
billingRouter.get(
  '/invoices/:id/verifactu-xml',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  getInvoiceXmlHandler,
);
billingRouter.post(
  '/invoices/:id/rectify',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  validateBody(rectifyInvoiceSchema),
  rectifyInvoiceHandler,
);
billingRouter.post(
  '/invoices/:id/convert-quote',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  convertQuoteHandler,
);

// Inmutabilidad fiscal explícita: prohibido editar o borrar facturas
billingRouter.put(
  '/invoices/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  immutableInvoiceHandler,
);
billingRouter.patch(
  '/invoices/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  immutableInvoiceHandler,
);
billingRouter.delete(
  '/invoices/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  immutableInvoiceHandler,
);

// Cobros, Morosidad y Remesas SEPA
billingRouter.get(
  '/payments',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateQuery(listPaymentsQuerySchema),
  listPaymentsHandler,
);
billingRouter.post(
  '/payments',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateBody(createPaymentSchema),
  createPaymentHandler,
);
billingRouter.patch(
  '/payments/:id/status',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  validateBody(updatePaymentStatusSchema),
  updatePaymentStatusHandler,
);

billingRouter.get(
  '/sepa-remittances',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  listSepaRemittancesHandler,
);
billingRouter.post(
  '/sepa-remittances',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateBody(createSepaRemittanceSchema),
  createSepaRemittanceHandler,
);
billingRouter.get(
  '/sepa-remittances/:id/xml',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  getSepaRemittanceXmlHandler,
);

// Proveedores y Gastos
billingRouter.get(
  '/suppliers',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  listSuppliersHandler,
);
billingRouter.post(
  '/suppliers',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateBody(createSupplierSchema),
  createSupplierHandler,
);
billingRouter.patch(
  '/suppliers/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  validateBody(updateSupplierSchema),
  updateSupplierHandler,
);
billingRouter.delete(
  '/suppliers/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  deleteSupplierHandler,
);

billingRouter.get(
  '/expenses',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateQuery(listExpensesQuerySchema),
  listExpensesHandler,
);
billingRouter.post(
  '/expenses',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateBody(createExpenseSchema),
  createExpenseHandler,
);
billingRouter.patch(
  '/expenses/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  validateBody(updateExpenseSchema),
  updateExpenseHandler,
);
billingRouter.delete(
  '/expenses/:id',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateParams(idParamSchema),
  deleteExpenseHandler,
);

// Analítica Ejecutiva (Módulo 6)
billingRouter.get(
  '/analytics/executive',
  requireRoles('SUPER_ADMIN', 'ADMIN_RECEPCION'),
  validateQuery(executiveAnalyticsQuerySchema),
  executiveAnalyticsHandler,
);
