/**
 * Minimal OpenAI-compatible chat client.
 * Configure via env:
 *   AI_API_KEY    - API key (required to enable real AI)
 *   AI_BASE_URL   - base URL, default https://api.openai.com/v1
 *                   (works with OpenAI, Groq, OpenRouter, Gemini OpenAI-compat, etc.)
 *   AI_MODEL      - model name, default gpt-4o-mini
 */

const AI_BASE_URL = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
const AI_MODEL = process.env.AI_MODEL || 'gpt-4o-mini';

function isConfigured() {
  return Boolean(process.env.AI_API_KEY);
}

/**
 * Send a chat completion request.
 * @param {Array<{role:string, content:string}>} messages
 * @returns {Promise<string|null>} assistant text, or null if AI is not configured / request fails
 */
async function chatCompletion(messages) {
  if (!isConfigured()) return null;

  try {
    const res = await fetch(`${AI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.AI_API_KEY}`,
      },
      body: JSON.stringify({ model: AI_MODEL, messages, temperature: 0.4 }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      console.error(`[aiClient] AI request failed (${res.status}): ${body.slice(0, 300)}`);
      return null;
    }

    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  } catch (error) {
    console.error('[aiClient] AI request error:', error.message);
    return null;
  }
}

module.exports = { chatCompletion, isConfigured };
