// popup.js content
document.getElementById('saveBtn').addEventListener('click', async () => {
  const apiKey = document.getElementById('apiKey').value.trim();
  const status = document.getElementById('status');

  if (!apiKey) {
    showStatus('Please enter an API key', 'error');
    return;
  }

  try {
    await chrome.storage.sync.set({ geminiApiKey: apiKey });
    showStatus('✅ API key saved successfully!', 'success');
    document.getElementById('apiKey').value = '';
    
    setTimeout(() => {
      status.style.display = 'none';
    }, 3000);
  } catch (error) {
    showStatus('❌ Error saving API key: ' + error.message, 'error');
  }
});

document.getElementById('clearBtn').addEventListener('click', async () => {
  try {
    await chrome.storage.sync.remove('geminiApiKey');
    showStatus('🗑️ API key cleared', 'info');
    document.getElementById('apiKey').value = '';
    
    setTimeout(() => {
      document.getElementById('status').style.display = 'none';
    }, 2000);
  } catch (error) {
    showStatus('Error clearing API key: ' + error.message, 'error');
  }
});

function showStatus(message, type) {
  const status = document.getElementById('status');
  status.textContent = message;
  status.className = 'status ' + type;
}

// Load saved API key on open (show masked)
async function loadSettings() {
  const { geminiApiKey } = await chrome.storage.sync.get('geminiApiKey');
  if (geminiApiKey) {
    document.getElementById('apiKey').placeholder = '••••••••••••••••••••';
    document.getElementById('apiKey').value = '';
  }
}

loadSettings();