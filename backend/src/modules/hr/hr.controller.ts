import { type LeaveStatus } from '@prisma/client';
import { type NextFunction, type Request, type Response } from 'express';
import {
  type ClockEntryInput,
  type CreateAlertInput,
  type CreateHolidayInput,
  type CreateHrDocumentInput,
  type CreateLeaveInput,
  type CreateRectificationInput,
  type CreateVariationInput,
  type ReviewLeaveInput,
  type ReviewRectificationInput,
  type SignHrDocumentInput,
  type UpdateAgreementInput,
} from './hr.schema';
import {
  clockTimeEntry,
  createEmployeeVariation,
  createHoliday,
  createHrAlert,
  createHrDocument,
  createLeaveRequest,
  createRectification,
  deleteHoliday,
  exportInspectionReport,
  getActiveAgreement,
  getInspectionAuditTrail,
  getInspectionRecords,
  getInspectionSummary,
  getLeaveBalance,
  getMyEmployeeProfile,
  getTodayTimeEntries,
  listEmployeeVariations,
  listEmployees,
  listHolidays,
  listHrAlerts,
  listHrDocuments,
  listLeaves,
  listRectifications,
  listTimeEntries,
  resolveHrAlert,
  reviewLeaveRequest,
  reviewRectification,
  scanHrAlerts,
  signHrDocument,
  updateAgreement,
} from './hr.service';

// ============================================================================
// INSPECCIÓN ITSS
// ============================================================================

export async function inspectionSummaryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getInspectionSummary(req.user?.role === 'INSPECTOR_LABORAL');
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function inspectionRecordsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getInspectionRecords({
      employeeId: typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
      venueId: typeof req.query.venueId === 'string' ? req.query.venueId : undefined,
    });
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function inspectionAuditTrailHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getInspectionAuditTrail({
      employeeId: typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined,
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
    });
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function inspectionExportHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const format =
      req.query.format === 'csv' || req.query.format === 'xlsx' ? req.query.format : 'pdf';
    const result = await exportInspectionReport(
      {
        employeeId: typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
        venueId: typeof req.query.venueId === 'string' ? req.query.venueId : undefined,
      },
      format,
    );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.status(200).send(result.data);
  } catch (err) {
    next(err);
  }
}

// ============================================================================
// FICHAJE Y RECTIFICACIONES
// ============================================================================

export async function todayTimeEntriesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const employeeId = typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined;
    const data = await getTodayTimeEntries(employeeId, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function listTimeEntriesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const entries = await listTimeEntries(
      {
        employeeId: typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
        venueId: typeof req.query.venueId === 'string' ? req.query.venueId : undefined,
      },
      { userId: req.user!.userId, role: req.user!.role },
    );
    res.status(200).json({ entries });
  } catch (err) {
    next(err);
  }
}

export async function clockTimeEntryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await clockTimeEntry(
      req.body as ClockEntryInput,
      { userId: req.user!.userId, role: req.user!.role },
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function listRectificationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rectifications = await listRectifications({
      userId: req.user!.userId,
      role: req.user!.role,
    });
    res.status(200).json({ rectifications });
  } catch (err) {
    next(err);
  }
}

export async function createRectificationHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rectification = await createRectification(
      req.body as CreateRectificationInput,
      { userId: req.user!.userId, role: req.user!.role },
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(201).json({ rectification });
  } catch (err) {
    next(err);
  }
}

export async function reviewRectificationHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rectification = await reviewRectification(
      req.params.id!,
      req.body as ReviewRectificationInput,
      {
        userId: req.user!.userId,
        role: req.user!.role,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    res.status(200).json({ rectification });
  } catch (err) {
    next(err);
  }
}

// ============================================================================
// PLANTILLA, CONVENIO, FESTIVOS Y VARIACIONES
// ============================================================================

export async function listEmployeesHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const employees = await listEmployees();
    res.status(200).json({ employees });
  } catch (err) {
    next(err);
  }
}

export async function myEmployeeProfileHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const employee = await getMyEmployeeProfile(req.user!.userId);
    res.status(200).json({ employee });
  } catch (err) {
    next(err);
  }
}

export async function getAgreementHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const agreement = await getActiveAgreement();
    res.status(200).json({ agreement });
  } catch (err) {
    next(err);
  }
}

export async function updateAgreementHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const agreement = await updateAgreement(req.params.id!, req.body as UpdateAgreementInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ agreement });
  } catch (err) {
    next(err);
  }
}

export async function listHolidaysHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const year = typeof req.query.year === 'number' ? req.query.year : undefined;
    const holidays = await listHolidays(year);
    res.status(200).json({ holidays });
  } catch (err) {
    next(err);
  }
}

export async function createHolidayHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const holiday = await createHoliday(req.body as CreateHolidayInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ holiday });
  } catch (err) {
    next(err);
  }
}

export async function deleteHolidayHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await deleteHoliday(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ message: 'Festivo eliminado correctamente' });
  } catch (err) {
    next(err);
  }
}

export async function listVariationsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const variations = await listEmployeeVariations(req.params.id!);
    res.status(200).json({ variations });
  } catch (err) {
    next(err);
  }
}

export async function createVariationHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await createEmployeeVariation(
      req.params.id!,
      req.body as CreateVariationInput,
      {
        userId: req.user!.userId,
        role: req.user!.role,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

// ============================================================================
// VACACIONES, DOCUMENTOS Y ALERTAS
// ============================================================================

export async function listLeavesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const leaves = await listLeaves(
      {
        employeeId: typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined,
        status: req.query.status as LeaveStatus | undefined,
      },
      { userId: req.user!.userId, role: req.user!.role },
    );
    res.status(200).json({ leaves });
  } catch (err) {
    next(err);
  }
}

export async function leaveBalanceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const employeeId = typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined;
    const balance = await getLeaveBalance(employeeId, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    res.status(200).json(balance);
  } catch (err) {
    next(err);
  }
}

export async function createLeaveHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const leave = await createLeaveRequest(
      req.body as CreateLeaveInput,
      { userId: req.user!.userId, role: req.user!.role },
      { ipAddress: req.ip, userAgent: req.get('user-agent') },
    );
    res.status(201).json({ leave });
  } catch (err) {
    next(err);
  }
}

export async function reviewLeaveHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const leave = await reviewLeaveRequest(req.params.id!, req.body as ReviewLeaveInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ leave });
  } catch (err) {
    next(err);
  }
}

export async function listDocumentsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const documents = await listHrDocuments(
      {
        employeeId: typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
      },
      { userId: req.user!.userId, role: req.user!.role },
    );
    res.status(200).json({ documents });
  } catch (err) {
    next(err);
  }
}

export async function createDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const document = await createHrDocument(req.body as CreateHrDocumentInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ document });
  } catch (err) {
    next(err);
  }
}

export async function signDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const document = await signHrDocument(req.params.id!, req.body as SignHrDocumentInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ document });
  } catch (err) {
    next(err);
  }
}

export async function listAlertsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const alerts = await listHrAlerts(
      {
        employeeId: typeof req.query.employeeId === 'string' ? req.query.employeeId : undefined,
        includeResolved: Boolean(req.query.includeResolved),
      },
      { userId: req.user!.userId, role: req.user!.role },
    );
    res.status(200).json({ alerts });
  } catch (err) {
    next(err);
  }
}

export async function createAlertHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const alert = await createHrAlert(req.body as CreateAlertInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ alert });
  } catch (err) {
    next(err);
  }
}

export async function scanAlertsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await scanHrAlerts({
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function resolveAlertHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const alert = await resolveHrAlert(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ alert });
  } catch (err) {
    next(err);
  }
}
