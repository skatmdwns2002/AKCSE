// This runs on the webpage itself
let geminiAPI;
let describer;
let translator;
const processedFields = new Set();

// Initialize when content script loads
async function initExtension() {
  const { geminiApiKey } = await chrome.storage.sync.get('geminiApiKey');
  if (!geminiApiKey) {
    console.warn('Study Permit Helper: API key not configured');
    return;
  }

  geminiAPI = new GeminiAPI(geminiApiKey);
  describer = new FieldDescriber(geminiAPI);
  translator = new TextTranslator(geminiAPI);

  // Find all form fields and add hover listeners
  setupFormFieldListeners();

  // Listen for dynamically added fields
  observeNewFields();
}

function setupFormFieldListeners() {
  const fields = document.querySelectorAll('input, textarea, select');
  fields.forEach(field => {
    if (processedFields.has(field)) return;
    
    field.addEventListener('focus', (e) => handleFieldFocus(e.target));
    field.addEventListener('mouseenter', (e) => handleFieldFocus(e.target));
    processedFields.add(field);
  });
}

async function handleFieldFocus(field) {
  // Don't show description twice
  if (field.hasAttribute('data-description-added')) return;

  try {
    const description = await describer.describeField(field);
    injectDescriptionBelowField(field, description);
    field.setAttribute('data-description-added', 'true');
  } catch (error) {
    console.error('Error generating description:', error);
  }
}

function injectDescriptionBelowField(field, description) {
  // Create description container
  const descriptionBox = document.createElement('div');
  descriptionBox.className = 'study-permit-helper-description';
  descriptionBox.innerHTML = `
    <div class="helper-box">
      <span class="helper-icon">ℹ️</span>
      <p>${escapeHtml(description)}</p>
      <button class="close-helper">✕</button>
    </div>
  `;

  // Close button functionality
  descriptionBox.querySelector('.close-helper').addEventListener('click', () => {
    descriptionBox.remove();
    field.removeAttribute('data-description-added');
  });

  // Insert after field
  field.parentNode.insertBefore(descriptionBox, field.nextSibling);

  // Auto-remove after 10 seconds
  setTimeout(() => descriptionBox.remove(), 10000);
}

function observeNewFields() {
  const observer = new MutationObserver(() => {
    setupFormFieldListeners();
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Add styles to page
function injectStyles() {
  const style = document.createElement('style');
  style.textContent = `
    .study-permit-helper-description {
      margin: 8px 0;
      animation: slideIn 0.3s ease-out;
    }

    .helper-box {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 12px 14px;
      border-radius: 6px;
      font-size: 14px;
      line-height: 1.4;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }

    .helper-icon {
      font-size: 16px;
      flex-shrink: 0;
    }

    .helper-box p {
      margin: 0;
      flex: 1;
    }

    .close-helper {
      background: rgba(255, 255, 255, 0.3);
      border: none;
      color: white;
      cursor: pointer;
      padding: 0;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
      flex-shrink: 0;
      transition: background 0.2s;
    }

    .close-helper:hover {
      background: rgba(255, 255, 255, 0.5);
    }

    @keyframes slideIn {
      from {
        opacity: 0;
        transform: translateY(-10px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
  `;
  document.head.appendChild(style);
}

// Start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    injectStyles();
    initExtension();
  });
} else {
  injectStyles();
  initExtension();
}
