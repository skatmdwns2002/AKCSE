// ============= popup.js =============
// Initialize
let geminiAPI;
let translator;
let describer;
document.addEventListener('DOMContentLoaded', initializePopup);

async function initializePopup() {
  await loadSettings();
  attachEventListeners();
}


// Attach event listeners
function addEventListener() {
  // Main toggle
  document.getElementById('mainToggle').addEventListener('change', handleMainToggle);

  // Feature toggles
  document.getElementById('translationToggle').addEventListener('change', handleFeatureToggle);
  document.getElementById('descriptionToggle').addEventListener('change', handleFeatureToggle);
  document.getElementById('autofillToggle').addEventListener('change', handleFeatureToggle);
  document.getElementById('countryHighlightToggle').addEventListener('change', handleFeatureToggle);

  // Save buttons
  document.getElementById('saveApiKey').addEventListener('click', saveApiKey);
  document.getElementById('savePersonalInfo').addEventListener('click', savePersonalInfo);

  // Quick links
  document.getElementById('dliPortalBtn').addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://www.canada.ca/en/immigration-refugees-citizenship/corporate/partners-service-providers/dli-portal.html' });
  });

  document.getElementById('irccMainBtn').addEventListener('click', () => {
    chrome.tabs.create({ url: 'https://www.canada.ca/en/immigration-refugees-citizenship.html' });
  });

  // Clear API key placeholder on focus
  const apiKeyInput = document.getElementById('apiKey');
  apiKeyInput.addEventListener('focus', () => {
    if (apiKeyInput.dataset.saved === 'true') {
      apiKeyInput.value = '';
      apiKeyInput.type = 'text';
    }
  });
}

geminiAPI = new GeminiAPI(geminiApiKey);
translator = new PageTranslator(geminiAPI);
describer = new PageDescriber(geminiAPI);

// UI Event listeners
document.getElementById('translateBtn').addEventListener('click', handleTranslate);
document.getElementById('describeBtn').addEventListener('click', handleDescribe);
document.getElementById('langSelect').addEventListener('change', (e) => {
  translator.targetLanguage = e.target.value;
});

async function handleTranslate() {
  const btn = document.getElementById('translateBtn');
  const output = document.getElementById('output');
  
  try {
    btn.disabled = true;
    btn.textContent = 'Translating...';
    output.textContent = 'Processing...';
    
    const result = await translator.translatePage();
    output.textContent = result;
  } catch (error) {
    output.textContent = `Error: ${error.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Translate Page';
  }
}

async function handleDescribe() {
  const btn = document.getElementById('describeBtn');
  const output = document.getElementById('output');
  
  try {
    btn.disabled = true;
    btn.textContent = 'Describing...';
    output.textContent = 'Processing...';
    
    const result = await describer.describeCurrentPage();
    output.textContent = result;
  } catch (error) {
    output.textContent = `Error: ${error.message}`;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Describe Page';
  }
}