import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { env } from './env.js';
import User from '../models/user.model.js';

let ioInstance = null;

function parseCookies(cookieHeader = '') {
  const out = {};
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.clientUrls,
      credentials: true,
    },
  });

  // Authenticate every Socket.IO connection using the httpOnly login cookie
  ioInstance.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie || '');
      const token = cookies[env.cookieName];
      if (!token) {
        return next(new Error('Authentication required.'));
      }

      const decoded = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(decoded.sub).select(
        '_id companyId role isActive name'
      );

      if (!user || !user.isActive) {
        return next(new Error('Account is inactive or deactivated.'));
      }
      if (String(user.companyId) !== String(decoded.companyId)) {
        return next(new Error('Invalid company session.'));
      }

      socket.user = {
        id: String(user._id),
        companyId: String(user.companyId),
        role: user.role,
        name: user.name,
      };
      return next();
    } catch {
      return next(new Error('Invalid or expired session.'));
    }
  });

  ioInstance.on('connection', (socket) => {
    // Server decides the room — client can NEVER join another user's room.
    const userRoom = `user:${socket.user.id}`;
    socket.join(userRoom);
  });

  return ioInstance;
}

export function getIo() {
  return ioInstance;
}

export function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  try {
    ioInstance.to(`user:${String(userId)}`).emit(event, payload);
  } catch (err) {
    console.error('[SOCKET EMIT ERROR]', err.message);
  }
}

export function disconnectUserSockets(userId) {
  if (!ioInstance || !userId) return;
  try {
    const room = `user:${String(userId)}`;
    ioInstance.to(room).emit('auth:deactivated', {
      message: 'Your account has been deactivated by the Company Admin.',
    });
    ioInstance.in(room).disconnectSockets(true);
  } catch (err) {
    console.error('[SOCKET DISCONNECT ERROR]', err.message);
  }
}
