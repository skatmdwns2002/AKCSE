// ============= api.js =============
// Simple Gemini API wrapper

class GeminiAPI {
  constructor(apiKey) {
    if (!apiKey) {
      throw new Error('API key is required');
    }
    this.apiKey = apiKey;
    // Use gemini-2.5-flash (latest stable model)
    this.baseURL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';
    console.log('✅ GeminiAPI class created with key:', apiKey.substring(0, 5) + '...');
  }

  async request(prompt) {
    if (!prompt) {
      throw new Error('Prompt is required');
    }

    try {
      console.log('🔄 Calling Gemini API with prompt...');
      
      const response = await fetch(`${this.baseURL}?key=${this.apiKey}`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: prompt
            }]
          }]
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error('API error response:', errorData);
        throw new Error(`API error ${response.status}: ${errorData.error?.message || 'Unknown error'}`);
      }

      const data = await response.json();
      
      if (!data.candidates || !data.candidates[0]) {
        throw new Error('No response from API');
      }

      const text = data.candidates[0].content.parts[0].text;
      console.log('✅ API response received:', text.substring(0, 50) + '...');
      return text;
    } catch (error) {
      console.error('❌ Gemini API error:', error);
      throw error;
    }
  }
}

// Make sure it's available globally
window.GeminiAPI = GeminiAPI;
console.log('📦 api.js loaded - GeminiAPI available globally');