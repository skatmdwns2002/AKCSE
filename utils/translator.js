// ============= translator.js =============
class PageTranslator {
  constructor(geminiAPI, targetLanguage = 'Spanish') {
    this.api = geminiAPI;
    this.targetLanguage = targetLanguage;
  }

  async translate(text) {
    const prompt = `Translate the following text to ${this.targetLanguage}:\n\n${text}`;
    return await this.api.request(prompt);
  }

  async translatePage() {
    const pageText = document.body.innerText;
    const translated = await this.translate(pageText);
    return translated;
  }
}