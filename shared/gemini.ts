// Minimal Gemini generateContent client shared by the extension and proxy.
import { SYSTEM_INSTRUCTION } from './prompts';

export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

export class GeminiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'GeminiError';
  }
}

export interface GenerateOptions {
  apiKey: string;
  prompt: string;
  model?: string;
  maxOutputTokens?: number;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
}

export async function generate({
  apiKey,
  prompt,
  model = DEFAULT_MODEL,
  // Generous because newer models may spend part of the budget on reasoning.
  maxOutputTokens = 1024,
  fetchImpl = fetch,
  signal,
}: GenerateOptions): Promise<string> {
  const res = await fetchImpl(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens },
    }),
    signal,
  });

  let data: GeminiResponse = {};
  try {
    data = (await res.json()) as GeminiResponse;
  } catch {
    // non-JSON error body; handled below
  }

  if (!res.ok) {
    throw new GeminiError(data.error?.message ?? `Gemini request failed (${res.status})`, res.status);
  }
  if (data.promptFeedback?.blockReason) {
    throw new GeminiError(`Request blocked: ${data.promptFeedback.blockReason}`, 422);
  }
  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim();
  if (!text) throw new GeminiError('The model returned an empty answer', 502);
  return text;
}
