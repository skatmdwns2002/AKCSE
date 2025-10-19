// Translator content script - Handles translation feature

class TranslatorHandler {
  constructor() {
    this.enabled = true;
    this.activeTooltip = null;
    this.geminiAPI = null;
  }

  async initialize() {
    // Import API handler
    if (typeof GeminiAPI !== 'undefined') {
      this.geminiAPI = new GeminiAPI();
    }

    const settings = await chrome.storage.sync.get(['translationEnabled']);
    this.enabled = settings.translationEnabled !== false;

    if (this.enabled) {
      this.attachListeners();
    }
  }

  attachListeners() {
    // Add translation on text selection
    document.addEventListener('mouseup', (e) => this.handleTextSelection(e));
    
    // Add translation icon to labels and important text
    this.addTranslationIcons();
  }

  async handleTextSelection(event) {
    if (!this.enabled) return;

    const selectedText = window.getSelection().toString().trim();
    
    if (selectedText.length < 3 || selectedText.length > 500) {
      return; // Too short or too long
    }

    // Check if selection is within a form or important content area
    const isRelevant = this.isRelevantContent(event.target);
    if (!isRelevant) return;

    // Remove any existing tooltip
    this.removeTooltip();

    // Create translation button
    this.showTranslationButton(event.clientX, event.clientY, selectedText);
  }

  showTranslationButton(x, y, text) {
    const button = document.createElement('div');
    button.className = 'ircc-translate-btn';
    button.innerHTML = '🇰🇷 Translate';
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
    `;

    button.addEventListener('mouseenter', () => {
      button.style.transform = 'scale(1.05)';
    });

    button.addEventListener('mouseleave', () => {
      button.style.transform = 'scale(1)';
    });

    button.addEventListener('click', async () => {
      button.innerHTML = '⏳ Translating...';
      button.style.cursor = 'wait';
      
      try {
        const translation = await this.translateText(text);
        this.showTranslation(x, y, text, translation);
      } catch (error) {
        this.showError(x, y, error.message);
      }
      
      button.remove();
    });

    document.body.appendChild(button);
    this.activeTooltip = button;

    // Auto-remove after 5 seconds
    setTimeout(() => {
      if (button.parentElement) {
        button.remove();
      }
    }, 5000);
  }

  async translateText(text) {
    if (!this.geminiAPI) {
      throw new Error('Translation service not initialized');
    }

    const prompt = `Translate the following English text to Korean. Provide ONLY the Korean translation, nothing else.

Text: ${text}

Korean translation:`;

    const translation = await this.geminiAPI.callGemini(prompt, 'translation');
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
      <button class="ircc-close-btn" style="${TRANSLATION_STYLES.closeButton}">×</button>
      <div style="font-weight: 600; margin-bottom: 8px; padding-right: 24px;">Original:</div>
      <div style="margin-bottom: 12px; padding: 8px; background: rgba(255,255,255,0.1); border-radius: 4px;">
        ${this.escapeHtml(originalText)}
      </div>
      <div style="font-weight: 600; margin-bottom: 8px;">한국어 번역:</div>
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
    setTimeout(() => {
      document.addEventListener('click', (e) => {
        if (!tooltip.contains(e.target)) {
          tooltip.remove();
        }
      }, { once: true });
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
      <button class="ircc-close-btn" style="${TRANSLATION_STYLES.closeButton}">×</button>
      <div style="padding-right: 24px;">
        <strong>Translation Error</strong><br>
        ${this.escapeHtml(message)}
      </div>
    `;

    const closeBtn = errorDiv.querySelector('.ircc-close-btn');
    closeBtn.addEventListener('click', () => errorDiv.remove());

    document.body.appendChild(errorDiv);

    setTimeout(() => errorDiv.remove(), 5000);
  }

  addTranslationIcons() {
    // Add translation icons to form labels
    const labels = document.querySelectorAll('label, legend, th');
    
    labels.forEach(label => {
      if (label.querySelector('.ircc-translate-icon')) return; // Already added
      
      const text = label.textContent.trim();
      if (text.length < 5 || text.length > 200) return;

      const icon = document.createElement('span');
      icon.className = 'ircc-translate-icon';
      icon.innerHTML = ' 🌐';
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
        
        icon.innerHTML = ' ⏳';
        try {
          const translation = await this.translateText(text);
          const rect = icon.getBoundingClientRect();
          this.showTranslation(rect.left, rect.top, text, translation);
          icon.innerHTML = ' 🌐';
        } catch (error) {
          const rect = icon.getBoundingClientRect();
          this.showError(rect.left, rect.top, error.message);
          icon.innerHTML = ' 🌐';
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
  }

  isRelevantContent(element) {
    // Check if the element or its parents are form-related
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
      // Remove translation icons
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