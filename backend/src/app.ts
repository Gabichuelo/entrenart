import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { authRouter } from './modules/auth/auth.routes';
import { billingRouter } from './modules/billing/billing.routes';
import { bookingsRouter } from './modules/bookings/bookings.routes';
import { clientsRouter } from './modules/clients/clients.routes';
import { formsRouter } from './modules/forms/forms.routes';
import { hrRouter } from './modules/hr/hr.routes';
import { notificationsRouter } from './modules/notifications/notifications.routes';
import { servicesRouter } from './modules/services/services.routes';
import { venuesRouter } from './modules/venues/venues.routes';
import { errorHandler, notFoundHandler } from './shared/middleware/error.middleware';
import { guardInspectorBearer } from './shared/middleware/rbac.middleware';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  );

  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  app.use('/api/v1', guardInspectorBearer);

  app.get('/api/v1/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'entrenart-erp-api',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/venues', venuesRouter);
  app.use('/api/v1/services', servicesRouter);
  app.use('/api/v1/clients', clientsRouter);
  app.use('/api/v1/forms', formsRouter);
  app.use('/api/v1/bookings', bookingsRouter);
  app.use('/api/v1/hr', hrRouter);
  app.use('/api/v1/billing', billingRouter);
  app.use('/api/v1/notifications', notificationsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
