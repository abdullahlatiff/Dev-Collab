// Fills the database with demo data. WARNING: it wipes the existing data first.
// Run with:  npm run seed
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import env from '../config/env.js';
import User from '../models/User.js';
import Project from '../models/Project.js';
import {
  Follow, CollabRequest, Order, OwnershipHistory, Post, Comment, Like, Bookmark,
  Conversation, Message, Notification, Task, Meeting, Activity, Report, AuditLog,
} from '../models/index.js';

if (env.isProd && !process.argv.includes('--force')) {
  console.error('Refusing to wipe a production database. Add --force if you really mean it.');
  process.exit(1);
}

const PASSWORD = 'DevCollab123';
const days = (n) => new Date(Date.now() - n * 864e5);
const inDays = (n, h = 15) => {
  const d = new Date(Date.now() + n * 864e5);
  d.setHours(h, 0, 0, 0);
  return d;
};

const people = [
  { name: 'Admin', username: 'admin', email: 'admin@devcollab.dev', role: 'admin', kind: 'developer', headline: 'Keeping Dev-Collab running', skills: ['Node', 'MongoDB'] },
  { name: 'Abdullah Latif', username: 'abdullah', kind: 'developer', headline: 'Full-stack MERN developer', skills: ['React', 'Node', 'Express', 'MongoDB', 'JavaScript'], location: 'Islamabad', bio: 'I like building tools that help small teams ship. Currently into real-time apps and clean APIs.' },
  { name: 'Hammad Manzoor', username: 'hammad', kind: 'developer', headline: 'Backend & security enthusiast', skills: ['Node', 'Express', 'JWT', 'Python', 'Docker'], location: 'Islamabad', bio: 'Backend developer who enjoys auth, payments and making things fast and safe.' },
  { name: 'Syed Hamza', username: 'hamza', kind: 'designer', headline: 'UI/UX designer who codes a bit', skills: ['Figma', 'UI Design', 'React', 'CSS', 'Bootstrap'], location: 'Rawalpindi', bio: 'Designing clean, accessible interfaces. I turn rough ideas into flows people enjoy.' },
  { name: 'Ayesha Khan', username: 'ayesha', kind: 'developer', headline: 'ML engineer, computer vision', skills: ['Python', 'PyTorch', 'OpenCV', 'FastAPI', 'AI / ML'], location: 'Lahore', bio: 'Working on vision models for agriculture. Looking for frontend people to help me ship demos.' },
  { name: 'Bilal Ahmed', username: 'bilal', kind: 'developer', headline: 'Flutter & Firebase mobile dev', skills: ['Flutter', 'Dart', 'Firebase', 'Kotlin'], location: 'Karachi', availability: 'busy', bio: '3 years of mobile apps. Busy this month but happy to review code.' },
  { name: 'Sara Malik', username: 'sara', kind: 'creator', headline: 'Tech writer & YouTuber', skills: ['Technical Writing', 'Video', 'Markdown', 'Community'], location: 'Islamabad', bio: 'I explain dev topics in Urdu and English. I love documenting open source projects.' },
  { name: 'Omar Farooq', username: 'omar', kind: 'developer', headline: 'Game dev with Unity and C#', skills: ['Unity', 'C#', 'Blender', 'Game'], location: 'Peshawar', bio: 'Indie game dev. I have three half-finished games and no time for any of them.' },
  { name: 'Zainab Raza', username: 'zainab', kind: 'designer', headline: 'Product designer, design systems', skills: ['Figma', 'Design Systems', 'Prototyping', 'UI Design'], location: 'Lahore', bio: 'I build design systems and love helping dev projects look professional.' },
  { name: 'Usman Tariq', username: 'usman', kind: 'developer', headline: 'IoT and embedded systems', skills: ['Arduino', 'Raspberry Pi', 'C++', 'Python', 'IoT'], location: 'Islamabad', bio: 'Sensors, microcontrollers and dashboards. Space tech nerd.' },
];

const projectData = [
  { by: 'abdullah', title: 'StudySync', summary: 'Shared study planner for university groups with deadlines and reminders.', category: 'Web App', status: 'in-progress', progress: 55, techStack: ['React', 'Node', 'MongoDB'], tags: ['education', 'productivity'], rolesNeeded: ['UI designer', 'React developer'], sale: { mode: 'none', price: 0 }, members: ['hamza'] },
  { by: 'ayesha', title: 'CropDoctor', summary: 'Detect crop diseases from leaf photos with a lightweight CNN.', category: 'AI / ML', status: 'abandoned', progress: 40, techStack: ['Python', 'PyTorch', 'FastAPI'], tags: ['agriculture', 'computer-vision'], rolesNeeded: ['React developer', 'Mobile developer'], sale: { mode: 'copy', price: 45 } },
  { by: 'omar', title: 'Pixel Runner', summary: 'A 2D endless runner with a level editor, about 70% done.', category: 'Game', status: 'abandoned', progress: 70, techStack: ['Unity', 'C#'], tags: ['game', '2d'], rolesNeeded: ['Pixel artist'], sale: { mode: 'transfer', price: 120, keepSeller: true } },
  { by: 'hammad', title: 'AuthKit Express', summary: 'Drop-in JWT auth starter for Express with refresh tokens and rate limits.', category: 'Dev Tool', status: 'completed', progress: 100, techStack: ['Node', 'Express', 'JWT', 'MongoDB'], tags: ['auth', 'starter'], sale: { mode: 'copy', price: 15 } },
  { by: 'zainab', title: 'Nimbus UI Kit', summary: 'Dark-first Figma UI kit with 120 components and tokens.', category: 'Design / UI Kit', status: 'completed', progress: 100, techStack: ['Figma'], tags: ['design-system', 'ui-kit'], sale: { mode: 'copy', price: 25 } },
  { by: 'usman', title: 'SkyWatch Station', summary: 'Raspberry Pi weather station that streams to a live web dashboard.', category: 'IoT / Hardware', status: 'in-progress', progress: 60, techStack: ['Raspberry Pi', 'Python', 'React'], tags: ['iot', 'weather'], rolesNeeded: ['React developer'], members: ['abdullah'] },
  { by: 'bilal', title: 'HalalBites', summary: 'Flutter app that finds halal food spots nearby with reviews.', category: 'Mobile App', status: 'abandoned', progress: 35, techStack: ['Flutter', 'Firebase'], tags: ['food', 'maps'], rolesNeeded: ['Flutter developer'], sale: { mode: 'transfer', price: 80 } },
  { by: 'sara', title: 'DevDocs Urdu', summary: 'Translating popular web dev docs into Urdu for new learners.', category: 'Other', status: 'idea', progress: 10, techStack: ['Markdown', 'Next.js'], tags: ['education', 'open-source'], rolesNeeded: ['Translator', 'Next.js developer'] },
  { by: 'hamza', title: 'Portfolio Forge', summary: 'Generate a clean portfolio site from your GitHub profile.', category: 'Web App', status: 'idea', progress: 5, techStack: ['React', 'Bootstrap', 'GitHub API'], tags: ['portfolio', 'generator'], rolesNeeded: ['Backend developer'] },
  { by: 'ayesha', title: 'Signboard OCR', summary: 'Read Urdu shop signboards from photos and translate them.', category: 'AI / ML', status: 'in-progress', progress: 30, techStack: ['Python', 'OpenCV', 'TensorFlow'], tags: ['ocr', 'urdu'], rolesNeeded: ['ML engineer'] },
  { by: 'abdullah', title: 'QueueLess', summary: 'Token queue system for clinics, patients get SMS when their turn is near.', category: 'Web App', status: 'completed', progress: 100, techStack: ['React', 'Express', 'MongoDB'], tags: ['health', 'queue'], sale: { mode: 'copy', price: 60 } },
  { by: 'omar', title: 'Dungeon Notes', summary: 'Tabletop RPG campaign notes app, half built in Vue.', category: 'Web App', status: 'abandoned', progress: 45, techStack: ['Vue', 'Firebase'], tags: ['games', 'notes'], rolesNeeded: ['Vue developer'], sale: { mode: 'transfer', price: 50 } },
];

function describe(p) {
  return `## Overview
${p.summary} This project started as a side project and grew from there.

## What's done
- Basic project structure and main screens
- ${p.techStack.join(', ')} setup working locally
- Around ${p.progress}% of the planned features

## What's left
- Finish the remaining features and polish the UI
- Write tests and a proper README
- Deploy a public demo

## Who would fit
Someone who knows **${p.techStack[0]}** and wants a real project for their portfolio.`;
}

async function run() {
  await mongoose.connect(env.mongoUri);
  console.log('Connected, clearing old data...');
  await mongoose.connection.db.dropDatabase();

  const hash = await bcrypt.hash(PASSWORD, 12);
  const users = {};
  for (const [i, p] of people.entries()) {
    users[p.username] = await User.create({
      email: `${p.username}@devcollab.dev`,
      ...p,
      passwordHash: hash,
      links: { github: `https://github.com/${p.username}`, linkedin: '', website: '', twitter: '' },
      experience: p.role === 'admin' ? [] : [{ title: p.headline.split(',')[0], company: 'Freelance', from: '2024-01', current: true }],
      createdAt: days(30 - i * 2),
    });
  }
  const U = (u) => users[u]._id;
  console.log(`Users: ${people.length}`);

  const projects = {};
  for (const [i, d] of projectData.entries()) {
    const members = [{ user: U(d.by), role: 'owner', title: 'Owner' }, ...(d.members || []).map((m) => ({ user: U(m), role: 'collaborator', title: 'Collaborator' }))];
    projects[d.title] = await Project.create({
      owner: U(d.by),
      title: d.title,
      summary: d.summary,
      description: describe(d),
      category: d.category,
      status: d.status,
      progress: d.progress,
      techStack: d.techStack,
      tags: d.tags,
      rolesNeeded: d.rolesNeeded || [],
      repoUrl: `https://github.com/${d.by}/${d.title.toLowerCase().replace(/\s+/g, '-')}`,
      openToCollab: d.status !== 'completed',
      members,
      sale: { keepSeller: false, ...d.sale },
      isDraft: false,
      wizardStep: 5,
      views: 20 + ((i * 37) % 180),
      createdAt: days(25 - i * 2),
      updatedAt: days(12 - i),
    });
    await OwnershipHistory.create({ project: projects[d.title]._id, to: U(d.by), reason: 'created', createdAt: days(25 - i * 2) });
  }
  // one draft so the drafts tab isn't empty
  await Project.create({ owner: U('abdullah'), title: 'Campus Lost & Found', summary: 'Half written idea', members: [{ user: U('abdullah'), role: 'owner' }], isDraft: true, wizardStep: 2 });
  console.log(`Projects: ${projectData.length + 1}`);
  const P = (t) => projects[t]._id;

  // follows
  const followPairs = [
    ['abdullah', 'hammad'], ['abdullah', 'hamza'], ['hammad', 'abdullah'], ['hamza', 'abdullah'], ['hamza', 'zainab'],
    ['ayesha', 'abdullah'], ['sara', 'ayesha'], ['omar', 'hamza'], ['zainab', 'hamza'], ['usman', 'abdullah'],
    ['bilal', 'ayesha'], ['hammad', 'usman'], ['abdullah', 'ayesha'], ['sara', 'abdullah'],
  ];
  for (const [a, b] of followPairs) {
    await Follow.create({ follower: U(a), following: U(b) });
    await User.updateOne({ _id: U(a) }, { $inc: { followingCount: 1 } });
    await User.updateOne({ _id: U(b) }, { $inc: { followersCount: 1 } });
  }

  // collaboration requests
  await CollabRequest.create([
    { project: P('CropDoctor'), type: 'request', from: U('abdullah'), to: U('ayesha'), role: 'React developer', message: 'I can build the web dashboard for the model results.' },
    { project: P('StudySync'), type: 'request', from: U('zainab'), to: U('abdullah'), role: 'UI designer', message: 'Love the idea, I can redo the planner screens in Figma.' },
    { project: P('Portfolio Forge'), type: 'invite', from: U('hamza'), to: U('hammad'), role: 'Backend developer', message: 'Want to handle the GitHub API side?' },
    { project: P('SkyWatch Station'), type: 'request', from: U('sara'), to: U('usman'), role: 'Docs', status: 'rejected', respondedAt: days(3), message: 'I can write the setup guide.' },
  ]);

  // orders (simulated)
  const o1 = await Order.create({ buyer: U('abdullah'), seller: U('hammad'), project: P('AuthKit Express'), projectTitle: 'AuthKit Express', mode: 'copy', amount: 15, paymentRef: 'SIM-SEED0001', cardLast4: '4242', createdAt: days(2) });
  await Order.create({ buyer: U('hamza'), seller: U('zainab'), project: P('Nimbus UI Kit'), projectTitle: 'Nimbus UI Kit', mode: 'copy', amount: 25, paymentRef: 'SIM-SEED0002', cardLast4: '4242', createdAt: days(9) });
  await Order.create({ buyer: U('usman'), seller: U('hammad'), project: P('AuthKit Express'), projectTitle: 'AuthKit Express', mode: 'copy', amount: 15, paymentRef: 'SIM-SEED0003', cardLast4: '1881', status: 'refunded', refundedAt: days(4), createdAt: days(6) });
  await Project.updateOne({ _id: P('AuthKit Express') }, { salesCount: 1 });
  await Project.updateOne({ _id: P('Nimbus UI Kit') }, { salesCount: 1 });

  // workspace: StudySync
  const ss = P('StudySync');
  await Task.create([
    { project: ss, title: 'Design the weekly planner screen', status: 'done', priority: 'high', label: 'Design', assignee: U('hamza'), order: 0, createdBy: U('abdullah') },
    { project: ss, title: 'Auth with JWT cookies', status: 'done', priority: 'high', label: 'Backend', assignee: U('abdullah'), order: 1, createdBy: U('abdullah') },
    { project: ss, title: 'Deadline reminder emails', status: 'in-progress', priority: 'medium', label: 'Backend', assignee: U('abdullah'), dueDate: inDays(4), order: 0, createdBy: U('abdullah') },
    { project: ss, title: 'Group invite flow', status: 'in-progress', priority: 'medium', label: 'Frontend', assignee: U('hamza'), dueDate: inDays(6), order: 1, createdBy: U('abdullah') },
    { project: ss, title: 'Dark mode for calendar view', status: 'review', priority: 'low', label: 'Frontend', assignee: U('hamza'), order: 0, createdBy: U('hamza') },
    { project: ss, title: 'Write README and setup guide', status: 'todo', priority: 'low', label: 'Docs', order: 0, createdBy: U('abdullah') },
    { project: ss, title: 'Deploy demo on Vercel + Render', status: 'todo', priority: 'medium', label: 'DevOps', dueDate: inDays(10), order: 1, createdBy: U('abdullah') },
  ]);
  await Meeting.create([
    { project: ss, title: 'Sprint planning', agenda: 'Decide the scope for the demo week.', startsAt: inDays(1, 16), durationMins: 45, meetUrl: 'https://meet.google.com/abc-defg-hij', createdBy: U('abdullah') },
    { project: ss, title: 'Design review', agenda: 'Go over the new planner screens.', startsAt: days(3), durationMins: 30, meetUrl: 'https://meet.google.com/xyz-abcd-efg', createdBy: U('hamza') },
  ]);
  await Activity.create([
    { project: ss, actor: U('abdullah'), text: 'published the project', createdAt: days(14) },
    { project: ss, actor: U('hamza'), text: 'joined the team as UI designer', createdAt: days(10) },
    { project: ss, actor: U('hamza'), text: 'moved "Design the weekly planner screen" to Done', createdAt: days(5) },
    { project: ss, actor: U('abdullah'), text: 'scheduled the meeting "Sprint planning"', createdAt: days(1) },
  ]);

  // chats
  const pchat = await Conversation.create({ type: 'project', project: ss, title: 'StudySync', createdBy: U('abdullah'), members: [{ user: U('abdullah') }, { user: U('hamza'), lastReadAt: days(1) }] });
  const dm = await Conversation.create({ type: 'direct', directKey: [String(U('abdullah')), String(U('hammad'))].sort().join(':'), createdBy: U('hammad'), members: [{ user: U('abdullah'), lastReadAt: days(1) }, { user: U('hammad') }] });
  const group = await Conversation.create({ type: 'group', title: 'Team Dev-Collab', createdBy: U('abdullah'), members: [{ user: U('abdullah') }, { user: U('hammad') }, { user: U('hamza') }] });
  const msgs = [
    [pchat, 'abdullah', 'Pushed the auth changes, can you check the login screen on mobile?', 20],
    [pchat, 'hamza', 'Looks good, the spacing on small screens needs a fix. On it.', 18],
    [pchat, 'abdullah', 'Perfect, sprint planning tomorrow at 4.', 2],
    [dm, 'hammad', 'Bro did you see the rate limit bug?', 30],
    [dm, 'abdullah', 'Yeah, fixed it with skipSuccessfulRequests', 28],
    [dm, 'hammad', 'Nice. Also bought your QueueLess idea for a demo next week 😄', 1],
    [group, 'abdullah', 'Viva is next week, everyone test their module please', 50],
    [group, 'hamza', 'Feed and profiles are ready', 45],
    [group, 'hammad', 'Marketplace refund flow done too', 40],
  ];
  for (const [c, who, text, hoursAgo] of msgs) {
    const at = new Date(Date.now() - hoursAgo * 3600e3);
    await Message.create({ conversation: c._id, sender: U(who), text, createdAt: at, updatedAt: at });
    await Conversation.updateOne({ _id: c._id }, { lastMessage: { text, sender: U(who), at }, updatedAt: at }, { timestamps: false });
  }

  // feed
  const postData = [
    ['ayesha', 'CropDoctor got 91% accuracy on the test set but I just don\'t have time to build the app around it. Looking for someone to take it over! #ai #computervision #rescue', 'CropDoctor', 5],
    ['abdullah', 'Shipped dark mode for StudySync today. Small thing but it took 3 evenings 😅 #react #buildinpublic', null, 1],
    ['hamza', 'Hot take: your side project doesn\'t need a design system. It needs 3 colors and consistent spacing. #design #ui', null, 2],
    ['omar', 'Selling Pixel Runner with full ownership. Level editor works, just needs art. #gamedev #unity #rescue', 'Pixel Runner', 3],
    ['sara', 'Starting a series on how to read open source code without getting lost. First video this weekend! #opensource #learning', null, 4],
    ['zainab', 'Nimbus UI Kit is now 120 components. Dark first, AA contrast on every pair. #design #figma', 'Nimbus UI Kit', 6],
    ['usman', 'SkyWatch now streams readings every 10 seconds to the dashboard. Need a React dev to make the charts pretty! #iot #raspberrypi', 'SkyWatch Station', 7],
    ['hammad', 'Reminder: hash passwords with bcrypt cost 12+, keep JWTs in httpOnly cookies, rate limit your login. That\'s 80% of student-app security. #security #node', null, 8],
  ];
  const posts = [];
  for (const [who, text, proj, d] of postData) {
    posts.push(
      await Post.create({
        // feed is sorted by _id, so give old posts ids from their (fake) creation time
        _id: mongoose.Types.ObjectId.createFromTime(Math.floor(days(d).getTime() / 1000)),
        author: U(who),
        text,
        project: proj ? P(proj) : null,
        tags: [...new Set((text.match(/#[a-z0-9_]+/gi) || []).map((t) => t.slice(1).toLowerCase()))],
        createdAt: days(d),
      })
    );
  }
  const likeMap = [[0, ['abdullah', 'sara', 'bilal', 'hamza']], [1, ['hamza', 'hammad']], [2, ['zainab', 'abdullah', 'omar']], [3, ['hamza']], [5, ['hamza', 'abdullah', 'sara']], [7, ['abdullah', 'usman', 'ayesha', 'hamza', 'zainab']]];
  for (const [i, likers] of likeMap) {
    for (const who of likers) await Like.create({ post: posts[i]._id, user: U(who) });
    await Post.updateOne({ _id: posts[i]._id }, { likesCount: likers.length });
  }
  const comments = [[0, 'abdullah', 'I can build the React side, sent you a request!'], [0, 'sara', 'This is such a useful idea.'], [2, 'zainab', 'Agree 100%. Spacing first, everything else later.'], [7, 'abdullah', 'Saving this for the viva 😂']];
  for (const [i, who, text] of comments) {
    await Comment.create({ post: posts[i]._id, author: U(who), text });
    await Post.updateOne({ _id: posts[i]._id }, { $inc: { commentsCount: 1 } });
  }
  await Bookmark.create({ user: U('abdullah'), post: posts[7]._id });

  // notifications for the main demo account
  await Notification.create([
    { user: U('abdullah'), actor: U('zainab'), type: 'collab_request', title: 'Zainab Raza wants to join "StudySync"', body: 'Love the idea, I can redo the planner screens in Figma.', link: '/requests?box=incoming', createdAt: days(1) },
    { user: U('abdullah'), type: 'purchase', title: 'You bought a copy of "AuthKit Express"', body: 'Files are now unlocked on the project page.', link: `/projects/${P('AuthKit Express')}`, read: true, createdAt: days(2) },
    { user: U('abdullah'), actor: U('hammad'), type: 'message', title: 'New message from Hammad Manzoor', body: 'Nice. Also bought your QueueLess idea...', link: `/messages/${dm._id}`, createdAt: new Date(Date.now() - 3600e3) },
    { user: U('hammad'), actor: U('abdullah'), type: 'sale', title: 'Abdullah Latif bought a copy of "AuthKit Express"', body: '+$15 (simulated)', link: '/orders?tab=sales', createdAt: days(2) },
  ]);

  // moderation sample
  await Report.create({ reporter: U('sara'), targetType: 'post', targetId: posts[3]._id, reason: 'spam', details: 'Posting the same sale ad in many places.' });
  await AuditLog.create({ admin: U('admin'), action: 'seed', targetType: 'system', details: 'Demo data created', createdAt: days(0) });

  console.log('Seed done ✔');
  console.log(`\nLog in with any of these (password: ${PASSWORD}):`);
  console.log('  admin@devcollab.dev   (admin)');
  console.log('  abdullah@devcollab.dev, hammad@devcollab.dev, hamza@devcollab.dev, ayesha@devcollab.dev ...');
  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
