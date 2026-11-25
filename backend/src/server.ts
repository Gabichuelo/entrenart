import { createApp } from './app';
import { env } from './config/env';
import { disconnectPrisma } from './shared/prisma';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`ENTRENAR-T ERP API escuchando en http://localhost:${env.PORT}/api/v1`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Recibida señal ${signal}, cerrando servidor...`);
  server.close(async () => {
    await disconnectPrisma();
    process.exit(0);
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
