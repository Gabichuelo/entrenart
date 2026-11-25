import { type NextFunction, type Request, type Response } from 'express';
import {
  type CreateUserInput,
  type LoginInput,
  type LogoutInput,
  type RefreshInput,
} from './auth.schema';
import {
  createUserByAdmin,
  getAuthenticatedProfile,
  loginUser,
  logoutSession,
  refreshSession,
} from './auth.service';

export async function loginHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await loginUser(req.body as LoginInput, {
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function refreshHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { refreshToken } = req.body as RefreshInput;
    const result = await refreshSession(refreshToken);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function logoutHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { refreshToken } = req.body as LogoutInput;
    await logoutSession(refreshToken, {
      userId: req.user?.userId,
      role: req.user?.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(200).json({ message: 'Sesión cerrada correctamente' });
  } catch (err) {
    next(err);
  }
}

export async function meHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await getAuthenticatedProfile(req.user!.userId);
    res.status(200).json({ user });
  } catch (err) {
    next(err);
  }
}

export async function createUserHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const user = await createUserByAdmin(req.body as CreateUserInput, {
      userId: req.user!.userId,
      role: req.user!.role,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
    });
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
}
