# University Library

**MMD 302 Web Design — Course Project, Project 2: University Library**

A full-stack university library website where students can browse the catalogue, view book details, request to borrow a copy, track or cancel their requests, and contact the library team. A separate management area lets the library staff manage books, loans, members and messages, with live statistics on a dashboard.

---

## 1. Idea

The project replaces paper borrowing slips with a simple web system:

- **Students** open the website, search the catalogue while typing, filter by category, author or availability, and see how many copies of each book are free. They request a book by filling in a short form (name, email, student ID, faculty, book and pick-up date). After that they can follow their request on **My loans** using their email or phone number and cancel it while it is still only requested.
- **Library staff** use a separate admin area (`/admin/`) with its own navigation and a darker header so it can never be confused with the student pages. Staff add, edit and delete books, members and loans, change a loan's status, read and delete messages, and watch the dashboard numbers (books, borrowed, overdue, members) update after every action.

### Extra features (beyond the minimum brief)

1. **Available copies on every book card** — calculated in SQL as `copies − active loans`. When no copies are free the card shows *No copies available* and the borrow button is disabled; the same book is disabled in the request form.
2. **Overdue loans highlighted in red** with the exact number of days late (`N days late`) on the admin dashboard and the Manage loans page. A borrowed loan whose due date has passed is automatically displayed as `overdue`.
3. **My loans lookup by email or phone** and self-service cancellation of requested loans.
4. **Friendly edge-case handling** on the book details page (missing, invalid or unknown id) and consistent on-page validation messages everywhere.

---

## 2. Features

### Student pages

| Page | What it does |
| --- | --- |
| **Home** (`/`) | Hero section, the latest 3 books added to the catalogue (loaded from the API), a "How it works" section and contact links in the footer. |
| **Books** (`/books.html`) | All books as cards with cover, title, author, category, availability and a *Request to borrow* button. Filters for category, author and availability plus a search box that filters while typing; a *Clear filters* button. |
| **Book details** (`/details.html?id=…`) | All information about one book (ID, category, author, total and available copies) and a *Request to borrow* button that opens the request form with that book already selected. Shows an on-page message for a missing or unknown book. |
| **Request to borrow** (`/request.html`) | Form with name, email, optional phone, student ID, faculty, book and pick-up date. Validated on the page before sending. On success it shows the loan number and resets. |
| **My loans** (`/loans.html`) | Look up loans by email or phone number, see status, due date and days late, and cancel a request while its status is `requested`. |
| **About & contact** (`/about.html`) | Library information, opening hours, contact details and a contact form that saves a message for the library team. |

### Admin pages (separate navigation, dark header)

| Page | What it does |
| --- | --- |
| **Dashboard** (`/admin/`) | Four statistics cards from `GET /stats` (books, currently borrowed, overdue, members), the 5 latest loans, and an overdue table with rows in red and days late. |
| **Manage books** (`/admin/books.html`) | Add a book, edit one (the form is filled from `GET /books/:id`), delete with a confirmation dialog. |
| **Manage loans** (`/admin/loans.html`) | List loans, filter by status (including *Overdue*), change status with a dropdown (`PATCH /loans/:id/status`), delete with confirmation. Overdue rows are red with days late. |
| **Manage members** (`/admin/members.html`) | Add, edit and delete members. A member who still has loans cannot be deleted until those loans are removed. |
| **Messages** (`/admin/messages.html`) | Read contact messages, mark them read/unread, delete them. |

### Project rules followed

- HTML, CSS and JavaScript are separated; there are no inline styles, no inline event handlers and no `<script>` blocks inside HTML files.
- Layout uses Flexbox and CSS Grid and works on desktop and mobile (checked at 390 px width).
- Every form is validated on the client with messages printed next to the fields (no `alert()`), and the API validates the same rules again.
- All data comes from the MySQL database through the REST API — no hard-coded book or member arrays in JavaScript.
- The page updates the DOM after every action and shows a visible success or error notice.
- `confirm()` is used only for destructive actions (cancel / delete).

---

## 3. Technology stack

| Layer | Tools |
| --- | --- |
| Front end | HTML5, CSS3 (Flexbox, Grid, custom properties, transitions/keyframes), vanilla JavaScript (`fetch`) |
| Back end | Node.js, Express 4, `mysql2/promise`, `dotenv`, `nodemon` (development) |
| Database | MySQL / MariaDB 8+ (XAMPP MySQL works), `utf8mb4` |
| API testing | Postman collection (`postman/collection.json`), runnable with Newman |
| Project checks | `backend/smoke.js`, `backend/integration.js` |

---

## 4. Project structure

```text
university library/
├── README.md
├── Start University Library.cmd     # convenience launcher for Windows
├── .gitignore
├── backend/
│   ├── index.js                    # Express app: routes, validation, error handling
│   ├── db.js                       # MySQL connection pool (.env loaded from this folder)
│   ├── smoke.js                    # page + validation checks (no DB needed)
│   ├── integration.js              # DB-backed API checks
│   ├── package.json
│   ├── .env.example                # template for local settings
│   └── .env                        # your local settings (not committed)
├── database/
│   └── schema.sql                  # tables, keys, constraints and sample data
├── frontend/
│   ├── index.html  books.html  details.html  request.html  loans.html  about.html
│   ├── admin/
│   │   ├── index.html              # dashboard
│   │   ├── books.html  loans.html  members.html  messages.html
│   ├── css/style.css               # shared theme, components, animations, responsive rules
│   ├── js/app.js                   # shared helpers + student page logic
│   ├── js/admin.js                 # admin page logic
│   └── images/                     # SVG cover art and logo
└── postman/
    └── collection.json             # 38 requests in 6 folders covering every endpoint
```

---

## 5. Database design

Import `database/schema.sql` — it creates the `university_library` database, recreates the tables and inserts sample data. **Warning:** it drops the four tables first, so any data you added is replaced by the sample rows.

| Table | Columns | Notes |
| --- | --- | --- |
| `books` | `id`, `title`, `author`, `category`, `copies`, `cover_url` | `copies` between 0 and 1000. |
| `members` | `id`, `name`, `email` (unique), `student_id` (unique), `faculty`, `phone` | `phone` is optional in the form; when provided it lets a student look up loans by phone. |
| `loans` | `id`, `book_id`, `member_id`, `loan_date`, `due_date`, `status` | `status` is one of `requested`, `borrowed`, `returned`, `overdue`, `cancelled`. `book_id → books.id` (`ON DELETE CASCADE`), `member_id → members.id` (`ON DELETE RESTRICT`). `due_date >= loan_date`. |
| `messages` | `id`, `name`, `email`, `message`, `is_read`, `created_at` | Contact form messages; new messages start unread. |

Sample data: **12 books, 6 members, 7 loans and 5 messages**. Loan #3 is already overdue (4 days late) in the fresh data, and loan #1 belongs to `lina@example.edu` and is still `requested`, so it can be used to demonstrate cancellation.

Available copies are not stored; they are computed as `copies − (requested + borrowed + overdue loans for that book)`.

---

## 6. Borrowing rules

- A new request reserves a copy immediately (`status = requested`). A request is refused when no copies are free.
- Pick-up date must be **today or within the next 7 days**. The due date is automatically **14 days after the pick-up date**.
- If the student's email or student ID already exists, the existing member record is reused. An email already registered with a different student ID (or the reverse) is rejected.
- Students may cancel only `requested` loans. Changing any other status to `cancelled` is refused.
- A loan counts as active while its status is `requested`, `borrowed` or `overdue`. Reactivating a returned/cancelled loan is refused if no copy is free.
- A `borrowed` loan whose due date is before today is shown as `overdue` everywhere, with `days_late` from SQL `DATEDIFF`.
- Deleting a book deletes its loans (`ON DELETE CASCADE`). Deleting a member who still has loans is refused until those loans are removed.
- Deleting or reactivating loans is done in a transaction with row locks so two requests cannot take the last copy at the same time.

---

## 7. API reference

Base URL while running locally: `http://localhost:3000`. All request and response bodies are JSON. Errors use `{ "error": "message" }` with status `400` or `404`.

### Books

| Method | Endpoint | Description | Success |
| --- | --- | --- | --- |
| `GET` | `/books` | List all books, newest first, each with `available` copies | `200` |
| `GET` | `/books/:id` | One book with `available` | `200` / `404` |
| `POST` | `/books` | Create a book (`title`, `author`, `category`, `copies`, `cover_url`) | `201` |
| `PUT` | `/books/:id` | Update a book | `200` / `404` |
| `DELETE` | `/books/:id` | Delete a book and its loans | `200` `{ ok: true }` |

### Members

| Method | Endpoint | Description | Success |
| --- | --- | --- | --- |
| `GET` | `/members` | List all members | `200` |
| `GET` | `/members/:id` | One member | `200` / `404` |
| `POST` | `/members` | Create a member (`name`, `email`, `student_id`, `faculty`, optional `phone`) | `201` |
| `PUT` | `/members/:id` | Update a member | `200` / `404` |
| `DELETE` | `/members/:id` | Delete a member (refused with `400` if the member has loans) | `200` |

### Loans

| Method | Endpoint | Description | Success |
| --- | --- | --- | --- |
| `GET` | `/loans` | All loans with book title, member details, `days_late` and `display_status` | `200` |
| `GET` | `/loans?search=…` | Loans for an email, phone, name or student ID (partial match) | `200` |
| `GET` | `/loans?status=…` | Filter by displayed status: `requested`, `borrowed`, `returned`, `overdue`, `cancelled` | `200` |
| `GET` | `/loans/overdue` | Only overdue loans | `200` |
| `GET` | `/loans/:id` | One loan | `200` / `404` |
| `POST` | `/loans` | Create a request (member fields + `book_id` + `loan_date`); returns `{ id, status: "requested" }` | `201` |
| `PATCH` | `/loans/:id/status` | Change status; body `{ "status": "borrowed" }` | `200` `{ ok: true, status }` |
| `DELETE` | `/loans/:id` | Delete a loan | `200` `{ ok: true }` |

### Messages and statistics

| Method | Endpoint | Description | Success |
| --- | --- | --- | --- |
| `GET` | `/messages` | List messages, newest first | `200` |
| `POST` | `/messages` | Send a message (`name`, `email`, `message`) | `201` `{ id }` |
| `PATCH` | `/messages/:id` | Body `{ "is_read": true }` or `false` | `200` `{ ok: true, is_read }` |
| `DELETE` | `/messages/:id` | Delete a message | `200` `{ ok: true }` |
| `GET` | `/stats` | `{ books, borrowed, overdue, members }` — computed with SQL `COUNT` / `SUM` | `200` |

### Errors and middleware

- Unknown routes return `404` with `{ "error": "Route not found" }`.
- Malformed JSON returns `400` with `{ "error": "Invalid JSON body" }`.
- Validation errors return `400` with a readable message; missing records return `404`.
- A logger middleware prints `METHOD URL` for every request.

### Postman collection

`postman/collection.json` has **38 requests in 6 folders** (Books, Members, Loans and statistics, Messages, Cleanup, Error handling) with **81 assertions**. It covers every endpoint above, including the negative cases (invalid book/member/loan/message, duplicate member, late pick-up date, invalid status, unknown route, bad JSON, missing records).

- Run it in order (Collection Runner or `newman run postman/collection.json`). Every temporary record it creates is deleted in the *Cleanup* folder.
- Collection variables: `baseUrl` (default `http://localhost:3000`) and `runId`. The pre-request script on **List books** generates a new `runId` automatically, so the collection can be run repeatedly without manual changes.

---

## 8. How to run

### Requirements

- Node.js 18 or newer (tested with Node 26) and npm
- MySQL 8+ or MariaDB (for example from XAMPP)

### Steps

1. **Start MySQL** (in XAMPP: start the MySQL module).
2. **Import the database.** Open phpMyAdmin → *Import* → choose `database/schema.sql` → *Go*.  
   Or from a terminal with the MySQL client on your PATH:

   ```powershell
   mysql -u root -p < database/schema.sql
   ```

   (XAMPP's default `root` user has an empty password; press Enter when asked.)

3. **Install the backend packages and create your settings file** from the project root:

   ```powershell
   Set-Location backend
   npm install
   Copy-Item .env.example .env
   ```

4. **Edit `backend/.env`** if your MySQL settings are different:

   ```dotenv
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=university_library
   PORT=3000
   ```

5. **Start the server** (inside `backend`):

   ```powershell
   npm run dev     # restarts automatically when files change (nodemon)
   # or
   npm start
   ```

   On Windows you can also double-click **`Start University Library.cmd`** in the project root; it starts the server and opens the browser (MySQL must already be running).

6. **Open the website:**

   - Student pages: <http://localhost:3000/>
   - Admin area: <http://localhost:3000/admin/>

   If the port is busy, change `PORT` in `.env`.

> `backend/.env` contains your local database password and is listed in `.gitignore` — never commit it. Share only `.env.example`.

---

## 9. Checks and testing

Run the commands below from the `backend` folder.

| Command | What it checks | Needs MySQL? |
| --- | --- | --- |
| `npm test` | Starts the server on a random port and checks that all 11 pages, CSS, JS and images are served, invalid forms return `400`, and unknown routes return `404` with `Route not found`. | No |
| `npm run test:integration` | With the server and MySQL already running: creates a test book, member, loan and message through the API, exercises status changes/search/stats and deletes them again. | Yes |
| `npx newman run ../postman/collection.json` | Runs the full Postman collection (38 requests, 81 assertions) against `http://localhost:3000` and cleans up after itself. You can also import the collection into Postman and use **Run collection**. | Yes |

Manual test idea for the interface: the browser console should show no errors, every form should show errors next to the fields (never `alert()`), and each successful action should show a visible notice and update the table or list without a page reload.

---

## 10. Team members and contributions

| Member | Student ID | Role | Contribution |
| --- | --- | --- | --- |
| كيرلس سامي يوسف بخيت | 933260013 | Team lead, back end & database | Express REST API (books, members, loans, messages, statistics), MySQL schema and seed data, validation and error handling, transactional loan logic, Postman collection. |
| بافلي ادوارد ميلاد ميخائيل | 933260015 | Student-side front end | Home, Books, Book details, Request to borrow and My loans pages, live search and filters, client-side form validation, request and cancellation workflow. |
| سيف احمد محمد مرسي | 933260024 | Admin-side front end | Dashboard, Manage books, Manage loans, Manage members and Messages pages, statistics cards, overdue highlighting with days late, delete confirmations. |
| جني احمد حسني | 933240035 | UI/UX, testing & documentation | Visual theme and responsive CSS, cover illustrations and logo, About & contact page, end-to-end and mobile testing, README and demo script. |
| Abanoub Ehab | 933250091 | Quality assurance & project review | Tested the student and admin pages and the API endpoints, reviewed the code and documentation, and helped prepare the final demo. |

> Each member should push their own commits to the shared GitHub repository so the commit history reflects their work.

---

## 11. Demo script (matches the project scenario)

1. Open **`/admin/`**. Point out the dashboard cards (12 books, 2 borrowed, 1 overdue, 6 members), the latest 5 loans, and loan #3 in red with *4 days late*.
2. Go to **Manage books** and add a new book (for example *Python Basics*, copies `1`). Try saving with an empty title or negative copies first to show the on-page errors. The new book appears in the table immediately.
3. Open the student **Books** page: the new book is the first card. Open its details and click **Request to borrow** — the book is already selected in the form.
4. Submit the request with empty fields, a bad email or a student ID with letters to show validation. Then fill valid data, choose a pick-up date within the next 7 days and submit. The page shows *Request saved successfully. Your loan number is #N.* and the copy becomes unavailable.
5. Return to **`/admin/`**: books, members and the latest-loans list have updated. Open **Manage loans**, find the new request and change its status from `requested` to `borrowed` (and show the **Overdue** filter, where rows are red).
6. Open **My loans**, search with the student's email (then phone) and see the loan with status `borrowed`. Search for `lina@example.edu` and cancel loan #1 to show self-service cancellation, or cancel the new request before step 5.
7. Open **About & contact**, submit the form with a bad email first, then send a valid message. In **`/admin/messages.html`** the message appears as *Unread*; mark it read/unread and delete it.
8. Try deleting the new book in **Manage books**: a confirmation dialog appears, and after confirming the book disappears from the student catalogue and its loan is removed too. The member now has no loans and can be deleted in **Manage members**.
