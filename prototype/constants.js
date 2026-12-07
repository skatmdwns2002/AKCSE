// Popup script for IRCC Helper extension

document.addEventListener('DOMContentLoaded', initializePopup);

async function initializePopup() {
  await loadSettings();
  attachEventListeners();
}

// Load saved settings
async function loadSettings() {
  const settings = await chrome.storage.sync.get([
    'extensionEnabled',
    'translationEnabled',
    'descriptionEnabled',
    'autofillEnabled',
    'countryHighlightEnabled',
    'apiKey',
    'personalInfo'
  ]);

  // Set toggle states
  document.getElementById('mainToggle').checked = settings.extensionEnabled !== false;
  document.getElementById('translationToggle').checked = settings.translationEnabled !== false;
  document.getElementById('descriptionToggle').checked = settings.descriptionEnabled === true;
  document.getElementById('autofillToggle').checked = settings.autofillEnabled !== false;
  document.getElementById('countryHighlightToggle').checked = settings.countryHighlightEnabled !== false;

  // Update settings content visibility
  updateSettingsVisibility(settings.extensionEnabled !== false);

  // Load API key (masked)
  if (settings.apiKey) {
    document.getElementById('apiKey').value = '••••••••••••••••';
    document.getElementById('apiKey').dataset.saved = 'true';
  }

  // Load personal information
  if (settings.personalInfo) {
    const info = settings.personalInfo;
    document.getElementById('firstName').value = info.firstName || '';
    document.getElementById('middleName').value = info.middleName || '';
    document.getElementById('lastName').value = info.lastName || '';
    document.getElementById('dateOfBirth').value = info.dateOfBirth || '';
    document.getElementById('email').value = info.email || '';
    document.getElementById('phone').value = info.phone || '';
    document.getElementById('address').value = info.address || '';
    document.getElementById('city').value = info.city || '';
    document.getElementById('postalCode').value = info.postalCode || '';
  }
}

// Attach event listeners
function attachEventListeners() {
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

// Handle main toggle
async function handleMainToggle(event) {
  const enabled = event.target.checked;
  await chrome.storage.sync.set({ extensionEnabled: enabled });
  
  updateSettingsVisibility(enabled);
  
  // Notify content scripts
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { action: 'toggleExtension', enabled });
  }

  showStatus(enabled ? 'Extension enabled' : 'Extension disabled', 'success');
}

// Update settings content visibility
function updateSettingsVisibility(visible) {
  const content = document.getElementById('settingsContent');
  content.style.display = visible ? 'block' : 'none';
}

// Handle feature toggles
async function handleFeatureToggle(event) {
  const toggleId = event.target.id;
  const enabled = event.target.checked;
  
  const settingMap = {
    translationToggle: 'translationEnabled',
    descriptionToggle: 'descriptionEnabled',
    autofillToggle: 'autofillEnabled',
    countryHighlightToggle: 'countryHighlightEnabled'
  };

  const settingKey = settingMap[toggleId];
  await chrome.storage.sync.set({ [settingKey]: enabled });

  // Notify content scripts
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { 
      action: 'updateFeature', 
      feature: settingKey, 
      enabled 
    });
  }

  const featureName = event.target.nextElementSibling.nextElementSibling.textContent;
  showStatus(`${featureName} ${enabled ? 'enabled' : 'disabled'}`, 'success');
}

// Save API key
async function saveApiKey() {
  const apiKeyInput = document.getElementById('apiKey');
  const apiKey = apiKeyInput.value.trim();

  if (!apiKey || apiKey === '••••••••••••••••') {
    showStatus('Please enter a valid API key', 'error');
    return;
  }

  // Basic validation
  if (apiKey.length < 20) {
    showStatus('API key seems invalid', 'error');
    return;
  }

  await chrome.storage.sync.set({ apiKey });
  
  apiKeyInput.value = '••••••••••••••••';
  apiKeyInput.type = 'password';
  apiKeyInput.dataset.saved = 'true';
  
  showStatus('API key saved successfully', 'success');
}

// Save personal information
async function savePersonalInfo() {
  const personalInfo = {
    firstName: document.getElementById('firstName').value.trim(),
    middleName: document.getElementById('middleName').value.trim(),
    lastName: document.getElementById('lastName').value.trim(),
    dateOfBirth: document.getElementById('dateOfBirth').value,
    email: document.getElementById('email').value.trim(),
    phone: document.getElementById('phone').value.trim(),
    address: document.getElementById('address').value.trim(),
    city: document.getElementById('city').value.trim(),
    postalCode: document.getElementById('postalCode').value.trim()
  };

  // Basic validation
  if (!personalInfo.firstName || !personalInfo.lastName) {
    showStatus('First name and last name are required', 'error');
    return;
  }

  await chrome.storage.sync.set({ personalInfo });
  showStatus('Personal information saved successfully', 'success');
}

// Show status message
function showStatus(message, type) {
  const statusDiv = document.getElementById('statusMessage');
  statusDiv.textContent = message;
  statusDiv.className = `status-message ${type}`;
  
  setTimeout(() => {
    statusDiv.style.display = 'none';
  }, 3000);
}