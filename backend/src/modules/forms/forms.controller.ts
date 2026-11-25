import { type DemandStatus } from '@prisma/client';
import { type NextFunction, type Request, type Response } from 'express';
import {
  type ConvertToClientInput,
  type CreateFormTemplateInput,
  type PublicSubmitInput,
  type UpdateDemandStatusInput,
  type UpdateFormTemplateInput,
} from './forms.schema';
import {
  convertSubmissionToClient,
  createFormTemplate,
  getPublicFormBySlug,
  getPublicFormQr,
  getSubmissionById,
  listFormTemplates,
  listMySubmissions,
  listSubmissions,
  softDeleteFormTemplate,
  submitPublicForm,
  updateFormTemplate,
  updateSubmissionStatus,
} from './forms.service';

export async function getPublicFormHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await getPublicFormBySlug(req.params.slug!);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
}

export async function getPublicFormQrHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const format = req.query.format === 'svg' ? 'svg' : 'png';
    const qr = await getPublicFormQr(req.params.slug!, format);
    res.setHeader('Content-Type', qr.contentType);
    res.setHeader('Content-Disposition', `inline; filename="${qr.filename}"`);
    res.status(200).send(qr.data);
  } catch (err) {
    next(err);
  }
}

export async function submitPublicFormHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await submitPublicForm(req.params.slug!, req.body as PublicSubmitInput, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function listTemplatesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const templates = await listFormTemplates({
      venueId: typeof req.query.venueId === 'string' ? req.query.venueId : undefined,
      serviceId: typeof req.query.serviceId === 'string' ? req.query.serviceId : undefined,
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
    const template = await createFormTemplate(req.body as CreateFormTemplateInput, {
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
    const template = await updateFormTemplate(
      req.params.id!,
      req.body as UpdateFormTemplateInput,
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
    const template = await softDeleteFormTemplate(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ template, message: 'Plantilla desactivada correctamente' });
  } catch (err) {
    next(err);
  }
}

export async function listSubmissionsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const submissions = await listSubmissions({
      venueId: typeof req.query.venueId === 'string' ? req.query.venueId : undefined,
      serviceId: typeof req.query.serviceId === 'string' ? req.query.serviceId : undefined,
      status: req.query.status as DemandStatus | undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.status(200).json({ submissions });
  } catch (err) {
    next(err);
  }
}

export async function listMySubmissionsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const submissions = await listMySubmissions({
      userId: req.user!.userId,
      email: req.user!.email,
    });
    res.status(200).json({ submissions });
  } catch (err) {
    next(err);
  }
}

export async function getSubmissionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const submission = await getSubmissionById(req.params.id!, {
      userId: req.user!.userId,
      email: req.user!.email,
      role: req.user!.role,
    });
    res.status(200).json({ submission });
  } catch (err) {
    next(err);
  }
}

export async function updateSubmissionStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await updateSubmissionStatus(
      req.params.id!,
      req.body as UpdateDemandStatusInput,
      {
        userId: req.user!.userId,
        role: req.user!.role,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function convertSubmissionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await convertSubmissionToClient(
      req.params.id!,
      req.body as ConvertToClientInput,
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
