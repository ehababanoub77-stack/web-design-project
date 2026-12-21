-- ============================================================================
-- MMD 302 Web Design - Project 2: University Library
-- Database schema and sample data (MySQL / MariaDB)
--
-- How to import:
--   phpMyAdmin -> Import -> choose this file -> Go
--   or: mysql -u root -p < database/schema.sql
--
-- WARNING: running this file drops and recreates the four project tables.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS university_library
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE university_library;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS loans;
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS members;
DROP TABLE IF EXISTS books;
SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------------
-- Table: books
-- ---------------------------------------------------------------------------
CREATE TABLE books (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  author VARCHAR(160) NOT NULL,
  category VARCHAR(80) NOT NULL,
  copies INT NOT NULL DEFAULT 0,
  cover_url VARCHAR(255) NOT NULL,
  CONSTRAINT chk_books_copies CHECK (copies >= 0)
);

-- ---------------------------------------------------------------------------
-- Table: members
-- phone is optional in the request form; when given it allows "My loans"
-- lookups by phone number.
-- ---------------------------------------------------------------------------
CREATE TABLE members (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  student_id VARCHAR(30) NOT NULL UNIQUE,
  faculty VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NULL
);

-- ---------------------------------------------------------------------------
-- Table: loans
-- status "overdue" is also calculated automatically for borrowed loans whose
-- due_date is before today (see backend/index.js).
-- ---------------------------------------------------------------------------
CREATE TABLE loans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  book_id INT NOT NULL,
  member_id INT NOT NULL,
  loan_date DATE NOT NULL,
  due_date DATE NOT NULL,
  status ENUM('requested', 'borrowed', 'returned', 'overdue', 'cancelled')
    NOT NULL DEFAULT 'requested',
  CONSTRAINT chk_loans_dates CHECK (due_date >= loan_date),
  CONSTRAINT fk_loans_book FOREIGN KEY (book_id) REFERENCES books (id) ON DELETE CASCADE,
  CONSTRAINT fk_loans_member FOREIGN KEY (member_id) REFERENCES members (id) ON DELETE RESTRICT
);

-- ---------------------------------------------------------------------------
-- Table: messages
-- ---------------------------------------------------------------------------
CREATE TABLE messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(190) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- Sample data (at least 5 rows in every table)
-- ============================================================================

INSERT INTO books (title, author, category, copies, cover_url) VALUES
('The Art of Seeing', 'M. L. Harper', 'Art & Design', 4, '/images/seeing.svg'),
('A Brief History of Time', 'Stephen Hawking', 'Science', 3, '/images/time.svg'),
('The Creative Act', 'Rick Rubin', 'Art & Design', 5, '/images/creative.svg'),
('The Great Gatsby', 'F. Scott Fitzgerald', 'Literature', 3, '/images/gatsby.svg'),
('The Design of Everyday Things', 'Don Norman', 'Art & Design', 4, '/images/design.svg'),
('The Silent Patient', 'Alex Michaelides', 'Literature', 2, '/images/silent.svg'),
('Introduction to Algorithms', 'Thomas H. Cormen', 'Computing', 2, '/images/algorithms.svg'),
('The Origin of Species', 'Charles Darwin', 'Science', 0, '/images/origin.svg'),
('Operating System Concepts', 'Abraham Silberschatz, Peter B. Galvin, Greg Gagne', 'Computing', 4, '/images/operating-systems.svg'),
('Database System Concepts', 'Abraham Silberschatz, Henry F. Korth, S. Sudarshan', 'Computing', 5, '/images/database-systems.svg'),
('Systems Analysis and Design in a Changing World', 'John W. Satzinger, Robert B. Jackson, Stephen D. Burd', 'Computing', 3, '/images/systems-analysis.svg'),
('Python Crash Course', 'Eric Matthes', 'Programming', 4, '/images/python-course.svg');

INSERT INTO members (name, email, student_id, faculty, phone) VALUES
('Lina Ahmed', 'lina@example.edu', '10001', 'Arts', '01012345671'),
('Omar Ali', 'omar@example.edu', '10002', 'Science', '01122334455'),
('Maya Hassan', 'maya@example.edu', '10003', 'Engineering', '01233445566'),
('Youssef Samir', 'youssef@example.edu', '10004', 'Business', '01544556677'),
('Nour Adel', 'nour@example.edu', '10005', 'Arts', '01055667788'),
('Sara Khaled', 'sara@example.edu', '10006', 'Science', '01166778899');

-- Loan 3 is borrowed and past its due date, so it is shown as overdue (4 days late).
INSERT INTO loans (book_id, member_id, loan_date, due_date, status) VALUES
(1, 1, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 14 DAY), 'requested'),
(2, 2, DATE_SUB(CURDATE(), INTERVAL 3 DAY), DATE_ADD(CURDATE(), INTERVAL 11 DAY), 'borrowed'),
(3, 3, DATE_SUB(CURDATE(), INTERVAL 18 DAY), DATE_SUB(CURDATE(), INTERVAL 4 DAY), 'borrowed'),
(4, 4, DATE_SUB(CURDATE(), INTERVAL 20 DAY), DATE_SUB(CURDATE(), INTERVAL 6 DAY), 'returned'),
(5, 5, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 14 DAY), 'requested'),
(6, 6, DATE_SUB(CURDATE(), INTERVAL 15 DAY), DATE_SUB(CURDATE(), INTERVAL 1 DAY), 'returned'),
(7, 2, DATE_SUB(CURDATE(), INTERVAL 2 DAY), DATE_ADD(CURDATE(), INTERVAL 12 DAY), 'cancelled');

INSERT INTO messages (name, email, message, is_read) VALUES
('Lina Ahmed', 'lina@example.edu', 'What are the opening hours during the mid-term exams?', FALSE),
('Omar Ali', 'omar@example.edu', 'Can I renew a loan if nobody else is waiting for the book?', FALSE),
('Maya Hassan', 'maya@example.edu', 'Thank you for the update about my request.', TRUE),
('Youssef Samir', 'youssef@example.edu', 'Is there a quiet study area on the second floor?', FALSE),
('Nour Adel', 'nour@example.edu', 'I would like to suggest a new title for the computing section.', TRUE);
