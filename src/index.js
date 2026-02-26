// Hard-coded contact data from lineData.json
const contactsData = [];

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  hideLoadingState();
  
  // Load and render the hard-coded data
  renderContacts(contactsData);
});

// Hide loading state
function hideLoadingState() {
  const loadingState = document.getElementById('loading-state');
  loadingState.style.display = 'none';
}

// Setup event listeners
function setupEventListeners() {
  const newRowBtn = document.getElementById('new-row-btn');
  
  if (newRowBtn) {
    newRowBtn.addEventListener('click', handleNewRow);
  }
}

// Handle new row creation
function handleNewRow() {
  const newContact = {
    AccountingEmail: "",
    AccountingName: "",
    AccountingPhone: "",
    SalesDepartment: "",
    _ID: generateUUID()
  };
  
  contactsData.unshift(newContact);
  renderContacts(contactsData);
  
  // Call FileMaker script
  callFileMakerScript('Manage: Vendor Contacts', {
    mode: 'new',
    id: newContact._ID
  });
}

// Generate UUID
function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// Render contacts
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
  
  tbody.innerHTML = contacts.map(contact => `
    <tr data-id="${contact._ID}">
      <td class="col-name editable" contenteditable="true" data-field="AccountingName">${contact.AccountingName || ''}</td>
      <td class="col-department editable" contenteditable="true" data-field="SalesDepartment">${contact.SalesDepartment || ''}</td>
      <td class="col-phone editable" contenteditable="true" data-field="AccountingPhone">${contact.AccountingPhone || ''}</td>
      <td class="col-email editable" contenteditable="true" data-field="AccountingEmail">${contact.AccountingEmail || ''}</td>
      <td class="col-delete">
        <button class="delete-btn" data-contact-id="${contact._ID}" title="Delete contact">🗑️</button>
      </td>
    </tr>
  `).join('');
  
  // Setup editable cell listeners
  setupEditableCells();
  
  // Setup delete button listeners
  setupDeleteButtons();
  
  // Adjust font sizes for overflow
  adjustCellFontSizes();
}

// Adjust font sizes for cells with overflow
function adjustCellFontSizes() {
  const cells = document.querySelectorAll('.line-items-table td');
  
  cells.forEach(cell => {
    adjustCellFontSize(cell);
  });
}

// Adjust font size for a single cell
function adjustCellFontSize(cell) {
  // Reset font size first
  cell.style.fontSize = '';
  
  // Check if content overflows
  if (cell.scrollWidth > cell.clientWidth) {
    let fontSize = 12; // Start with default
    cell.style.fontSize = fontSize + 'px';
    
    // Reduce font size until it fits or reaches minimum
    while (cell.scrollWidth > cell.clientWidth && fontSize > 8) {
      fontSize -= 0.5;
      cell.style.fontSize = fontSize + 'px';
    }
  }
}

// Setup editable cells
function setupEditableCells() {
  const editableCells = document.querySelectorAll('td.editable');
  
  editableCells.forEach(cell => {
    // Store original value when starting to edit
    cell.addEventListener('focus', function() {
      this.dataset.originalValue = this.textContent;
      this.classList.add('editing');
    });
    
    // Handle when user finishes editing
    cell.addEventListener('blur', function(e) {
      this.classList.remove('editing');
      const newValue = this.textContent.trim();
      const originalValue = this.dataset.originalValue;
      
      // Only update if value actually changed
      if (newValue !== originalValue) {
        const row = this.closest('tr');
        const contactId = row.getAttribute('data-id');
        const fieldName = this.getAttribute('data-field');
        const editedCell = this;
        
        // Update the data in memory
        updateContactField(contactId, fieldName, newValue);
        
        // Call FileMaker script with the change
        callFileMakerScript('Manage: Vendor Contacts', {
          mode: 'edit',
          id: contactId,
          field: fieldName,
          value: newValue,
          oldValue: originalValue
        });
        
        // Adjust font size if content is too long
        setTimeout(() => {
          adjustCellFontSize(editedCell);
        }, 50);
        
        console.log('Updated contact:', { id: contactId, field: fieldName, value: newValue });
      }
    });
    
    // Handle Enter key to save and move to next cell
    cell.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        
        // Move to next editable cell
        const row = this.closest('tr');
        const cells = Array.from(row.querySelectorAll('td.editable'));
        const currentIndex = cells.indexOf(this);
        
        let nextCell;
        if (e.shiftKey && e.key === 'Tab') {
          // Shift+Tab: move to previous cell
          if (currentIndex > 0) {
            nextCell = cells[currentIndex - 1];
          } else {
            // Move to last cell of previous row
            const prevRow = row.previousElementSibling;
            if (prevRow) {
              const prevCells = Array.from(prevRow.querySelectorAll('td.editable'));
              nextCell = prevCells[prevCells.length - 1];
            }
          }
        } else {
          // Tab or Enter: move to next cell
          if (currentIndex < cells.length - 1) {
            nextCell = cells[currentIndex + 1];
          } else {
            // Move to first cell of next row
            const nextRow = row.nextElementSibling;
            if (nextRow) {
              nextCell = nextRow.querySelector('td.editable');
            }
          }
        }
        
        // Trigger blur to save current cell, then focus next
        this.blur();
        if (nextCell) {
          setTimeout(() => nextCell.focus(), 10);
        }
      } else if (e.key === 'Escape') {
        // Revert changes on Escape
        this.textContent = this.dataset.originalValue;
        this.blur();
      }
    });
  });
}

// Setup delete button listeners
function setupDeleteButtons() {
  const deleteButtons = document.querySelectorAll('.delete-btn');
  
  deleteButtons.forEach(button => {
    button.addEventListener('click', function(e) {
      e.stopPropagation();
      const contactId = this.getAttribute('data-contact-id');
      
      if (confirm('Are you sure you want to delete this contact?')) {
        // Remove from data array
        const index = contactsData.findIndex(c => c._ID === contactId);
        if (index !== -1) {
          contactsData.splice(index, 1);
        }
        
        // Re-render
        renderContacts(contactsData);
        
        // Call FileMaker script
        callFileMakerScript('Manage: Vendor Contacts', {
          mode: 'delete',
          id: contactId
        });
        
        console.log('Deleted contact:', contactId);
      }
    });
  });
}

// Update contact field in data
function updateContactField(contactId, fieldName, newValue) {
  const contact = contactsData.find(c => c._ID === contactId);
  if (contact) {
    contact[fieldName] = newValue;
  }
}

// Flush any pending changes (for FileMaker to call before committing)
window.flushPendingChanges = function() {
  try {
    const activeElement = document.activeElement;
    
    // Check if the active element is an editable cell
    if (activeElement && activeElement.classList.contains('editable')) {
      // Trigger blur to save the pending change
      activeElement.blur();
      console.log('Flushed pending change from editable cell');
      return true;
    }
    
    // No pending changes
    console.log('No pending changes to flush');
    return false;
  } catch (error) {
    console.error('Error flushing pending changes:', error);
    return false;
  }
};

// Call FileMaker script
function callFileMakerScript(scriptName, parameters) {
  try {
    const paramJSON = JSON.stringify(parameters);
    
    // Check if FileMaker object exists
    if (window.FileMaker) {
      window.FileMaker.PerformScript(scriptName, paramJSON);
      console.log('Called FileMaker script:', scriptName, parameters);
    } else {
      // For testing without FileMaker
      console.log('FileMaker not available. Would call script:', scriptName, 'with params:', parameters);
    }
  } catch (error) {
    console.error('Error calling FileMaker script:', error);
  }
}
