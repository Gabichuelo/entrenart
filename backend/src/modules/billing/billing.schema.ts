import { ExpenseCategory, InvoiceStatus, InvoiceType, PaymentMethod, PaymentStatus } from '@prisma/client';
import { z } from 'zod';

export const idParamSchema = z.object({
  id: z.string().min(1, 'Identificador requerido'),
});

export const listInvoicesQuerySchema = z.object({
  venueId: z.string().optional(),
  invoiceType: z.nativeEnum(InvoiceType).optional(),
  status: z.nativeEnum(InvoiceStatus).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  search: z.string().trim().optional(),
});

export const invoiceLineSchema = z.object({
  serviceId: z.string().optional().nullable(),
  description: z.string().min(1, 'Descripción de línea requerida').max(300).trim(),
  quantity: z.coerce.number().refine((v) => v !== 0, 'Cantidad no puede ser 0'),
  unitPrice: z.coerce.number(),
  discountPercent: z.coerce.number().min(0).max(100).optional().default(0),
  taxRate: z.coerce.number().min(0).max(100).optional().default(21),
});

export const createInvoiceSchema = z.object({
  seriesId: z.string().optional(),
  invoiceType: z.nativeEnum(InvoiceType).default(InvoiceType.ORDINARIA),
  clientId: z.string().optional().nullable(),
  venueId: z.string().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  recipientName: z.string().min(1, 'Nombre destinatario requerido').max(200).trim(),
  recipientNif: z.string().max(40).trim().optional().nullable(),
  recipientAddress: z.string().max(300).trim().optional().nullable(),
  notes: z.string().max(2000).trim().optional().nullable(),
  paymentMethod: z.nativeEnum(PaymentMethod).optional(),
  markAsPaid: z.boolean().optional().default(false),
  lines: z.array(invoiceLineSchema).min(1, 'Debe incluir al menos una línea'),
});

export const rectifyInvoiceSchema = z.object({
  reason: z.string().min(3, 'Motivo de rectificación obligatorio').max(1000).trim(),
  partialLines: z.array(invoiceLineSchema).optional(),
});

export const listPaymentsQuerySchema = z.object({
  status: z.nativeEnum(PaymentStatus).optional(),
  method: z.nativeEnum(PaymentMethod).optional(),
  clientId: z.string().optional(),
});

export const createPaymentSchema = z.object({
  invoiceId: z.string().optional().nullable(),
  clientId: z.string().min(1, 'Cliente requerido'),
  membershipId: z.string().optional().nullable(),
  amount: z.coerce.number().positive('El importe debe ser positivo'),
  method: z.nativeEnum(PaymentMethod),
  status: z.nativeEnum(PaymentStatus).optional().default(PaymentStatus.PAID),
  reference: z.string().max(120).trim().optional().nullable(),
  notes: z.string().max(1000).trim().optional().nullable(),
});

export const updatePaymentStatusSchema = z.object({
  status: z.nativeEnum(PaymentStatus),
  reference: z.string().max(120).trim().optional().nullable(),
  notes: z.string().max(1000).trim().optional().nullable(),
});

export const createSepaRemittanceSchema = z.object({
  paymentIds: z.array(z.string().min(1)).min(1, 'Seleccione al menos un recibo SEPA'),
  creditorName: z.string().min(2).max(160).trim().optional().default('ENTRENAR-T SERVICIOS DEPORTIVOS SL'),
  creditorIban: z.string().min(15).max(40).trim().optional().default('ES9121000418450200051332'),
  executionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha YYYY-MM-DD requerida'),
});

export const createSupplierSchema = z.object({
  name: z.string().min(2).max(180).trim(),
  nif: z.string().min(4).max(30).trim().toUpperCase(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  phone: z.string().max(30).trim().optional().nullable(),
  address: z.string().max(255).trim().optional().nullable(),
  iban: z.string().max(40).trim().optional().nullable(),
  defaultCategory: z.nativeEnum(ExpenseCategory).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const updateSupplierSchema = createSupplierSchema.partial();

export const listExpensesQuerySchema = z.object({
  venueId: z.string().optional(),
  supplierId: z.string().optional(),
  category: z.nativeEnum(ExpenseCategory).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export const createExpenseSchema = z.object({
  venueId: z.string().optional().nullable(),
  serviceId: z.string().optional().nullable(),
  supplierId: z.string().optional().nullable(),
  category: z.nativeEnum(ExpenseCategory),
  invoiceReference: z.string().max(80).trim().optional().nullable(),
  description: z.string().min(2).max(500).trim(),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha YYYY-MM-DD requerida'),
  subtotal: z.coerce.number().min(0),
  taxRate: z.coerce.number().min(0).max(100).default(21),
  irpfRate: z.coerce.number().min(0).max(100).optional().default(0),
  isPaid: z.boolean().optional().default(false),
  receiptUrl: z.string().max(8_000_000).optional().nullable(),
});

export const updateExpenseSchema = createExpenseSchema.partial();

export const executiveAnalyticsQuerySchema = z.object({
  venueId: z.string().optional(),
  serviceId: z.string().optional(),
  year: z.coerce.number().int().min(2020).max(2100).optional(),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type RectifyInvoiceInput = z.infer<typeof rectifyInvoiceSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type UpdatePaymentStatusInput = z.infer<typeof updatePaymentStatusSchema>;
export type CreateSepaRemittanceInput = z.infer<typeof createSepaRemittanceSchema>;
export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
