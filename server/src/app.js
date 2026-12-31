import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { requireDbConnected } from './config/db.js';
import authRoutes from './routes/auth.routes.js';
import advanceRoutes from './routes/advance.routes.js';
import aiRoutes from './routes/ai.routes.js';
import attendanceRoutes from './routes/attendance.routes.js';
import healthRoutes from './routes/health.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import leaveRoutes from './routes/leave.routes.js';
import milestoneRoutes from './routes/milestone.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import paymentRoutes from './routes/payment.routes.js';
import payrollRoutes from './routes/payroll.routes.js';
import problemRoutes from './routes/problem.routes.js';
import projectRoutes from './routes/project.routes.js';
import reportRoutes from './routes/report.routes.js';
import safetyRoutes from './routes/safety.routes.js';
import siteRoutes from './routes/site.routes.js';
import taskRoutes from './routes/task.routes.js';
import userRoutes from './routes/user.routes.js';
import workerRoutes from './routes/worker.routes.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.clientUrls,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

if (env.nodeEnv !== 'test') {
  app.use(morgan(env.nodeEnv === 'development' ? 'dev' : 'combined'));
}

app.get('/', (_req, res) => {
  res.json({
    name: 'ShramSetu API',
    message: 'Server is running. Check /api/health for service and database status.',
  });
});

app.use('/api/health', healthRoutes);
app.use('/api/auth', requireDbConnected, authRoutes);
app.use('/api/users', requireDbConnected, userRoutes);
app.use('/api/projects', requireDbConnected, projectRoutes);
app.use('/api/sites', requireDbConnected, siteRoutes);
app.use('/api/workers', requireDbConnected, workerRoutes);
app.use('/api/attendance', requireDbConnected, attendanceRoutes);
app.use('/api/payrolls', requireDbConnected, payrollRoutes);
app.use('/api/advances', requireDbConnected, advanceRoutes);
app.use('/api/payments', requireDbConnected, paymentRoutes);
app.use('/api/tasks', requireDbConnected, taskRoutes);
app.use('/api/inventory', requireDbConnected, inventoryRoutes);
app.use('/api/milestones', requireDbConnected, milestoneRoutes);
app.use('/api/safety', requireDbConnected, safetyRoutes);
app.use('/api/reports', requireDbConnected, reportRoutes);
app.use('/api/ai', requireDbConnected, aiRoutes);
app.use('/api/notifications', requireDbConnected, notificationRoutes);
app.use('/api/problems', requireDbConnected, problemRoutes);
app.use('/api/leaves', requireDbConnected, leaveRoutes);

app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.originalUrl} does not exist`,
  });
});

app.use((err, _req, res, _next) => {
  if (err?.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    return res.status(409).json({
      error: 'Conflict',
      message: `A record with the same ${fields.join(', ') || 'value'} already exists.`,
    });
  }

  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return res.status(400).json({
      error: 'Validation failed',
      message: details[0]?.message || 'Invalid data provided.',
      details,
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      error: 'Bad Request',
      message: `Invalid ${err.path}: ${err.value}`,
    });
  }

  const statusCode = err.statusCode || 500;
  if (statusCode >= 500) {
    console.error('[API ERROR]', err);
  }

  return res.status(statusCode).json({
    error: statusCode >= 500 ? 'Internal Server Error' : err.name || 'Error',
    message:
      statusCode >= 500 && env.nodeEnv === 'production'
        ? 'An unexpected error occurred.'
        : err.message,
    ...(err.details ? { details: err.details } : {}),
  });
});

export default app;
