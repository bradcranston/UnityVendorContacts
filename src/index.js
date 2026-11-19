let vendorData = createEmptyVendorData();
let contactsData = [];
let allVendors = [];
let vendorSelectionCallbackMode = 'full';

const FM_SCRIPT_NAME = 'Manage: Vendor Contacts';
const SORT_FIELD = 'SortOrder';

let dragState = null;

document.addEventListener('DOMContentLoaded', async () => {
  setupEventListeners();
  await loadVendorData();
  hideLoadingState();
  renderVendorDetails();
  setupStatusField();
  setupDefaultTypeField();
  setupVendorEditableFields();
  renderContacts(contactsData);
});

async function loadVendorData() {
  const injected = pickFirstPopulatedPayload([
    window.__FM_VENDOR_DATA__,
    window.e,
    window.fmVendorData,
    window.vendorData
  ]);

  if (Array.isArray(injected) && injected.length > 0 && typeof injected[0] === 'object') {
    vendorData = injected[0] || createEmptyVendorData();
  } else if (injected && typeof injected === 'object' && !Array.isArray(injected)) {
    vendorData = injected;
  } else if (typeof injected === 'string' && injected.trim()) {
    vendorData = parseInjectedPayload(injected);
  } else if (isRunningInFileMaker()) {
    vendorData = createEmptyVendorData();
    contactsData = [];
    clearDataWarning();
    return;
  } else {
    try {
      const response = await fetch('./data.json', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`Failed to load data.json (${response.status})`);
      }
      vendorData = await response.json();
    } catch (error) {
      vendorData = createEmptyVendorData();
      showError('Unable to load vendor data.');
      console.error(error);
    }
  }

  contactsData = sortContacts(Array.isArray(vendorData.contacts) ? [...vendorData.contacts] : []);
}

function isRunningInFileMaker() {
  return Boolean(window.FileMaker && typeof window.FileMaker.PerformScript === 'function');
}

function createEmptyVendorData() {
  return Object.create(null);
}

function pickFirstPopulatedPayload(candidates) {
  return candidates.find((candidate) => {
    if (candidate == null) {
      return false;
    }

    if (Array.isArray(candidate)) {
      return candidate.length > 0;
    }

    if (typeof candidate === 'string') {
      return candidate.trim().length > 0;
    }

    if (typeof candidate === 'object') {
      return Object.keys(candidate).length > 0;
    }

    return false;
  });
}

function parseInjectedPayload(payloadString) {
  try {
    const parsed = JSON.parse(payloadString);
    if (Array.isArray(parsed)) {
      return parsed[0] || createEmptyVendorData();
    }

    if (parsed && typeof parsed === 'object') {
      return parsed;
    }
  } catch (error) {
    console.error('Unable to parse injected vendor payload:', error);
  }

  return createEmptyVendorData();
}

function hideLoadingState() {
  const loadingState = document.getElementById('loading-state');
  loadingState.style.display = 'none';
}

function setupEventListeners() {
  const newRowBtn = document.getElementById('new-row-btn');
  const closeVendorModalBtn = document.getElementById('close-vendor-modal-btn');
  const vendorSearchInput = document.getElementById('vendor-search-input');
  const vendorSearchModal = document.getElementById('vendor-search-modal');

  if (newRowBtn) {
    newRowBtn.addEventListener('click', handleNewRow);
  }

  if (closeVendorModalBtn) {
    closeVendorModalBtn.addEventListener('click', closeVendorSearchModal);
  }

  if (vendorSearchInput) {
    vendorSearchInput.addEventListener('input', handleVendorSearchInput);
  }

  if (vendorSearchModal) {
    vendorSearchModal.addEventListener('click', (event) => {
      if (event.target === vendorSearchModal) {
        closeVendorSearchModal();
      }
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeVendorSearchModal();
    }
  });
}

function renderVendorDetails() {
  setText('vendor-name', vendorData.VendorName);
  setText('vendor-address', formatMultiline(vendorData.VendorAddress));
  setText('account-number', vendorData.AccountNumber);
  setText('abbreviation', vendorData.Abbreviation);
  setStatusValue(vendorData.Status);

  const preferredPaymentFieldName = getPreferredPaymentFieldName();
  const preferredPayment = vendorData[preferredPaymentFieldName] || '';
  setPreferredPaymentFieldName(preferredPaymentFieldName);
  setText('preferred-payment', preferredPayment);
  setText('note-other', vendorData.NoteOther);
  setText('phone', vendorData.Phone);
  setText('fax', vendorData.Fax);
  setText('email', vendorData.Email);

  setText('username', vendorData.UserName);
  setText('password', vendorData.Password);
  setText('wepromo-discount', vendorData.WePromoDiscount);
  setText('sage-number', vendorData.SAGENumber);
  setText('asi-number', vendorData.ASINumber);
  setText('promoeqp-discount', vendorData.PromoEQPDiscount);
  setText('note', vendorData.Note);

  renderApprovalRequired(vendorData.ApprovalRequired);
  renderWePromoMembership(vendorData.WePromo);
  renderPromoEQPMembership(vendorData.PromoEQP);
  setDefaultTypeValue(vendorData.DefaultType);
}

function normalizeStatusValue(value) {
  const normalized = (value || '').toString().trim().toLowerCase();

  if (normalized === 'active') {
    return 'Active';
  }

  if (normalized === 'inactive') {
    return 'Inactive';
  }

  if (normalized === 'review') {
    return 'Review';
  }

  return 'Active';
}

function setStatusValue(value) {
  const statusField = document.getElementById('status');
  if (!statusField) return;

  statusField.value = normalizeStatusValue(value);
}

function normalizeDefaultTypeValue(value) {
  const normalized = (value || '').toString().trim().toLowerCase();

  if (normalized === 'standard') {
    return 'Standard';
  }

  if (normalized === 'apparel') {
    return 'Apparel';
  }

  return '';
}

function setDefaultTypeValue(value) {
  const defaultTypeField = document.getElementById('default-type');
  if (!defaultTypeField) return;

  defaultTypeField.value = normalizeDefaultTypeValue(value);
}

function setupDefaultTypeField() {
  const defaultTypeField = document.getElementById('default-type');
  if (!defaultTypeField || defaultTypeField.dataset.listenerAttached === 'true') {
    return;
  }

  defaultTypeField.dataset.listenerAttached = 'true';
  defaultTypeField.addEventListener('change', function onDefaultTypeChange() {
    const oldValue = (vendorData.DefaultType || '').toString().trim();
    const newValue = normalizeDefaultTypeValue(this.value);

    if (newValue === oldValue) {
      return;
    }

    vendorData.DefaultType = newValue;

    callFileMakerScript(FM_SCRIPT_NAME, {
      mode: 'edit',
      scope: 'vendor',
      id: vendorData._ID || '',
      field: 'DefaultType',
      value: newValue,
      oldValue
    });
  });
}

function setupStatusField() {
  const statusField = document.getElementById('status');
  if (!statusField || statusField.dataset.listenerAttached === 'true') {
    return;
  }

  statusField.dataset.listenerAttached = 'true';
  statusField.addEventListener('change', function onStatusChange() {
    const oldValue = (vendorData.Status || '').toString().trim();
    const newValue = normalizeStatusValue(this.value);

    if (newValue === oldValue) {
      return;
    }

    vendorData.Status = newValue;

    callFileMakerScript(FM_SCRIPT_NAME, {
      mode: 'edit',
      scope: 'vendor',
      id: vendorData._ID || '',
      field: 'Status',
      value: newValue,
      oldValue
    });
  });
}

function isBooleanLikeValue(value) {
  const normalized = (value || '').toString().trim().toLowerCase();
  return ['', 'yes', 'no', 'true', 'false', '1', '0', 'x'].includes(normalized);
}

function getPreferredPaymentFieldName() {
  if (Object.prototype.hasOwnProperty.call(vendorData, 'PreferredPayment')) {
    return 'PreferredPayment';
  }

  if (
    Object.prototype.hasOwnProperty.call(vendorData, 'ApprovalRequired') &&
    !isBooleanLikeValue(vendorData.ApprovalRequired)
  ) {
    return 'ApprovalRequired';
  }

  return 'PreferredPayment';
}

function setPreferredPaymentFieldName(fieldName) {
  const preferredPaymentElement = document.getElementById('preferred-payment');
  if (!preferredPaymentElement) return;
  preferredPaymentElement.dataset.vendorField = fieldName;
}

function renderApprovalRequired(value) {
  const container = document.getElementById('approval-required');
  if (!container) return;

  const fieldName = resolveApprovalFieldName();
  const currentValue = vendorData[fieldName] ?? value;
  const isChecked = Boolean((currentValue || '').toString().trim());

  container.innerHTML = `
    <label class="checkbox-toggle-label" title="PO Approval Required">
      <input id="approval-required-input" type="checkbox" ${isChecked ? 'checked' : ''} />
      <span>PO Approval Required</span>
    </label>
  `;

  const checkbox = document.getElementById('approval-required-input');
  if (!checkbox) return;

  checkbox.addEventListener('change', () => {
    const oldValue = (vendorData[fieldName] || '').toString();
    const newValue = checkbox.checked ? 'PO Approval Required' : '';

    vendorData[fieldName] = newValue;

    callFileMakerScript(FM_SCRIPT_NAME, {
      mode: 'edit',
      scope: 'vendor',
      id: vendorData._ID || '',
      field: fieldName,
      value: newValue,
      oldValue
    });
  });
}

function renderWePromoMembership(value) {
  const container = document.getElementById('wepromo-membership');
  if (!container) return;

  const normalized = (value || '').toString().trim().toLowerCase();
  const yesChecked = normalized === 'yes';
  const noChecked = normalized === 'no';

  container.innerHTML = `
    <div class="checkbox-stack">
      <label class="checkbox-toggle-label"><input id="wepromo-yes" type="checkbox" ${yesChecked ? 'checked' : ''} /><span>Yes</span></label>
      <label class="checkbox-toggle-label"><input id="wepromo-no" type="checkbox" ${noChecked ? 'checked' : ''} /><span>No</span></label>
    </div>
  `;

  const yesCheckbox = document.getElementById('wepromo-yes');
  const noCheckbox = document.getElementById('wepromo-no');
  if (!yesCheckbox || !noCheckbox) return;

  yesCheckbox.addEventListener('change', () => {
    if (yesCheckbox.checked) {
      noCheckbox.checked = false;
    }

    updateWePromoFromCheckboxes(yesCheckbox.checked, noCheckbox.checked);
  });

  noCheckbox.addEventListener('change', () => {
    if (noCheckbox.checked) {
      yesCheckbox.checked = false;
    }

    updateWePromoFromCheckboxes(yesCheckbox.checked, noCheckbox.checked);
  });
}

function updateWePromoFromCheckboxes(yesChecked, noChecked) {
  const oldValue = (vendorData.WePromo || '').toString();
  let newValue = '';

  if (yesChecked) {
    newValue = 'Yes';
  } else if (noChecked) {
    newValue = 'No';
  }

  if (newValue === oldValue) {
    return;
  }

  vendorData.WePromo = newValue;

  callFileMakerScript(FM_SCRIPT_NAME, {
    mode: 'edit',
    scope: 'vendor',
    id: vendorData._ID || '',
    field: 'WePromo',
    value: newValue,
    oldValue
  });
}

function renderPromoEQPMembership(value) {
  const container = document.getElementById('promoeqp-membership');
  if (!container) return;

  const normalized = (value || '').toString().trim().toLowerCase();
  const yesChecked = normalized === 'yes';
  const noChecked = normalized === 'no';

  container.innerHTML = `
    <div class="checkbox-stack">
      <label class="checkbox-toggle-label"><input id="promoeqp-yes" type="checkbox" ${yesChecked ? 'checked' : ''} /><span>Yes</span></label>
      <label class="checkbox-toggle-label"><input id="promoeqp-no" type="checkbox" ${noChecked ? 'checked' : ''} /><span>No</span></label>
    </div>
  `;

  const yesCheckbox = document.getElementById('promoeqp-yes');
  const noCheckbox = document.getElementById('promoeqp-no');
  if (!yesCheckbox || !noCheckbox) return;

  yesCheckbox.addEventListener('change', () => {
    if (yesCheckbox.checked) {
      noCheckbox.checked = false;
    }

    updatePromoEQPFromCheckboxes(yesCheckbox.checked, noCheckbox.checked);
  });

  noCheckbox.addEventListener('change', () => {
    if (noCheckbox.checked) {
      yesCheckbox.checked = false;
    }

    updatePromoEQPFromCheckboxes(yesCheckbox.checked, noCheckbox.checked);
  });
}

function updatePromoEQPFromCheckboxes(yesChecked, noChecked) {
  const oldValue = (vendorData.PromoEQP || '').toString();
  let newValue = '';

  if (yesChecked) {
    newValue = 'Yes';
  } else if (noChecked) {
    newValue = 'No';
  }

  if (newValue === oldValue) {
    return;
  }

  vendorData.PromoEQP = newValue;

  callFileMakerScript(FM_SCRIPT_NAME, {
    mode: 'edit',
    scope: 'vendor',
    id: vendorData._ID || '',
    field: 'PromoEQP',
    value: newValue,
    oldValue
  });
}

function resolveApprovalFieldName() {
  if (Object.prototype.hasOwnProperty.call(vendorData, 'POApprovalRequired')) {
    return 'POApprovalRequired';
  }

  return 'ApprovalRequired';
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (!element) return;
  const text = (value || '').toString().trim();
  element.textContent = text || '—';
}

function formatMultiline(value) {
  return (value || '').toString().replace(/\r\n|\r|\n/g, '\n').trim();
}

function handleNewRow() {
  const sortValue = getTopSortValue();

  const newContact = {
    AccountingEmail: '',
    AccountingName: '',
    AccountingPhone: '',
    SalesDepartment: '',
    [SORT_FIELD]: sortValue,
    _ID: generateUUID()
  };

  contactsData.unshift(newContact);
  renderContacts(contactsData);

  callFileMakerScript(FM_SCRIPT_NAME, {
    mode: 'new',
    id: newContact._ID,
    sort: sortValue,
    vendorId: vendorData._ID || ''
  });
}

// New contacts land above everything else, so they take a sort value one below
// the current minimum. That leaves every other row's SortOrder untouched.
function getTopSortValue() {
  const values = contactsData
    .map((contact) => parseSortValue(contact[SORT_FIELD]))
    .filter((value) => value !== null);

  if (!values.length) {
    return 0;
  }

  return Math.min(...values) - 1;
}

function parseSortValue(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

// Rows without a SortOrder (contacts created before the field existed) keep
// their incoming order and sit after the ones that do have a value.
function sortContacts(contacts) {
  return contacts
    .map((contact, index) => ({ contact, index }))
    .sort((a, b) => {
      const aSort = parseSortValue(a.contact[SORT_FIELD]);
      const bSort = parseSortValue(b.contact[SORT_FIELD]);

      if (aSort === null && bSort === null) {
        return a.index - b.index;
      }

      if (aSort === null) {
        return 1;
      }

      if (bSort === null) {
        return -1;
      }

      if (aSort !== bSort) {
        return aSort - bSort;
      }

      return a.index - b.index;
    })
    .map((entry) => entry.contact);
}

function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const randomValue = (Math.random() * 16) | 0;
    const variant = character === 'x' ? randomValue : (randomValue & 0x3) | 0x8;
    return variant.toString(16);
  });
}

function renderContacts(contacts) {
  const tbody = document.getElementById('table-body');
  const table = document.getElementById('line-items-table');
  const emptyState = document.getElementById('empty-state');

  if (!contacts || contacts.length === 0) {
    tbody.innerHTML = '';
    table.style.display = 'none';
    emptyState.style.display = 'block';
    return;
  }

  table.style.display = 'table';
  emptyState.style.display = 'none';

  tbody.innerHTML = contacts
    .map(
      (contact) => `
      <tr data-id="${escapeAttribute(contact._ID)}">
        <td class="col-drag">
          <span class="drag-handle" title="Drag to reorder" role="button" aria-label="Drag to reorder contact">⣿</span>
        </td>
        <td class="col-name editable" contenteditable="true" data-field="AccountingName">${escapeHtml(contact.AccountingName || '')}</td>
        <td class="col-department editable" contenteditable="true" data-field="SalesDepartment">${escapeHtml(contact.SalesDepartment || '')}</td>
        <td class="col-phone editable" contenteditable="true" data-field="AccountingPhone">${escapeHtml(contact.AccountingPhone || '')}</td>
        <td class="col-email editable" contenteditable="true" data-field="AccountingEmail">${escapeHtml(contact.AccountingEmail || '')}</td>
        <td class="col-delete">
          <button class="delete-btn" data-contact-id="${escapeAttribute(contact._ID)}" title="Delete contact">🗑</button>
        </td>
      </tr>
    `
    )
    .join('');

  setupEditableCells();
  setupDeleteButtons();
  setupRowDragging();
  adjustCellFontSizes();
}

function adjustCellFontSizes() {
  const cells = document.querySelectorAll('.line-items-table td.editable');
  cells.forEach((cell) => {
    adjustCellFontSize(cell);
  });
}

function adjustCellFontSize(cell) {
  cell.style.fontSize = '';

  if (cell.scrollWidth > cell.clientWidth) {
    let fontSize = 12;
    cell.style.fontSize = `${fontSize}px`;

    while (cell.scrollWidth > cell.clientWidth && fontSize > 8) {
      fontSize -= 0.5;
      cell.style.fontSize = `${fontSize}px`;
    }
  }
}

function setupEditableCells() {
  const editableCells = document.querySelectorAll('td.editable');

  editableCells.forEach((cell) => {
    cell.addEventListener('focus', function onFocus() {
      this.dataset.originalValue = this.textContent;
      this.classList.add('editing');
    });

    cell.addEventListener('blur', function onBlur() {
      this.classList.remove('editing');
      const newValue = this.textContent.trim();
      const originalValue = (this.dataset.originalValue || '').trim();

      if (newValue !== originalValue) {
        const row = this.closest('tr');
        const contactId = row.getAttribute('data-id');
        const fieldName = this.getAttribute('data-field');
        const editedCell = this;

        updateContactField(contactId, fieldName, newValue);

        callFileMakerScript(FM_SCRIPT_NAME, {
          mode: 'edit',
          id: contactId,
          field: fieldName,
          value: newValue,
          oldValue: originalValue,
          vendorId: vendorData._ID || ''
        });

        setTimeout(() => {
          adjustCellFontSize(editedCell);
        }, 50);
      }
    });

    cell.addEventListener('keydown', function onKeydown(event) {
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();

        const row = this.closest('tr');
        const cells = Array.from(row.querySelectorAll('td.editable'));
        const currentIndex = cells.indexOf(this);

        let nextCell;
        if (event.shiftKey && event.key === 'Tab') {
          if (currentIndex > 0) {
            nextCell = cells[currentIndex - 1];
          } else {
            const previousRow = row.previousElementSibling;
            if (previousRow) {
              const previousCells = Array.from(previousRow.querySelectorAll('td.editable'));
              nextCell = previousCells[previousCells.length - 1];
            }
          }
        } else if (currentIndex < cells.length - 1) {
          nextCell = cells[currentIndex + 1];
        } else {
          const nextRow = row.nextElementSibling;
          if (nextRow) {
            nextCell = nextRow.querySelector('td.editable');
          }
        }

        this.blur();
        if (nextCell) {
          setTimeout(() => nextCell.focus(), 10);
        }
      } else if (event.key === 'Escape') {
        this.textContent = this.dataset.originalValue;
        this.blur();
      }
    });
  });
}

// ---------------------------------------------------------------------------
// Row reordering
//
// Pointer events rather than HTML5 drag-and-drop: the latter is unreliable
// inside FileMaker web viewers, and pointer events cover mouse and touch with
// the same code path.
// ---------------------------------------------------------------------------

function setupRowDragging() {
  const handles = document.querySelectorAll('#table-body .drag-handle');

  handles.forEach((handle) => {
    handle.addEventListener('pointerdown', onDragStart);
  });
}

function onDragStart(event) {
  if (typeof event.button === 'number' && event.button !== 0) {
    return;
  }

  const handle = event.currentTarget;
  const row = handle.closest('tr');
  const tbody = document.getElementById('table-body');

  if (!row || !tbody || dragState) {
    return;
  }

  // Stops the browser turning the drag into a text selection across the
  // contenteditable cells.
  event.preventDefault();

  dragState = {
    row,
    tbody,
    pointerId: event.pointerId,
    startOrder: getRenderedOrder(tbody)
  };

  row.classList.add('dragging');
  document.body.classList.add('reordering');

  // Listeners go on the document, not the handle: re-inserting the row to move
  // it counts as removing the handle from the document, which silently drops
  // pointer capture and strands the drag after a single swap.
  document.addEventListener('pointermove', onDragMove);
  document.addEventListener('pointerup', onDragEnd);
  document.addEventListener('pointercancel', onDragEnd);
}

function onDragMove(event) {
  if (!dragState || event.pointerId !== dragState.pointerId) {
    return;
  }

  event.preventDefault();

  const { row, tbody } = dragState;
  const pointerY = event.clientY;
  const rows = Array.from(tbody.querySelectorAll('tr'));

  for (const candidate of rows) {
    if (candidate === row) {
      continue;
    }

    const rect = candidate.getBoundingClientRect();
    const midpoint = rect.top + rect.height / 2;
    const relation = candidate.compareDocumentPosition(row);
    const rowIsAfterCandidate = Boolean(relation & Node.DOCUMENT_POSITION_FOLLOWING);
    const rowIsBeforeCandidate = Boolean(relation & Node.DOCUMENT_POSITION_PRECEDING);

    if (pointerY < midpoint && rowIsAfterCandidate) {
      tbody.insertBefore(row, candidate);
      break;
    }

    if (pointerY > midpoint && rowIsBeforeCandidate) {
      tbody.insertBefore(row, candidate.nextSibling);
      break;
    }
  }

  autoScrollDuringDrag(pointerY);
}

function autoScrollDuringDrag(pointerY) {
  const container = document.querySelector('.table-container');
  if (!container) return;

  const rect = container.getBoundingClientRect();
  const threshold = 24;
  const step = 12;

  if (pointerY < rect.top + threshold) {
    container.scrollTop -= step;
  } else if (pointerY > rect.bottom - threshold) {
    container.scrollTop += step;
  }
}

function onDragEnd(event) {
  if (!dragState || event.pointerId !== dragState.pointerId) {
    return;
  }

  const { row, tbody, startOrder } = dragState;

  document.removeEventListener('pointermove', onDragMove);
  document.removeEventListener('pointerup', onDragEnd);
  document.removeEventListener('pointercancel', onDragEnd);

  row.classList.remove('dragging');
  document.body.classList.remove('reordering');
  dragState = null;

  const newOrder = getRenderedOrder(tbody);

  if (newOrder.join(' ') === startOrder.join(' ')) {
    return;
  }

  commitContactOrder(newOrder);
}

function getRenderedOrder(tbody) {
  return Array.from(tbody.querySelectorAll('tr')).map((row) => row.getAttribute('data-id'));
}

function commitContactOrder(orderedIds) {
  const byId = new Map(contactsData.map((contact) => [contact._ID, contact]));
  const reordered = [];

  orderedIds.forEach((id) => {
    const contact = byId.get(id);
    if (contact) {
      reordered.push(contact);
      byId.delete(id);
    }
  });

  // Anything the DOM did not account for keeps its existing relative order.
  contactsData.forEach((contact) => {
    if (byId.has(contact._ID)) {
      reordered.push(contact);
    }
  });

  contactsData = reordered;
  contactsData.forEach((contact, index) => {
    contact[SORT_FIELD] = index + 1;
  });

  renderContacts(contactsData);

  // One batched call rather than one per row: rapid-fire PerformScript calls
  // from a web viewer are not reliably delivered.
  callFileMakerScript(FM_SCRIPT_NAME, {
    mode: 'reorder',
    vendorId: vendorData._ID || '',
    order: contactsData.map((contact, index) => ({
      id: contact._ID,
      sort: index + 1
    }))
  });
}

function setupVendorEditableFields() {
  const editableFields = document.querySelectorAll('.vendor-editable[data-vendor-field]');

  editableFields.forEach((field) => {
    if (field.dataset.listenerAttached === 'true') {
      return;
    }

    field.dataset.listenerAttached = 'true';

    field.addEventListener('focus', function onVendorFocus() {
      this.dataset.originalValue = this.textContent === '—' ? '' : this.textContent;
      this.classList.add('editing');

      if (this.textContent === '—') {
        this.textContent = '';
      }
    });

    field.addEventListener('blur', function onVendorBlur() {
      this.classList.remove('editing');

      const fieldName = this.dataset.vendorField;
      if (!fieldName) return;

      const originalValue = (this.dataset.originalValue || '').trim();
      const newValue = normalizeEditableValue(this.innerText);

      if (newValue !== originalValue) {
        vendorData[fieldName] = newValue;

        callFileMakerScript(FM_SCRIPT_NAME, {
          mode: 'edit',
          scope: 'vendor',
          id: vendorData._ID || '',
          field: fieldName,
          value: newValue,
          oldValue: originalValue
        });
      }

      this.textContent = newValue || '—';
    });

    field.addEventListener('keydown', function onVendorKeydown(event) {
      const isMultiline = this.classList.contains('multiline') || this.classList.contains('note-content');

      if (event.key === 'Enter' && !event.shiftKey && !isMultiline) {
        event.preventDefault();
        this.blur();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        this.textContent = this.dataset.originalValue || '';
        this.blur();
      }
    });
  });
}

function normalizeEditableValue(value) {
  return (value || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\r\n|\r/g, '\n')
    .trim();
}

function setupDeleteButtons() {
  const deleteButtons = document.querySelectorAll('.delete-btn');

  deleteButtons.forEach((button) => {
    button.addEventListener('click', function onDeleteClick(event) {
      event.stopPropagation();
      const contactId = this.getAttribute('data-contact-id');

      if (confirm('Are you sure you want to delete this contact?')) {
        const index = contactsData.findIndex((contact) => contact._ID === contactId);
        if (index !== -1) {
          contactsData.splice(index, 1);
        }

        renderContacts(contactsData);

        callFileMakerScript(FM_SCRIPT_NAME, {
          mode: 'delete',
          id: contactId,
          vendorId: vendorData._ID || ''
        });
      }
    });
  });
}

function parseIncomingData(value) {
  if (value == null) {
    return null;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }

    try {
      return JSON.parse(trimmed);
    } catch (error) {
      console.error('Invalid JSON payload from FileMaker:', error);
      return null;
    }
  }

  return value;
}

function applyVendorRecord(record) {
  clearDataWarning();

  if (!record || typeof record !== 'object') {
    vendorData = createEmptyVendorData();
    contactsData = [];
  } else {
    vendorData = record;
    contactsData = sortContacts(Array.isArray(vendorData.contacts) ? [...vendorData.contacts] : []);
  }

  renderVendorDetails();
  setupVendorEditableFields();
  renderContacts(contactsData);
}

function applyVendorList(list) {
  if (Array.isArray(list)) {
    allVendors = list;
  } else {
    allVendors = [];
  }
}

function normalizeVendorListForSearch() {
  return allVendors.map((vendor) => ({
    _ID: (vendor?._ID || '').toString().trim(),
    VendorName: (vendor?.VendorName || '').toString().trim(),
    Abbreviation: (vendor?.Abbreviation || '').toString().trim(),
    raw: vendor
  }));
}

function handleVendorSearchInput() {
  const searchInput = document.getElementById('vendor-search-input');
  const searchTerm = (searchInput?.value || '').toLowerCase().trim();

  const rows = normalizeVendorListForSearch().filter((vendor) => {
    if (!searchTerm) return true;

    return (
      vendor.VendorName.toLowerCase().includes(searchTerm) ||
      vendor.Abbreviation.toLowerCase().includes(searchTerm) ||
      vendor._ID.toLowerCase().includes(searchTerm)
    );
  });

  renderVendorSearchResults(rows);
}

function renderVendorSearchResults(rows) {
  const tbody = document.getElementById('vendor-search-results');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = '<tr><td class="vendor-search-empty" colspan="2">No vendors found</td></tr>';
    return;
  }

  tbody.innerHTML = rows
    .map(
      (vendor) => `
        <tr class="vendor-search-row" data-vendor-id="${escapeAttribute(vendor._ID)}">
          <td>${escapeHtml(vendor.VendorName || '—')}</td>
          <td>${escapeHtml(vendor.Abbreviation || '—')}</td>
        </tr>
      `
    )
    .join('');

  const clickableRows = tbody.querySelectorAll('.vendor-search-row');
  clickableRows.forEach((row) => {
    row.addEventListener('click', () => {
      const vendorId = row.getAttribute('data-vendor-id');
      const selectedVendor = allVendors.find((vendor) => (vendor?._ID || '').toString() === vendorId);

      if (vendorSelectionCallbackMode === 'id') {
        callFileMakerScript(FM_SCRIPT_NAME, {
          mode: 'selectVendorById',
          vendorId
        });
      } else {
        callFileMakerScript(FM_SCRIPT_NAME, {
          mode: 'selectVendor',
          vendor: selectedVendor || { _ID: vendorId }
        });
      }

      closeVendorSearchModal();
    });
  });
}

function openVendorSearchModal() {
  const modal = document.getElementById('vendor-search-modal');
  const searchInput = document.getElementById('vendor-search-input');

  if (!modal) return;
  modal.classList.remove('hidden');
  handleVendorSearchInput();

  if (searchInput) {
    searchInput.focus();
    searchInput.select();
  }
}

function closeVendorSearchModal() {
  const modal = document.getElementById('vendor-search-modal');
  if (!modal) return;
  modal.classList.add('hidden');
}

window.openVendorSearchModal = function openVendorSearchModalFromFM() {
  openVendorSearchModal();
  return true;
};

window.closeVendorSearchModal = function closeVendorSearchModalFromFM() {
  closeVendorSearchModal();
  return true;
};

window.loadVendorDataFromFM = function loadVendorDataFromFM(parameter1, parameter2) {
  const parsedRecord = parseIncomingData(parameter1);
  const parsedList = parseIncomingData(parameter2);

  if (Array.isArray(parsedRecord)) {
    applyVendorRecord(parsedRecord[0]);
  } else {
    applyVendorRecord(parsedRecord);
  }

  applyVendorList(parsedList);
  return true;
};

window.loadVendorData = window.loadVendorDataFromFM;

window.setVendorSelectionCallbackMode = function setVendorSelectionCallbackMode(mode) {
  const normalized = (mode || '').toString().trim().toLowerCase();
  vendorSelectionCallbackMode = normalized === 'id' ? 'id' : 'full';
  return vendorSelectionCallbackMode;
};

window.setVendorSelectionByIdOnly = function setVendorSelectionByIdOnly(enabled) {
  vendorSelectionCallbackMode = enabled ? 'id' : 'full';
  return vendorSelectionCallbackMode;
};

function updateContactField(contactId, fieldName, newValue) {
  const contact = contactsData.find((record) => record._ID === contactId);
  if (contact) {
    contact[fieldName] = newValue;
  }
}

function escapeHtml(value) {
  return value
    .toString()
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeAttribute(value) {
  return escapeHtml(value || '');
}

function showError(message) {
  const container = document.querySelector('.contacts-panel');
  if (!container) return;

  let error = document.getElementById('vendor-data-warning');
  if (!error) {
    error = document.createElement('div');
    error.id = 'vendor-data-warning';
    error.className = 'error-message';
    container.prepend(error);
  }

  error.className = 'error-message';
  error.textContent = message;
}

function clearDataWarning() {
  const warning = document.getElementById('vendor-data-warning');
  if (warning) {
    warning.remove();
  }
}

window.flushPendingChanges = function flushPendingChanges() {
  try {
    const activeElement = document.activeElement;

    if (
      activeElement &&
      (activeElement.classList.contains('editable') || activeElement.classList.contains('vendor-editable'))
    ) {
      activeElement.blur();
      return true;
    }

    return false;
  } catch (error) {
    console.error('Error flushing pending changes:', error);
    return false;
  }
};

function callFileMakerScript(scriptName, parameters) {
  try {
    const paramJSON = JSON.stringify(parameters);

    if (window.FileMaker) {
      window.FileMaker.PerformScript(scriptName, paramJSON);
    } else {
      console.log('FileMaker not available. Would call script:', scriptName, 'with params:', parameters);
    }
  } catch (error) {
    console.error('Error calling FileMaker script:', error);
  }
}
