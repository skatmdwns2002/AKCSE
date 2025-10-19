// ============================================
// IRCC Helper - Diagnostic Debug Version
// ============================================

console.log('=== contentMain.js LOADING ===');
console.log('Window.GeminiAPI available?', typeof window.GeminiAPI);

let geminiAPI = null;
const explanationCache = new Map();
const processedTexts = new Set(); // Track by TEXT, not element
let lastTooltipText = null;

// Initialize Gemini API
async function initializeGemini() {
  try {
    console.log('🚀 Initializing Gemini...');
    
    // Check if GeminiAPI class is available
    if (typeof window.GeminiAPI === 'undefined') {
      console.error('❌ GeminiAPI class not found on window object');
      console.error('Available on window:', Object.keys(window).filter(k => k.includes('Gemini')));
      return false;
    }

    console.log('✅ GeminiAPI class found');

    // Get API key from storage
    const stored = await chrome.storage.sync.get('geminiApiKey');
    const apiKey = stored.geminiApiKey;

    if (!apiKey) {
      console.warn('⚠️ No API key in storage. Please add your key in the extension settings.');
      console.warn('   Click the extension icon and paste your Gemini API key.');
      return false;
    }

    console.log('✅ API key found in storage:', apiKey.substring(0, 8) + '...');

    // Create instance
    try {
      geminiAPI = new window.GeminiAPI(apiKey);
      console.log('✅ GeminiAPI instance created successfully');
      return true;
    } catch (error) {
      console.error('❌ Error creating GeminiAPI instance:', error);
      return false;
    }
  } catch (error) {
    console.error('❌ Gemini initialization error:', error);
    return false;
  }
}

// Debounce helper
function debounce(func, delay) {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), delay);
  };
}

// Create tooltip
function createTooltip() {
  let tooltip = document.getElementById('ircc-helper-tooltip');
  if (!tooltip) {
    tooltip = document.createElement('div');
    tooltip.id = 'ircc-helper-tooltip';
    tooltip.style.cssText = `
      position: fixed;
      background: rgba(102, 126, 234, 0.98);
      color: white;
      padding: 14px 18px;
      border-radius: 8px;
      font-size: 13px;
      max-width: 350px;
      z-index: 999999;
      display: none;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
      pointer-events: auto;
      line-height: 1.5;
      transition: opacity 0.2s ease;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      border: 1px solid rgba(255, 255, 255, 0.2);
      word-wrap: break-word;
      white-space: normal;
    `;
    document.body.appendChild(tooltip);
    console.log('✅ Tooltip created');
  }
  return tooltip;
}

// Escape HTML
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Get explanation
async function getExplanation(text) {
  if (explanationCache.has(text)) {
    console.log('📦 Using cached explanation for:', text.substring(0, 40));
    return explanationCache.get(text);
  }

  if (!geminiAPI) {
    console.warn('⚠️ Gemini API not available');
    return null;
  }

  try {
    const prompt = `Explain this study permit form field in 1-2 sentences max.
Field: "${text}"
Explanation:`;

    console.log('🔄 Calling Gemini API...');
    const explanation = await geminiAPI.request(prompt);
    explanationCache.set(text, explanation.trim());
    console.log('✅ API response received');
    return explanation.trim();
  } catch (error) {
    console.error('❌ API error:', error);
    return null;
  }
}

// Show tooltip
const debouncedShowTooltip = debounce(async (element, text) => {
  console.log('📍 Showing tooltip for:', text.substring(0, 50));
  
  if (!element.isConnected) {
    console.warn('⚠️ Element no longer in DOM');
    return;
  }

  const tooltip = createTooltip();
  const rect = element.getBoundingClientRect();

  tooltip.innerHTML = `<div style="color: white;">⏳ Loading...</div>`;
  
  let left = rect.left;
  let top = rect.bottom + 8;
  
  if (left + 370 > window.innerWidth) {
    left = window.innerWidth - 380;
  }
  if (top > window.innerHeight) {
    top = rect.top - 200;
  }
  
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
  tooltip.style.display = 'block';

  const explanation = await getExplanation(text);
  
  if (!element.isConnected) return;

  if (explanation) {
    tooltip.innerHTML = `
      <div style="font-weight:600; margin-bottom:6px; font-size:12px; opacity:0.9; color: white;">💡 Tip:</div>
      <div style="color: white;">${escapeHtml(explanation)}</div>
    `;
    console.log('✅ Tooltip updated with explanation');
  } else {
    tooltip.innerHTML = `<div style="color: white;">❌ No explanation available</div>`;
    console.log('⚠️ No explanation returned');
  }
}, 300);

// Hide tooltip
function hideTooltip() {
  const tooltip = document.getElementById('ircc-helper-tooltip');
  if (tooltip) tooltip.style.display = 'none';
}

// Check if element is relevant
function isRelevantElement(element) {
  const tag = element.tagName;
  const text = element.textContent.trim();
  
  // Check if contains common form question patterns
  const hasFormPattern = text.includes('Problematic field:') || 
                         text.includes('Please make a selection') ||
                         text.includes('field') ||
                         text.includes('What') ||
                         text.includes('How') ||
                         text.includes('Enter') ||
                         text.includes('Select');
  
  // Accept DIV, LABEL, SPAN, LEGEND for form content
  const isFormTag = ['DIV', 'LABEL', 'LEGEND', 'SPAN', 'P', 'H3', 'H4'].includes(tag);
  
  return isFormTag && hasFormPattern && text.length > 5;
}

// Event delegation - SIMPLIFIED for debugging
function setupEventDelegation() {
  console.log('🎯 Setting up event delegation...');
  
  document.addEventListener('mouseover', (e) => {
    const target = e.target;
    
    // Debug: log relevant hovers
    const text = target.textContent.trim().substring(0, 50);
    if (target.tagName.match(/LABEL|INPUT|TEXTAREA|BUTTON|DIV|SPAN/) && text.length > 3) {
      console.log(`🖱️ Hover: ${target.tagName} - "${text}"`);
    }

    // Check if relevant
    if (!isRelevantElement(target)) {
      return;
    }

    const fullText = target.textContent.trim();
    
    // Skip if we just showed tooltip for this text
    if (lastTooltipText === fullText) {
      console.log('⏭️ Already showing tooltip for this text');
      return;
    }

    if (fullText.length < 3 || fullText.length > 500) {
      console.log('⚠️ Text length invalid:', fullText.length);
      return;
    }

    console.log('✅ TRIGGERING TOOLTIP:', fullText.substring(0, 50));
    lastTooltipText = fullText;
    debouncedShowTooltip(target, fullText);
  });

  document.addEventListener('mouseout', () => {
    hideTooltip();
  });
  
  console.log('✅ Event delegation setup complete');
}

// Initialize
async function init() {
  console.log('=== INITIALIZING ===');
  const apiReady = await initializeGemini();
  
  if (!apiReady) {
    console.warn('⚠️ Gemini API not available - explanations will not work');
    console.warn('   Please check extension settings and add your API key');
  }

  createTooltip();
  setupEventDelegation();
  console.log('=== INIT COMPLETE ===');
  
  // List detected form elements
  const labels = document.querySelectorAll('label, input, textarea, [class*="field"], [class*="form"]');
  console.log(`📊 Found ${labels.length} potential form elements`);
  labels.forEach((el, i) => {
    if (i < 5) { // Show first 5
      console.log(`  ${i}: ${el.tagName} - "${el.textContent.trim().substring(0, 40)}"`);
    }
  });
}

if (document.readyState === 'loading') {
  console.log('⏳ Document still loading, waiting for DOMContentLoaded');
  document.addEventListener('DOMContentLoaded', init);
} else {
  console.log('✅ Document already loaded, initializing now');
  init();
}