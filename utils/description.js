// ============= description.js =============
class PageDescriber {
  constructor(geminiAPI) {
    this.api = geminiAPI;
  }

  async describeCurrentPage() {
    const pageContent = {
      title: document.title,
      url: window.location.href,
      text: document.body.innerText.substring(0, 2000) // Limit for API
    };

    const prompt = `Summarize this page for someone unfamiliar with it. This is a study permit application page.
    
Title: ${pageContent.title}
URL: ${pageContent.url}
Content: ${pageContent.text}

Provide a brief, clear explanation of what this page is for and what information is needed.`;

    return await this.api.request(prompt);
  }

  async describeElement(element) {
    const text = element.innerText || element.textContent;
    const prompt = `Explain in simple terms what this form field/section is asking for:\n\n${text}`;
    return await this.api.request(prompt);
  }
}