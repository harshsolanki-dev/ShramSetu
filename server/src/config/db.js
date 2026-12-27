import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersAttached = false;
let retryTimer = null;
let isShuttingDown = false;

export const getDbState = () => {
  const readyState = mongoose.connection.readyState;
  return {
    readyState,
    status: READY_STATE_LABELS[readyState] || 'unknown',
    name: mongoose.connection.name || null,
    host: mongoose.connection.host || null,
  };
};

export const pingDatabase = async () => {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return { ok: false, latencyMs: null };
  }

  const start = Date.now();
  await mongoose.connection.db.admin().ping();
  return { ok: true, latencyMs: Date.now() - start };
};

export const requireDbConnected = (_req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      error: 'Database unavailable',
      message:
        'Database is not connected right now. Check MongoDB Atlas Network Access (allow 0.0.0.0/0 or your current IP) and wait a moment to retry.',
    });
  }
  return next();
};

const scheduleRetry = (mongoUri) => {
  if (retryTimer || isShuttingDown) return;
  retryTimer = setTimeout(async () => {
    retryTimer = null;
    if (mongoose.connection.readyState === 1 || isShuttingDown) return;
    console.log('[DB] Retrying MongoDB connection...');
    await connectDatabase(mongoUri);
  }, 5000);
};

export const connectDatabase = async (mongoUri) => {
  if (!mongoUri) {
    console.warn(
      '[DB] MONGODB_URI is not set. Copy server/.env.example to server/.env and add your MongoDB URI.'
    );
    return false;
  }

  isShuttingDown = false;

  if (!listenersAttached) {
    listenersAttached = true;
    mongoose.connection.on('connected', () => {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      console.log(
        `[DB] Connected to MongoDB database "${mongoose.connection.name}"`
      );
    });
    mongoose.connection.on('disconnected', () => {
      console.warn('[DB] MongoDB disconnected');
    });
    mongoose.connection.on('error', (err) => {
      console.error('[DB] MongoDB error:', err.message);
    });
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    return true;
  } catch (err) {
    console.error('[DB] MongoDB connection failed:', err.message);
    console.warn(
      '[DB] Server will keep running and retry connecting in 5 seconds.'
    );
    scheduleRetry(mongoUri);
    return false;
  }
};

export const disconnectDatabase = async () => {
  isShuttingDown = true;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
};
