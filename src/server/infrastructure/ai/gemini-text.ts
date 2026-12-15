import { config } from '@/server/config';
import type { TextAssistant } from '@/server/application/ports';
import { geminiEnabled } from '../ocr/engine';

/**
 * Bantuan menulis dengan Gemini lewat REST generateContent. Aktif bila kunci API ada dan mesin tidak dipaksa ke
 * pembaca lokal. Teks dikirim ke Google; kunci hanya di header, tidak pernah di URL atau log.
 */
export const geminiAssistant: TextAssistant = {
  enabled: () => geminiEnabled(),
  async generate({ system, prompt }) {
    const { geminiKey, geminiModel, geminiUrl, timeoutMs } = config.ocr;
    if (!geminiKey) throw new Error('GEMINI_API_KEY belum diatur');
    const res = await fetch(`${geminiUrl.replace(/\/$/, '')}/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 4096 },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`Gemini menjawab ${res.status}`);
    const json = await res.json();
    const cand = json?.candidates?.[0];
    const text = (cand?.content?.parts || []).map((p: { text?: string }) => p.text || '').join('').trim();
    if (!text) throw new Error(`Gemini tidak mengembalikan teks${cand?.finishReason ? ` (${cand.finishReason})` : ''}`);
    return text;
  },
};
