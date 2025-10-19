// Description Helper content script - Provides step-by-step guidance

class DescriptionHelper {
  constructor() {
    this.enabled = false; // Lower priority, disabled by default
    this.geminiAPI = null;
    this.processedElements = new Set();
  }

  async initialize() {
    if (typeof GeminiAPI !== 'undefined') {
      this.geminiAPI = new GeminiAPI();
    }

    const settings = await chrome.storage.sync.get(['descriptionEnabled']);
    this.enabled = settings.descriptionEnabled === true;

    if (this.enabled) {
      this.addDescriptionBadges();
    }
  }

  addDescriptionBadges() {
    // Target form labels, questions, and instructions
    const selectors = [
      'label',
      'legend',
      '.form-group label',
      '.question',
      '[role="group"] > label',
      'h3', // Question headings
      'h4'
    ];

    const elements = document.querySelectorAll(selectors.join(', '));

    elements.forEach(element => {
      // Skip if already processed
      const elementId = this.getElementId(element);
      if (this.processedElements.has(elementId)) return;

      const text = element.textContent.trim();
      
      // Only add badges to substantial questions/instructions
      if (text.length < 10 || text.length > 300) return;
      
      // Skip if it's just a simple label
      if (!text.includes('?') && !text.includes('provide') && !text.includes('enter')) {
        return;
      }

      this.addBadge(element, text);
      this.processedElements.add(elementId);
    });
  }

  addBadge(element, text) {
    const badge = document.createElement('span');
    badge.className = 'ircc-help-badge';
    badge.innerHTML = '💡 Help';
    badge.style.cssText = DESCRIPTION_STYLES.badge;
    badge.title = 'Click for step-by-step guidance';

    let isLoading = false;

    badge.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (isLoading) return;

      isLoading = true;
      const originalContent = badge.innerHTML;
      badge.innerHTML = '⏳ Loading...';
      badge.style.cursor = 'wait';

      try {
        const description = await this.getDescription(text);
        this.showDescriptionTooltip(badge, text, description);
      } catch (error) {
        this.showError(badge, error.message);
      } finally {
        badge.innerHTML = originalContent;
        badge.style.cursor = 'help';
        isLoading = false;
      }
    });

    // Insert badge after the element
    if (element.tagName === 'LABEL') {
      element.appendChild(document.createTextNode(' '));
      element.appendChild(badge);
    } else {
      element.insertAdjacentElement('afterend', badge);
    }
  }

  async getDescription(text) {
    if (!this.geminiAPI) {
      throw new Error('Description service not initialized');
    }

    const prompt = `You are helping a South Korean student fill out a Canadian student visa application form. 

The form says: "${text}"

Provide a brief, clear explanation in both English and Korean about:
1. What information is being asked
2. What the user should do (in very short, simple steps)
3. Any important tips

Format your response as:
[English explanation in 2-3 short sentences]

한국어:
[Korean explanation in 2-3 short sentences]

Keep it concise and actionable.`;

    const description = await this.geminiAPI.callGemini(prompt, 'description');
    return description.trim();
  }

  showDescriptionTooltip(badge, originalText, description) {
    // Remove any existing tooltip
    const existingTooltip = document.querySelector('.ircc-description-tooltip');
    if (existingTooltip) {
      existingTooltip.remove();
    }

    const tooltip = document.createElement('div');
    tooltip.className = 'ircc-description-tooltip';
    tooltip.style.cssText = DESCRIPTION_STYLES.tooltip;

    // Parse description to separate English and Korean
    const parts = description.split('한국어:');
    const englishPart = parts[0].trim();
    const koreanPart = parts[1]?.trim() || '';

    tooltip.innerHTML = `
      <button class="ircc-close-btn" style="${TRANSLATION_STYLES.closeButton}; background: #f8f9fa; color: #333;">×</button>
      <div style="padding-right: 24px;">
        <div style="font-weight: 600; color: #667eea; margin-bottom: 8px;">
          📋 Question:
        </div>
        <div style="margin-bottom: 12px; padding: 8px; background: #f8f9fa; border-radius: 4px; font-size: 12px;">
          ${this.escapeHtml(originalText)}
        </div>
        
        <div style="font-weight: 600; color: #667eea; margin-bottom: 8px;">
          💡 Guidance:
        </div>
        <div style="margin-bottom: 12px; line-height: 1.6;">
          ${this.formatDescription(englishPart)}
        </div>
        
        ${koreanPart ? `
          <div style="font-weight: 600; color: #667eea; margin-bottom: 8px;">
            🇰🇷 한국어 설명:
          </div>
          <div style="line-height: 1.6; color: #495057;">
            ${this.formatDescription(koreanPart)}
          </div>
        ` : ''}
      </div>
    `;

    const closeBtn = tooltip.querySelector('.ircc-close-btn');
    closeBtn.addEventListener('click', () => tooltip.remove());

    // Position tooltip near the badge
    const rect = badge.getBoundingClientRect();
    tooltip.style.position = 'fixed';
    tooltip.style.left = `${rect.left}px`;
    tooltip.style.top = `${rect.bottom + 10}px`;
    tooltip.style.zIndex = '999999';

    document.body.appendChild(tooltip);

    // Adjust position if off-screen
    const tooltipRect = tooltip.getBoundingClientRect();
    if (tooltipRect.right > window.innerWidth) {
      tooltip.style.left = `${window.innerWidth - tooltipRect.width - 20}px`;
    }
    if (tooltipRect.bottom > window.innerHeight) {
      tooltip.style.top = `${rect.top - tooltipRect.height - 10}px`;
    }
    if (tooltipRect.left < 0) {
      tooltip.style.left = '20px';
    }

    // Close on click outside
    setTimeout(() => {
      document.addEventListener('click', (e) => {
        if (!tooltip.contains(e.target) && !badge.contains(e.target)) {
          tooltip.remove();
        }
      }, { once: true });
    }, 100);
  }

  showError(badge, message) {
    const tooltip = document.createElement('div');
    tooltip.style.cssText = DESCRIPTION_STYLES.tooltip + `
      background: #f8d7da;
      border-color: #f5c6cb;
      color: #721c24;
    `;
    tooltip.innerHTML = `
      <button class="ircc-close-btn" style="${TRANSLATION_STYLES.closeButton}; background: #f5c6cb; color: #721c24;">×</button>
      <div style="padding-right: 24px;">
        <strong>Error</strong><br>
        ${this.escapeHtml(message)}
      </div>
    `;

    const closeBtn = tooltip.querySelector('.ircc-close-btn');
    closeBtn.addEventListener('click', () => tooltip.remove());

    const rect = badge.getBoundingClientRect();
    tooltip.style.position = 'fixed';
    tooltip.style.left = `${rect.left}px`;
    tooltip.style.top = `${rect.bottom + 10}px`;
    tooltip.style.zIndex = '999999';

    document.body.appendChild(tooltip);

    setTimeout(() => tooltip.remove(), 5000);
  }

  formatDescription(text) {
    // Convert numbered lists and line breaks to proper HTML
    return text
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.length > 0)
      .map(line => {
        // Check if it's a numbered item
        if (/^\d+\./.test(line)) {
          return `<div style="margin-left: 16px; margin-bottom: 4px;">• ${line.replace(/^\d+\.\s*/, '')}</div>`;
        }
        return `<div style="margin-bottom: 8px;">${line}</div>`;
      })
      .join('');
  }

  getElementId(element) {
    // Create a unique identifier for the element
    const path = [];
    let current = element;
    
    for (let i = 0; i < 5 && current; i++) {
      const tag = current.tagName?.toLowerCase() || '';
      const id = current.id ? `#${current.id}` : '';
      const cls = current.className ? `.${current.className.split(' ')[0]}` : '';
      path.push(`${tag}${id}${cls}`);
      current = current.parentElement;
    }
    
    return path.join('>') + '::' + element.textContent.substring(0, 50);
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    
    if (!enabled) {
      // Remove all help badges
      document.querySelectorAll('.ircc-help-badge').forEach(badge => badge.remove());
      document.querySelectorAll('.ircc-description-tooltip').forEach(tooltip => tooltip.remove());
      this.processedElements.clear();
    } else {
      this.addDescriptionBadges();
    }
  }
}

// Initialize description helper
let descriptionHelper;
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    descriptionHelper = new DescriptionHelper();
    descriptionHelper.initialize();
  });
} else {
  descriptionHelper = new DescriptionHelper();
  descriptionHelper.initialize();
}

const DESCRIPTION_STYLES = {
  badge: `
    background: linear-gradient(135deg, #6a11cb 0%, #2575fc 100%);
    color: white;
    padding: 4px 8px;
    border-radius: 6px;
    font-size: 11px;
    display: inline-block;
    margin-top: 4px;
    font-weight: 500;
  `
};