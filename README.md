# University Knowledge Platform (UniverseDIU)

A university-focused knowledge-sharing platform where students and faculty can publish academic content, share learning resources, discuss course topics, and communicate with other members of the university community.

> **Project status:** Active development. This README documents the features and architecture implemented or discussed up to **29 November 2026**. Some modules are still being refined.

## Features

### Community feed and posts
- Publish posts using content types such as Knowledge, Resource, Question, Project, Link, Media, and Discussion.
- Add tags and file attachments to posts.
- View post details, helpful reactions, saved posts, and comments.
- Public posts are available without course enrollment; course-linked posts are access-controlled.

### Comments and discussions
- Add comments to posts and reply to existing comments.
- Display nested replies in the post details view.
- Post details include an attachment area that separates image files from other documents and supports image previews when the authenticated preview endpoint is available.
- Comment totals are calculated from the loaded comment/reply tree in the post details interface.

### Courses
- Browse course information and course-specific content.
- Students can enroll in and unenroll from courses.
- Course resources and discussions are associated with a course.
- Course creation, editing, and deletion are restricted to Admin and Super Admin roles.
- Multiple-instructor support is not part of the current implementation scope.

### User profiles
- Student profile pages show profile information and user posts.
- Profile content is loaded from the backend API.

### Saved resources
- Save posts and access saved content from the saved resources area.

### Notifications
- Notifications are served through the API and the frontend periodically checks for updates.

### Messaging
- A direct messaging module supports conversations and message attachments.
- Message attachment policy: up to **5 files per message**, with a maximum of **2 MB per file**.
- Message attachments are intended to expire automatically after **7 days**.

### Roles and access control
The application uses role-based access control with these roles:
- `STUDENT`
- `MODERATOR`
- `ADMIN`
- `SUPER_ADMIN`

Administrative course-management endpoints are limited to `ADMIN` and `SUPER_ADMIN`. Course-linked content is restricted to enrolled users and authorized administrators.

## Technology stack

### Frontend
- React
- TypeScript
- Vite
- React Router
- Bootstrap-based UI approach
- Tailwind utility classes are also present in parts of the interface
- Lucide React icons

### Backend
- Node.js
- Express
- MySQL 8
- `mysql2/promise`
- Token-based authentication

## Project structure

```text
universe-diu-mysql-conversion/
├── src/
│   ├── components/       # Shared UI and layout components
│   ├── context/          # Authentication and application context
│   ├── pages/            # Feed, course, profile, post details, and other pages
│   ├── services/         # Frontend API client
│   └── types/            # TypeScript types
├── server/
│   ├── db/               # MySQL connection and database helpers
│   ├── middleware/       # Authentication, authorization, and post access
│   ├── routes/           # Express API routes
│   └── uploads/          # Runtime uploads (not committed to Git)
├── .env.example          # Example environment configuration, if present
├── package.json
└── vite.config.ts
```

## Main API areas

The Express application mounts API route groups for:

| Route | Purpose |
|---|---|
| `/api/auth` | Authentication |
| `/api/posts` | Posts, post actions, and attachments |
| `/api/comments` | Comments and replies |
| `/api/courses` | Courses, enrollment, resources, discussions, and members |
| `/api/users` | User and profile data |
| `/api/admin` | Administrative operations |
| `/api/notifications` | Notifications |
| `/api/messages` | Direct messaging |

The frontend development server proxies `/api` requests to the backend running on port `5000`.

## Requirements

Install the following before running the project:

- Node.js (a current LTS release is recommended)
- npm
- MySQL 8
- Git

## Local setup

### 1. Clone the repository

```bash
git clone https://github.com/Nabiul-Hasan-Munna/notebookdiu.git
cd notebookdiu
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root. Do not commit this file.

Example configuration:

```env
PORT=5000
DB_HOST=127.0.0.1
DB_USER=root
DB_PASSWORD=
DB_NAME=universediu
```

Use the credentials and database name configured on your own machine. If the repository contains an `.env.example`, use it as the starting point.

### 4. Create the database

Create a MySQL database named `universediu` (or use the name configured in `.env`).

Import the project's database schema or backup SQL file if one is provided separately. Database credentials, production data, and local database dumps should not be committed to the repository.

### 5. Start the development server

```bash
npm run dev
```

The frontend is served by Vite. The backend API is configured to run on port `5000` using the project's environment-aware start script.

If the project uses separate frontend and backend scripts in the current `package.json`, run the corresponding scripts in separate terminals.

### 6. Build and type-check

```bash
npx tsc --noEmit
npm run build
```

## Authentication and access notes

- The frontend stores the authentication token under the local-storage key `universe_token`.
- Authenticated API requests use a Bearer token.
- Suspended or banned accounts are rejected by authentication middleware.
- Users must be enrolled in a course to access its restricted content, unless they have an authorized administrative role.

## Git and local data

The repository should exclude machine-specific and runtime data, including:

- `.env` and other secrets
- `node_modules/`
- `dist/`
- `server/uploads/`
- Local logs and database files

Keep database backups in a separate, secure location. Do not upload secrets, private user uploads, or production database contents to GitHub.

## Current development notes

- Course enrollment and unenrollment have been implemented and tested.
- Course management is reserved for Admin and Super Admin.
- Course-linked posts and comments use access checks.
- Notifications and direct messaging have dedicated API route groups.
- Post details and attachment presentation are being refined, including image-gallery rendering and consistent comment/reply totals.
- University Groups (department, batch/semester, study, and private communities) are a planned future module and are not documented as completed functionality.

## Repository

[GitHub: Nabiul-Hasan-Munna/notebookdiu](https://github.com/Nabiul-Hasan-Munna/notebookdiu)

## License

No license has been specified yet. Unless a license is added to this repository, all rights remain with the copyright holder.
