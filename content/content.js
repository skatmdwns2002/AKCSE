// IRCC-specific field mapping for common form field identifiers
const FIELD_MAPPINGS = {
    firstName: ['firstname', 'first-name', 'first_name', 'fname', 'given-name', 'givenname', 'prenom'],
    middleName: ['middlename', 'middle-name', 'middle_name', 'mname', 'deuxieme'],
    lastName: ['lastname', 'last-name', 'last_name', 'lname', 'surname', 'family-name', 'familyname', 'nom'],
    email: ['email', 'e-mail', 'emailaddress', 'email-address', 'courriel'],
    phone: ['phone', 'telephone', 'tel', 'mobile', 'phonenumber', 'phone-number', 'homephone', 'cellphone'],
    passportNumber: ['passport', 'passportnumber', 'passport-number', 'passport_number', 'passeport', 'travel-document', 'traveldocument'],
    street: ['street', 'address', 'address1', 'address-line-1', 'addressline1', 'rue', 'streetaddress'],
    city: ['city', 'town', 'locality', 'ville', 'municipality'],
    state: ['state', 'province', 'region', 'county', 'prov'],
    zipCode: ['zip', 'zipcode', 'postal', 'postalcode', 'postcode', 'postal-code', 'codepostal'],
    country: ['country', 'nationality', 'citizenship', 'countryofbirth', 'pays', 'citoyennete'],
    dateOfBirth: ['dob', 'birthdate', 'dateofbirth', 'date-of-birth', 'birth-date', 'datedenaissance']
  };
  
  // IRCC-specific country codes and names
  const IRCC_COUNTRIES = {
    'Canada': ['CAN', 'CA', 'Canada'],
    'United States': ['USA', 'US', 'United States', 'United States of America'],
    'United Kingdom': ['GBR', 'GB', 'UK', 'United Kingdom', 'Great Britain'],
    'India': ['IND', 'IN', 'India'],
    'China': ['CHN', 'CN', 'China', 'People\'s Republic of China'],
    'Philippines': ['PHL', 'PH', 'Philippines'],
    'Vietnam': ['VNM', 'VN', 'Vietnam', 'Viet Nam'],
    'Nigeria': ['NGA', 'NG', 'Nigeria'],
    'Pakistan': ['PAK', 'PK', 'Pakistan'],
    'South Korea': ['KOR', 'KR', 'South Korea', 'Korea, Republic of', 'Republic of Korea']
  };
  
  // Translation tooltip container
  let tooltipContainer = null;
  let isIRCCSite = false;
  
  // Check if we're on an IRCC website
  function checkIRCCSite() {
    const hostname = window.location.hostname;
    isIRCCSite = hostname.includes('canada.ca') || 
                 hostname.includes('cic.gc.ca') || 
                 hostname.includes('ircc.canada.ca');
    return isIRCCSite;
  }
  
  // Initialize extension
  async function init() {
    if (!checkIRCCSite()) {
      console.log('IRCC Visa Helper: Not on IRCC website');
      return;
    }
    
    console.log('IRCC Visa Helper: Initialized on IRCC website');
    
    const data = await chrome.storage.local.get(['settings']);
    
    if (data.settings?.autoTranslate) {
      observePageChanges();
      addTranslationListeners();
    }
    
    // Auto-fill on page load if enabled
    if (data.settings?.autoFill) {
      setTimeout(() => {
        autoFillCountryDropdowns();
      }, 1500);
    }
    
    // Add visual indicator that extension is active
    addActiveIndicator();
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
  
  // Auto-fill form fields
  async function autoFillForm() {
    const data = await chrome.storage.local.get(['personalInfo', 'settings']);
    
    if (!data.personalInfo || !data.settings?.autoFill) {
      alert('Please configure your personal information first in the extension popup.');
      return;
    }
    
    const info = data.personalInfo;
    const inputs = document.querySelectorAll('input, select, textarea');
    let filledCount = 0;
    
    inputs.forEach(input => {
      // Skip hidden, disabled, or readonly fields
      if (input.type === 'hidden' || input.disabled || input.readOnly) {
        return;
      }
      
      const fieldName = getFieldName(input);
      if (!fieldName) return;
      
      let value = null;
      
      // Map field name to personal info
      switch (fieldName) {
        case 'firstName':
          value = info.firstName;
          break;
        case 'middleName':
          value = info.middleName;
          break;
        case 'lastName':
          value = info.lastName;
          break;
        case 'email':
          value = info.email;
          break;
        case 'phone':
          value = info.phone;
          break;
        case 'passportNumber':
          value = info.passportNumber;
          break;
        case 'street':
          value = info.address?.street;
          break;
        case 'city':
          value = info.address?.city;
          break;
        case 'state':
          value = info.address?.state;
          break;
        case 'zipCode':
          value = info.address?.zipCode;
          break;
        case 'country':
          value = info.address?.country;
          break;
        case 'dateOfBirth':
          value = info.dateOfBirth;
          break;
      }
      
      if (value) {
        if (input.tagName === 'SELECT') {
          if (selectOptionByText(input, value)) {
            filledCount++;
            highlightField(input);
          }
        } else {
          // Handle date fields specially for IRCC format
          if (fieldName === 'dateOfBirth' && input.type === 'text') {
            value = formatDateForIRCC(value);
          }
          
          input.value = value;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
          input.dispatchEvent(new Event('blur', { bubbles: true }));
          filledCount++;
          highlightField(input);
        }
      }
    });
    
    if (filledCount > 0) {
      showNotification(`✅ Successfully filled ${filledCount} field(s)!`, 'success');
    } else {
      showNotification('⚠️ No matching fields found on this page.', 'warning');
    }
  }
  
  // Format date for IRCC (YYYY-MM-DD or DD/MM/YYYY depending on field)
  function formatDateForIRCC(dateString) {
    const date = new Date(dateString);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    
    // IRCC often uses YYYY-MM-DD format
    return `${year}-${month}-${day}`;
  }
  
  // Highlight filled field
  function highlightField(element) {
    element.style.transition = 'background-color 0.3s';
    element.style.backgroundColor = '#d4edda';
    element.style.border = '2px solid #28a745';
    
    setTimeout(() => {
      element.style.backgroundColor = '';
      element.style.border = '';
    }, 2000);
  }
  
  // Show notification
  function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: ${type === 'success' ? '#28a745' : type === 'warning' ? '#ffc107' : '#667eea'};
      color: white;
      padding: 16px 20px;
      border-radius: 8px;
      font-size: 14px;
      font-weight: 600;
      z-index: 10000;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      animation: slideInTop 0.3s ease-out;
    `;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
      notification.style.transition = 'opacity 0.3s';
      notification.style.opacity = '0';
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }
  
  // Get field name from input element
  function getFieldName(element) {
    const identifiers = [
      element.name,
      element.id,
      element.getAttribute('placeholder'),
      element.getAttribute('aria-label'),
      element.getAttribute('data-name'),
      element.getAttribute('data-field')
    ].filter(Boolean).map(s => s.toLowerCase().replace(/[\s_-]/g, ''));
    
    for (const [fieldName, patterns] of Object.entries(FIELD_MAPPINGS)) {
      for (const identifier of identifiers) {
        for (const pattern of patterns) {
          if (identifier.includes(pattern) || pattern.includes(identifier)) {
            return fieldName;
          }
        }
      }
    }
    
    // Check label text
    const label = findLabelForInput(element);
    if (label) {
      const labelText = label.textContent.toLowerCase().replace(/[\s_-]/g, '').replace(/[*:]/g, '');
      for (const [fieldName, patterns] of Object.entries(FIELD_MAPPINGS)) {
        for (const pattern of patterns) {
          if (labelText.includes(pattern)) {
            return fieldName;
          }
        }
      }
    }
    
    return null;
  }
  
  // Find label for input
  function findLabelForInput(input) {
    if (input.id) {
      const label = document.querySelector(`label[for="${input.id}"]`);
      if (label) return label;
    }
    
    const parent = input.closest('label');
    if (parent) return parent;
    
    const prevSibling = input.previousElementSibling;
    if (prevSibling && prevSibling.tagName === 'LABEL') return prevSibling;
    
    // Check parent's previous sibling
    const parentPrev = input.parentElement?.previousElementSibling;
    if (parentPrev && parentPrev.tagName === 'LABEL') return parentPrev;
    
    return null;
  }
  
  // Select option in dropdown by text
  function selectOptionByText(selectElement, text) {
    const options = Array.from(selectElement.options);
    const searchText = text.toLowerCase().trim();
    
    // First try exact match
    let match = options.find(option => 
      option.text.toLowerCase().trim() === searchText ||
      option.value.toLowerCase().trim() === searchText
    );
    
    // Then try partial match
    if (!match) {
      match = options.find(option => 
        option.text.toLowerCase().includes(searchText) ||
        option.value.toLowerCase().includes(searchText) ||
        searchText.includes(option.text.toLowerCase().trim())
      );
    }
    
    // For country fields, try IRCC country codes
    if (!match && getFieldName(selectElement) === 'country') {
      for (const [country, codes] of Object.entries(IRCC_COUNTRIES)) {
        if (codes.some(code => code.toLowerCase() === searchText)) {
          match = options.find(option =>
            codes.some(code => 
              option.text.toLowerCase().includes(code.toLowerCase()) ||
              option.value.toLowerCase().includes(code.toLowerCase())
            )
          );
          if (match) break;
        }
      }
    }
    
    if (match) {
      selectElement.value = match.value;
      selectElement.dispatchEvent(new Event('change', { bubbles: true }));
      selectElement.dispatchEvent(new Event('blur', { bubbles: true }));
      return true;
    }
    return false;
  }
  
  // Auto-fill country dropdowns
  async function autoFillCountryDropdowns() {
    const data = await chrome.storage.local.get(['personalInfo', 'settings']);
    
    if (!data.personalInfo?.address?.country || !data.settings?.autoFill) {
      return;
    }
    
    const selects = document.querySelectorAll('select');
    selects.forEach(select => {
      const fieldName = getFieldName(select);
      if (fieldName === 'country') {
        if (selectOptionByText(select, data.personalInfo.address.country)) {
          highlightField(select);
        }
      }
    });
  }
  
  // Observe page changes for dynamic content
  function observePageChanges() {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.addedNodes.length) {
          mutation.addedNodes.forEach(node => {
            if (node.nodeType === 1) { // Element node
              if (node.tagName === 'LABEL' || node.querySelector('label')) {
                // Re-add translation listeners for new labels
                setTimeout(() => addTranslationListeners(), 100);
              }
            }
          });
        }
      });
    });
    
    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }
  
  // Add translation listeners
  function addTranslationListeners() {
    createTooltipContainer();
    
    // Add hover listeners to form labels and instructions
    document.addEventListener('mouseover', async (e) => {
      const target = e.target;
      
      if (target.tagName === 'LABEL' || 
          target.classList.contains('instruction') || 
          target.classList.contains('help-text') ||
          target.classList.contains('field-name') ||
          target.getAttribute('role') === 'note' ||
          target.classList.contains('wb-fieldflow-label')) {
        
        const text = target.textContent.trim();
        if (text.length > 5 && text.length < 500) {
          showTranslationTooltip(target, text);
        }
      }
    });
    
    document.addEventListener('mouseout', (e) => {
      if (tooltipContainer) {
        tooltipContainer.style.display = 'none';
      }
    });
  }
  
  // Create tooltip container
  function createTooltipContainer() {
    if (!tooltipContainer) {
      tooltipContainer = document.createElement('div');
      tooltipContainer.id = 'ircc-helper-tooltip';
      tooltipContainer.style.cssText = `
        position: absolute;
        background: rgba(102, 126, 234, 0.95);
        color: white;
        padding: 12px 16px;
        border-radius: 8px;
        font-size: 13px;
        max-width: 350px;
        z-index: 10000;
        display: none;
        box-shadow: 0 4px 16px rgba(0,0,0,0.3);
        pointer-events: none;
        line-height: 1.5;
      `;
      document.body.appendChild(tooltipContainer);
    }
  }
  
  // Show translation tooltip
  async function showTranslationTooltip(element, text) {
    const data = await chrome.storage.local.get(['settings']);
    
    if (!data.settings?.autoTranslate || !data.settings?.apiKey) {
      return;
    }
    
    tooltipContainer.innerHTML = '<div style="text-align: center;">🔄 Translating...</div>';
    
    const rect = element.getBoundingClientRect();
    tooltipContainer.style.left = `${rect.left + window.scrollX}px`;
    tooltipContainer.style.top = `${rect.bottom + window.scrollY + 8}px`;
    tooltipContainer.style.display = 'block';
    
    try {
      const response = await chrome.runtime.sendMessage({
        action: 'translate',
        text: text,
        targetLang: data.settings.targetLanguage
      });
      
      if (response?.translation) {
        const simplified = simplifyIRCCInstruction(text);
        
        tooltipContainer.innerHTML = `
          <div style="font-weight: 600; margin-bottom: 6px; font-size: 12px; opacity: 0.9;">📝 Translation:</div>
          <div style="margin-bottom: ${simplified ? '8px' : '0'};">${response.translation}</div>
          ${simplified ? `
            <div style="font-weight: 600; margin-bottom: 6px; border-top: 1px solid rgba(255,255,255,0.3); padding-top: 8px; font-size: 12px; opacity: 0.9;">💡 Quick Tip:</div>
            <div>${simplified}</div>
          ` : ''}
        `;
      }
    } catch (error) {
      tooltipContainer.innerHTML = '<div style="color: #ffcccc;">❌ Translation unavailable</div>';
      console.error('Translation error:', error);
    }
  }
  
  // Simplify IRCC instruction into short sentence
  function simplifyIRCCInstruction(text) {
    const lower = text.toLowerCase();
    
    // Name fields
    if (lower.includes('family name') || lower.includes('surname') || lower.includes('last name')) {
      return 'Enter your last name as shown on passport';
    }
    if (lower.includes('given name') || lower.includes('first name')) {
      return 'Enter your first name exactly as on passport';
    }
    
    // Date fields
    if (lower.includes('date of birth') || lower.includes('birth date')) {
      return 'Use format: YYYY-MM-DD (Year-Month-Day)';
    }
    if (lower.includes('expiry date') || lower.includes('expiration date')) {
      return 'Enter the expiry date from your document';
    }
    
    // Passport/Travel document
    if (lower.includes('passport number') || lower.includes('travel document')) {
      return 'Type the number from your passport';
    }
    
    // Address fields
    if (lower.includes('mailing address') || lower.includes('residential address')) {
      return 'Enter your current home address';
    }
    if (lower.includes('postal code') || lower.includes('zip code')) {
      return 'Enter postal code (A1A 1A1 format for Canada)';
    }
    
    // Country fields
    if (lower.includes('country of citizenship') || lower.includes('citizenship')) {
      return 'Select your citizenship country';
    }
    if (lower.includes('country of birth')) {
      return 'Select the country where you were born';
    }
    
    // Contact fields
    if (lower.includes('email')) {
      return 'Use an email you check regularly';
    }
    if (lower.includes('phone') || lower.includes('telephone')) {
      return 'Include country code (e.g., +1 for Canada)';
    }
    
    // Study fields
    if (lower.includes('designated learning institution') || lower.includes('dli')) {
      return 'Enter your school\'s DLI number';
    }
    if (lower.includes('program of study') || lower.includes('field of study')) {
      return 'Describe your program (e.g., Computer Science)';
    }
    
    // Financial fields
    if (lower.includes('proof of funds') || lower.includes('financial')) {
      return 'Show you have money for tuition and living';
    }
    
    // General instructions
    if (lower.includes('mandatory') || lower.includes('required')) {
      return 'This field must be filled - cannot be empty';
    }
    if (lower.includes('optional')) {
      return 'This field is optional - you can skip it';
    }
    
    return null;
  }
  
  // Initialize on page load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }