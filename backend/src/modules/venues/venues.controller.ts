import { type NextFunction, type Request, type Response } from 'express';
import { type CreateVenueInput, type UpdateVenueInput } from './venues.schema';
import {
  createVenue,
  getVenueById,
  listVenues,
  softDeleteVenue,
  updateVenue,
} from './venues.service';

export async function listVenuesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const includeInactive = Boolean(req.query.includeInactive);
    const venues = await listVenues({ includeInactive });
    res.status(200).json({ venues });
  } catch (err) {
    next(err);
  }
}

export async function getVenueHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const venue = await getVenueById(req.params.id!);
    res.status(200).json({ venue });
  } catch (err) {
    next(err);
  }
}

export async function createVenueHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const venue = await createVenue(req.body as CreateVenueInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ venue });
  } catch (err) {
    next(err);
  }
}

export async function updateVenueHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const venue = await updateVenue(req.params.id!, req.body as UpdateVenueInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ venue });
  } catch (err) {
    next(err);
  }
}

export async function deleteVenueHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const venue = await softDeleteVenue(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ venue, message: 'Sede desactivada correctamente' });
  } catch (err) {
    next(err);
  }
}
