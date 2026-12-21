'use strict';

// ===========================================================================
// Admin side pages. Shared helpers come from app.js, which is loaded first.
// ===========================================================================

const LOAN_STATUSES = ['requested', 'borrowed', 'returned', 'overdue', 'cancelled'];

function actionBox(...children) {
  const box = el('div', null, 'actions');
  box.append(...children);
  return box;
}

// Builds the loans table used on the dashboard and on Manage loans.
// Overdue rows get the "row-overdue" class so they are highlighted in red.
function loanTable(target, loans, manage = false) {
  const rows = [];
  const rowClasses = [];

  loans.forEach((loan) => {
    const status = loan.display_status;
    const lateDays = Number(loan.days_late);
    const late =
      status === 'overdue'
        ? el(
            'span',
            `${lateDays} ${lateDays === 1 ? 'day' : 'days'} late`,
            'badge overdue'
          )
        : el('span', '—', 'muted');

    const row = [
      '#' + loan.id,
      loan.title,
      loan.name,
      loan.loan_date,
      loan.due_date,
      badge(status),
      late
    ];

    if (manage) {
      const select = el('select');
      select.setAttribute('aria-label', `Status for loan #${loan.id}`);
      LOAN_STATUSES.forEach((statusOption) => {
        const option = el('option', statusOption);
        option.value = statusOption;
        select.append(option);
      });
      select.value = loan.status;

      select.addEventListener(
        'change',
        guarded(async () => {
          const nextStatus = select.value;
          try {
            await api('/loans/' + loan.id + '/status', 'PATCH', { status: nextStatus });
          } catch (error) {
            select.value = loan.status;
            throw error;
          }
          await loadLoans();
          notice(`Loan #${loan.id} status changed to ${nextStatus}.`);
        })
      );

      const remove = actionButton(
        'Delete',
        async () => {
          if (!confirm(`Delete loan #${loan.id}? This cannot be undone.`)) return;
          await api('/loans/' + loan.id, 'DELETE');
          await loadLoans();
          notice(`Loan #${loan.id} deleted.`);
        },
        'danger'
      );

      row.push(actionBox(select, remove));
    }

    rows.push(row);
    rowClasses.push(status === 'overdue' ? 'row-overdue' : '');
  });

  table(
    target,
    [
      'ID',
      'Book',
      'Member',
      'Pick-up date',
      'Due date',
      'Status',
      'Days late',
      ...(manage ? ['Actions'] : [])
    ],
    rows,
    rowClasses,
    'No loans found.'
  );
}

// Dashboard: statistics cards, latest 5 loans, and overdue loans.
async function dashboard() {
  const [stats, loans, overdue] = await Promise.all([
    api('/stats'),
    api('/loans'),
    api('/loans/overdue')
  ]);

  const statsBox = $('#stats');
  statsBox.replaceChildren();

  const cards = [
    ['books', 'Books in catalogue'],
    ['borrowed', 'Borrowed now'],
    ['overdue', 'Overdue loans'],
    ['members', 'Members']
  ];
  cards.forEach(([key, label]) => {
    const card = el(
      'div',
      null,
      'stat' + (key === 'overdue' && Number(stats[key]) > 0 ? ' stat-warning' : '')
    );
    card.append(el('strong', stats[key]), el('span', label));
    statsBox.append(card);
  });

  loanTable('#records', loans.slice(0, 5));
  loanTable('#overdue', overdue);
}

// Loads all loans (or one status) for the Manage loans page.
async function loadLoans() {
  const status = $('#status').value;
  const loans = await api(
    '/loans' + (status ? '?status=' + encodeURIComponent(status) : '')
  );
  loanTable('#records', loans, true);
}

// Add / edit / delete page used by Manage books and Manage members.
async function manageResource(resource) {
  const configs = {
    books: {
      singular: 'book',
      title: 'Add book',
      saveLabel: 'Save book',
      columns: [
        ['title', 'Title'],
        ['author', 'Author'],
        ['category', 'Category'],
        ['copies', 'Copies']
      ],
      fields: ['title', 'author', 'category', 'copies', 'cover_url']
    },
    members: {
      singular: 'member',
      title: 'Add member',
      saveLabel: 'Save member',
      columns: [
        ['name', 'Name'],
        ['email', 'Email'],
        ['student_id', 'Student ID'],
        ['faculty', 'Faculty'],
        ['phone', 'Phone']
      ],
      fields: ['name', 'email', 'student_id', 'faculty', 'phone']
    }
  };
  const config = configs[resource];
  const form = $('#manage-form');
  const formTitle = $('#form-title');
  const saveButton = $('#save-button');
  let editingId = null;

  const reset = () => {
    editingId = null;
    form.reset();
    clearFormErrors(form);
    formTitle.textContent = config.title;
    saveButton.textContent = config.saveLabel;
  };

  bindLiveValidation(form);
  $('#clear-form').addEventListener('click', reset);

  const load = async () => {
    const items = await api('/' + resource);
    const rows = items.map((item) => {
      const edit = actionButton(
        'Edit',
        async () => {
          // Edit form is filled from GET /books/:id or GET /members/:id.
          const data = await api('/' + resource + '/' + item.id);
          editingId = item.id;
          config.fields.forEach((field) => {
            if (field in data && form.elements[field]) {
              form.elements[field].value = data[field] ?? '';
            }
          });
          formTitle.textContent = 'Edit ' + config.singular;
          saveButton.textContent = 'Update ' + config.singular;
          clearFormErrors(form);
          form.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (form.elements[config.fields[0]]) {
            form.elements[config.fields[0]].focus({ preventScroll: true });
          }
        },
        'secondary'
      );

      const remove = actionButton(
        'Delete',
        async () => {
          const message =
            resource === 'books'
              ? 'Delete this book? All of its loans will also be deleted.'
              : 'Delete this member?';
          if (!confirm(message)) return;

          await api('/' + resource + '/' + item.id, 'DELETE');
          if (editingId === item.id) reset();
          await load();
          notice(`${resource === 'books' ? 'Book' : 'Member'} deleted.`);
        },
        'danger'
      );

      return [
        ...config.columns.map(([key]) => item[key] ?? '—'),
        actionBox(edit, remove)
      ];
    });

    table(
      '#records',
      [...config.columns.map(([, heading]) => heading), 'Actions'],
      rows,
      [],
      `No ${resource} found.`
    );
  };

  form.addEventListener(
    'submit',
    guarded(async (event) => {
      event.preventDefault();
      clearNotice();
      if (!validate(form)) return;

      const wasEditing = editingId !== null;
      await api(
        '/' + resource + (wasEditing ? '/' + editingId : ''),
        wasEditing ? 'PUT' : 'POST',
        formData(form)
      );

      reset();
      await load();
      notice(
        wasEditing
          ? `${resource === 'books' ? 'Book' : 'Member'} updated successfully.`
          : `${resource === 'books' ? 'Book' : 'Member'} added successfully.`
      );
    })
  );

  await load();
}

// Messages page: read messages, mark read/unread and delete.
async function messages() {
  const load = async () => {
    const list = await api('/messages');
    const rows = list.map((message) => [
      message.name,
      message.email,
      el('span', message.message, 'message-text'),
      message.created_at,
      el(
        'span',
        message.is_read ? 'Read' : 'Unread',
        'badge ' + (message.is_read ? 'returned' : 'unread')
      ),
      actionBox(
        actionButton(
          message.is_read ? 'Mark unread' : 'Mark read',
          async () => {
            await api('/messages/' + message.id, 'PATCH', { is_read: !message.is_read });
            await load();
            notice(message.is_read ? 'Message marked as unread.' : 'Message marked as read.');
          },
          'secondary'
        ),
        actionButton(
          'Delete',
          async () => {
            if (!confirm('Delete this message?')) return;
            await api('/messages/' + message.id, 'DELETE');
            await load();
            notice('Message deleted.');
          },
          'danger'
        )
      )
    ]);

    table(
      '#records',
      ['Name', 'Email', 'Message', 'Received', 'Status', 'Actions'],
      rows,
      [],
      'No messages yet.'
    );
  };

  await load();
}

const adminInitializers = {
  'admin-index': dashboard,
  'admin-books': () => manageResource('books'),
  'admin-members': () => manageResource('members'),
  'admin-loans': async () => {
    $('#status').addEventListener('change', guarded(loadLoans));
    await loadLoans();
  },
  'admin-messages': messages
};

if (page && adminInitializers[page]) {
  guarded(adminInitializers[page])();
}
