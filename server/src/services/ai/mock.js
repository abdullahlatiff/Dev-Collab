// Rule-based stand-ins for the Gemini features. Used when GEMINI_API_KEY is missing
// or Gemini fails, so the demo never breaks. Output has the same shape as the real thing.

import { asksForProjects } from './intent.js';

const TECH_WORDS = [
  'react', 'next.js', 'vue', 'angular', 'svelte', 'node', 'express', 'django', 'flask', 'fastapi',
  'spring', 'laravel', 'mongodb', 'postgresql', 'mysql', 'firebase', 'supabase', 'redis', 'python',
  'javascript', 'typescript', 'java', 'kotlin', 'swift', 'flutter', 'react native', 'c++', 'c#',
  'unity', 'tensorflow', 'pytorch', 'opencv', 'docker', 'aws', 'tailwind', 'bootstrap', 'figma',
  'arduino', 'raspberry pi', 'graphql', 'rust', 'go',
];

const STOP = new Set(
  'a an the and or but for with to of in on at by is are was were be been it this that my our we i you app project build make using use'.split(' ')
);

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const words = (s = '') => s.toLowerCase().match(/[a-z0-9#+.]+/g) || [];

// names that are not just "first letter uppercase"
const TECH_LABELS = {
  'next.js': 'Next.js', vue: 'Vue', go: 'Go', aws: 'AWS', javascript: 'JavaScript', typescript: 'TypeScript',
  mongodb: 'MongoDB', postgresql: 'PostgreSQL', mysql: 'MySQL', fastapi: 'FastAPI', tensorflow: 'TensorFlow',
  pytorch: 'PyTorch', opencv: 'OpenCV', graphql: 'GraphQL', 'react native': 'React Native', 'raspberry pi': 'Raspberry Pi',
};

// whole words only, so "javascript" is not Java and "trust" is not Rust
function mentions(text, tech) {
  // "go" is also an everyday verb, so it needs a hint that the language is meant
  if (tech === 'go') return /\bgolang\b/i.test(text) || /\b(in|with|using) Go\b|[,/+] ?Go\b(?= ?([,./+]|$))/.test(text);
  const name = tech.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![a-z0-9])${name}(\\.?js)?(?![a-z0-9+#])`, 'i').test(text);
}

function detectTech(text) {
  return TECH_WORDS.filter((w) => mentions(text, w)).map((w) => TECH_LABELS[w] || cap(w));
}

function keywords(text, n = 5) {
  const counts = {};
  for (const w of words(text)) if (w.length > 3 && !STOP.has(w)) counts[w] = (counts[w] || 0) + 1;
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([w]) => w);
}

export function projectCoach({ notes, status }) {
  const tech = detectTech(notes);
  // tech names make bad titles, so leave them out of the keywords
  const keys = keywords(notes, 12).filter((k) => !TECH_WORDS.includes(k)).slice(0, 6);
  const firstSentence = notes.split(/[.!?\n]/).find((s) => s.trim().length > 10)?.trim() || notes.slice(0, 80);
  const title = keys.slice(0, 3).map(cap).join(' ') || 'My Project';
  const base = { idea: [0, 30], 'in-progress': [40, 150], abandoned: [25, 120], completed: [80, 400] }[status] || [20, 100];
  return {
    title: title.length > 60 ? title.slice(0, 60) : title,
    summary: cap(firstSentence).slice(0, 180),
    description: [
      `## Overview`,
      cap(notes.trim()),
      ``,
      `## What's done`,
      `- Core idea and early structure${tech.length ? ` (${tech.join(', ')})` : ''}`,
      ``,
      `## What's left`,
      `- Finish the main features and clean up the code`,
      `- Write a proper README and setup guide`,
      `- Deploy a demo so people can try it`,
      ``,
      `## Who would fit`,
      `Anyone comfortable with ${tech.slice(0, 2).join(' and ') || 'the stack above'} who wants a real project to finish.`,
    ].join('\n'),
    tags: keys.slice(0, 5),
    techStack: tech.slice(0, 8),
    priceRange: { min: base[0], max: base[1] },
    source: 'mock',
  };
}

export function revivalPlan(project) {
  const stack = project.techStack?.join(', ') || 'the current stack';
  return {
    diagnosis: `"${project.title}" stalled at about ${project.progress || 0}% done. Most projects like this stop because the scope grew faster than the time available. The quickest way back is to shrink it to one working path, then grow it again.`,
    steps: [
      { title: 'Get it running again', detail: `Clone the repo, update dependencies for ${stack} and fix whatever no longer builds. Write down every setup step in the README as you go.`, effort: '1-2 days' },
      { title: 'Cut the scope', detail: 'List every planned feature, keep the 3 that make the project useful, move the rest to a "later" list.', effort: '2 hours' },
      { title: 'Finish one complete flow', detail: 'Pick the main user journey and make it work end to end, even if it looks rough.', effort: '1 week' },
      { title: 'Bring in a collaborator', detail: `Open the project to collaboration and ask for ${project.rolesNeeded?.[0] || 'one developer'} to own a clear part of the work.`, effort: 'ongoing' },
      { title: 'Ship a demo', detail: 'Deploy a free demo (Vercel, Render, Netlify) and share it in the feed to get feedback.', effort: '1 day' },
    ],
    rolesNeeded: project.rolesNeeded?.length ? project.rolesNeeded : ['Full-stack developer', 'UI designer'],
    quickWins: ['Fix the README', 'Add screenshots', 'Close or label old issues'],
    source: 'mock',
  };
}

// score = shared skills/tech, small boosts for availability and a filled profile
export function matchCollaborators(project, users) {
  const need = new Set([...(project.techStack || []), ...(project.tags || []), ...(project.rolesNeeded || [])].map((s) => s.toLowerCase()));
  return users
    .map((u) => {
      const shared = (u.skills || []).filter((s) => need.has(s.toLowerCase()));
      let score = shared.length * 20 + (u.availability === 'open' ? 15 : 0) + (u.headline ? 5 : 0);
      score = Math.min(98, score + 10);
      const reason = shared.length
        ? `Knows ${shared.slice(0, 3).join(', ')}${u.availability === 'open' ? ' and is open to collaborate' : ''}.`
        : `${u.availability === 'open' ? 'Open to collaborate' : 'Active member'} with a related ${u.kind} background.`;
      return { userId: String(u._id), score, reason };
    })
    .sort((a, b) => b.score - a.score);
}

export function recommendProjects(user, projects) {
  const mine = new Set((user.skills || []).map((s) => s.toLowerCase()));
  return projects
    .map((p) => {
      const overlap = [...(p.techStack || []), ...(p.tags || [])].filter((t) => mine.has(t.toLowerCase()));
      const score = overlap.length * 10 + (p.openToCollab ? 3 : 0) + (p.status === 'abandoned' ? 2 : 0);
      return {
        projectId: String(p._id),
        score,
        reason: overlap.length ? `Matches your ${overlap.slice(0, 2).join(' & ')} skills` : 'Popular with the community',
      };
    })
    .sort((a, b) => b.score - a.score);
}

export function assistantReply(question, context) {
  const q = question.toLowerCase();
  const found = `Here are a few projects that might fit what you asked:\n${context}\n\nYou can narrow it down in Explore with the status, tech and price filters.`;
  if (asksForProjects(question))
    return context
      ? found
      : "I couldn't find a project that matches that. Try a different technology, or use the status, tech and price filters in Explore.";
  if (/sell|price|buy|checkout|refund/.test(q))
    return 'To sell a project, open it, choose Edit → Marketplace and pick "Sell a copy" (many buyers get the files) or "Transfer ownership" (one buyer becomes the new owner). Checkout is simulated, no real money moves, and buyers can refund within 7 days from My Orders.';
  if (/collab|join|team|invite/.test(q))
    return 'Open any project marked "Open to collaborate" and press "Request to join". Owners can also invite people from the project page; the AI Collaborator Match shows who fits best. Once accepted, you get the project workspace with a task board, chat and meetings.';
  if (/meet|call|video/.test(q))
    return 'Meetings live in each project workspace. Click "Create Meet", which opens Google Meet in a new tab, copy the link back into the form and pick a time. Every member gets a notification.';
  if (/abandon|revive|finish|stuck/.test(q))
    return 'For a stalled project, open it and use "AI Revival Plan". It gives a step-by-step plan to get it moving again. Marking it "Open to collaborate" also helps it show up in Explore.';
  if (context && /\bprojects?\b/.test(q) && !/\bhow\b/.test(q)) return found;
  return 'I can help you find projects, explain how collaboration, the marketplace or workspaces work, or polish your project description. What are you trying to do?';
}
