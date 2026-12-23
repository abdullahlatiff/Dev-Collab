import { Router } from 'express';
import { z } from 'zod';
import Project, { STATUSES, CATEGORIES } from '../models/Project.js';
import { PUBLIC_USER } from '../models/User.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { escapeRegex, pageParams, paged } from '../utils/http.js';
import { remember } from '../utils/cache.js';
import * as ai from '../services/ai/index.js';
import { asksForProjects, projectQuery } from '../services/ai/intent.js';

const router = Router();
const KEEP_MS = 30 * 1000;
const LIVE = { isDraft: false, deletedAt: null };
const CARD = 'title summary status category techStack tags cover sale openToCollab owner views salesCount progress members updatedAt createdAt';

function buildFilter(q) {
  const filter = { ...LIVE };
  if (q.q) {
    const rx = new RegExp(escapeRegex(String(q.q).trim()), 'i');
    filter.$or = [{ title: rx }, { summary: rx }, { tags: rx }, { techStack: rx }];
  }
  if (CATEGORIES.includes(q.category)) filter.category = q.category;
  if (q.status) {
    const s = String(q.status).split(',').filter((x) => STATUSES.includes(x));
    if (s.length) filter.status = { $in: s };
  }
  if (q.tech) {
    const t = String(q.tech).split(',').map((x) => new RegExp(`^${escapeRegex(x.trim())}$`, 'i'));
    filter.techStack = { $all: t };
  }
  if (q.openToCollab === 'true') filter.openToCollab = true;
  if (q.forSale === 'true') filter['sale.mode'] = { $ne: 'none' };
  if (q.saleMode === 'copy' || q.saleMode === 'transfer') filter['sale.mode'] = q.saleMode;
  const min = Number(q.minPrice);
  const max = Number(q.maxPrice);
  if (q.minPrice !== undefined && !Number.isNaN(min)) filter['sale.price'] = { ...filter['sale.price'], $gte: min };
  if (q.maxPrice !== undefined && q.maxPrice !== '' && !Number.isNaN(max)) filter['sale.price'] = { ...filter['sale.price'], $lte: max };
  return filter;
}

const SORTS = {
  new: { createdAt: -1 },
  updated: { updatedAt: -1 },
  popular: { views: -1, createdAt: -1 },
  'price-asc': { 'sale.price': 1 },
  'price-desc': { 'sale.price': -1 },
};

// trending = activity weighted by freshness (a simple "hacker news" style decay)
function trendScore(p) {
  const ageDays = (Date.now() - new Date(p.updatedAt).getTime()) / 864e5;
  const points = p.views + p.members.length * 15 + p.salesCount * 25;
  return points / Math.pow(ageDays + 2, 1.5);
}

router.get('/projects', async (req, res) => {
  const filter = buildFilter(req.query);
  const p = pageParams(req.query, 12, 48);
  const sortKey = req.query.sort || 'new';

  if (sortKey === 'trending') {
    // small enough to score in memory for a student-sized dataset
    const sorted = await remember(`projects:trending:${JSON.stringify(req.query)}`, KEEP_MS, async () => {
      const all = await Project.find(filter).select(CARD).populate('owner', PUBLIC_USER).limit(500);
      return all.sort((a, b) => trendScore(b) - trendScore(a));
    });
    return res.json(paged(sorted.slice(p.skip, p.skip + p.limit), sorted.length, p));
  }

  const [items, total] = await remember(`projects:${JSON.stringify(req.query)}`, KEEP_MS, () =>
    Promise.all([
      Project.find(filter).select(CARD).populate('owner', PUBLIC_USER).sort(SORTS[sortKey] || SORTS.new).skip(p.skip).limit(p.limit),
      Project.countDocuments(filter),
    ])
  );
  res.json(paged(items, total, p));
});

router.get('/trending', async (req, res) => {
  const top = await remember('trending', KEEP_MS, async () => {
    const since = new Date(Date.now() - 60 * 864e5);
    const recent = await Project.find({ ...LIVE, updatedAt: { $gte: since } }).select(CARD).populate('owner', PUBLIC_USER).limit(300);
    return recent.sort((a, b) => trendScore(b) - trendScore(a)).slice(0, 6);
  });
  res.json(top);
});

// typeahead for the search bar
router.get('/suggest', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ projects: [], tech: [] });
  const rx = new RegExp(`^${escapeRegex(q)}|\\s${escapeRegex(q)}`, 'i');
  const [projects, tech] = await Promise.all([
    Project.find({ ...LIVE, title: rx }).select('title status').limit(5),
    Project.distinct('techStack', { ...LIVE, techStack: new RegExp(`^${escapeRegex(q)}`, 'i') }),
  ]);
  res.json({
    projects,
    tech: tech.filter((t) => t.toLowerCase().startsWith(q.toLowerCase())).slice(0, 5),
  });
});

router.get('/meta', async (req, res) => {
  const techCounts = await remember('meta', KEEP_MS, () =>
    Project.aggregate([
      { $match: LIVE },
      { $unwind: '$techStack' },
      { $group: { _id: '$techStack', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 20 },
    ])
  );
  res.json({ categories: CATEGORIES, statuses: STATUSES, tech: techCounts.map((t) => t._id) });
});

router.get('/recommended', requireAuth, async (req, res) => {
  const items = await remember(`recommended:${req.user._id}`, KEEP_MS, () => recommendedFor(req.user));
  res.json({ items, mode: ai.aiMode() });
});

async function recommendedFor(user) {
  const candidates = await Project.find({ ...LIVE, owner: { $ne: user._id }, 'members.user': { $ne: user._id } })
    .select(CARD)
    .populate('owner', PUBLIC_USER)
    .sort({ updatedAt: -1 })
    .limit(40);
  const ranked = await ai.recommendProjects(user, candidates);
  const byId = new Map(candidates.map((p) => [String(p._id), p]));
  return ranked
    .slice(0, 6)
    .map((r) => (byId.has(String(r.projectId)) ? { project: byId.get(String(r.projectId)), reason: r.reason } : null))
    .filter(Boolean);
}

// "Ask Dev-Collab" assistant
router.post(
  '/assistant',
  requireAuth,
  validate(
    z.object({
      messages: z
        .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().trim().min(1).max(2000) }))
        .min(1)
        .max(20),
    })
  ),
  async (req, res) => {
    const { messages } = req.body;
    const question = messages[messages.length - 1].text;
    // give the model real projects to talk about, picked by simple keyword match
    const { words, statuses } = projectQuery(question);
    let matches = [];
    if (words.length || asksForProjects(question)) {
      const filter = { ...LIVE };
      if (statuses.length) filter.status = { $in: statuses };
      if (words.length) {
        const rxs = words.map((w) => new RegExp(escapeRegex(w), 'i'));
        filter.$or = [{ title: { $in: rxs } }, { tags: { $in: rxs } }, { techStack: { $in: rxs } }, { summary: { $in: rxs } }];
      }
      matches = await Project.find(filter)
        .sort({ updatedAt: -1 })
        .select('title summary status techStack sale')
        .limit(5);
    }
    const context = matches
      .map((p) => `- "${p.title}" (${p.status}${p.sale.mode !== 'none' ? `, for sale $${p.sale.price}` : ''}) [link: /projects/${p._id}]: ${p.summary}`)
      .join('\n');
    const reply = await ai.assistant(messages, context);
    res.json({
      reply,
      projects: matches.map((p) => ({ _id: p._id, title: p.title, status: p.status })),
      mode: ai.aiMode(),
    });
  }
);

export default router;
