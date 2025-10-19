# IRCC Helper Chrome Extension (Visable)
> Assistant for Canada's IRCC visa.

## overview
IRCC Helper is a Chrome extension that automatically provides for questions on the [IRCC (Immigration, Refugees and Citizenship Canada)](https://www.cic.gc.ca/) website.
The extension detects form questions and shows quick tooltips, explanations, and on-demand translations

## Features
- Auto-descriptions for IRCC form questions.
- Context-aware tooltips
- Smart catching for faster responses

## How It Works
1. User visits IRCC website  
   → The content script detects form fields and adds buttons.

2. User clicks "Help"  
   → Sends message to `background.js`  
   → Fetches question text → Calls Gemini API  
   → Shows explanation tooltip.

3. User requests translation  
   → Sends message with `{ action: "translate" }`  
   → Background calls 
   → Displays translated text under the question.
