// ============================================
// IRCC Helper - Description (Quick Tip) Enhanced Version
// ============================================

// Quick Tip tooltip 생성 함수
function createTooltip() {
  let tooltip = document.getElementById('ircc-helper-tooltip');
  if (!tooltip) {
    tooltip = document.createElement('div');
    tooltip.id = 'ircc-helper-tooltip';
    tooltip.style.cssText = `
      position: absolute;
      background: rgba(102,126,234,0.95);
      color: white;
      padding: 12px 16px;
      border-radius: 8px;
      font-size: 13px;
      max-width: 350px;
      z-index: 99999;
      display: none;
      box-shadow: 0 4px 16px rgba(0,0,0,0.3);
      pointer-events: none;
      line-height: 1.5;
    `;
    document.body.appendChild(tooltip);
  }
  return tooltip;
}

// Quick Tip 문구 매칭 함수
function simplifyIRCCInstruction(text) {
  const lower = text.toLowerCase();

  if (lower.includes('first name') || lower.includes('given name')) {
    return 'Enter your first name exactly as shown on your passport.';
  }
  if (lower.includes('last name') || lower.includes('surname') || lower.includes('family name')) {
    return 'Enter your last name (family name) as shown on your passport.';
  }
  if (lower.includes('middle name')) {
    return 'Enter your middle name (if any). Leave blank if none.';
  }
  if (lower.includes('date of birth')) {
    return 'Use format: YYYY-MM-DD (Year-Month-Day).';
  }
  if (lower.includes('passport')) {
    return 'Enter the passport or travel document number.';
  }
  if (lower.includes('email')) {
    return 'Provide an email address you check regularly.';
  }
  if (lower.includes('phone') || lower.includes('telephone')) {
    return 'Include your country code (e.g., +1 for Canada).';
  }
  if (lower.includes('address')) {
    return 'Enter your full residential or mailing address.';
  }
  if (lower.includes('postal code') || lower.includes('zip')) {
    return 'Enter the postal or ZIP code (e.g., A1A 1A1 for Canada).';
  }
  if (lower.includes('country')) {
    return 'Select your country of citizenship or residence.';
  }
  if (lower.includes('city')) {
    return 'Enter the city or town of your residence.';
  }
  if (lower.includes('province') || lower.includes('state')) {
    return 'Enter your province, state, or region.';
  }
  if (lower.includes('school') || lower.includes('institution') || lower.includes('dli')) {
    return 'Enter your school’s Designated Learning Institution (DLI) number.';
  }
  if (lower.includes('program of study')) {
    return 'Enter your program or field of study.';
  }
  if (lower.includes('optional')) {
    return 'This field is optional – you may skip it.';
  }
  if (lower.includes('required') || lower.includes('mandatory')) {
    return 'This field is mandatory – you must fill it out.';
  }

  return null;
}

// Quick Tip 표시 함수
function showTranslationTooltip(element, text) {
  const tooltip = createTooltip();
  const simplified = simplifyIRCCInstruction(text);
  if (!simplified) return;

  tooltip.innerHTML = `
    <div style="font-weight:600; margin-bottom:6px; font-size:12px; opacity:0.9;">
      💡 Quick Tip:
    </div>
    <div>${simplified}</div>
  `;

  const rect = element.getBoundingClientRect();
  tooltip.style.left = `${rect.left + window.scrollX}px`;
  tooltip.style.top = `${rect.bottom + window.scrollY + 8}px`;
  tooltip.style.display = 'block';
}

// 툴팁 숨기기 함수
function hideTooltip() {
  const tooltip = document.getElementById('ircc-helper-tooltip');
  if (tooltip) tooltip.style.display = 'none';
}

// 라벨 감지 이벤트 등록
function addTranslationListeners() {
  document.addEventListener('mouseover', (e) => {
    const target = e.target;

    if (
      target.tagName === 'LABEL' ||
      target.classList.contains('instruction') ||
      target.classList.contains('help-text') ||
      target.classList.contains('field-name') ||
      target.classList.contains('wb-fieldflow-label') ||
      target.classList.contains('form-label') ||
      target.classList.contains('text-label')
    ) {
      const text = target.textContent.trim();
      if (text.length > 3 && text.length < 500) {
        showTranslationTooltip(target, text);
      }
    }
  });

  document.addEventListener('mouseout', hideTooltip);
}

// 페이지 동적 변경 감시 (IRCC는 SPA 구조라서 필요)
function observePageChanges() {
  const observer = new MutationObserver(() => {
    addTranslationListeners();
  });

  observer.observe(document.body, { childList: true, subtree: true });
}

// 초기 실행 함수
function init() {
  console.log('🍁 IRCC Helper Description Active');
  addTranslationListeners();
  observePageChanges();
}

// 페이지 로드 시 자동 실행
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

let hideTimeout;

document.addEventListener('mouseout', (e) => {
  const tooltip = document.getElementById('ircc-helper-tooltip');
  if (!tooltip) return;

  // 만약 툴팁이나 라벨로 다시 들어가면 숨기지 않음
  if (e.relatedTarget && tooltip.contains(e.relatedTarget)) return;

  // 딜레이 주고 천천히 사라지게
  clearTimeout(hideTimeout);
  hideTimeout = setTimeout(() => {
    tooltip.style.opacity = '0';
    setTimeout(() => {
      tooltip.style.display = 'none';
      tooltip.style.opacity = '1';
    }, 250); // opacity 전환 후 완전히 제거
  }, 500); // 마우스가 벗어나고 0.5초 후에 사라짐
});

// 툴팁 위로 마우스가 올라가면 사라지지 않게
document.addEventListener('mouseover', (e) => {
  const tooltip = document.getElementById('ircc-helper-tooltip');
  if (!tooltip) return;

  if (tooltip.contains(e.target)) {
    clearTimeout(hideTimeout);
  }
});