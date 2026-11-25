import { type NextFunction, type Request, type Response } from 'express';
import { type CreateServiceInput, type UpdateServiceInput } from './services.schema';
import {
  createService,
  getPublicServiceBySlug,
  getServiceById,
  listServices,
  softDeleteService,
  updateService,
} from './services.service';

export async function listServicesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const venueId = typeof req.query.venueId === 'string' ? req.query.venueId : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const includeInactive = Boolean(req.query.includeInactive);

    const services = await listServices({ venueId, search, includeInactive });
    res.status(200).json({ services });
  } catch (err) {
    next(err);
  }
}

export async function getServiceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const service = await getServiceById(req.params.id!);
    res.status(200).json({ service });
  } catch (err) {
    next(err);
  }
}

export async function getPublicServiceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const service = await getPublicServiceBySlug(req.params.slug!);
    res.status(200).json({ service });
  } catch (err) {
    next(err);
  }
}

export async function createServiceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const service = await createService(req.body as CreateServiceInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ service });
  } catch (err) {
    next(err);
  }
}

export async function updateServiceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const service = await updateService(req.params.id!, req.body as UpdateServiceInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ service });
  } catch (err) {
    next(err);
  }
}

export async function deleteServiceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const service = await softDeleteService(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ service, message: 'Servicio desactivado correctamente' });
  } catch (err) {
    next(err);
  }
}
