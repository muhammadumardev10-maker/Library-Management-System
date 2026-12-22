# Library Management System (MERN)

University project for Advanced Database Management Systems.

## Introduction and problem
Manual library records cannot reliably track copies, loans, overdue books and fines. This system keeps them consistent in MongoDB and gives each role its own interface.

## Objectives
Good MongoDB schema design, complete CRUD, aggregation reports, validation, indexing with measured results, and secure role-based access.

## Features
- Sign up, log in, log out, forgot/reset password, profile and password change
- Admin, librarian and member roles, enforced by the server
- Books, categories, authors, publishers, members, librarians
- Issue, renew, return; reservations with availability notice and expiry; fines and recorded payments
- Dashboards with charts, settings, reports, public catalogue

## Technology
React, Vite, React Router, Tailwind CSS, Axios, React Icons, Recharts, React Toastify. Node.js, Express, Mongoose, JWT (HTTP-only cookie), bcryptjs, express-validator, cookie-parser. MongoDB.

## Architecture
React SPA -> REST API (routes -> validators -> controllers -> services -> models) -> MongoDB.

## Database
Collections: users, books, categories, authors, publishers, borrowings, reservations, fines, payments, plus `settings` (library rules).

Relationships: books reference category, authors and publisher; borrowings and reservations reference user and book; fines reference user, borrowing and book; payments reference fine and user.

**Referencing** is used for shared, independently edited or unbounded data (authors, loan history). **Embedding** is used only for the small address inside a user. An author's books are found through the reference in `books`, so no duplicate list is stored on the author.

Validation happens in express-validator, Mongoose and MongoDB `$jsonSchema` validators.

## Requirements
Node.js 20+, MongoDB Community Server 7 or 8 (tested on 8.0.40), mongosh, Compass, VS Code.

## Run (Windows)

**1. MongoDB.** Make sure the MongoDB service is running. For real transactions, add this to `mongod.cfg`, restart the service and run `mongosh --eval "rs.initiate()"` once:
```yaml
replication:
  replSetName: rs0
```
Without it the app still works, using a fallback that undoes partial changes (not crash-safe).

**2. Backend** (terminal 1)
```bat
cd server
npm install
copy ..\.env.example .env
notepad .env
```
Set `JWT_SECRET` (32+ random characters) and `SEED_PASSWORD` (8+ with upper case, lower case and a number).
```bat
npm run seed
npm start
```
`npm run seed` DELETES existing data in `library_management_db`. If another project already uses that database name, change `MONGO_URI`.

**3. Frontend** (terminal 2)
```bat
cd client
npm install
npm run dev
```
Open http://localhost:5173

## Accounts after seeding (password = your SEED_PASSWORD)
| Role | Email |
|---|---|
| Admin | admin@library.example |
| Librarian | sana@library.example |
| Member | ayesha.khan@student.example |

**First administrator without sample data:** set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, run `npm run create-admin`, then remove the password from `.env`. Public sign-up can never create admins or librarians.

**Forgot password:** no email service is configured; the reset link is printed in the server window.

## API
See `docs/API_Documentation.md`. Test with Postman or Thunder Client.

## Queries and aggregations
12+ advanced queries in `server/aggregations/queries.js`; 7 pipelines in `server/aggregations/index.js`, shown on the dashboard and Reports page.

## Indexing
Definitions in `database/indexes/indexes.js`. Measured before/after results: `docs/performance-results.md`. Indexes speed up selective reads but use storage and slow writes slightly. A case-insensitive substring search gains nothing from the title index.

## MongoDB scripts (run from the project root)
```bash
mongosh library_management_db database/schemas/apply-validation.js
mongosh library_management_db database/indexes/create-indexes.js
mongosh library_management_db database/queries/crud-examples.js
mongosh library_management_db database/queries/advanced-queries.js
mongosh library_management_db database/aggregations/reports.js
mongosh library_management_db database/queries/explain.js
mongosh database/Database_Scripts.js
```
In Compass connect to `mongodb://127.0.0.1:27017` and open `library_management_db`.

## Testing
```bash
cd server
npm test            # 30 cases on library_test_db
npm run benchmark   # library_benchmark_db
```
Results: `docs/test-results.md`, `docs/ui-test-log.txt`, `docs/screenshots/`.

## Future enhancements
Email notifications, per-copy barcodes, full-text search, online payment gateway, audit log.
