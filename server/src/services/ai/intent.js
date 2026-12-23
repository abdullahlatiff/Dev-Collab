// Works out what an assistant question is asking for. Used to pick real projects for the answer
// and by the rule-based fallback.

const STATUS_WORDS = [
  [/\babandoned\b/, ['abandoned']],
  [/\bunfinished\b/, ['abandoned', 'in-progress']],
  [/\bin[- ]progress\b/, ['in-progress']],
  [/\b(completed|finished)\b/, ['completed']],
];

// words that say nothing about the topic of a project
const FILLER = new Set(
  'the and for with from that this are can you what which who how does work some any all need want would like please give show find list browse search suggest recommend looking project projects app apps abandoned unfinished completed finished progress'.split(' ')
);

// "find React projects" is a search, "how do I find a project?" and "find collaborators for my project" are not
export function asksForProjects(question) {
  const q = question.toLowerCase();
  return (
    /\b(find|show|list|browse|search|suggest|recommend|looking for)\b/.test(q) &&
    /\b(projects?|apps?|games?)\b/.test(q) &&
    !/\bhow\b/.test(q) &&
    !/\b(collaborators?|teammates?|developers?|designers?|people|someone)\b/.test(q)
  );
}

export function projectQuery(question) {
  const q = question.toLowerCase();
  const statuses = STATUS_WORDS.filter(([rx]) => rx.test(q)).flatMap(([, s]) => s);
  const words = (q.match(/[a-z0-9#+.]{3,}/g) || [])
    .map((w) => w.replace(/\.+$/, '').replace(/^games$/, 'game'))
    .filter((w) => w.length >= 3 && !FILLER.has(w))
    .slice(0, 6);
  return { words, statuses: [...new Set(statuses)] };
}
