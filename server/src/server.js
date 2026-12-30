import app from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { initSocketServer } from './config/socket.js';

const start = async () => {
  await connectDatabase(env.mongoUri);

  const server = app.listen(env.port, () => {
    console.log(
      `[API] ShramSetu server running at http://localhost:${env.port} (${env.nodeEnv})`
    );
    console.log(`[API] Health check: http://localhost:${env.port}/api/health`);
  });

  initSocketServer(server);

  const shutdown = async (signal) => {
    console.log(`\n[API] Received ${signal}. Closing server...`);
    server.close(async () => {
      await disconnectDatabase();
      console.log('[API] Shutdown complete.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
};

start();
