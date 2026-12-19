import env from './config/env.js';
import { connectDB } from './config/db.js';
import app from './app.js';
import Project from './models/Project.js';
import { purgeProject } from './modules/projects.js';
import { aiMode } from './services/ai/index.js';

// projects in the trash for more than 30 days are removed for good
async function emptyTrash() {
  const cutoff = new Date(Date.now() - 30 * 864e5);
  const old = await Project.find({ deletedAt: { $lt: cutoff }, purged: false });
  for (const p of old) await purgeProject(p);
  if (old.length) console.log(`Trash: purged ${old.length} old project(s)`);
}

async function start() {
  await connectDB();
  app.listen(env.port, () => {
    console.log(`Dev-Collab API on http://localhost:${env.port}  (AI: ${aiMode()})`);
  });
  emptyTrash().catch((e) => console.warn('trash cleanup failed', e.message));
  setInterval(() => emptyTrash().catch(() => {}), 6 * 60 * 60 * 1000);
}

start().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
