# 🎓 Smart School Connect - Backend API

RESTful API for Smart School Connect system built with Express.js and Prisma ORM.

## OTP recovery

If email delivery is unavailable and OTP login cannot be completed, an administrator with server access can disable OTP so normal password login can recover:

```sh
npm run otp:disable
```

Run this on the deployed backend environment (or an environment with the same database) and restart/redeploy if required. Re-enable OTP only through the system settings API/UI after email delivery is restored.

## 📁 Project Structure

```
backend/
├── src/
│   ├── config/
│   │   └── prisma.js              # Prisma client with PostgreSQL adapter
│   ├── controllers/
│   │   └── userController.js      # User registration & management logic
│   ├── middleware/
│   │   ├── errorHandler.js        # Error handling middleware
│   │   ├── index.js               # Middleware exports
│   │   └── validators.js          # Request validation
│   ├── routes/
│   │   └── userRoutes.js          # API route definitions
│   ├── utils/
│   │   └── helpers.js             # Utility functions
│   └── server.js                  # Express server setup
├── prisma/
│   ├── schema.prisma              # Database schema
│   └── SCHEMA_UPDATE_GUIDE.md     # Schema documentation
├── .env                           # Environment variables (gitignored)
├── .env.example                   # Environment template
└── package.json                   # Dependencies
```

## 🚀 Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Create `.env` file based on `.env.example`:

```env
DATABASE_URL="postgresql://user:password@host:port/database?sslmode=verify-full"
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:3000
BCRYPT_SALT_ROUNDS=10
```

### 3. Setup Database

For a **new, empty development database only**, create the base schema manually:

```bash
# This command is intentionally not run by server startup.
npx prisma db push
npx prisma generate
```

Never run `prisma db push` against a database containing data that must be kept.
`npm start` does not push the Prisma schema. It applies the additive SQL scripts
listed below, in order, then seeds role permissions and starts the API. Review
the scripts before deployment; do not use `npm start` as a substitute for
initializing a fresh database.

Startup SQL order:

1. `prisma/transport-schema.sql`
2. `prisma/ptsa-meeting-mode.sql`
3. `prisma/role-permissions-schema.sql`
4. `prisma/notification-outbox.sql`
5. `prisma/registration-emergency-contact.sql`
6. `prisma/student-number-deferred.sql`
7. `prisma/student-enrollment-history.sql`
8. `prisma/student-transfers.sql`
9. `prisma/transcript-snapshot.sql`
10. `prisma/staff-role-handover.sql`
11. `prisma/student-promotion.sql`

For `npm run dev`, apply the reviewed SQL files manually in the same order
after the base schema exists:

```bash
npx prisma db execute --file prisma/transport-schema.sql
npx prisma db execute --file prisma/ptsa-meeting-mode.sql
npx prisma db execute --file prisma/role-permissions-schema.sql
npx prisma db execute --file prisma/notification-outbox.sql
npx prisma db execute --file prisma/registration-emergency-contact.sql
npx prisma db execute --file prisma/student-number-deferred.sql
npx prisma db execute --file prisma/student-enrollment-history.sql
npx prisma db execute --file prisma/student-transfers.sql
npx prisma db execute --file prisma/transcript-snapshot.sql
npx prisma db execute --file prisma/staff-role-handover.sql
npx prisma db execute --file prisma/student-promotion.sql
```

Existing databases must not be initialized with `prisma db push`.

### 4. Start the Server

```bash
# Development mode (with auto-reload)
npm run dev

# Production mode
npm start
```

Server will start at: **http://localhost:5000**

## 📋 API Endpoints

Base URL: `http://localhost:5000/api/admin/users`

- `POST /` - Register new user
- `POST /link-parent` - Link parent to student
- `GET /` - Get all users
- `GET /:id` - Get user by ID
- `PUT /:id` - Update user
- `PATCH /:id/status` - Toggle user status
- `POST /:id/reset-password` - Reset password
- `DELETE /:id` - Delete user

Financial officers can be registered by an authenticated administrator with
`POST /api/admin/users/financial-officers` and a JSON body containing
`full_name`, `email`, and `password` (optional: `phone_number`). The protected
`/api/finance` endpoints provide budget, expenditure, income, and purchase
request management for financial officers, VP administrators, and admins.

Run `npm run seed:finance` from `backend/` to create or reset the development
account `finance@school.edu` with password `Password123!`. This command only
changes that account. Change this shared demo password before using the
account outside a local development environment.

## 🔐 Security Features

- Password hashing with bcrypt
- Input validation
- CORS protection
- Error handling
- Transaction rollback on errors

## 🛠️ Scripts

```bash
npm run dev          # Start development server
npm start            # Start production server
npm run db:push      # Push schema to database
npm run db:generate  # Generate Prisma Client
npm run db:studio    # Open Prisma Studio
```

## 📖 Documentation

- [prisma/SCHEMA_UPDATE_GUIDE.md](prisma/SCHEMA_UPDATE_GUIDE.md) - Database schema guide

---

**Version:** 1.0.0  
**Status:** ✅ Production Ready
