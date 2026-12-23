export function timeAgo(date) {
  if (!date) return '';
  const s = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 45) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d > 300 ? 'numeric' : undefined });
}

export const money = (n) => `$${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

export const dateTime = (d) =>
  new Date(d).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export const fileSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export const STATUS_LABEL = { idea: 'Idea', 'in-progress': 'In progress', abandoned: 'Abandoned', completed: 'Completed' };
export const TASK_LABEL = { todo: 'To do', 'in-progress': 'In progress', review: 'Review', done: 'Done' };

// stable colours from a string, used for avatars and project covers without an image
const PALETTE = [
  ['#3b64a8', '#4b3f8f'],
  ['#1f7a72', '#1d4f6e'],
  ['#b5482a', '#7a2c46'],
  ['#6d4fa8', '#8a3a78'],
  ['#93641d', '#8a3b22'],
  ['#3a7a4c', '#1f5f63'],
  ['#a0416a', '#6a3a86'],
  ['#4d6080', '#35506a'],
];
export function gradientFor(text = '') {
  let h = 0;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [a, b] = PALETTE[h % PALETTE.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}

export const initials = (name = '?') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');
