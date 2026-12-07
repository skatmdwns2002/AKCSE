// Translator content script - Handles translation feature

const TRANSLATION_STYLES = {
  container: `
    position: fixed;
    background: rgba(102, 126, 234, 0.98);
    color: white;
    padding: 14px 18px;
    border-radius: 8px;
    font-size: 13px;
    z-index: 999999;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    max-width: 350px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    word-wrap: break-word;
    white-space: normal;
  `,
  closeButton: `
    position: absolute;
    top: 8px;
    right: 8px;
    background: rgba(255,255,255,0.2);
    border: none;
    color: white;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    cursor: pointer;
    font-size: 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: background 0.2s;
  `
};

class TranslatorHandler {
  constructor() {
    this.enabled = true;
    this.activeTooltip = null;
    this.geminiAPI = null;
    this.outsideClickListener = null;
    this.translationCache = new Map();
  }

  async initialize() {
    console.log('🌐 Translator initializing...');
    
    // Wait for GeminiAPI to be available
    let attempts = 0;
    while (typeof window.GeminiAPI === 'undefined' && attempts < 20) {
      await new Promise(resolve => setTimeout(resolve, 100));
      attempts++;
    }

    if (typeof window.GeminiAPI === 'undefined') {
      console.warn('⚠️ GeminiAPI not available');
      return;
    }

    // Get API key
    const { geminiApiKey } = await chrome.storage.sync.get('geminiApiKey');
    if (geminiApiKey) {
      try {
        this.geminiAPI = new window.GeminiAPI(geminiApiKey);
        console.log('✅ Translator Gemini API initialized');
      } catch (error) {
        console.error('❌ Error initializing Gemini API:', error);
        return;
      }
    } else {
      console.warn('⚠️ No API key found - translator will not work');
      return;
    }

    // Get settings
    const settings = await chrome.storage.sync.get(['translationEnabled', 'targetLanguage']);
    this.enabled = settings.translationEnabled !== false;
    this.targetLanguage = settings.targetLanguage || 'Korean';

    if (this.enabled) {
      this.attachListeners();
    }
  }

  attachListeners() {
    document.addEventListener('mouseup', (e) => this.handleTextSelection(e));
    this.addTranslationIcons();
  }

  async handleTextSelection(event) {
    if (!this.enabled || !this.geminiAPI) return;

    const selectedText = window.getSelection().toString().trim();
    
    if (selectedText.length < 3 || selectedText.length > 500) {
      return;
    }

    if (!this.isRelevantContent(event.target)) return;

    this.removeTooltip();
    this.showTranslationButton(event.clientX, event.clientY, selectedText);
  }

  showTranslationButton(x, y, text) {
    const button = document.createElement('div');
    button.className = 'ircc-translate-btn';
    button.textContent = '🇰🇷 Translate';
    button.style.cssText = `
      position: fixed;
      left: ${x}px;
      top: ${y - 40}px;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 8px 16px;
      border-radius: 20px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      z-index: 999999;
      box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      transition: transform 0.2s;
      border: none;
    `;

    button.addEventListener('mouseenter', () => {
      button.style.transform = 'scale(1.05)';
    });

    button.addEventListener('mouseleave', () => {
      button.style.transform = 'scale(1)';
    });

    button.addEventListener('click', async () => {
      button.textContent = '⏳ Translating...';
      button.style.cursor = 'wait';
      
      try {
        const translation = await this.translateText(text);
        this.showTranslation(x, y, text, translation);
      } catch (error) {
        console.error('Translation error:', error);
        this.showError(x, y, error.message);
      }
      
      button.remove();
    });

    document.body.appendChild(button);
    this.activeTooltip = button;

    setTimeout(() => {
      if (button.parentElement) {
        button.remove();
      }
    }, 5000);
  }

  async translateText(text) {
    // Check cache first
    if (this.translationCache.has(text)) {
      console.log('📦 Using cached translation');
      return this.translationCache.get(text);
    }

    if (!this.geminiAPI) {
      throw new Error('Translation service not initialized');
    }

    const prompt = `Translate the following English text to ${this.targetLanguage}. Provide ONLY the ${this.targetLanguage} translation, nothing else.

Text: ${text}

${this.targetLanguage} translation:`;

    console.log('🔄 Calling Gemini API for translation...');
    const translation = await this.geminiAPI.request(prompt);
    
    // Cache result
    this.translationCache.set(text, translation.trim());
    console.log('✅ Translation received');
    
    return translation.trim();
  }

  showTranslation(x, y, originalText, translatedText) {
    const tooltip = document.createElement('div');
    tooltip.className = 'ircc-translation-tooltip';
    tooltip.style.cssText = TRANSLATION_STYLES.container + `
      left: ${x}px;
      top: ${y + 20}px;
    `;

    tooltip.innerHTML = `
      <button class="ircc-close-btn" style="${TRANSLATION_STYLES.closeButton}">✕</button>
      <div style="font-weight: 600; margin-bottom: 8px; padding-right: 24px;">Original:</div>
      <div style="margin-bottom: 12px; padding: 8px; background: rgba(255,255,255,0.1); border-radius: 4px;">
        ${this.escapeHtml(originalText)}
      </div>
      <div style="font-weight: 600; margin-bottom: 8px;">${this.targetLanguage} Translation:</div>
      <div style="padding: 8px; background: rgba(255,255,255,0.2); border-radius: 4px;">
        ${this.escapeHtml(translatedText)}
      </div>
    `;

    const closeBtn = tooltip.querySelector('.ircc-close-btn');
    closeBtn.addEventListener('click', () => tooltip.remove());

    document.body.appendChild(tooltip);
    this.activeTooltip = tooltip;

    // Adjust position if off-screen
    const rect = tooltip.getBoundingClientRect();
    if (rect.right > window.innerWidth) {
      tooltip.style.left = `${window.innerWidth - rect.width - 20}px`;
    }
    if (rect.bottom > window.innerHeight) {
      tooltip.style.top = `${y - rect.height - 20}px`;
    }

    // Remove on click outside
    this.outsideClickListener = (e) => {
      if (tooltip.parentElement && !tooltip.contains(e.target)) {
        tooltip.remove();
        document.removeEventListener('click', this.outsideClickListener);
        this.outsideClickListener = null;
      }
    };

    setTimeout(() => {
      document.addEventListener('click', this.outsideClickListener);
    }, 100);
  }

  showError(x, y, message) {
    const errorDiv = document.createElement('div');
    errorDiv.style.cssText = TRANSLATION_STYLES.container + `
      left: ${x}px;
      top: ${y + 20}px;
      background: rgba(220, 53, 69, 0.95);
    `;
    errorDiv.innerHTML = `
      <button class="ircc-close-btn" style="${TRANSLATION_STYLES.closeButton}">✕</button>
      <div style="padding-right: 24px;">
        <strong>Translation Error</strong><br>
        ${this.escapeHtml(message)}
      </div>
    `;

    const closeBtn = errorDiv.querySelector('.ircc-close-btn');
    closeBtn.addEventListener('click', () => errorDiv.remove());

    document.body.appendChild(errorDiv);

    setTimeout(() => {
      if (errorDiv.parentElement) errorDiv.remove();
    }, 5000);
  }

  addTranslationIcons() {
    const labels = document.querySelectorAll('label, legend, th, [class*="label"], [class*="field"]');
    
    labels.forEach(label => {
      if (label.querySelector('.ircc-translate-icon')) return;
      
      const text = label.textContent.trim();
      if (text.length < 5 || text.length > 200) return;

      const icon = document.createElement('span');
      icon.className = 'ircc-translate-icon';
      icon.textContent = ' 🌐';
      icon.style.cssText = `
        cursor: pointer;
        opacity: 0.6;
        transition: opacity 0.2s;
        font-size: 0.9em;
      `;

      icon.addEventListener('mouseenter', () => {
        icon.style.opacity = '1';
      });

      icon.addEventListener('mouseleave', () => {
        icon.style.opacity = '0.6';
      });

      icon.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        
        if (!this.geminiAPI) {
          console.warn('API not initialized');
          return;
        }

        icon.textContent = ' ⏳';
        try {
          const translation = await this.translateText(text);
          const rect = icon.getBoundingClientRect();
          this.showTranslation(rect.left, rect.top, text, translation);
          icon.textContent = ' 🌐';
        } catch (error) {
          console.error('Translation error:', error);
          const rect = icon.getBoundingClientRect();
          this.showError(rect.left, rect.top, error.message);
          icon.textContent = ' 🌐';
        }
      });

      label.appendChild(icon);
    });
  }

  removeTooltip() {
    if (this.activeTooltip && this.activeTooltip.parentElement) {
      this.activeTooltip.remove();
      this.activeTooltip = null;
    }

    if (this.outsideClickListener) {
      document.removeEventListener('click', this.outsideClickListener);
      this.outsideClickListener = null;
    }
  }

  isRelevantContent(element) {
    let current = element;
    for (let i = 0; i < 5; i++) {
      if (!current) break;
      
      const tagName = current.tagName?.toLowerCase();
      if (['form', 'label', 'fieldset', 'legend', 'th', 'td'].includes(tagName)) {
        return true;
      }
      
      if (current.classList?.contains('form') || 
          current.classList?.contains('question') ||
          current.classList?.contains('field')) {
        return true;
      }
      
      current = current.parentElement;
    }
    
    return false;
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    
    if (!enabled) {
      this.removeTooltip();
      document.querySelectorAll('.ircc-translate-icon').forEach(icon => icon.remove());
    } else {
      this.addTranslationIcons();
    }
  }
}

// Initialize translator
let translatorHandler;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    translatorHandler = new TranslatorHandler();
    translatorHandler.initialize();
  });
} else {
  translatorHandler = new TranslatorHandler();
  translatorHandler.initialize();
}