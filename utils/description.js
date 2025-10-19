class FieldDescriber {
  constructor(geminiAPI) {
    this.api = geminiAPI;
  }

  async describeField(fieldElement) {
    const label = fieldElement.getAttribute('aria-label') || 
                  fieldElement.placeholder || 
                  this.getNearbyLabel(fieldElement) ||
                  fieldElement.name ||
                  'Form field';

    const prompt = `For a Canadian study permit application form, explain what this field asks for in simple, clear language (1-2 sentences):

Field: ${label}

Be concise and helpful for someone unfamiliar with Canadian immigration.`;

    return await this.api.request(prompt);
  }

  getNearbyLabel(field) {
    // Find associated label element
    const label = document.querySelector(`label[for="${field.id}"]`);
    if (label) return label.innerText;
    
    // Check parent for label text
    const parent = field.closest('div, fieldset');
    if (parent) {
      const parentLabel = parent.querySelector('label');
      if (parentLabel) return parentLabel.innerText;
    }
    return null;
  }
}
