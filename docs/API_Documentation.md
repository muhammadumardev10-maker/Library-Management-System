# API

Base: `/api`. Auth: HTTP-only cookie set at login (Postman may use `Authorization: Bearer <token>`).
Errors: `{message}` with 400, 401, 403, 404, 409, 429. P = public, A = admin, L = librarian, M = member.

| Endpoint | Roles | Body / notes |
|---|---|---|
| POST /auth/register | P | name, email, phone, password, confirmPassword, acceptTerms:true |
| POST /auth/login, /auth/logout | P | email, password |
| POST /auth/forgot-password, /auth/reset-password | P | email / token, password |
| GET /auth/me, PUT /auth/profile, PUT /auth/password | A L M | |
| GET /books, /books/:id | P | q, category, author, year, available, sort, page, limit |
| POST /books, PUT/DELETE /books/:id | A L | title, isbn, category, authors[], publisher, publishedYear, totalCopies, language, edition, shelfNumber, coverImage, description |
| GET /categories, /authors, /publishers | P | |
| POST, PUT, DELETE on the three above | A L | |
| /members (GET, POST, PUT, DELETE, GET /:id/history) | A L | name, email, password, phone, registrationNumber, membershipType, address |
| /librarians (same operations) | A | |
| GET /borrowings, /borrowings/overdue, /borrowings/:id | A L M | members see their own |
| POST /borrowings/issue, /borrowings/:id/return, PUT /borrowings/:id | A L | userId, bookId, dueDate |
| DELETE /borrowings/:id | A | returned, without fines |
| GET, POST /reservations, DELETE /:id | A L M | bookId (staff also userId) |
| PATCH /reservations/:id/status | A L M | cancelled (staff also expired) |
| GET /fines | A L M | |
| POST /fines, PUT /fines/:id | A L | userId, reason, amount / amount or status:waived |
| DELETE /fines/:id | A | no payments recorded |
| GET /payments | A L M | |
| POST /payments | A L | fineId, amount, method (cash, bank_transfer, other), reference |
| GET /settings, PUT /settings | all / A | finePerDay, borrowLimit, loanDays, maxRenewals, holdDays |
| GET /me/summary | M | member dashboard |
| GET /reports/dashboard | A L | |
| GET /reports/{most-borrowed, monthly-borrowings, category-distribution, top-members, fine-collection, overdue, fineByMonth} | A L | |
| GET /queries/:name | A L | see server/aggregations/queries.js |
