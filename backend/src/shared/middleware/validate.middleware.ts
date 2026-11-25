import { type NextFunction, type Request, type Response } from 'express';
import { type ZodTypeAny } from 'zod';
import { BadRequestError } from '../errors';

export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(new BadRequestError('Datos de entrada inválidos', result.error.flatten().fieldErrors));
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateQuery<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      next(
        new BadRequestError(
          'Parámetros de consulta inválidos',
          result.error.flatten().fieldErrors,
        ),
      );
      return;
    }
    req.query = result.data as Request['query'];
    next();
  };
}

export function validateParams<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      next(new BadRequestError('Parámetros de ruta inválidos', result.error.flatten().fieldErrors));
      return;
    }
    req.params = result.data as Request['params'];
    next();
  };
}
