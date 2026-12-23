import { GoogleGenAI } from '@google/genai';
import env from '../../config/env.js';

let client = null;
if (env.geminiKey) client = new GoogleGenAI({ apiKey: env.geminiKey });

export const geminiEnabled = () => !!client;

const SYSTEM = `You are the assistant inside Dev-Collab, a platform where developers, designers and
creators share unfinished or abandoned projects, find collaborators, buy or sell projects and build
together in project workspaces. Be practical, specific and brief. Never invent users or projects
that were not given to you.`;

function withTimeout(promise, ms = 20000) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini timed out')), ms)),
  ]);
}

// ask for JSON and parse it. Throws on anything odd so the caller can fall back to the mock.
export async function askJson(prompt) {
  const res = await withTimeout(
    client.models.generateContent({
      model: env.geminiModel,
      contents: prompt,
      config: { systemInstruction: SYSTEM, responseMimeType: 'application/json', temperature: 0.6 },
    })
  );
  const text = (res.text || '').trim().replace(/^```json\s*|```$/g, '');
  return JSON.parse(text);
}

// plain chat reply, history = [{ role: 'user'|'assistant', text }]
export async function askChat(history, context) {
  const contents = history.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.text }],
  }));
  const res = await withTimeout(
    client.models.generateContent({
      model: env.geminiModel,
      contents,
      config: {
        systemInstruction: `${SYSTEM}\n\nUseful platform data for this answer:\n${context || 'No matching projects found for this question.'}`,
        temperature: 0.7,
        maxOutputTokens: 700,
      },
    })
  );
  return (res.text || '').trim();
}
