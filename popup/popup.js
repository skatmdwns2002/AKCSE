// ============= popup.js =============
// Initialize
let geminiAPI;
let translator;
let describer;

document.addEventListener('DOMContentLoaded', async () => {
  // Get API key from storage
  const { geminiApiKey } = await chrome.storage.sync.get('geminiApiKey');
  if (!geminiApiKey) {
    document.getElementById('status').textContent = 'API key not configured';
    return;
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