# Test results

30/30 passed. MongoDB 8.0.40, transactions enabled. Run 2026-12-22T08:18:36.417Z.

| ID | Description | Input | Expected | Actual | Status |
|---|---|---|---|---|---|
| TC-01 | Successful book insertion | POST /books with valid data (1 copy) | 201, availableCopies = 1 | HTTP 201, availableCopies = 1 | Pass |
| TC-02 | Duplicate ISBN rejection | POST /books with the ISBN of TC-01 | 409 duplicate value | HTTP 409: Duplicate value for isbn | Pass |
| TC-03 | Invalid email rejection | POST /auth/register, email "not-an-email" | 400 validation error | HTTP 400: Enter a valid email address | Pass |
| TC-04 | Missing required fields | POST /books with an empty body | 400 listing required fields | HTTP 400, 8 validation errors (title, isbn, ...) | Pass |
| TC-05 | Negative book quantity rejection | POST /books, totalCopies = -3 | 400 validation error | HTTP 400: Path `totalCopies` (-3) is less than minimum allowed value (0).; Path `availableCopies` (-3) is less than minimum allowed value (0). | Pass |
| TC-06 | Successful borrowing | Librarian issues the TC-01 book to member A | 201, stock 1 -> 0 | HTTP 201, stock 1 -> 0 | Pass |
| TC-07 | Borrow an unavailable book | Issue the same book to member B | 409, no record created | HTTP 409: Book is not available | Pass |
| TC-08 | Successful book return | POST /borrowings/:id/return | 200, status returned, stock 0 -> 1 | HTTP 200, status returned, stock 1 | Pass |
| TC-09 | Overdue borrowing detection | Issue a book, move issue/due date into the past, GET ?status=overdue | Loan listed with isOverdue = true | Listed, isOverdue = true, estimated fine = 100 | Pass |
| TC-10 | Fine calculation on late return | Return the loan about 5 days late at PKR 20/day | Fine = 5 x 20 = 100 | daysLate = 5, amount = 100 | Pass |
| TC-11 | Unauthorized API access | GET /members with no token and with a forged token | 401 for both | HTTP 401 and HTTP 401 | Pass |
| TC-12 | Role-based access restrictions | Member: add book, open dashboard. Librarian: create admin, change settings | 403 for all four | 403, 403, 403, 403 | Pass |
| TC-13 | Aggregation report correctness | Compare 4 pipelines with independent counts | All totals match | Borrowings 19, books 31, fines billed 1180: all match | Pass |
| TC-14 | Query performance before and after indexing | explain() on an ISBN lookup among 5,000 documents | COLLSCAN/5000 examined -> IXSCAN/1 examined | Before: 5000 examined; after: 1 examined (index used) | Pass |
| TC-15 | Borrowing limit enforced | Issue 4 different books to one member (limit 3) | First 3 succeed, 4th gets 409 | Statuses 201, 201, 201, 409 | Pass |
| TC-16 | Concurrent requests for the last copy | 2 simultaneous issue requests for a 1-copy book | Exactly one 201, one 409, stock 0 | Statuses 201, 409; stock 0 | Pass |
| TC-17 | Database validator rejects bad data written directly | insertOne into books (negative stock) and borrowings (return before issue) | Both rejected (code 121) | Error codes 121, 121 | Pass |
| TC-18 | Referential integrity on delete | DELETE a category and a book that are referenced | 409 for both | HTTP 409: Cannot delete: category is used by books / HTTP 409: Cannot delete: book has borrowing history (set copies to 0 to retire it) | Pass |
| TC-19 | Public registration cannot choose a role | POST /auth/register with role "admin" | Account created as member | role = member, password hash not returned | Pass |
| TC-20 | Member data isolation | Member A lists loans with ?user=<member B> | Only member A records | 1 rows, all owned by member A | Pass |
| TC-21 | Reservation queue is respected | Member B reserves a returned copy first; issue it to member A | 409 reserved; member B can borrow | HTTP 409: Available copies are reserved for other members; reserver got 201 | Pass |
| TC-22 | Fine payment and overpayment | Pay 500 then 100 against the 100 fine | 400, then fine marked paid | HTTP 400, then status paid | Pass |
| TC-23 | CRUD on every resource | Create, read, update, delete categories, authors, publishers, users, fines, reservations | All return 201/200/204 | 6 resources plus books completed; borrowing delete 204 | Pass |
| TC-24 | All reports and advanced queries respond | GET every /reports/:name and /queries/:name | All 200 | 7 reports and 13 queries returned 200 | Pass |
| TC-25 | Successful registration and duplicate email | Register the same email twice | 201, then 409 | 201, then HTTP 409: Duplicate value for email | Pass |
| TC-26 | Login, HTTP-only cookie, wrong password, logout | Log in, call /auth/me with the cookie, log out | Cookie works; wrong password 401 | Cookie is HttpOnly; after logout 401; wrong password 401 | Pass |
| TC-27 | Forgot, reset and change password | Request a link, reset once, reuse it, then change password | Reset works once; old sessions end | Reset 200, reuse 400, old token 401, password change 200 | Pass |
| TC-28 | Member management and weak password | Librarian adds, searches, deactivates a member | 201 and listed; weak password 400 | Created, found by registration number, deactivated (login 403) | Pass |
| TC-29 | Duplicate reservation and availability notice | Reserve the same book twice | 201 with notifiedAt, then 409 | 201, member notified; second: HTTP 409: This book is already reserved by the member | Pass |
| TC-30 | Settings change the fine rate | Admin sets finePerDay = 50, late return | Fine uses 50 per day | 27 days x 50 = 1350 | Pass |
