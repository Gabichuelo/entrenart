import { type NextFunction, type Request, type Response } from 'express';
import {
  type CancelSessionInput,
  type CreateBookingInput,
  type CreateGroupInput,
  type CreateSessionInput,
  type GenerateSessionsInput,
  type UpdateAttendanceInput,
  type UpdateGroupInput,
  type UpdateSessionInput,
} from './bookings.schema';
import {
  cancelBooking,
  cancelSession,
  createActivityGroup,
  createBooking,
  createSession,
  generateSessionsFromGroup,
  getMonitorTodaySessions,
  getSessionById,
  listActivityGroups,
  listInstructors,
  listMyBookings,
  listSessions,
  softDeleteActivityGroup,
  updateActivityGroup,
  updateBookingAttendance,
  updateSession,
} from './bookings.service';

export async function listInstructorsHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const instructors = await listInstructors();
    res.status(200).json({ instructors });
  } catch (err) {
    next(err);
  }
}

export async function listGroupsHandler(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const groups = await listActivityGroups();
    res.status(200).json({ groups });
  } catch (err) {
    next(err);
  }
}

export async function createGroupHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const group = await createActivityGroup(req.body as CreateGroupInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ group });
  } catch (err) {
    next(err);
  }
}

export async function updateGroupHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const group = await updateActivityGroup(req.params.id!, req.body as UpdateGroupInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ group });
  } catch (err) {
    next(err);
  }
}

export async function deleteGroupHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const group = await softDeleteActivityGroup(req.params.id!, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ group, message: 'Grupo desactivado correctamente' });
  } catch (err) {
    next(err);
  }
}

export async function generateSessionsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await generateSessionsFromGroup(
      req.params.id!,
      req.body as GenerateSessionsInput,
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

export async function listSessionsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const sessions = await listSessions({
      from: typeof req.query.from === 'string' ? req.query.from : undefined,
      to: typeof req.query.to === 'string' ? req.query.to : undefined,
      venueId: typeof req.query.venueId === 'string' ? req.query.venueId : undefined,
      serviceId: typeof req.query.serviceId === 'string' ? req.query.serviceId : undefined,
      instructorId: typeof req.query.instructorId === 'string' ? req.query.instructorId : undefined,
      onlyAvailable: Boolean(req.query.onlyAvailable),
    });
    res.status(200).json({ sessions });
  } catch (err) {
    next(err);
  }
}

export async function getSessionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = await getSessionById(req.params.id!);
    res.status(200).json({ session });
  } catch (err) {
    next(err);
  }
}

export async function createSessionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = await createSession(req.body as CreateSessionInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ session });
  } catch (err) {
    next(err);
  }
}

export async function updateSessionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = await updateSession(req.params.id!, req.body as UpdateSessionInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ session });
  } catch (err) {
    next(err);
  }
}

export async function cancelSessionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = await cancelSession(req.params.id!, req.body as CancelSessionInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ session });
  } catch (err) {
    next(err);
  }
}

export async function monitorTodayHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const sessions = await getMonitorTodaySessions(
      {
        date: typeof req.query.date === 'string' ? req.query.date : undefined,
        venueId: typeof req.query.venueId === 'string' ? req.query.venueId : undefined,
        instructorId: typeof req.query.instructorId === 'string' ? req.query.instructorId : undefined,
      },
      { userId: req.user!.userId, role: req.user!.role },
    );
    res.status(200).json({ sessions });
  } catch (err) {
    next(err);
  }
}

export async function listMyBookingsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const bookings = await listMyBookings(req.user!.userId);
    res.status(200).json({ bookings });
  } catch (err) {
    next(err);
  }
}

export async function createBookingHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const booking = await createBooking(req.body as CreateBookingInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ booking });
  } catch (err) {
    next(err);
  }
}

export async function cancelBookingHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await cancelBooking(req.params.id!, {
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

export async function updateAttendanceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const booking = await updateBookingAttendance(
      req.params.id!,
      req.body as UpdateAttendanceInput,
      {
        userId: req.user!.userId,
        role: req.user!.role,
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      },
    );
    res.status(200).json({ booking });
  } catch (err) {
    next(err);
  }
}
