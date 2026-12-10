# CHAPTER 5: IMPLEMENTATION AND TESTING

## 5.1 Introduction

This chapter describes how the Smart School Connect system was implemented and how it was tested. It covers the design of the core algorithms, representative source code, the testing strategy (unit, integration and system testing), the user manual, user training and the start-up procedure.

Smart School Connect is a multi-role school management platform. It has three components:

| Component | Technology | Purpose |
|---|---|---|
| `backend/` | Node.js, Express 5, Prisma ORM 7, PostgreSQL (Neon), Socket.IO, Multer, JWT | REST API, WebSocket messaging, file uploads |
| `frontend/` | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4 | Web dashboards for every role |
| `mobile/` | Expo SDK 58 / React Native (Expo Router) | Mobile app (Android/iOS/Web) |

The database is modelled in `backend/prisma/schema.prisma`. It contains more than 150 models and 14 role enums (`SUPER_ADMIN`, `ADMIN`, `PRINCIPAL`, `VP_ACADEMIC`, `VP_ADMINISTRATION`, `DEPARTMENT_HEAD`, `TEACHER`, `STUDENT`, `PARENT`, `PTSA_REPRESENTATIVE`, `SIC_MEMBER`, `NON_ACADEMIC_STAFF`, `FINANCIAL_OFFICER`, `REGISTRAR`).

The major functional modules are:

- Authentication and sessions (JWT access tokens, refresh tokens, OTP verification, forced password change)
- User and staff management (registration, roles, status, password reset)
- Academic management (classes, subjects, class-subject assignment, timetable generation, lesson plans, resources)
- Attendance and grading (attendance sessions and submissions, assignments, submissions, grades, student marks)
- Communication (messages over REST and Socket.IO, notifications, announcements, alerts)
- Admissions and student records (admission workflow, documents, transcripts, national exam results)
- Finance (fees, payments, budget, expenditures, income, purchase requests, assets, suppliers, inventory)
- Governance (Principal, VPs, Department Heads, PTSA, SIC) with meetings, evaluations, reports and surveys
- Operations (transport, hostel/facilities, safety, visitors, meals, conduct, parent-teacher conferences, AI reading library)

---

## 5.2 Algorithm Design

### 5.2.1 System Architecture

The system follows a three-tier client-server architecture:

1. **Presentation tier** - Next.js web app and Expo mobile app. Both talk only to the API over HTTPS/HTTP.
2. **Application tier** - Express server (`backend/src/server.js`). It handles CORS, JSON parsing (10 MB limit), static file serving (`/uploads`), route dispatch and global error handling.
3. **Data tier** - PostgreSQL database accessed through Prisma Client with the `@prisma/adapter-pg` driver adapter.

```
[Web / Mobile client] --REST/JSON--> [Express API :5000] --Prisma/pg--> [PostgreSQL (Neon)]
                                          |
                                          +-- Socket.IO (JWT-authenticated rooms)
```

The Express server is created from a raw `http.Server` so that Socket.IO shares the same port:

```javascript
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: allowedOrigins, credentials: true } });
server.listen(PORT, () => { /* banner + DB warm-up */ });
```

### 5.2.2 Request Processing Pipeline

Every HTTP request passes through these stages:

1. **CORS** - only origins listed in `CORS_ORIGIN` / `FRONTEND_URL` are allowed.
2. **Body parsing** - `express.json()` and `express.urlencoded()` with a 10 MB limit.
3. **Upload directory setup** - `uploads/`, `uploads/materials`, `uploads/messages` and `uploads/assignments` are created at start-up if missing.
4. **File upload filter** - Multer stores files on disk with a unique timestamp-random name. Allowed MIME types are PDF, Office documents, images, spreadsheets, ZIP, text/CSV and video. The destination folder is chosen from the request path (`/messages` or `/assignments`, otherwise `materials`). Limit: 50 MB.
5. **Static serving** - `app.use('/uploads', express.static(...))`.
6. **Authentication middleware** - JWT access token is verified and the user/session is loaded from the database (`verifyAccessToken`).
7. **Role middleware** - each route group checks that the authenticated user's role is allowed.
8. **Controller** - business logic runs inside Prisma transactions where multiple writes must succeed together (for example, registering a user together with the role-specific profile).
9. **Error handler** - a global handler returns `{ error, stack? }` with status 500 by default. The stack is only included when `NODE_ENV=development`.

### 5.2.3 Authentication and Session Algorithm

```
login(email, password)
  -> find user by email
  -> bcrypt.compare(password, password_hash)
  -> if must_change_password: issue short-lived token only
  -> create UserSession (refresh token, expiry)
  -> return access token + refresh token

protected request
  -> verify JWT signature with JWT_SECRET
  -> load user + session from DB
  -> reject if user is inactive, session expired or password change pending
  -> attach req.user and req.session
  -> role middleware checks UserRole
```

Socket.IO connections use the same verification in the `io.use()` handshake middleware. Each socket joins rooms named `user_<user_id>` and `session_<session_id>`. A timer disconnects the socket when the session expires.

### 5.2.4 Real-Time Messaging Algorithm

```
Client emits 'send_message' { receiver_id, content, ... }
  -> validate receiver_id is an integer
  -> look up active receiver user
  -> force sender_id = authenticated socket user (client cannot spoof sender)
  -> emit 'new_message' to sender's room and receiver's room

Client emits 'mark_read' <message_id>
  -> load message; only the receiver may mark it read
  -> set is_read = true
  -> emit 'message_read' to both parties
```

### 5.2.5 Timetable Generation

The timetable generator (`timetableGeneratorController.js`) takes class-subject assignments, teacher availability and period slots, then places subjects into non-overlapping slots while respecting teacher and room constraints. It is exposed through the timetable generation routes and can regenerate a timetable for a class or academic term.

### 5.2.6 Performance Prediction

The `PerformancePrediction` model stores risk level (`LOW`, `MEDIUM`, `HIGH`) computed from grades, attendance and conduct. Predictions are produced by the academic analytics logic and shown on the Principal, VP Academic and Department Head dashboards.

### 5.2.7 Database Warm-up and Keep-alive

The hosted database (Neon serverless PostgreSQL) suspends idle compute. To avoid cold-start latency on the first request, the server pings the database at start-up and every 4 minutes:

```javascript
const warmUpDb = () =>
  prisma.$queryRaw`SELECT 1`
    .then(() => console.log('🔥 Database connection warm'))
    .catch(err => console.error('⚠️ Database warm-up failed:', err.message));

warmUpDb();
setInterval(warmUpDb, 4 * 60 * 1000).unref();
```

If the database is unreachable (for example, the Neon project is paused or suspended), the API still starts and serves non-database routes such as `/` and `/health`, but every database-backed endpoint will fail until connectivity is restored.

### 5.2.8 Seeding Algorithm

`backend/seed.js` is idempotent. For every account it first checks `where: { email }` and either updates or creates the record. It seeds:

- Administrator `admin@school.edu`
- Financial Officer `finance@school.edu`
- Registrar `registration@school.edu`
- Teacher `jane.doe@school.edu`
- Student `john.student@school.edu` (Grade 10A) plus sample students in Grades 10A/10B
- Parent `mary.parent@school.edu` linked to the student through `StudentParent`
- Principal, VP Academic, VP Administration, Department Head, PTSA Representative, SIC Member
- Academic years, grading scales, school fees, subjects, classes, assignments, grades, attendance, messages, finance records, meetings and reports

All seeded accounts use the password `Password123!` (bcrypt hashed).

---

## 5.3 Sample Code

### 5.3.1 Server start-up (`backend/src/server.js`)

```javascript
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const prisma = require('./config/prisma');

const app = express();
const server = http.createServer(app);
const allowedOrigins = (process.env.CORS_ORIGIN || process.env.FRONTEND_URL || 'http://localhost:3000')
  .split(',').map(o => o.trim()).filter(Boolean);

app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.get('/', (req, res) => res.json({ message: 'Smart School Connect API is running', version: '1.0.0' }));
app.get('/health', (req, res) => res.json({ status: 'OK', timestamp: new Date().toISOString() }));

// Route groups
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/admin/users', require('./routes/userRoutes'));
app.use('/api/admin/subjects', require('./routes/subjectRoutes'));
app.use('/api/admin/class-subject', require('./routes/classSubjectRoutes'));
app.use('/api/admin/classes', require('./routes/classRoutes'));
app.use('/api/department-head', require('./routes/departmentHeadRoutes'));
app.use('/api/principal', require('./routes/principalRoutes'));
app.use('/api/vp-academic', require('./routes/vpAcademicRoutes'));
app.use('/api/vp-administration', require('./routes/vpAdminRoutes'));
app.use('/api/finance', require('./routes/financeRoutes'));
app.use('/api/sic', require('./routes/sicRoutes'));
app.use('/api/parent', require('./routes/parentRoutes'));
app.use('/api/teacher', authenticateTeacher, require('./routes/teacherRoutes'));
app.use('/api/student', require('./routes/studentRoutes'));
app.use('/api/ptsa', require('./routes/ptsaRoutes'));
app.use('/api/public', require('./routes/publicRoutes'));
app.use('/api/admissions', require('./routes/admissionRoutes'));
```

### 5.3.2 Socket.IO authentication and messaging (`backend/src/server.js`)

```javascript
io.use(async (socket, next) => {
  try {
    const authHeader = socket.handshake.headers?.authorization;
    const rawToken = socket.handshake.auth?.token ||
      (authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null);
    if (!rawToken) return next(new Error('Authentication required'));

    const { user, session } = await verifyAccessToken(rawToken);
    if (user.must_change_password) return next(new Error('Password change required'));

    socket.user = { user_id: user.user_id, role: user.role, is_active: user.is_active };
    socket.data.authSession = session;
    socket.join(`session_${session.session_id}`);
    next();
  } catch (error) {
    next(new Error('Invalid or expired session'));
  }
});

io.on('connection', (socket) => {
  socket.join(`user_${socket.user.user_id}`);

  socket.on('send_message', async (message) => {
    const receiverId = Number(message?.receiver_id);
    if (!Number.isInteger(receiverId)) return;

    const receiver = await prisma.user.findFirst({
      where: { user_id: receiverId, is_active: true },
      select: { user_id: true }
    });
    if (!receiver) return;

    // Sender is always taken from the authenticated socket, never from the client payload
    const safeMessage = { ...message, sender_id: socket.user.user_id, receiver_id: receiver.user_id };
    io.to(`user_${socket.user.user_id}`).emit('new_message', safeMessage);
    io.to(`user_${receiver.user_id}`).emit('new_message', safeMessage);
  });

  socket.on('mark_read', async (messageId) => {
    const id = Number(messageId);
    if (!Number.isInteger(id)) return;

    const message = await prisma.message.findUnique({
      where: { message_id: id },
      select: { message_id: true, sender_id: true, receiver_id: true }
    });
    if (!message || message.receiver_id !== socket.user.user_id) return;

    await prisma.message.update({ where: { message_id: id }, data: { is_read: true } });
    io.to(`user_${message.sender_id}`).emit('message_read', message.message_id);
    io.to(`user_${message.receiver_id}`).emit('message_read', message.message_id);
  });
});
```

### 5.3.3 Database client (`backend/src/config/prisma.js`)

```javascript
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

module.exports = prisma;
```

### 5.3.4 Prisma schema excerpt (`backend/prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
}

enum UserRole {
  SUPER_ADMIN
  ADMIN
  PRINCIPAL
  VP_ACADEMIC
  VP_ADMINISTRATION
  DEPARTMENT_HEAD
  TEACHER
  STUDENT
  PARENT
  PTSA_REPRESENTATIVE
  SIC_MEMBER
  NON_ACADEMIC_STAFF
  FINANCIAL_OFFICER
  REGISTRAR
}

enum AttendanceStatus {
  PRESENT
  ABSENT
  LATE
}

model User {
  user_id                       Int       @id @default(autoincrement()) @map("user_id")
  full_name                     String    @db.VarChar(100)
  // ... remaining fields: email (unique), password_hash, phone_number,
  // is_active, must_change_password, role, profile relations, etc.
}
```

### 5.3.5 `package.json` scripts (`backend/package.json`)

```json
{
  "scripts": {
    "prestart": "npm run db:generate",
    "start": "npm run db:transport && node src/server.js",
    "predev": "npm run db:generate",
    "dev": "nodemon src/server.js",
    "seed": "node seed.js",
    "seed:finance": "node seedFinancialOfficer.js",
    "test": "node test-api.js",
    "test:api": "node test-api.js",
    "setup": "node setup-database.js",
    "db:setup": "node setup-database.js",
    "db:push": "npx prisma db push",
    "db:transport": "npx prisma db execute --file prisma/transport-schema.sql",
    "db:ptsa-settings": "npx prisma db execute --file prisma/ptsa-settings-migration.sql",
    "db:generate": "npx prisma generate",
    "db:studio": "npx prisma studio"
  }
}
```

---

## 5.4 Testing

### 5.4.1 Unit Testing

Unit tests target pure logic that does not need a database or network:

- Password hashing and comparison (bcrypt)
- JWT sign/verify and session expiry checks (`utils/authSession.js`)
- Employee ID generation (`utils/employeeId.js`)
- Validation rules in `middleware/validators.js`, `teacherValidators.js` and `principalValidators.js`
- Helper functions (`utils/helpers.js`): grading scale lookup, percentage/grade conversion, date formatting
- Multer file filter (allowed MIME types, 50 MB limit)
- Socket message sanitisation (integer `receiver_id`, sender override)

A recommended setup is Jest or Vitest with Prisma mocked:

```javascript
// Example: tests/authSession.test.js
const { signAccessToken, verifyAccessToken } = require('../src/utils/authSession');

describe('access token', () => {
  it('round-trips a valid token', async () => {
    const token = signAccessToken({ user_id: 1, role: 'TEACHER' });
    const { user } = await verifyAccessToken(token);
    expect(user.role).toBe('TEACHER');
  });

  it('rejects an expired token', async () => {
    const token = signAccessToken({ user_id: 1 }, { expiresIn: '-1s' });
    await expect(verifyAccessToken(token)).rejects.toThrow();
  });
});
```

Run with:

```bash
npx jest tests/ --coverage
```

### 5.4.2 Integration Testing

Integration tests exercise the Express routes against a real (or test) PostgreSQL database. Each test logs in, obtains a token, calls the endpoint and checks status code, response shape and database side effects.

Test environment setup:

```env
NODE_ENV=test
PORT=5001
DATABASE_URL=postgresql://user:password@localhost:5432/smartschool_test
JWT_SECRET=test-secret
CORS_ORIGIN=http://localhost:3000
```

```bash
npx prisma db push          # apply schema to the test database
npm run seed                # optional: seed reference data
npm run dev                 # or: node src/server.js
```

Example integration checks (using `curl` or Postman):

```bash
# Health
curl http://localhost:5000/health

# Login
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@school.edu","password":"Password123!"}'

# Authenticated request
curl http://localhost:5000/api/admin/users \
  -H "Authorization: Bearer <access_token>"

# Role enforcement: a student token must be rejected from admin routes
curl http://localhost:5000/api/admin/users \
  -H "Authorization: Bearer <student_token>"   # expect 401/403

# File upload
curl -X POST http://localhost:5000/api/teacher/materials \
  -H "Authorization: Bearer <teacher_token>" \
  -F "file=@document.pdf"

# Socket.IO messaging
# Connect with socket.io-client, pass auth.token, emit 'send_message',
# expect 'new_message' on both sender and receiver sockets.
```

Integration test checklist by module:

| Module | Cases to verify |
|---|---|
| Auth | valid/invalid login, expired token, refresh token rotation, forced password change, logout/session revocation |
| Users | create each role, duplicate email rejected, link parent to student, toggle status, reset password, delete |
| Subjects / Class-Subject | CRUD, assign teacher to class subject, duplicate assignment rejected |
| Classes | CRUD, class teacher assignment, student enrolment |
| Attendance | create session, submit marks, status transitions PRESENT/ABSENT/LATE |
| Grades / Assignments | create assignment, submit work, grade, compute averages |
| Messaging | send/receive, mark read, file attachment upload to `uploads/messages` |
| Finance | budget, expenditure, income, purchase request approval flow |
| Admissions | new admission, document upload and verification status |
| Governance | meeting scheduling, minutes, resolutions, surveys |

### 5.4.3 System Testing

System testing verifies the whole platform end-to-end in a production-like environment.

**Test environment**

| Layer | Setting |
|---|---|
| Backend | `NODE_ENV=production`, `npm start` (runs `db:transport` then `node src/server.js`) |
| Frontend | `npm run build && npm start` (Next.js on port 3000), or Vercel deployment |
| Mobile | EAS development build (`eas build --profile development`) |
| Database | Neon PostgreSQL production branch, schema pushed with `npx prisma db push` and `db:transport` |
| Mail | SMTP configured in `.env` for OTP and password-reset emails |

**End-to-end scenarios**

1. **Admin onboarding** - admin logs in, registers a teacher, a student and a parent, links the parent to the student, assigns subjects to the class.
2. **Teacher workflow** - teacher logs in, creates a lesson plan, uploads a resource, creates an assignment, takes attendance, enters grades.
3. **Student workflow** - student logs in on web and mobile, views timetable, submits an assignment, checks grades and attendance.
4. **Parent workflow** - parent logs in, views linked children, grades, attendance, conduct, payments and messages the teacher.
5. **Principal / VP dashboards** - view analytics, approve grade changes, schedule exams, generate reports (PDF via PDFKit).
6. **Finance** - financial officer records income and expenditure, creates purchase requests, approves budgets.
7. **PTSA / SIC** - schedule meetings, record minutes, submit feedback and resolutions.
8. **Real-time messaging** - two users exchange messages and see delivery/read receipts without refreshing.
9. **File uploads** - upload PDF/DOCX/image/video up to 50 MB; verify rejection of disallowed types and oversize files.
10. **Security** - unauthenticated requests return 401; wrong-role requests return 403; inactive users cannot log in; sockets without a valid token are rejected.

**Non-functional checks**

- Response time of key endpoints under normal load (target < 500 ms for reads)
- Database warm-up log `🔥 Database connection warm` appears after start
- Graceful handling when Neon compute is suspended (first request may be slow; warm-up retries every 4 minutes)
- SSL warning from `pg-connection-string` about `sslmode=prefer/require/verify-ca` should be resolved by setting `sslmode=verify-full` in `DATABASE_URL`

**Known issues observed during testing**

- On a cold Neon project the log shows `⚠️ Database warm-up failed: Can't reach database server at ep-...neon.tech`. The server continues to run, but DB-backed endpoints fail until the database wakes. Fix: resume the Neon compute in the Neon console (or upgrade the plan) and restart `npm run dev`.
- `npm test` is defined as `node test-api.js`, but `test-api.js` is not present in the repository. Until it is added, run the manual integration checks above.

---

## 5.5 User Manual

### 5.5.1 Accessing the System

| Client | URL | Notes |
|---|---|---|
| Web frontend | http://localhost:3000 (development) / Vercel URL (production) | Next.js app |
| Backend API | http://localhost:5000 | Express API |
| API health check | http://localhost:5000/health | Returns `{ "status": "OK" }` |
| Prisma Studio | `npm run db:studio` (in `backend/`) | Visual database browser |

### 5.5.2 Default Accounts (development seed data)

All passwords are `Password123!`. **Change them before any non-local deployment.**

| Role | Email |
|---|---|
| Administrator | admin@school.edu |
| Financial Officer | finance@school.edu |
| Registrar | registration@school.edu |
| Principal | principal@school.edu |
| VP Academic | vp.academic@school.edu |
| VP Administration | vp.admin@school.edu |
| Department Head | dept.head@school.edu |
| Teacher | jane.doe@school.edu |
| Student | john.student@school.edu |
| Parent | mary.parent@school.edu |
| PTSA Representative | ptsa.rep@school.edu |
| SIC Member | sic.member@school.edu |

### 5.5.3 Logging In

1. Open the web app and click **Login**.
2. Enter the email and password for your role.
3. If the account has `must_change_password = true`, you will be redirected to the **Change Password** page before accessing any other screen.
4. After login you land on the dashboard for your role (e.g. `/teacher`, `/student`, `/parent`, `/principal`).

### 5.5.4 Role Dashboards

| Role | Main features |
|---|---|
| Admin / Registrar | User registration, role assignment, subjects, class-subject assignment, classes, admissions |
| Principal | School overview, analytics, departments, governance, financial summary, communications, reports |
| VP Academic | Curriculum, exams, attendance, grade approvals, lesson plans, teacher performance |
| VP Administration | Staff, facilities, transport, safety, non-academic operations |
| Department Head | Courses, students, teachers, evaluations, exams, lesson plans, resources, reports |
| Teacher | Attendance, assignments, grades, lesson plans, resources, messages, timetable |
| Student | Timetable, assignments, grades, attendance, conduct, AI reading library, messages |
| Parent | Children overview, grades, attendance, conduct, assignments, payments, messages, conferences |
| Financial Officer | Budget, expenditures, income, purchase requests, assets, inventory |
| PTSA Representative | Meetings, funds, announcements, feedback, grievances |
| SIC Member | Meetings, needs assessment, training, inspections, annual reports, action plans |

### 5.5.5 Common Tasks

**Register a new user (Admin)**
`POST /api/admin/users` with JSON body containing `full_name`, `email`, `password`, `role` and role-specific fields. Financial officers are registered with `POST /api/admin/users/financial-officers` (`full_name`, `email`, `password`, optional `phone_number`).

**Link a parent to a student**
`POST /api/admin/users/link-parent` with the parent and student identifiers.

**Upload a file (Teacher)**
Use the assignment/resource/material upload forms. Accepted types: PDF, DOC/DOCX, PPT/PPTX, images, Excel, ZIP, TXT/CSV, MP4/MPEG/MOV. Maximum size 50 MB. Files are stored under `backend/uploads/` and served at `/uploads/<path>`.

**Send a message**
Open **Messages**, select a user and type a message. Delivery and read status update in real time through Socket.IO.

**Reset a password (Admin)**
`POST /api/admin/users/:id/reset-password`. The user must set a new password at next login.

**Export a report**
Reports are generated as PDF using PDFKit from the relevant dashboard (Principal, VP Academic, Department Head, Finance).

### 5.5.6 Troubleshooting

| Symptom | Likely cause | Action |
|---|---|---|
| "Can't reach database server" | Neon compute suspended or `DATABASE_URL` wrong | Resume Neon compute; check `DATABASE_URL` in `backend/.env`; restart backend |
| Login fails with 401 | Wrong email/password or inactive account | Verify seed credentials; check `is_active` in Prisma Studio |
| CORS error in browser | Frontend origin not in `CORS_ORIGIN` | Add the origin to `CORS_ORIGIN` in `backend/.env` and restart |
| Upload rejected | File type not allowed or > 50 MB | Convert file or reduce size |
| Socket disconnects immediately | Missing/expired token or pending password change | Log in again and obtain a fresh token |
| `prisma generate` errors | Schema changed but client not regenerated | Run `npm run db:generate` |

---

## 5.6 User Training

### 5.6.1 Training Objectives

By the end of training, each user group should be able to:

- Log in securely and manage their password
- Use their role-specific dashboard to complete daily tasks
- Communicate with other users through messages and notifications
- Upload and download documents within the allowed file types
- Understand what data they can and cannot access

### 5.6.2 Training Plan

| Session | Audience | Duration | Topics |
|---|---|---|---|
| 1 | All staff | 1 hour | System overview, login, password policy, navigation, help and support contacts |
| 2 | Administrators / Registrars | 2 hours | User registration, role assignment, linking parents, subjects, classes, admissions |
| 3 | Teachers | 2 hours | Attendance, assignments, grading, lesson plans, resources, timetable, messaging |
| 4 | Students | 1 hour | Timetable, assignments, grades, AI reading library, messages (web and mobile) |
| 5 | Parents | 1 hour | Viewing children, grades, attendance, conduct, payments, conferences, messages |
| 6 | Principal / VPs / Department Heads | 2 hours | Dashboards, analytics, approvals, exams, reports, governance |
| 7 | Finance / PTSA / SIC | 1.5 hours | Finance workflows, meetings, funds, surveys, action plans |

### 5.6.3 Training Methods

- **Hands-on workshops** in a computer lab using the development environment and seeded accounts
- **Role-play scenarios**: a teacher records attendance, a parent checks grades, an admin registers a new student
- **Quick-reference cards**: one A4 page per role with login URL, default steps and support contact
- **Video tutorials**: screen recordings of login, dashboard tour and common tasks
- **Train-the-trainer**: one super user per department is trained first and then supports their colleagues

### 5.6.4 Training Materials

- This chapter (Sections 5.5 User Manual and 5.7 Start-Up)
- `backend/README.md` - API reference and setup
- `backend/PARENT_API_SPECIFICATION.md`, `backend/PRINCIPAL_IMPLEMENTATION.md`, `backend/VP_ACADEMIC_IMPLEMENTATION.md` - module specifications
- In-app tooltips and empty-state guidance on each dashboard

### 5.6.5 Assessment and Certification

- **Quiz**: 10 questions on login, roles, file upload rules and data privacy
- **Practical test**: each trainee completes three role-specific tasks unaided
- **Feedback form**: collect issues and suggestions after each session
- **Refresher training**: one hour each term, focused on new features and common problems

### 5.6.6 Support After Training

- Designate a help-desk contact for login and access problems
- Maintain a shared folder of FAQ answers and recorded sessions
- Review server logs (`prisma:error`, Socket.IO connection messages) for recurring issues
- Schedule a follow-up visit two weeks after go-live

---

## 5.7 Start-Up

### 5.7.1 Prerequisites

- Node.js >= 18
- npm
- PostgreSQL database (Neon serverless or any PostgreSQL 14+)
- Git

### 5.7.2 First-Time Setup

```bash
# 1. Clone the repository
git clone <repository-url>
cd smartschoolsystem

# 2. Backend
cd backend
npm install
copy env.example .env          # Windows
# cp env.example .env          # Linux/macOS
```

Edit `backend/.env`:

```env
NODE_ENV=development
PORT=5000
DATABASE_URL=postgresql://user:password@host:port/database?sslmode=verify-full
JWT_SECRET=<long-random-string>
JWT_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:3000
FRONTEND_URL=http://localhost:3000
```

Generate a JWT secret, for example:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

```bash
# 3. Apply database schema
npx prisma generate
npx prisma db push
npx prisma db execute --file prisma/transport-schema.sql   # or: npm run db:transport

# 4. Seed development data
npm run seed

# 5. Start the backend
npm run dev        # development (nodemon)
npm start          # production
```

Expected start-up output:

```
========================================
🎓 Smart School Connect Backend
========================================
🚀 Server running on port 5000
📍 Environment: development
🔗 API Base URL: http://localhost:5000
🌐 Frontend URL: http://localhost:3000
🔌 Socket.IO enabled for real-time messaging
========================================
🔥 Database connection warm
```

```bash
# 6. Frontend
cd ../frontend
npm install
copy env.example .env.local       # Windows
# cp env.example .env.local       # Linux/macOS
npm run dev
```

`frontend/.env.local`:

```env
NEXT_PUBLIC_API_BASE=http://localhost:5000/api
```

Open http://localhost:3000 and log in with one of the seeded accounts (see 5.5.2).

```bash
# 7. Mobile (optional)
cd ../mobile
npm install
npx expo start
```

Set the API URL in the mobile app's environment configuration to `http://<your-machine-ip>:5000/api` when testing on a physical device.

### 5.7.3 Production Start-Up

Backend (Render or any Node host):

- Build command: `npm install && npx prisma generate`
- Start command: `npm start`
- Environment variables: `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `FRONTEND_URL`, `PORT`

Frontend (Vercel):

- Framework: Next.js
- Environment variable: `NEXT_PUBLIC_API_BASE=https://<backend-host>/api`

Database:

- Run `npx prisma db push` and `npm run db:transport` against the production database once
- Run `npm run seed` only for the initial admin account; remove or protect demo accounts afterwards

### 5.7.4 Start-Up Checklist

- [ ] `.env` files created from examples and secrets replaced
- [ ] `DATABASE_URL` uses `sslmode=verify-full` for Neon
- [ ] Prisma Client generated (`npm run db:generate`)
- [ ] Schema pushed (`npx prisma db push`, `npm run db:transport`)
- [ ] Seed data loaded (`npm run seed`)
- [ ] Backend starts and prints `🔥 Database connection warm`
- [ ] `GET /health` returns `OK`
- [ ] Frontend loads and can log in
- [ ] Socket.IO connects after login
- [ ] File upload to `/uploads` works
- [ ] Demo passwords changed before go-live
