// Main content script - Coordinates all features

class IRCCHelper {
  constructor() {
    this.extensionEnabled = true;
    this.handlers = {};
  }

  async initialize() {
    console.log('🇨🇦 IRCC Helper: Initializing...');

    // Check if extension is enabled
    const settings = await chrome.storage.sync.get(['extensionEnabled']);
    this.extensionEnabled = settings.extensionEnabled !== false;

    if (!this.extensionEnabled) {
      console.log('🇨🇦 IRCC Helper: Extension is disabled');
      return;
    }

    // Store references to handlers
    this.handlers = {
      translator: typeof translatorHandler !== 'undefined' ? translatorHandler : null,
      description: typeof descriptionHelper !== 'undefined' ? descriptionHelper : null,
      countrySelector: typeof countrySelectorHandler !== 'undefined' ? countrySelectorHandler : null,
      autofill: typeof autofillHandler !== 'undefined' ? autofillHandler : null
    };

    // Listen for messages from popup
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
      this.handleMessage(message);
      sendResponse({ success: true });
    });

    // Add welcome notification
    this.showWelcomeNotification();

    console.log('🇨🇦 IRCC Helper: Ready!');
  }

  handleMessage(message) {
    switch (message.action) {
      case 'toggleExtension':
        this.toggleExtension(message.enabled);
        break;
      
      case 'updateFeature':
        this.updateFeature(message.feature, message.enabled);
        break;
      
      case 'updatePersonalInfo':
        if (this.handlers.autofill) {
          this.handlers.autofill.updatePersonalInfo();
        }
        break;
    }
  }

  toggleExtension(enabled) {
    this.extensionEnabled = enabled;

    if (enabled) {
      // Re-initialize all handlers
      Object.values(this.handlers).forEach(handler => {
        if (handler && handler.initialize) {
          handler.initialize();
        }
      });
      
      this.showNotification('Extension enabled', 'success');
    } else {
      // Disable all handlers
      Object.values(this.handlers).forEach(handler => {
        if (handler && handler.setEnabled) {
          handler.setEnabled(false);
        }
      });
      
      this.showNotification('Extension disabled', 'info');
    }
  }

  updateFeature(feature, enabled) {
    const handlerMap = {
      translationEnabled: 'translator',
      descriptionEnabled: 'description',
      autofillEnabled: 'autofill',
      countryHighlightEnabled: 'countrySelector'
    };

    const handlerName = handlerMap[feature];
    const handler = this.handlers[handlerName];

    if (handler && handler.setEnabled) {
      handler.setEnabled(enabled);
      
      const featureName = feature.replace('Enabled', '');
      this.showNotification(
        `${featureName.charAt(0).toUpperCase() + featureName.slice(1)} ${enabled ? 'enabled' : 'disabled'}`,
        'success'
      );
    }
  }

  showWelcomeNotification() {
    const notification = document.createElement('div');
    notification.className = 'ircc-welcome-notification';
    notification.style.cssText = `
      position: fixed;
      top: 20px;
      right: 20px;
      background: white;
      padding: 20px;
      border-radius: 12px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
      z-index: 999999;
      max-width: 350px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      border-left: 4px solid #667eea;
      animation: slideIn 0.3s ease-out;
    `;

    notification.innerHTML = `
      <style>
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
      </style>
      <button style="
        position: absolute;
        top: 10px;
        right: 10px;
        background: none;
        border: none;
        font-size: 20px;
        cursor: pointer;
        color: #999;
      ">×</button>
      <div style="display: flex; align-items: center; margin-bottom: 12px;">
        <span style="font-size: 32px; margin-right: 12px;">🇨🇦</span>
        <div>
          <h3 style="margin: 0; font-size: 16px; color: #333;">IRCC Helper Active</h3>
          <p style="margin: 0; font-size: 12px; color: #666;">학생 비자 신청 도우미</p>
        </div>
      </div>
      <p style="margin: 0; font-size: 13px; color: #555; line-height: 1.5;">
        Your Canadian visa application assistant is ready to help! Features are active on this page.
      </p>
    `;

    const closeBtn = notification.querySelector('button');
    closeBtn.addEventListener('click', () => notification.remove());

    document.body.appendChild(notification);

    // Auto-remove after 5 seconds
    setTimeout(() => {
      if (notification.parentElement) {
        notification.style.animation = 'slideIn 0.3s ease-out reverse';
        setTimeout(() => notification.remove(), 300);
      }
    }, 5000);
  }

  showNotification(message, type = 'info') {
    const colors = {
      success: '#28a745',
      error: '#dc3545',
      info: '#667eea'
    };

    const notification = document.createElement('div');
    notification.style.cssText = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      background: ${colors[type] || colors.info};
      color: white;
      padding: 12px 20px;
      border-radius: 8px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      z-index: 999999;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      font-weight: 500;
      animation: slideUp 0.3s ease-out;
    `;

    notification.innerHTML = `
      <style>
        @keyframes slideUp {
          from {
            transform: translateY(100px);
            opacity: 0;
          }
          to {
            transform: translateY(0);
            opacity: 1;
          }
        }
      </style>
      ${message}
    `;

    document.body.appendChild(notification);

    setTimeout(() => {
      notification.style.animation = 'slideUp 0.3s ease-out reverse';
      setTimeout(() => notification.remove(), 300);
    }, 3000);
  }
}

// Initialize IRCC Helper
const irccHelper = new IRCCHelper();

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    irccHelper.initialize();
  });
} else {
  irccHelper.initialize();
}

// Export for other scripts
window.IRCCHelper = irccHelper;