// Every AI feature tries Gemini first and falls back to the rule-based mock.
import { geminiEnabled, askJson, askChat } from './gemini.js';
import * as mock from './mock.js';

export const aiMode = () => (geminiEnabled() ? 'gemini' : 'mock');

async function tryGemini(fn, fallback) {
  if (!geminiEnabled()) return fallback();
  try {
    return await fn();
  } catch (err) {
    console.warn('Gemini failed, using fallback:', err.message);
    return fallback();
  }
}

const clip = (s = '', n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);

export function projectCoach({ notes, status, category }) {
  return tryGemini(async () => {
    const out = await askJson(`Turn these rough notes about a ${status || ''} ${category || ''} project into a listing.
Notes: """${clip(notes, 3000)}"""
Return JSON: {"title": string (max 60 chars), "summary": string (max 180 chars),
"description": markdown string with sections Overview, What's done, What's left, Who would fit,
"tags": string[] (max 5, lowercase), "techStack": string[] (max 8),
"priceRange": {"min": number, "max": number} in USD for selling the project as-is}`);
    return {
      title: String(out.title || '').slice(0, 100),
      summary: String(out.summary || '').slice(0, 200),
      description: String(out.description || ''),
      tags: (out.tags || []).slice(0, 5).map(String),
      techStack: (out.techStack || []).slice(0, 8).map(String),
      priceRange: { min: Number(out.priceRange?.min) || 0, max: Number(out.priceRange?.max) || 0 },
      source: 'gemini',
    };
  }, () => mock.projectCoach({ notes, status }));
}

export function revivalPlan(project) {
  return tryGemini(async () => {
    const out = await askJson(`This project is stalled. Make a realistic revival plan.
Title: ${project.title}
Status: ${project.status}, progress ${project.progress}%
Tech: ${project.techStack.join(', ')}
Description: """${clip(project.description, 2500)}"""
Return JSON: {"diagnosis": string (2-3 sentences), "steps": [{"title": string, "detail": string, "effort": string}] (4-6 steps),
"rolesNeeded": string[], "quickWins": string[] (max 3)}`);
    return { ...out, steps: (out.steps || []).slice(0, 8), source: 'gemini' };
  }, () => mock.revivalPlan(project));
}

export function matchCollaborators(project, users) {
  const fallback = () => mock.matchCollaborators(project, users);
  if (!users.length) return [];
  return tryGemini(async () => {
    const people = users
      .map((u) => `${u._id} | ${u.kind} | ${u.headline} | skills: ${u.skills.join(', ')} | ${u.availability}`)
      .join('\n');
    const out = await askJson(`Project "${project.title}" (${project.techStack.join(', ')}), needs: ${project.rolesNeeded.join(', ') || 'any help'}.
Summary: ${clip(project.summary, 300)}
Candidates (id | kind | headline | skills | availability):
${people}
Rank the best fits. Return JSON: [{"userId": string, "score": number 0-100, "reason": string (one sentence)}]. Only use ids from the list.`);
    const ids = new Set(users.map((u) => String(u._id)));
    const ranked = (Array.isArray(out) ? out : []).filter((r) => ids.has(String(r.userId)));
    return ranked.length ? ranked.sort((a, b) => b.score - a.score) : fallback();
  }, fallback);
}

export function recommendProjects(user, projects) {
  const fallback = () => mock.recommendProjects(user, projects);
  if (!projects.length) return [];
  return tryGemini(async () => {
    const list = projects
      .map((p) => `${p._id} | ${p.title} | ${p.status} | ${[...p.techStack, ...p.tags].join(', ')}`)
      .join('\n');
    const out = await askJson(`User: ${user.kind}, headline "${user.headline}", skills: ${user.skills.join(', ')}.
Projects (id | title | status | tech/tags):
${list}
Pick the 6 best for this user. Return JSON: [{"projectId": string, "score": number, "reason": string (max 8 words)}]. Only use ids from the list.`);
    const ids = new Set(projects.map((p) => String(p._id)));
    const ranked = (Array.isArray(out) ? out : []).filter((r) => ids.has(String(r.projectId)));
    return ranked.length ? ranked : fallback();
  }, fallback);
}

export function assistant(history, context) {
  const last = history[history.length - 1]?.text || '';
  return tryGemini(
    async () => (await askChat(history, context)) || mock.assistantReply(last, context),
    () => mock.assistantReply(last, context)
  );
}
