'use strict';

// ===========================================================================
// Shared helpers (used by both app.js pages and admin.js pages)
// ===========================================================================

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const page = document.body.dataset.page;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[+\d ()-]+$/;

// Small wrapper around fetch: sends JSON, reads JSON and throws a readable error.
async function api(url, method = 'GET', data) {
  const options = { method };
  if (data !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(data);
  }

  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error('Cannot reach the server. Make sure the website is running.');
  }

  let result = null;
  try {
    result = await response.json();
  } catch {
    // The response was not JSON (for example, a server crash page).
  }

  if (!response.ok) {
    throw new Error((result && result.error) || `Request failed (${response.status}).`);
  }
  return result;
}

// Creates an element with optional text and CSS class.
function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = String(text);
  if (className) node.className = className;
  return node;
}

// Shows a floating success or error message on the page (never an alert).
function notice(message, isError = false) {
  const box = $('#feedback');
  if (!box) return;

  const node = el('div', null, 'notice' + (isError ? ' error' : ''));
  const content = el('span', message, 'notice-text');
  const close = el('button', '×', 'notice-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Dismiss message');
  close.addEventListener('click', () => node.remove());

  node.append(content, close);
  box.replaceChildren(node);
}

function clearNotice() {
  const box = $('#feedback');
  if (box) box.replaceChildren();
}

// Runs an async UI action and shows any error on the page.
function guarded(fn) {
  return async (...args) => {
    try {
      await fn(...args);
    } catch (error) {
      notice(error.message, true);
    }
  };
}

function badge(status) {
  return el('span', status, 'badge ' + status);
}

// Creates a small button whose click handler is protected by guarded().
function actionButton(label, action, className = '') {
  const button = el('button', label, 'button small-button ' + className);
  button.type = 'button';
  button.addEventListener('click', guarded(action));
  return button;
}

// Builds a table with the DOM. rows is an array of arrays; a cell can be text or a DOM node.
function table(
  target,
  headers,
  rows,
  rowClasses = [],
  emptyMessage = 'No records found.'
) {
  const box = typeof target === 'string' ? $(target) : target;
  if (!box) return;

  if (!rows.length) {
    box.replaceChildren(el('p', emptyMessage, 'empty'));
    return;
  }

  const tableElement = el('table');
  const head = el('thead');
  const headRow = el('tr');
  headers.forEach((heading) => headRow.append(el('th', heading)));
  head.append(headRow);

  const body = el('tbody');
  rows.forEach((values, index) => {
    const row = el('tr');
    if (rowClasses[index]) row.className = rowClasses[index];
    values.forEach((value) => {
      const cell = el('td');
      if (value instanceof Node) cell.append(value);
      else cell.textContent = String(value ?? '');
      row.append(cell);
    });
    body.append(row);
  });

  tableElement.append(head, body);
  box.replaceChildren(tableElement);
}

function cover(book) {
  const image = el('img', null, 'cover');
  image.src = book.cover_url || '/images/default-cover.svg';
  image.alt = 'Cover of ' + book.title;
  image.loading = 'lazy';
  image.addEventListener('error', () => {
    if (!image.src.endsWith('/images/default-cover.svg')) {
      image.src = '/images/default-cover.svg';
    }
  });
  return image;
}

// Book card used on the Home page and the Books page.
function bookCard(book) {
  const available = Number(book.available);
  const card = el('article', null, 'book-card');
  const info = el('div', null, 'book-info');

  info.append(
    el('span', book.category, 'tag'),
    el('h3', book.title),
    el('p', 'by ' + book.author, 'book-author'),
    el(
      'div',
      available > 0
        ? `${available} of ${book.copies} copies available`
        : 'No copies available',
      'availability' + (available > 0 ? '' : ' out')
    )
  );

  const actions = el('div', null, 'card-actions');

  // The borrow button is disabled when the available copies reach zero.
  let requestButton;
  if (available > 0) {
    requestButton = el('a', 'Request to borrow', 'button small-button');
    requestButton.href = '/request.html?id=' + encodeURIComponent(book.id);
  } else {
    requestButton = el('button', 'Request to borrow', 'button small-button');
    requestButton.type = 'button';
    requestButton.disabled = true;
    requestButton.title = 'No copies are available right now';
  }

  const detailsLink = el('a', 'Details', 'button small-button secondary');
  detailsLink.href = '/details.html?id=' + encodeURIComponent(book.id);

  actions.append(requestButton, detailsLink);
  info.append(actions);
  card.append(cover(book), info);
  return card;
}

function showBooks(list, emptyMessage = 'No matching books found. Try changing your filters.') {
  const box = $('#books');
  if (!box) return;
  box.replaceChildren(...list.map(bookCard));
  if (!list.length) box.append(el('p', emptyMessage, 'empty'));
}

// ===========================================================================
// Form validation
// ===========================================================================

function formData(form) {
  const data = {};
  for (const [key, value] of new FormData(form).entries()) {
    data[key] = typeof value === 'string' ? value.trim() : value;
  }
  return data;
}

function localDay(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function isValidEmail(value) {
  return value.length <= 190 && EMAIL_PATTERN.test(value);
}

function isValidPhone(value) {
  const digits = value.replace(/\D/g, '');
  return (
    value.length <= 30 &&
    PHONE_PATTERN.test(value) &&
    digits.length >= 7 &&
    digits.length <= 15
  );
}

function pickupRange() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return { today, last: addDays(today, 7) };
}

// Returns an error message for one field, or an empty string when it is valid.
function getFieldError(field) {
  const value = field.value.trim();

  if (field.required && !value) {
    if (field.tagName === 'SELECT') return 'Please select an option.';
    if (field.type === 'date') return 'Please choose a date.';
    return 'This field is required.';
  }
  if (!value) return '';

  if (field.maxLength > 0 && value.length > field.maxLength) {
    return `Use at most ${field.maxLength} characters.`;
  }

  if (field.type === 'email' && !isValidEmail(value)) {
    return 'Enter a valid email address (for example name@example.edu).';
  }

  if (field.type === 'tel' && !isValidPhone(value)) {
    return 'Enter a valid phone number with 7 to 15 digits.';
  }

  if (field.name === 'student_id' && !/^\d+$/.test(value)) {
    return 'Student ID must contain digits only.';
  }

  if (field.type === 'number') {
    const number = Number(value);
    const min = field.min === '' ? 0 : Number(field.min);
    const max = field.max === '' ? 1000 : Number(field.max);
    if (!Number.isInteger(number) || number < min || number > max) {
      return `Enter a whole number between ${min} and ${max}.`;
    }
  }

  if (field.type === 'date' && field.name === 'loan_date') {
    const { today, last } = pickupRange();
    if (value < localDay(today) || value > localDay(last)) {
      return `Choose a date between ${localDay(today)} and ${localDay(last)}.`;
    }
  }

  if (field.dataset.rule === 'email-or-phone') {
    const valid = value.includes('@') ? isValidEmail(value) : isValidPhone(value);
    if (!valid) return 'Enter a valid email address or phone number.';
  }

  if (field.dataset.rule === 'cover-url' && !/^(\/|https?:\/\/)\S+$/.test(value)) {
    return 'Enter a path starting with / or a full http(s):// link.';
  }

  return '';
}

function setFieldError(field, message) {
  const error = el('span', message, 'field-error');
  field.classList.add('invalid');
  field.setAttribute('aria-invalid', 'true');
  field.after(error);
  field.errorNode = error;
}

function clearFieldError(field) {
  if (field.errorNode) {
    field.errorNode.remove();
    field.errorNode = null;
  }
  field.classList.remove('invalid');
  field.removeAttribute('aria-invalid');
}

function clearFormErrors(form) {
  $$('input, select, textarea', form).forEach(clearFieldError);
}

function validate(form) {
  const fields = $$('input, select, textarea', form).filter(
    (field) =>
      field.name &&
      !field.disabled &&
      !['button', 'submit', 'reset'].includes(field.type)
  );

  fields.forEach(clearFieldError);

  let valid = true;
  let firstInvalid = null;
  fields.forEach((field) => {
    const message = getFieldError(field);
    if (!message) return;
    valid = false;
    if (!firstInvalid) firstInvalid = field;
    setFieldError(field, message);
  });

  if (firstInvalid) firstInvalid.focus();
  return valid;
}

// Removes a field's error message as soon as the user starts correcting it.
function bindLiveValidation(form) {
  const clear = (event) => {
    const field = event.target;
    if (field && field.errorNode) clearFieldError(field);
  };
  form.addEventListener('input', clear);
  form.addEventListener('change', clear);
}

// ===========================================================================
// User side pages
// ===========================================================================

// Home: the latest 3 books from GET /books.
async function initHome() {
  const books = await api('/books');
  showBooks(books.slice(0, 3), 'No books have been added yet. Please check back soon.');
}

// Books: filter by category, author and availability, and search while typing.
async function initBooks() {
  const books = await api('/books');
  const search = $('#search');
  const category = $('#category');
  const author = $('#author');
  const availability = $('#availability');
  const clearButton = $('#clear-filters');
  const count = $('#result-count');

  const addOptions = (select, key) => {
    const values = [...new Set(books.map((book) => book[key]))].sort((a, b) =>
      a.localeCompare(b)
    );
    values.forEach((value) => {
      const option = el('option', value);
      option.value = value;
      select.append(option);
    });
  };
  addOptions(category, 'category');
  addOptions(author, 'author');

  const applyFilters = () => {
    const query = search.value.trim().toLowerCase();
    const filtered = books.filter((book) => {
      const matchesSearch =
        !query ||
        `${book.title} ${book.author} ${book.category}`.toLowerCase().includes(query);
      const matchesCategory = !category.value || book.category === category.value;
      const matchesAuthor = !author.value || book.author === author.value;
      const matchesAvailability =
        !availability.value ||
        (availability.value === 'yes'
          ? Number(book.available) > 0
          : Number(book.available) === 0);
      return matchesSearch && matchesCategory && matchesAuthor && matchesAvailability;
    });

    showBooks(filtered);
    count.textContent = `Showing ${filtered.length} of ${books.length} books`;
  };

  search.addEventListener('input', applyFilters);
  [category, author, availability].forEach((select) =>
    select.addEventListener('change', applyFilters)
  );
  clearButton.addEventListener('click', () => {
    search.value = '';
    category.value = '';
    author.value = '';
    availability.value = '';
    applyFilters();
    search.focus();
  });

  applyFilters();
}

// Book details: reads ?id= from the URL and loads GET /books/:id.
async function initDetails() {
  const box = $('#details');
  const id = new URLSearchParams(location.search).get('id');
  if (!id) {
    box.replaceChildren(
      el('p', 'No book was selected. Please choose a book from the catalogue.', 'empty')
    );
    return;
  }

  let book;
  try {
    book = await api('/books/' + encodeURIComponent(id));
  } catch (error) {
    box.replaceChildren(el('p', error.message, 'empty'));
    return;
  }
  const available = Number(book.available);
  document.title = book.title + ' | University Library';

  const card = el('article', null, 'detail-card');
  const info = el('div', null, 'detail-info');

  info.append(
    el('span', book.category, 'tag'),
    el('h1', book.title),
    el('p', 'by ' + book.author, 'detail-author'),
    el(
      'p',
      available > 0
        ? `${available} of ${book.copies} copies are available for pick-up.`
        : 'No copies are available right now.',
      'availability' + (available > 0 ? '' : ' out')
    )
  );

  const facts = el('dl', null, 'facts');
  const details = [
    ['Book ID', '#' + book.id],
    ['Category', book.category],
    ['Total copies', book.copies],
    ['Available now', available]
  ];
  details.forEach(([label, value]) => {
    const item = el('div');
    item.append(el('dt', label), el('dd', value));
    facts.append(item);
  });
  info.append(facts);

  info.append(
    el(
      'p',
      'Pick-up must be within the next 7 days. The standard loan period is 14 days from the pick-up date.',
      'detail-note'
    )
  );

  const actions = el('div', null, 'detail-actions');
  if (available > 0) {
    const requestLink = el('a', 'Request to borrow →', 'button');
    requestLink.href = '/request.html?id=' + encodeURIComponent(book.id);
    actions.append(requestLink);
  } else {
    const unavailable = el('button', 'Request to borrow', 'button');
    unavailable.type = 'button';
    unavailable.disabled = true;
    unavailable.title = 'No copies are available right now';
    actions.append(unavailable);
  }
  const backLink = el('a', 'Back to catalogue', 'button secondary');
  backLink.href = '/books.html';
  actions.append(backLink);

  info.append(actions);
  card.append(cover(book), info);
  box.replaceChildren(card);
}

// Request to borrow form: sends POST /loans after validation.
async function initRequest() {
  const form = $('#request-form');
  const select = form.elements.book_id;
  const dateInput = form.elements.loan_date;
  const dateHelp = $('#pickup-help');
  bindLiveValidation(form);

  const { today, last } = pickupRange();
  dateInput.min = localDay(today);
  dateInput.max = localDay(last);
  dateHelp.textContent = `Choose a date from ${localDay(today)} to ${localDay(last)} (today or within the next 7 days).`;

  let books = await api('/books');

  const fillBooks = () => {
    const placeholder = el('option', 'Select a book');
    placeholder.value = '';
    const options = books.map((book) => {
      const unavailable = Number(book.available) <= 0;
      const option = el(
        'option',
        unavailable
          ? `${book.title} — no copies available`
          : `${book.title} — ${book.available} available`
      );
      option.value = book.id;
      option.disabled = unavailable;
      return option;
    });
    select.replaceChildren(placeholder, ...options);
  };
  fillBooks();

  // When the page is opened from a book details page, pre-select that book.
  const requestedId = new URLSearchParams(location.search).get('id');
  if (requestedId) {
    const chosen = books.find((book) => String(book.id) === String(requestedId));
    if (!chosen) {
      notice('The selected book was not found in the catalogue.', true);
    } else if (Number(chosen.available) <= 0) {
      notice(
        'The selected book has no available copies right now. Please choose another title.',
        true
      );
    } else {
      select.value = String(chosen.id);
    }
  }

  form.addEventListener(
    'submit',
    guarded(async (event) => {
      event.preventDefault();
      clearNotice();
      if (!validate(form)) return;

      const result = await api('/loans', 'POST', formData(form));
      const message = `Request saved successfully. Your loan number is #${result.id}.`;
      form.reset();

      try {
        books = await api('/books');
        fillBooks();
      } catch {
        // The request was already saved, so keep showing its loan number.
      }
      notice(message);
    })
  );
}

// My loans: search by email or phone, then allow cancelling a requested loan.
async function initMyLoans() {
  const form = $('#lookup');
  const input = form.elements.search;
  const tableBox = $('#loans');
  let currentSearch = '';
  bindLiveValidation(form);

  const fetchAndRender = async (search) => {
    const loans = await api('/loans?search=' + encodeURIComponent(search));
    const rows = loans.map((loan) => {
      let action = el('span', '—', 'muted');
      if (loan.status === 'requested') {
        action = actionButton(
          'Cancel',
          async () => {
            if (!confirm(`Cancel your request for "${loan.title}"?`)) return;
            await api('/loans/' + loan.id + '/status', 'PATCH', { status: 'cancelled' });
            await fetchAndRender(currentSearch);
            notice('Your request has been cancelled.');
          },
          'danger'
        );
      }
      return [
        '#' + loan.id,
        loan.title,
        loan.loan_date,
        loan.due_date,
        badge(loan.display_status),
        action
      ];
    });

    table(
      tableBox,
      ['Loan', 'Book', 'Pick-up date', 'Due date', 'Status', 'Action'],
      rows,
      [],
      'No loans found for that email or phone. Check the spelling and try again.'
    );
  };

  form.addEventListener(
    'submit',
    guarded(async (event) => {
      event.preventDefault();
      clearNotice();
      if (!validate(form)) return;
      currentSearch = input.value.trim();
      await fetchAndRender(currentSearch);
    })
  );
}

// About & contact: sends POST /messages after validation.
async function initContact() {
  const form = $('#contact-form');
  bindLiveValidation(form);

  form.addEventListener(
    'submit',
    guarded(async (event) => {
      event.preventDefault();
      clearNotice();
      if (!validate(form)) return;

      await api('/messages', 'POST', formData(form));
      form.reset();
      clearFormErrors(form);
      notice('Thank you! Your message has been sent to the library team.');
    })
  );
}

const pageInitializers = {
  home: initHome,
  index: initHome,
  books: initBooks,
  details: initDetails,
  request: initRequest,
  loans: initMyLoans,
  about: initContact
};

if (page && !page.startsWith('admin-') && pageInitializers[page]) {
  guarded(pageInitializers[page])();
}
