import { type NotificationChannel, type NotificationTrigger } from '@prisma/client';
import { type NextFunction, type Request, type Response } from 'express';
import {
  type CreateTemplateInput,
  type SendNotificationInput,
  type UpdateTemplateInput,
} from './notifications.schema';
import {
  createNotificationTemplate,
  deleteNotificationTemplate,
  listNotificationLogs,
  listNotificationTemplates,
  sendManualNotification,
  updateNotificationTemplate,
} from './notifications.service';

export async function listTemplatesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const templates = await listNotificationTemplates({
      serviceId: typeof req.query.serviceId === 'string' ? req.query.serviceId : undefined,
      trigger: req.query.trigger as NotificationTrigger | undefined,
      channel: req.query.channel as NotificationChannel | undefined,
      includeInactive: Boolean(req.query.includeInactive),
    });
    res.status(200).json({ templates });
  } catch (err) {
    next(err);
  }
}

export async function createTemplateHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const template = await createNotificationTemplate(req.body as CreateTemplateInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ template });
  } catch (err) {
    next(err);
  }
}

export async function updateTemplateHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const template = await updateNotificationTemplate(
      req.params.id!,
      req.body as UpdateTemplateInput,
      {
        userId: req.user!.userId,
        role: req.user!.role,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    res.status(200).json({ template });
  } catch (err) {
    next(err);
  }
}

export async function deleteTemplateHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await deleteNotificationTemplate(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ message: 'Plantilla eliminada correctamente' });
  } catch (err) {
    next(err);
  }
}

export async function listLogsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const logs = await listNotificationLogs({
      demandId: typeof req.query.demandId === 'string' ? req.query.demandId : undefined,
      serviceId: typeof req.query.serviceId === 'string' ? req.query.serviceId : undefined,
      channel: req.query.channel as NotificationChannel | undefined,
      trigger: req.query.trigger as NotificationTrigger | undefined,
      limit: typeof req.query.limit === 'number' ? req.query.limit : undefined,
    });
    res.status(200).json({ logs });
  } catch (err) {
    next(err);
  }
}

export async function sendNotificationHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await sendManualNotification(req.body as SendNotificationInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}
