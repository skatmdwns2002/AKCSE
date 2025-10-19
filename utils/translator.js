class TextTranslator {
  constructor(geminiAPI, targetLanguage = 'Spanish') {
    this.api = geminiAPI;
    this.targetLanguage = targetLanguage;
  }

  async translateText(text) {
    const prompt = `Translate to ${this.targetLanguage}:\n\n${text}`;
    return await this.api.request(prompt);
  }
}