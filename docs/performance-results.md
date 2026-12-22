# Query performance: before and after indexing

MongoDB 8.0.40; 2 x Intel(R) Xeon(R) Processor @ 2.30GHz; 8 GB RAM. books: 100000, users: 20000, borrowings: 200000, reservations: 50000. Client time is the median of 15 runs.

| Query | Index | Winning plan | Keys examined | Docs examined | Returned | Server ms | Client median ms |
|---|---|---|---|---|---|---|---|
| Q1 ISBN lookup | before | COLLSCAN | 0 | 100000 | 1 | 49 | 48.924 |
| Q1 ISBN lookup | after | EXPRESS_IXSCAN(uniq_isbn) | 1 | 1 | 1 | 0 | 0.498 |
| Q2 Member by email | before | COLLSCAN | 0 | 20000 | 1 | 9 | 10.69 |
| Q2 Member by email | after | EXPRESS_IXSCAN(uniq_email) | 1 | 1 | 1 | 0 | 0.37 |
| Q3 Title prefix (case-sensitive) | before | COLLSCAN | 0 | 100000 | 112 | 41 | 49.174 |
| Q3 Title prefix (case-sensitive) | after | FETCH <- IXSCAN(book_title) | 113 | 112 | 112 | 0 | 1.168 |
| Q4 Title substring (case-insensitive) | before | COLLSCAN | 0 | 100000 | 18873 | 64 | 149.143 |
| Q4 Title substring (case-insensitive) | after | FETCH <- IXSCAN(book_title) | 100000 | 18873 | 18873 | 85 | 167.892 |
| Q5 Books in a category | before | COLLSCAN | 0 | 100000 | 1934 | 33 | 42.932 |
| Q5 Books in a category | after | FETCH <- IXSCAN(book_category) | 1934 | 1934 | 1934 | 2 | 9.142 |
| Q6 Books by an author | before | COLLSCAN | 0 | 100000 | 16 | 38 | 49.571 |
| Q6 Books by an author | after | FETCH <- IXSCAN(book_author) | 16 | 16 | 16 | 0 | 0.79 |
| Q7 Borrowings of a member | before | COLLSCAN | 0 | 200000 | 10 | 71 | 67.832 |
| Q7 Borrowings of a member | after | FETCH <- IXSCAN(borrowing_member) | 10 | 10 | 10 | 0 | 0.941 |
| Q8 Borrowings of a book | before | COLLSCAN | 0 | 200000 | 2 | 81 | 82.343 |
| Q8 Borrowings of a book | after | FETCH <- IXSCAN(borrowing_book) | 2 | 2 | 2 | 0 | 0.747 |
| Q9 Overdue loans | before | COLLSCAN | 0 | 200000 | 7477 | 69 | 123.515 |
| Q9 Overdue loans | after | FETCH <- IXSCAN(status_due) | 7477 | 7477 | 7477 | 20 | 42.318 |
| Q10 Due in the next 3 days | before | COLLSCAN | 0 | 200000 | 1091 | 70 | 119.23 |
| Q10 Due in the next 3 days | after | FETCH <- IXSCAN(due_date) | 1091 | 1091 | 1091 | 2 | 6.509 |
| Q11 Pending reservations | before | COLLSCAN | 0 | 50000 | 2487 | 16 | 20.492 |
| Q11 Pending reservations | after | FETCH <- IXSCAN(reservation_status) | 2487 | 2487 | 2487 | 3 | 9.936 |
