// Country Selector content script - Highlights and assists with finding Korea in dropdowns

class CountrySelectorHandler {
    constructor() {
      this.enabled = true;
      this.processedSelects = new Set();
    }
  
    async initialize() {
      const settings = await chrome.storage.sync.get(['countryHighlightEnabled']);
      this.enabled = settings.countryHighlightEnabled !== false;
  
      if (this.enabled) {
        this.processCountrySelects();
        this.observeNewSelects();
      }
    }
  
    processCountrySelects() {
      const selects = document.querySelectorAll('select');
      
      selects.forEach(select => {
        if (this.processedSelects.has(select)) return;
        
        // Check if this is likely a country selector
        if (this.isCountrySelect(select)) {
          this.enhanceCountrySelect(select);
          this.processedSelects.add(select);
        }
      });
    }
  
    isCountrySelect(select) {
      // Check select attributes
      const id = select.id?.toLowerCase() || '';
      const name = select.name?.toLowerCase() || '';
      const label = this.getSelectLabel(select)?.toLowerCase() || '';
      
      const countryKeywords = ['country', 'nation', 'citizenship', 'nationality', 'pays', 'country of'];
      
      if (countryKeywords.some(keyword => 
        id.includes(keyword) || name.includes(keyword) || label.includes(keyword)
      )) {
        return true;
      }
  
      // Check if options contain country names
      const options = Array.from(select.options);
      if (options.length < 10) return false; // Too few for countries
      
      const hasKorea = options.some(opt => 
        KOREA_VARIATIONS.some(variant => 
          opt.text.toLowerCase().includes(variant.toLowerCase())
        )
      );
      
      return hasKorea;
    }
  
    getSelectLabel(select) {
      // Try to find associated label
      const id = select.id;
      if (id) {
        const label = document.querySelector(`label[for="${id}"]`);
        if (label) return label.textContent;
      }
  
      // Look for nearby label
      let current = select.parentElement;
      for (let i = 0; i < 3 && current; i++) {
        const label = current.querySelector('label');
        if (label) return label.textContent;
        current = current.parentElement;
      }
  
      return '';
    }
  
    enhanceCountrySelect(select) {
      // Highlight Korea options
      this.highlightKoreaOptions(select);
      
      // Add quick select button
      this.addQuickSelectButton(select);
      
      // Auto-scroll to Korea on focus
      select.addEventListener('focus', () => this.scrollToKorea(select), { once: false });
      
      // Add visual indicator
      this.addVisualIndicator(select);
    }
  
    highlightKoreaOptions(select) {
      const options = Array.from(select.options);
      
      options.forEach(option => {
        const text = option.text.toLowerCase();
        const isKorea = KOREA_VARIATIONS.some(variant => 
          text.includes(variant.toLowerCase())
        );
        
        if (isKorea) {
          option.style.cssText = HIGHLIGHT_STYLE;
          
          // Add emoji for easy identification
          if (!option.text.includes('🇰🇷')) {
            option.text = `🇰🇷 ${option.text}`;
          }
        }
      });
    }
  
    addQuickSelectButton(select) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ircc-quick-korea-btn';
      button.innerHTML = '🇰🇷 Select Korea';
      button.style.cssText = `
        margin-left: 8px;
        padding: 6px 12px;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        border: none;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: transform 0.2s;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      `;
  
      button.addEventListener('mouseenter', () => {
        button.style.transform = 'scale(1.05)';
      });
  
      button.addEventListener('mouseleave', () => {
        button.style.transform = 'scale(1)';
      });
  
      button.addEventListener('click', () => {
        const selected = this.selectKorea(select);
        if (selected) {
          button.innerHTML = '✓ Selected!';
          button.style.background = '#28a745';
          
          // Trigger change event
          select.dispatchEvent(new Event('change', { bubbles: true }));
          select.dispatchEvent(new Event('input', { bubbles: true }));
          
          setTimeout(() => {
            button.innerHTML = '🇰🇷 Select Korea';
            button.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
          }, 2000);
        } else {
          button.innerHTML = '❌ Not found';
          button.style.background = '#dc3545';
          
          setTimeout(() => {
            button.innerHTML = '🇰🇷 Select Korea';
            button.style.background = 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)';
          }, 2000);
        }
      });
  
      // Insert button after select
      select.insertAdjacentElement('afterend', button);
    }
  
    selectKorea(select) {
      const options = Array.from(select.options);
      
      for (const option of options) {
        const text = option.text.toLowerCase();
        const isKorea = KOREA_VARIATIONS.some(variant => 
          text.includes(variant.toLowerCase())
        );
        
        if (isKorea) {
          select.value = option.value;
          option.selected = true;
          
          // Scroll to make it visible
          option.scrollIntoView({ block: 'nearest' });
          
          return true;
        }
      }
      
      return false;
    }
  
    scrollToKorea(select) {
      // Find Korea option and scroll to it when dropdown opens
      setTimeout(() => {
        const options = Array.from(select.options);
        const koreaOption = options.find(option => {
          const text = option.text.toLowerCase();
          return KOREA_VARIATIONS.some(variant => 
            text.includes(variant.toLowerCase())
          );
        });
        
        if (koreaOption) {
          koreaOption.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      }, 100);
    }
  
    addVisualIndicator(select) {
      // Add a small flag icon to the select
      const wrapper = select.parentElement;
      if (!wrapper) return;
  
      const indicator = document.createElement('span');
      indicator.className = 'ircc-country-indicator';
      indicator.innerHTML = '🇰🇷';
      indicator.style.cssText = `
        position: absolute;
        right: 30px;
        top: 50%;
        transform: translateY(-50%);
        font-size: 18px;
        pointer-events: none;
        z-index: 1;
      `;
  
      // Make wrapper relative if not already
      const wrapperStyle = window.getComputedStyle(wrapper);
      if (wrapperStyle.position === 'static') {
        wrapper.style.position = 'relative';
      }
  
      wrapper.appendChild(indicator);
    }
  
    observeNewSelects() {
      // Watch for dynamically added selects
      const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          if (mutation.addedNodes.length) {
            mutation.addedNodes.forEach(node => {
              if (node.nodeType === 1) { // Element node
                if (node.tagName === 'SELECT') {
                  if (this.isCountrySelect(node)) {
                    this.enhanceCountrySelect(node);
                    this.processedSelects.add(node);
                  }
                } else {
                  // Check for selects within added node
                  const selects = node.querySelectorAll?.('select');
                  selects?.forEach(select => {
                    if (!this.processedSelects.has(select) && this.isCountrySelect(select)) {
                      this.enhanceCountrySelect(select);
                      this.processedSelects.add(select);
                    }
                  });
                }
              }
            });
          }
        }
      });
  
      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
    }
  
    setEnabled(enabled) {
      this.enabled = enabled;
      
      if (!enabled) {
        // Remove enhancements
        document.querySelectorAll('.ircc-quick-korea-btn').forEach(btn => btn.remove());
        document.querySelectorAll('.ircc-country-indicator').forEach(ind => ind.remove());
        
        // Remove highlighting
        const selects = document.querySelectorAll('select');
        selects.forEach(select => {
          const options = Array.from(select.options);
          options.forEach(option => {
            option.style.cssText = '';
            option.text = option.text.replace('🇰🇷 ', '');
          });
        });
        
        this.processedSelects.clear();
      } else {
        this.processCountrySelects();
      }
    }
  }
  
  // Initialize country selector handler
  let countrySelectorHandler;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      countrySelectorHandler = new CountrySelectorHandler();
      countrySelectorHandler.initialize();
    });
  } else {
    countrySelectorHandler = new CountrySelectorHandler();
    countrySelectorHandler.initialize();
  }
  const KOREA_VARIATIONS = [
  'korea', 'republic of korea', 'south korea', 'korea (south)', 'kr', 'kor'
];