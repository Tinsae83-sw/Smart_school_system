require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { Server } = require('socket.io');
const { authenticate } = require('./middleware/authMiddleware');
const { authenticateUpload } = require('./middleware/uploadAuth');
const { authorizeUploadAccess } = require('./middleware/uploadAccess');
const { verifyAccessToken } = require('./utils/authSession');
const { getSessionCookieToken } = require('./utils/authCookies');
const { isAllowedExtension, wrapMulter } = require('./utils/uploadSecurity');
const { PRIVATE_UPLOAD_FOLDERS, buildStoredName } = require('./utils/uploadNames');
const { logError } = require('./utils/safeLog');
const { rateLimitKey } = require('./utils/rateLimitKey');
const prisma = require('./config/prisma');
const userRoutes = require('./routes/userRoutes');
const { maintenanceMiddleware, isMaintenanceMode } = require('./utils/maintenanceMode');
const { startScheduledBackups } = require('./utils/backupRestore');
const admissionController = require('./controllers/admissionController');
const notificationService = require('./services/notificationService');

const app = express();
// Many queries include whole user rows, so strip password hashes from every JSON response.
app.set('json replacer', (key, value) => (key === 'password_hash' ? undefined : value));
startScheduledBackups();
const server = http.createServer(app);
const allowedOrigins = (process.env.CORS_ORIGIN || process.env.FRONTEND_URL || 'http://localhost:3000')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true
  }
});
notificationService.setSocketServer(io);
notificationService.startOutboxWorker();

const PORT = process.env.PORT || 5000;

// In production a proxy sits in front of the API. Trusting that one hop makes
// req.ip the real client address instead of the proxy's, which rate limits and
// audit logs depend on. Set TRUST_PROXY_HOPS when there are more or no proxies.
const defaultProxyHops = process.env.NODE_ENV === 'production' ? 1 : 0;
app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? defaultProxyHops));

// ==================== MIDDLEWARE ====================

// Security headers. crossOriginResourcePolicy is relaxed because uploaded
// files under /uploads are consumed cross-origin by the web/mobile clients.
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

// Baseline rate limit across the whole API, per signed-in user or per address
// for everyone else. Auth routes apply stricter per-route limiters in authRoutes.js.
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  keyGenerator: rateLimitKey,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' }
});
app.use(globalLimiter);

// CORS - Allow frontend to access backend
app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));

// Parse JSON bodies with increased limit for file uploads
app.use(express.json({ limit: '10mb' }));

// Parse URL-encoded bodies
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/api', maintenanceMiddleware);

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, '../uploads');
const materialsDir = path.join(uploadsDir, 'materials');
const messagesDir = path.join(uploadsDir, 'messages');
const assignmentsDir = path.join(uploadsDir, 'assignments');
const photosDir = path.join(uploadsDir, 'photos');
const policiesDir = path.join(uploadsDir, 'policies');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
if (!fs.existsSync(materialsDir)) {
  fs.mkdirSync(materialsDir, { recursive: true });
}
if (!fs.existsSync(messagesDir)) {
  fs.mkdirSync(messagesDir, { recursive: true });
}
if (!fs.existsSync(assignmentsDir)) {
  fs.mkdirSync(assignmentsDir, { recursive: true });
}
if (!fs.existsSync(photosDir)) {
  fs.mkdirSync(photosDir, { recursive: true });
}
if (!fs.existsSync(policiesDir)) {
  fs.mkdirSync(policiesDir, { recursive: true });
}

function getUploadFolder(req) {
  const url = req.originalUrl || req.url || '';
  if (url.includes('/messages')) return 'messages';
  if (url.includes('/assignments')) return 'assignments';
  if (url.includes('/photo')) return 'photos';
  if (url.includes('/policies')) return 'policies';
  return 'materials';
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(uploadsDir, getUploadFolder(req)));
  },
  filename: (req, file, cb) => {
    const isPrivate = PRIVATE_UPLOAD_FOLDERS.includes(getUploadFolder(req));
    cb(null, buildStoredName(file.originalname, isPrivate ? req.user?.user_id : null));
  }
});

const badUpload = (message) => Object.assign(new Error(message), { status: 400 });

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB limit
  },
  fileFilter: (req, file, cb) => {
    // Allow common file types
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/zip',
      'application/x-zip-compressed',
      'text/plain',
      'text/csv',
      'video/mp4',
      'video/mpeg',
      'video/quicktime'
    ];
    
    if (!isAllowedExtension(file.originalname)) {
      return cb(badUpload('File type not allowed. Allowed extensions: PDF, Office docs, images, video, ZIP, TXT, CSV'));
    }

    if (allowedTypes.includes(file.mimetype) || file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) {
      cb(null, true);
    } else {
      cb(badUpload('Invalid file type. Allowed types: PDF, DOC, DOCX, PPT, PPTX, Images, Videos'));
    }
  }
});

// Make upload middleware available globally. wrapMulter adds magic-byte
// verification so spoofed mimetypes cannot smuggle arbitrary content.
app.use((req, res, next) => {
  req.upload = wrapMulter(upload);
  next();
});

// Serve uploaded files only to authenticated users who may open them. Clients
// pass the JWT either as an Authorization header or a ?token= query parameter.
app.use('/uploads', authenticateUpload, authorizeUploadAccess, express.static(path.join(__dirname, '../uploads')));

// Request logging (development)
if (process.env.NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
    next();
  });
}

// ==================== ROUTES ====================

// Health check endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'Smart School Connect API is running',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

app.get('/api/transcripts/verify/:serial', admissionController.verifyOfficialTranscript);

// Test endpoint to verify backend is receiving requests
app.get('/api/test', authenticate, (req, res) => {
  console.log('[Test] Request received:', req.method, req.path, 'user:', req.user?.user_id);
  res.json({ message: 'Backend is responding', timestamp: new Date().toISOString() });
});

// Authentication routes
const authRoutes = require('./routes/authRoutes');
app.use('/api/auth', authRoutes);

const sessionRoutes = require('./routes/sessionRoutes');
app.use('/api/sessions', sessionRoutes);

const notificationRoutes = require('./routes/notificationRoutes');
app.use('/api/notifications', notificationRoutes);

const leaveRoutes = require('./routes/leaveRoutes');
app.use('/api/leave', leaveRoutes);

// User management routes (all /api/admin/users/*)
app.use('/api/admin/users', userRoutes);

const subjectRoutes = require('./routes/subjectRoutes');
const classSubjectRoutes = require('./routes/classSubjectRoutes');
const classRoutes = require('./routes/classRoutes');

// Additional admin routes
app.use('/api/admin/subjects', subjectRoutes);
app.use('/api/admin/class-subject', classSubjectRoutes);
app.use('/api/admin/classes', classRoutes);

const adminRoutes = require('./routes/adminRoutes');
app.use('/api/admin', adminRoutes);

// Department Head routes
const departmentHeadRoutes = require('./routes/departmentHeadRoutes');
app.use('/api/department-head', departmentHeadRoutes);

// Principal routes
const principalRoutes = require('./routes/principalRoutes');
app.use('/api/principal', principalRoutes);

// VP Academic routes
const vpAcademicRoutes = require('./routes/vpAcademicRoutes');
app.use('/api/vp-academic', vpAcademicRoutes);

// VP Administration routes
const vpAdminRoutes = require('./routes/vpAdminRoutes');
app.use('/api/vp-administration', vpAdminRoutes);

const financeRoutes = require('./routes/financeRoutes');
app.use('/api/finance', financeRoutes);

// SIC (School Improvement Committee) routes
const sicRoutes = require('./routes/sicRoutes');
app.use('/api/sic', sicRoutes);

// Parent routes
const parentRoutes = require('./routes/parentRoutes');
app.use('/api/parent', parentRoutes);

// Teacher routes with authentication
const { authenticateTeacher } = require('./middleware/teacherAuth');
const teacherRoutes = require('./routes/teacherRoutes');
app.use('/api/teacher', authenticateTeacher, teacherRoutes);

// Student routes
const studentRoutes = require('./routes/studentRoutes');
app.use('/api/student', studentRoutes);

// PTSA representative routes
const ptsaRoutes = require('./routes/ptsaRoutes');
app.use('/api/ptsa', ptsaRoutes);

// Public routes (accessible without authentication)
const publicRoutes = require('./routes/publicRoutes');
app.use('/api/public', publicRoutes);

const admissionRoutes = require('./routes/admissionRoutes');
app.use('/api/admissions', admissionRoutes);

// app.use('/api/admin/classes', classRoutes);
// app.use('/api/admin/attendance', attendanceRoutes);
// etc.

// ==================== ERROR HANDLING ====================

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Route not found',
    path: req.originalUrl
  });
});

// Global error handler
app.use((err, req, res, next) => {
  logError(`Server error ${req.method} ${req.path}`, err);

  // Messages of 4xx errors are written for the user. Anything else may contain
  // query text, table names or paths, so it only goes to the log.
  const status = err instanceof multer.MulterError ? 400 : err.status || 500;
  res.status(status).json({
    error: status < 500 ? err.message : 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// ==================== SOCKET.IO SETUP ====================

io.use(async (socket, next) => {
  try {
    if (isMaintenanceMode()) return next(new Error('Maintenance mode'));
    const authHeader = socket.handshake.headers?.authorization;
    const candidates = [];
    if (socket.handshake.auth?.token) candidates.push(socket.handshake.auth.token);
    if (authHeader?.startsWith('Bearer ')) candidates.push(authHeader.substring(7));
    const cookieToken = getSessionCookieToken({ headers: socket.handshake.headers });
    if (cookieToken) candidates.push(cookieToken);

    const tokens = [...new Set(candidates.filter(Boolean))];
    if (!tokens.length) {
      return next(new Error('Authentication required'));
    }

    let user, session;
    let authenticated = false;
    for (const token of tokens) {
      try {
        ({ user, session } = await verifyAccessToken(token));
        authenticated = true;
        break;
      } catch {
        // try the next credential (e.g. sentinel Bearer -> session cookie)
      }
    }
    if (!authenticated) {
      return next(new Error('Invalid or expired session'));
    }

    if (user.must_change_password) {
      return next(new Error('Password change required'));
    }

    socket.user = {
      user_id: user.user_id,
      role: user.role,
      is_active: user.is_active
    };
    socket.data.authSessionId = session.session_id;
    socket.data.authSession = session;
    socket.join(`session_${session.session_id}`);
    next();
  } catch (error) {
    next(new Error('Invalid or expired session'));
  }
});

io.on('connection', (socket) => {
  console.log('User connected:', socket.id, 'user:', socket.user.user_id);

  // Automatically join authenticated user's personal room
  socket.join(`user_${socket.user.user_id}`);

  const session = socket.data.authSession;
  if (session?.expires_at) {
    const expiresIn = Math.max(0, session.expires_at.getTime() - Date.now());
    socket.data.sessionExpiryTimer = setTimeout(() => socket.disconnect(true), expiresIn);
  }

  socket.on('disconnect', () => {
    if (socket.data.sessionExpiryTimer) {
      clearTimeout(socket.data.sessionExpiryTimer);
    }
    console.log('User disconnected:', socket.id, 'user:', socket.user.user_id);
  });

  socket.on('join', () => {
    socket.join(`user_${socket.user.user_id}`);
    console.log(`User ${socket.user.user_id} joined their room`);
  });

  // Handle new message
  socket.on('send_message', async (message) => {
    try {
      const receiverId = Number(message?.receiver_id);
      if (!Number.isInteger(receiverId)) return;

      const receiver = await prisma.user.findFirst({
        where: { user_id: receiverId, is_active: true },
        select: { user_id: true }
      });
      if (!receiver) return;

      const safeMessage = { ...message, sender_id: socket.user.user_id, receiver_id: receiver.user_id };
      console.log('New message from:', socket.user.user_id);

      io.to(`user_${socket.user.user_id}`).emit('new_message', safeMessage);
      io.to(`user_${receiver.user_id}`).emit('new_message', safeMessage);
    } catch (error) {
      logError('Socket send_message error', error);
    }
  });

  // Handle message read status
  socket.on('mark_read', async (messageId) => {
    try {
      const id = Number(messageId);
      if (!Number.isInteger(id)) return;

      const message = await prisma.message.findUnique({
        where: { message_id: id },
        select: { message_id: true, sender_id: true, receiver_id: true }
      });
      if (!message || message.receiver_id !== socket.user.user_id) return;

      await prisma.message.update({
        where: { message_id: id },
        data: { is_read: true }
      });

      io.to(`user_${message.sender_id}`).emit('message_read', message.message_id);
      io.to(`user_${message.receiver_id}`).emit('message_read', message.message_id);
    } catch (error) {
      logError('Socket mark_read error', error);
    }
  });

});

// Make io accessible to routes
app.set('io', io);

// ==================== START SERVER ====================

server.listen(PORT, () => {
  console.log('========================================');
  console.log('🎓 Smart School Connect Backend');
  console.log('========================================');
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`🔗 API Base URL: http://localhost:${PORT}`);
  console.log(`🌐 Frontend URL: ${process.env.FRONTEND_URL || 'http://localhost:3000'}`);
  console.log('🔌 Socket.IO enabled for real-time messaging');
  console.log('========================================');
  console.log('📋 Available Routes:');
  console.log('   POST   /api/admin/users              - Register new user');
  console.log('   POST   /api/admin/users/link-parent  - Link parent to student');
  console.log('   GET    /api/admin/users              - Get all users');
  console.log('   GET    /api/admin/users/:id          - Get user by ID');
  console.log('   PUT    /api/admin/users/:id          - Update user');
  console.log('   PATCH   /api/admin/users/:id/status   - Toggle user status');
  console.log('   POST   /api/admin/users/:id/reset-password - Reset password');
  console.log('   DELETE /api/admin/users/:id          - Delete user');
  console.log('   GET    /api/admin/subjects           - List all subjects');
  console.log('   POST   /api/admin/subjects           - Create a subject');
  console.log('   PUT    /api/admin/subjects/:id       - Update a subject');
  console.log('   DELETE /api/admin/subjects/:id       - Delete a subject');
  console.log('   GET    /api/admin/class-subject      - Get all class-subject assignments');
  console.log('   POST   /api/admin/class-subject      - Assign teacher to class subject');
  console.log('========================================');

  // Warm up the Neon Postgres connection so the first request doesn't hit a
  // cold start, then ping periodically to keep the compute from auto-suspending.
  const warmUpDb = () =>
    prisma.$queryRaw`SELECT 1`
      .then(() => console.log('🔥 Database connection warm'))
      .catch(err => console.error('⚠️ Database warm-up failed:', err.message));

  warmUpDb();
  setInterval(warmUpDb, 4 * 60 * 1000).unref();
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  logError('Unhandled Promise Rejection', err);
  // Don't crash the server, but log the error
});

// Graceful shutdown handlers removed to prevent premature server exit
// process.on('SIGTERM', () => {
//   console.log('👋 SIGTERM received. Shutting down gracefully...');
//   process.exit(0);
// });

// process.on('SIGINT', () => {
//   console.log('👋 SIGINT received. Shutting down gracefully...');
//   process.exit(0);
// });
