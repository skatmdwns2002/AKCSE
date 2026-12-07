# IRCC Helper Chrome Extension (Visable)
> Assistant for Canada's IRCC visa.

## overview
IRCC Helper is a Chrome extension that automatically provides for questions on the [IRCC (Immigration, Refugees and Citizenship Canada)](https://www.cic.gc.ca/) website.
Designed to make complex visa forms simpler, faster, and more accessible — especially for international students.

## Features
- Auto-descriptions for IRCC form questions.
- Translate Tool
- Autofill in Personal information
- Extension On & Off toggle

## How It Works
1. User visits IRCC website  
   → The content script detects form fields and adds buttons.

2. User clicks "Visable" UI
   → Sends message to `background.js`  
   → Fetches question text → Calls Gemini API 
   → Shows explanation tooltip.

3. User requests translation  
   → Sends message with translate toggle  
   → Background calls
   → Displays translated text under the question.

## How It Works
1. User visits IRCC website 
   → The content script detects form labels and injects 💡 “Help” buttons beside them.

3. User requests translation 
   → Sends `{ action: "translate" }` to background service  
   → Translates the explanation  
   → Translated text appears under the question.

4. Auto-fill Mode (Optional)  
   → Uses saved profile data (from popup) to fill common fields like name, address, phone, and nationality.

