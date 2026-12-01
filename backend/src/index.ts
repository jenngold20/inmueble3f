import { createApp } from './app.js';
import { env } from './config/env.js';
import { sequelize } from './models/index.js';

const app = createApp();

async function start() {
  try {
    console.log('🔄 Verificando conexión y sincronizando tablas en PostgreSQL...');
    await sequelize.authenticate();
    await sequelize.sync({ alter: false });
    console.log('✅ Base de datos sincronizada correctamente (tablas verificadas/creadas).');
  } catch (error) {
    console.warn(
      '⚠️ No se pudo sincronizar la base de datos al inicio:',
      error instanceof Error ? error.message : error
    );
  }

  app.listen(env.PORT, () => {
    console.log(`🚀 Servidor backend escuchando en http://localhost:${env.PORT}`);
    console.log(`🔍 Healthcheck disponible en http://localhost:${env.PORT}/api/health`);
  });
}

start();
