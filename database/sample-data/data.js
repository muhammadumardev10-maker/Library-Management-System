// Sample data. Names, emails and ISBNs are fictitious demonstration values.
const categories = ['Databases', 'Software Engineering', 'Programming', 'Computer Networks', 'Artificial Intelligence', 'Literature', 'Mathematics', 'Business'];

const authors = [
  ['Abraham Silberschatz', 'USA'], ['Ramez Elmasri', 'USA'], ['Kristina Chodorow', 'USA'], ['Robert C. Martin', 'USA'],
  ['Ian Sommerville', 'UK'], ['Andrew S. Tanenbaum', 'Netherlands'], ['Stuart Russell', 'UK'], ['Martin Fowler', 'UK'],
  ['Bjarne Stroustrup', 'Denmark'], ['Jane Austen', 'UK'],
];

const publishers = [['Pearson', 'London'], ["O'Reilly Media", 'Sebastopol'], ['McGraw-Hill', 'New York'], ['Addison-Wesley', 'Boston'], ['Wiley', 'Hoboken'], ['MIT Press', 'Cambridge'], ['Penguin Books', 'London'], ['Cambridge University Press', 'Cambridge']];

// [title, category, author, publisher, year, copies]  (indexes refer to the arrays above)
const books = [
  ['Database System Concepts', 0, 0, 2, 2019, 5], ['Fundamentals of Database Systems', 0, 1, 0, 2015, 4],
  ['MongoDB: The Definitive Guide', 0, 2, 1, 2019, 3], ['Scaling MongoDB', 0, 2, 1, 2011, 1],
  ['Clean Code', 1, 3, 0, 2008, 4], ['Clean Architecture', 1, 3, 0, 2017, 2],
  ['Software Engineering', 1, 4, 0, 2015, 5], ['Refactoring', 1, 7, 3, 2018, 2],
  ['UML Distilled', 1, 7, 3, 2003, 2], ['The C++ Programming Language', 2, 8, 3, 2013, 3],
  ['Programming: Principles and Practice Using C++', 2, 8, 3, 2014, 2], ['Agile Software Development', 1, 3, 0, 2002, 1],
  ['Computer Networks', 3, 5, 0, 2011, 4], ['Modern Operating Systems', 2, 5, 0, 2014, 3],
  ['Distributed Systems', 3, 5, 0, 2007, 2], ['Artificial Intelligence: A Modern Approach', 4, 6, 0, 2020, 4],
  ['Human Compatible', 4, 6, 0, 2019, 2], ['Pride and Prejudice', 5, 9, 0, 1813, 3],
  ['Emma', 5, 9, 0, 1815, 2], ['Operating System Concepts', 2, 0, 2, 2018, 3],
  ['Patterns of Enterprise Application Architecture', 1, 7, 3, 2002, 2], ['Persuasion', 5, 9, 0, 1817, 1],
  ['Discrete Mathematics Workbook', 6, 1, 4, 2016, 3], ['Linear Algebra Notes', 6, 6, 5, 2012, 2],
  ['Algorithms in Practice', 2, 8, 5, 2021, 4], ['Network Security Basics', 3, 5, 4, 2020, 2],
  ['Data Warehousing Primer', 0, 1, 4, 2017, 2], ['Software Project Management', 7, 4, 7, 2016, 3],
  ['Digital Business Strategy', 7, 7, 7, 2022, 2], ['Sense and Sensibility', 5, 9, 6, 1811, 2],
];

const staff = [['System Admin', 'admin@library.example', 'admin'], ['Sana Librarian', 'sana@library.example', 'librarian'], ['Bilal Librarian', 'bilal@library.example', 'librarian']];

const members = ['Ayesha Khan', 'Ali Raza', 'Fatima Noor', 'Hamza Tariq', 'Zainab Ali', 'Usman Ahmed', 'Maryam Iqbal', 'Hassan Javed', 'Iqra Saleem', 'Saad Mehmood', 'Noor Fatima', 'Danish Akram',
  'Rabia Aslam', 'Kamran Shah', 'Hira Nadeem', 'Adeel Hussain', 'Mehwish Riaz', 'Talha Younas', 'Amna Sheikh', 'Farhan Malik']
  .map((name) => [name, `${name.toLowerCase().replace(' ', '.')}@student.example`]);

// [member, book, issued days ago, returned days ago | null]  Due date = issue + 14 days.
const borrowings = [
  [0, 0, 90, 80], [0, 4, 75, 55], [0, 2, 10, null], [1, 0, 60, 50], [1, 6, 40, null], [2, 4, 50, 40],
  [2, 15, 30, null], [3, 0, 45, 25], [3, 12, 5, null], [4, 2, 35, 20], [4, 3, 25, null], [5, 4, 20, 12],
  [6, 6, 15, 3], [7, 15, 8, null], [0, 13, 130, 118], [1, 4, 120, 110], [8, 5, 100, 70],
];

// [member, book, status, days ago]
const reservations = [[5, 3, 'pending', 4], [6, 3, 'pending', 2], [8, 2, 'pending', 1], [1, 17, 'cancelled', 20], [2, 4, 'fulfilled', 51], [9, 15, 'pending', 3]];

// Fines not produced by a late return: [member, amount, reason, paid]
const extraFines = [[7, 500, 'damage', 0]];

module.exports = { categories, authors, publishers, books, staff, members, borrowings, reservations, extraFines };
