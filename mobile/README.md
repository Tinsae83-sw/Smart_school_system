# Yekatit 25/67 School Mobile App

The Expo app includes the public school landing page and native portals for teachers, parents, and students. Sign-in uses the school API; sessions are stored in secure storage on native devices.

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `env.example` to `.env` and set `EXPO_PUBLIC_API_BASE` to the school backend API URL.
3. Start Expo:

   ```bash
   npx expo start
   ```

Sign in from the landing page by choosing the Teacher, Parent, or Student portal. If an account requires email verification, enter the one-time code when prompted.

## Checks

```bash
npm run typecheck
npm run lint
npm test
```

`npm test` runs the TypeScript test files directly, which needs Node.js 22.18 or newer.

## Portals

- **Teacher** — Dashboard, Classes, Lesson Plans, Attendance, Assignments, Grades, Course Materials, Student Conduct, Online Classes, Performance, Reports, Messages, Notifications, Activity Log, Exams, Settings, and Profile.
- **Parent** — child's grades, attendance, assignments, fees, messages, and school updates.
- **Student** — classes, assignments, grades, attendance, timetable, and learning resources.

The app uses the school navy, teal, and gold colors. API requests use the same endpoints as the web portal.
