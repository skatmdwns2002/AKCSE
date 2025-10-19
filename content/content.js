// This runs on the webpage itself
let geminiAPI;
let describer;
let translator;
const processedFields = new Set();
geminiApiKey = 'AIzaSyARqODr8NOKRE2DREOeFYXwJS4n_ALIXMA';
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

// Add visual indicator
function addActiveIndicator() {
  const indicator = document.createElement('div');
  indicator.id = 'ircc-helper-indicator';
  indicator.innerHTML = '🍁 IRCC Helper Active';
  indicator.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    padding: 10px 16px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 600;
    z-index: 9999;
    box-shadow: 0 4px 12px rgba(0,0,0,0.2);
    animation: slideIn 0.3s ease-out;
  `;
  
  const style = document.createElement('style');
  style.textContent = `
    @keyframes slideIn {
      from {
        transform: translateX(400px);
        opacity: 0;
      }
      to {
        transform: translateX(0);
        opacity: 1;
      }
    }
  `;
  document.head.appendChild(style);
  document.body.appendChild(indicator);
  
  setTimeout(() => {
    indicator.style.transition = 'opacity 0.3s';
    indicator.style.opacity = '0';
    setTimeout(() => indicator.remove(), 300);
  }, 3000);
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'autoFill') {
    autoFillForm();
    sendResponse({ success: true });
  } else if (request.action === 'translate') {
    translateText(request.text).then(translation => {
      sendResponse({ translation });
    });
    return true; // Keep channel open for async response
  }
});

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
    // Highlight the field's container div
    const container = field.closest('div');
    if (container) {
      container.classList.add('study-permit-helper-highlight');
      
      // Remove highlight after 5 seconds
      setTimeout(() => {
        container.classList.remove('study-permit-helper-highlight');
      }, 5000);
    }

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

    /* Highlight for form field container div */
    .study-permit-helper-highlight {
      animation: pulseRed 0.6s ease-in-out infinite;
      border: 2px solid #ff4444 !important;
      border-radius: 4px !important;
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

    @keyframes pulseRed {
      0%, 100% {
        background-color: rgba(255, 68, 68, 0.1);
        box-shadow: 0 0 0 0 rgba(255, 68, 68, 0.4);
      }
      50% {
        background-color: rgba(255, 68, 68, 0.2);
        box-shadow: 0 0 10px 3px rgba(255, 68, 68, 0.3);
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