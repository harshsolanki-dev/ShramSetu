import { Router } from 'express';
import { getDbState, pingDatabase } from '../config/db.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/', async (_req, res) => {
  const db = getDbState();
  let ping = { ok: false, latencyMs: null };

  if (db.status === 'connected') {
    try {
      ping = await pingDatabase();
    } catch (err) {
      db.error = err.message;
    }
  }

  const isHealthy = db.status === 'connected' && ping.ok;

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'ok' : 'degraded',
    service: 'shramsetu-api',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: {
      status: db.status,
      name: db.name,
      host: db.host,
      pingOk: ping.ok,
      latencyMs: ping.latencyMs,
      ...(db.error ? { error: db.error } : {}),
    },
  });
});

export default router;
