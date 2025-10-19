// Autofill content script - Automatically fills personal information

class AutofillHandler {
  constructor() {
    this.enabled = true;
    this.personalInfo = null;
    this.processedFields = new Set();
  }

  async initialize() {
    const settings = await chrome.storage.sync.get(['autofillEnabled', 'personalInfo']);
    this.enabled = settings.autofillEnabled !== false;
    this.personalInfo = settings.personalInfo || null;

    if (this.enabled && this.personalInfo) {
      this.addAutofillButtons();
      this.observeNewFields();
    }
  }

  addAutofillButtons() {
    // Add autofill button to forms
    const forms = document.querySelectorAll('form');
    
    forms.forEach(form => {
      if (form.querySelector('.ircc-autofill-btn')) return; // Already added
      
      const button = this.createAutofillButton();
      
      // Try to insert at the top of the form
      if (form.firstElementChild) {
        form.insertBefore(button, form.firstElementChild);
      } else {
        form.appendChild(button);
      }
    });

    // Also scan for individual fillable fields
    this.scanAndMarkFields();
  }

  createAutofillButton() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ircc-autofill-btn';
    button.innerHTML = '⚡ Auto-fill My Information';
    button.style.cssText = `
      display: block;
      width: 100%;
      max-width: 300px;
      margin: 20px auto;
      padding: 12px 20px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      border: none;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 4px 12px rgba(102, 126, 234, 0.3);
      transition: all 0.2s;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `;

    button.addEventListener('mouseenter', () => {
      button.style.transform = 'translateY(-2px)';
      button.style.boxShadow = '0 6px 16px rgba(102, 126, 234, 0.4)';
    });

    button.addEventListener('mouseleave', () => {
      button.style.transform = 'translateY(0)';
      button.style.boxShadow = '0 4px 12px rgba(102, 126, 234, 0.3)';
    });

    button.addEventListener('click', () => {
      const filledCount = this.fillForm();
      
      button.innerHTML = `✓ Filled ${filledCount} field${filledCount !== 1 ? 's' : ''}!`;
      button.style.background = '#28a745';
      
      setTimeout(() => {
        button.innerHTML = '⚡ Auto-fill My Information';
        button.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
      }, 3000);
    });

    return button;
  }

  fillForm() {
    if (!this.personalInfo) {
      alert('Please set your personal information in the extension popup first!');
      return 0;
    }

    let filledCount = 0;
    const fields = this.findFillableFields();

    fields.forEach(({ field, type }) => {
      const value = this.personalInfo[type];
      if (value && !field.value) { // Only fill if empty
        this.fillField(field, value);
        filledCount++;
      }
    });

    return filledCount;
  }

  findFillableFields() {
    const fields = [];
    const inputs = document.querySelectorAll('input[type="text"], input[type="email"], input[type="tel"], input[type="date"], textarea');

    inputs.forEach(input => {
      const fieldType = this.identifyFieldType(input);
      if (fieldType) {
        fields.push({ field: input, type: fieldType });
      }
    });

    return fields;
  }

  identifyFieldType(field) {
    const id = field.id?.toLowerCase() || '';
    const name = field.name?.toLowerCase() || '';
    const placeholder = field.placeholder?.toLowerCase() || '';
    const label = this.getFieldLabel(field)?.toLowerCase() || '';
    const ariaLabel = field.getAttribute('aria-label')?.toLowerCase() || '';

    const combined = `${id} ${name} ${placeholder} ${label} ${ariaLabel}`;

    // Check against patterns
    for (const [fieldType, patterns] of Object.entries(FORM_FIELD_PATTERNS)) {
      if (patterns.some(pattern => combined.includes(pattern))) {
        return fieldType;
      }
    }

    // Special handling for email
    if (field.type === 'email') {
      return 'email';
    }

    // Special handling for tel
    if (field.type === 'tel') {
      return 'phone';
    }

    // Special handling for date
    if (field.type === 'date') {
      return 'dateOfBirth';
    }

    return null;
  }

  getFieldLabel(field) {
    // Try to find associated label
    const id = field.id;
    if (id) {
      const label = document.querySelector(`label[for="${id}"]`);
      if (label) return label.textContent;
    }

    // Look for nearby label
    let current = field.parentElement;
    for (let i = 0; i < 3 && current; i++) {
      const label = current.querySelector('label');
      if (label) return label.textContent;
      
      // Check for text content directly in parent
      const textContent = Array.from(current.childNodes)
        .filter(node => node.nodeType === 3) // Text nodes
        .map(node => node.textContent.trim())
        .join(' ');
      
      if (textContent.length > 0) return textContent;
      
      current = current.parentElement;
    }

    return '';
  }

  fillField(field, value) {
    // Set the value
    field.value = value;
    
    // Trigger events to ensure the page recognizes the change
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    field.dispatchEvent(new Event('blur', { bubbles: true }));

    // Add visual feedback
    const originalBorder = field.style.border;
    field.style.border = '2px solid #28a745';
    field.style.transition = 'border 0.3s';
    
    setTimeout(() => {
      field.style.border = originalBorder;
    }, 1500);
  }

  scanAndMarkFields() {
    const fields = this.findFillableFields();

    fields.forEach(({ field, type }) => {
      if (this.processedFields.has(field)) return;

      // Add a small indicator icon
      this.addFieldIndicator(field, type);
      this.processedFields.add(field);
    });
  }

  addFieldIndicator(field, type) {
    // Check if field already has indicator
    if (field.dataset.irccAutofill) return;
    
    field.dataset.irccAutofill = type;

    const wrapper = field.parentElement;
    if (!wrapper) return;

    const indicator = document.createElement('span');
    indicator.className = 'ircc-autofill-indicator';
    indicator.innerHTML = '⚡';
    indicator.title = 'Click to auto-fill';
    indicator.style.cssText = `
      position: absolute;
      right: 8px;
      top: 50%;
      transform: translateY(-50%);
      font-size: 16px;
      cursor: pointer;
      opacity: 0.5;
      transition: opacity 0.2s;
      z-index: 10;
    `;

    indicator.addEventListener('mouseenter', () => {
      indicator.style.opacity = '1';
    });

    indicator.addEventListener('mouseleave', () => {
      indicator.style.opacity = '0.5';
    });

    indicator.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      
      if (this.personalInfo && this.personalInfo[type]) {
        this.fillField(field, this.personalInfo[type]);
        indicator.innerHTML = '✓';
        setTimeout(() => {
          indicator.innerHTML = '⚡';
        }, 2000);
      }
    });

    // Make wrapper relative if not already
    const wrapperStyle = window.getComputedStyle(wrapper);
    if (wrapperStyle.position === 'static') {
      wrapper.style.position = 'relative';
    }

    wrapper.appendChild(indicator);
  }

  observeNewFields() {
    // Watch for dynamically added form fields
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.addedNodes.length) {
          mutation.addedNodes.forEach(node => {
            if (node.nodeType === 1) { // Element node
              // Check if it's an input
              if (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA') {
                const fieldType = this.identifyFieldType(node);
                if (fieldType && !this.processedFields.has(node)) {
                  this.addFieldIndicator(node, fieldType);
                  this.processedFields.add(node);
                }
              } else {
                // Check for inputs within added node
                const inputs = node.querySelectorAll?.('input, textarea');
                inputs?.forEach(input => {
                  const fieldType = this.identifyFieldType(input);
                  if (fieldType && !this.processedFields.has(input)) {
                    this.addFieldIndicator(input, fieldType);
                    this.processedFields.add(input);
                  }
                });
              }

              // Check for new forms
              if (node.tagName === 'FORM' && !node.querySelector('.ircc-autofill-btn')) {
                const button = this.createAutofillButton();
                if (node.firstElementChild) {
                  node.insertBefore(button, node.firstElementChild);
                } else {
                  node.appendChild(button);
                }
              }
            }
          });
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }

  async updatePersonalInfo() {
    const settings = await chrome.storage.sync.get(['personalInfo']);
    this.personalInfo = settings.personalInfo || null;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    
    if (!enabled) {
      // Remove autofill buttons and indicators
      document.querySelectorAll('.ircc-autofill-btn').forEach(btn => btn.remove());
      document.querySelectorAll('.ircc-autofill-indicator').forEach(ind => ind.remove());
      this.processedFields.clear();
    } else if (this.personalInfo) {
      this.addAutofillButtons();
    }
  }
}

// Initialize autofill handler
let autofillHandler;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    autofillHandler = new AutofillHandler();
    autofillHandler.initialize();
  });
} else {
  autofillHandler = new AutofillHandler();
  autofillHandler.initialize();
}