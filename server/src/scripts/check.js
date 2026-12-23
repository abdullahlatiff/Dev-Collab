// End-to-end smoke test for the API. Start the server first, then run:  npm run check
// It creates a few throwaway users (check_xxxx) and walks through every module.
// Set API_URL to test a deployed server, e.g. API_URL=https://my-app.onrender.com/api npm run check

const API = process.env.API_URL || `http://localhost:${process.env.PORT || 5000}/api`;
const tag = Date.now().toString(36).slice(-5);
let passed = 0;
let failed = 0;

// tiny client that keeps the auth cookie like a browser would
function client() {
  let cookie = '';
  return async function call(method, path, body) {
    const res = await fetch(API + path, {
      method,
      headers: { ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.getSetCookie?.() || [];
    for (const c of set) if (c.startsWith('dc_token=')) cookie = c.split(';')[0];
    const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
    return { status: res.status, data };
  };
}

async function step(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✔ ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`  ✘ ${name}\n      ${err.message}`);
  }
}

function expect(res, status, what = '') {
  if (res.status !== status) throw new Error(`${what} expected ${status}, got ${res.status}: ${JSON.stringify(res.data).slice(0, 200)}`);
  return res.data;
}

async function main() {
  console.log(`Checking ${API}\n`);
  const A = client();
  const B = client();
  const C = client();
  const users = {};
  const pw = 'Check12345';
  let project;
  let transferProject;
  let copyOrder;
  let transferOrder;
  let post;
  let dm;

  await step('health endpoint', async () => {
    const d = expect(await A('GET', '/health'), 200);
    console.log(`      AI mode: ${d.ai}`);
  });

  await step('register three users', async () => {
    for (const [name, c] of [['a', A], ['b', B], ['c', C]]) {
      const d = expect(await c('POST', '/auth/register', { name: `Check ${name.toUpperCase()}`, username: `check_${name}${tag}`, email: `check_${name}${tag}@test.dev`, password: pw, kind: 'developer' }), 201);
      users[name] = d.user;
    }
  });

  await step('weak password is rejected', async () => {
    expect(await client()('POST', '/auth/register', { name: 'Weak', username: `weak${tag}`, email: `weak${tag}@test.dev`, password: 'short' }), 400);
  });

  await step('login with remember me + /me', async () => {
    const fresh = client();
    expect(await fresh('POST', '/auth/login', { login: `check_a${tag}`, password: pw, remember: true }), 200);
    expect(await fresh('GET', '/auth/me'), 200);
  });

  await step('wrong password is rejected', async () => {
    expect(await client()('POST', '/auth/login', { login: `check_a${tag}@test.dev`, password: 'Wrong12345' }), 401);
  });

  await step('update profile + skills', async () => {
    const d = expect(await B('PATCH', '/users/me', { headline: 'React dev', skills: ['React', 'Node', 'Figma'], bio: 'I build web apps and like finishing abandoned projects.' }), 200);
    if (d.user.completeness.percent <= 0) throw new Error('completeness not computed');
  });

  await step('follow / unfollow', async () => {
    expect(await A('POST', `/users/${users.b._id}/follow`), 200);
    const p = expect(await A('GET', `/users/check_b${tag}`), 200);
    if (!p.isFollowing) throw new Error('isFollowing false');
  });

  await step('AI project coach', async () => {
    const d = expect(await A('POST', '/projects/ai/coach', { notes: 'A react and node app for booking study rooms at the university. Login works, calendar is broken.' }), 200);
    if (!d.suggestion.title) throw new Error('no title');
  });

  await step('create draft, autosave, publish', async () => {
    let d = expect(await A('POST', '/projects', { title: 'Check Project' }), 201);
    project = d.project;
    d = expect(await A('PATCH', `/projects/${project._id}`, { summary: 'A project made by the smoke test', description: 'This description is long enough to publish the project.', status: 'abandoned', techStack: ['React'], openToCollab: true, sale: { mode: 'copy', price: 10, keepSeller: false } }), 200);
    expect(await A('POST', `/projects/${project._id}/publish`), 200);
  });

  await step('drafts are private', async () => {
    const d = expect(await A('POST', '/projects', { title: 'Secret draft' }), 201);
    expect(await B('GET', `/projects/${d.project._id}`), 404);
  });

  await step('browse, search, suggest, trending', async () => {
    const r = expect(await B('GET', `/browse/projects?q=Check%20Project&forSale=true`), 200);
    if (!r.items.some((p) => p._id === project._id)) throw new Error('project not found in search');
    expect(await B('GET', '/browse/suggest?q=Che'), 200);
    expect(await B('GET', '/browse/trending'), 200);
    expect(await B('GET', '/browse/projects?sort=trending'), 200);
  });

  await step('AI recommendations + assistant', async () => {
    expect(await B('GET', '/browse/recommended'), 200);
    const d = expect(await B('POST', '/browse/assistant', { messages: [{ role: 'user', text: 'find abandoned react projects' }] }), 200);
    if (!d.reply) throw new Error('empty reply');
  });

  await step('revival plan + collaborator match', async () => {
    expect(await A('POST', `/projects/${project._id}/ai/revival`), 200);
    expect(await A('GET', `/collab/projects/${project._id}/match`), 200);
  });

  await step('collab request → accept → workspace access', async () => {
    const r = expect(await B('POST', '/collab/requests', { projectId: project._id, role: 'Frontend', message: 'Let me help' }), 201);
    expect(await B('POST', '/collab/requests', { projectId: project._id }), 409, 'duplicate request');
    expect(await B('GET', `/workspace/${project._id}`), 403, 'before accept');
    expect(await A('PATCH', `/collab/requests/${r.request._id}`, { action: 'accept' }), 200);
    expect(await B('GET', `/workspace/${project._id}`), 200, 'after accept');
  });

  await step('workspace tasks, reorder, meeting, activity', async () => {
    const t1 = expect(await A('POST', `/workspace/${project._id}/tasks`, { title: 'Fix calendar', assignee: users.b._id }), 201).task;
    const t2 = expect(await B('POST', `/workspace/${project._id}/tasks`, { title: 'Write README' }), 201).task;
    expect(await A('POST', `/workspace/${project._id}/tasks/reorder`, { status: 'in-progress', ids: [t2._id, t1._id] }), 200);
    expect(await A('POST', `/workspace/${project._id}/tasks`, { title: 'Bad', assignee: users.c._id }), 400, 'non-member assignee');
    const start = new Date(Date.now() + 864e5).toISOString();
    expect(await A('POST', `/workspace/${project._id}/meetings`, { title: 'Sync', startsAt: start, meetUrl: 'https://zoom.us/j/1' }), 400, 'non-meet url');
    expect(await A('POST', `/workspace/${project._id}/meetings`, { title: 'Sync', startsAt: start, meetUrl: 'https://meet.google.com/abc-defg-hij' }), 201);
    const act = expect(await B('GET', `/workspace/${project._id}/activity`), 200);
    if (!act.items.length) throw new Error('no activity');
  });

  await step('files are locked for strangers', async () => {
    expect(await C('GET', `/projects/${project._id}/files/000000000000000000000000`), 404);
  });

  await step('buy a copy (bad card rejected, good card accepted)', async () => {
    const card = { name: 'Check C', number: '4242 4242 4242 4242', expiry: '12/39', cvc: '123' };
    expect(await C('POST', '/market/checkout', { projectId: project._id, card: { ...card, number: '4242 4242 4242 4241' } }), 400, 'bad luhn');
    copyOrder = expect(await C('POST', '/market/checkout', { projectId: project._id, card }), 201).order;
    expect(await C('POST', '/market/checkout', { projectId: project._id, card }), 409, 'second copy');
    const v = expect(await C('GET', `/projects/${project._id}`), 200);
    if (!v.access.canDownload) throw new Error('buyer cannot download');
  });

  await step('refund the copy', async () => {
    expect(await C('POST', `/market/orders/${copyOrder._id}/refund`, { reason: 'test' }), 200);
    const v = expect(await C('GET', `/projects/${project._id}`), 200);
    if (v.access.canDownload) throw new Error('still has access after refund');
  });

  await step('ownership transfer + refund gives it back', async () => {
    let d = expect(await A('POST', '/projects', { title: 'Transfer Me', summary: 'A project that will change hands', description: 'Long enough description for publishing the project.', sale: { mode: 'transfer', price: 50, keepSeller: true } }), 201);
    transferProject = d.project;
    expect(await A('POST', `/projects/${transferProject._id}/publish`), 200);
    const card = { name: 'Check C', number: '4242424242424242', expiry: '12/39', cvc: '123' };
    transferOrder = expect(await C('POST', '/market/checkout', { projectId: transferProject._id, card }), 201).order;
    d = expect(await C('GET', `/projects/${transferProject._id}`), 200);
    if (!d.access.isOwner) throw new Error('buyer is not owner');
    expect(await B('POST', '/market/checkout', { projectId: transferProject._id, card }), 400, 'already sold');
    expect(await C('POST', `/market/orders/${transferOrder._id}/refund`, {}), 200);
    d = expect(await A('GET', `/projects/${transferProject._id}`), 200);
    if (!d.access.isOwner) throw new Error('ownership did not return to seller');
    const h = expect(await A('GET', `/projects/${transferProject._id}/history`), 200);
    if (h.items.length < 3) throw new Error('history incomplete');
  });

  await step('feed: post, like, comment, bookmark, tags', async () => {
    post = expect(await A('POST', '/feed/posts', { text: `Smoke test post #check${tag}` }), 201).post;
    expect(await B('POST', `/feed/posts/${post._id}/like`), 200);
    expect(await B('POST', `/feed/posts/${post._id}/comments`, { text: 'Nice!' }), 201);
    expect(await B('POST', `/feed/posts/${post._id}/bookmark`), 200);
    const saved = expect(await B('GET', '/feed?tab=saved'), 200);
    if (!saved.items.some((p) => p._id === post._id)) throw new Error('bookmark missing');
    expect(await A('GET', `/feed?tag=check${tag}`), 200);
    expect(await A('GET', '/feed/trending-tags'), 200);
  });

  await step('chat: DM, group, polling with ?after', async () => {
    dm = expect(await A('POST', '/chat/conversations/direct', { userId: users.b._id }), 200).conversation;
    const again = expect(await B('POST', '/chat/conversations/direct', { userId: users.a._id }), 200).conversation;
    if (again._id !== dm._id) throw new Error('duplicate DM created');
    const m1 = expect(await A('POST', `/chat/conversations/${dm._id}/messages`, { text: 'hello' }), 201).message;
    expect(await A('POST', `/chat/conversations/${dm._id}/messages`, { text: 'are you there?' }), 201);
    const after = expect(await B('GET', `/chat/conversations/${dm._id}/messages?after=${m1._id}`), 200);
    if (after.items.length !== 1) throw new Error(`expected 1 new message, got ${after.items.length}`);
    expect(await C('GET', `/chat/conversations/${dm._id}/messages`), 403, 'outsider');
    expect(await A('POST', '/chat/conversations/group', { title: 'Check group', memberIds: [users.b._id, users.c._id] }), 201);
  });

  await step('uploads: profile cover, post files, private chat files', async () => {
    const form = (field, name, type, text = '') => {
      const fd = new FormData();
      if (text) fd.append('text', text);
      fd.append(field, new Blob(['check file'], { type }), name);
      return fd;
    };
    const u = expect(await A('POST', '/users/me/cover', form('cover', 'c.png', 'image/png')), 200, 'cover').user;
    expect(await A('GET', `/images/${u.cover}`), 200, 'cover image');
    if (expect(await A('DELETE', '/users/me/cover'), 200).user.cover) throw new Error('cover not removed');
    expect(await A('POST', '/users/me/cover', form('cover', 'c.pdf', 'application/pdf')), 400, 'pdf as cover');

    expect(await A('POST', '/feed/posts', form('files', 'bad.html', 'text/html')), 400, 'html attachment');
    const p = expect(await A('POST', '/feed/posts', form('files', 'notes.pdf', 'application/pdf')), 201).post;
    expect(await B('GET', `/feed/posts/${p._id}/files/${p.files[0].fileId}`), 200, 'post file');
    expect(await A('DELETE', `/feed/posts/${p._id}`), 200);
    expect(await B('GET', `/feed/posts/${p._id}/files/${p.files[0].fileId}`), 404, 'deleted post file');

    const m = expect(await A('POST', `/chat/conversations/${dm._id}/messages`, form('files', 'shot.png', 'image/png')), 201).message;
    const path = `/chat/conversations/${dm._id}/files/${m.files[0].fileId}`;
    expect(await B('GET', path), 200, 'chat member');
    expect(await C('GET', path), 403, 'outsider');
    expect(await client()('GET', path), 401, 'logged out');
    expect(await A('POST', `/chat/conversations/${dm._id}/messages`, { text: '  ' }), 400, 'empty message');
  });

  await step('notifications + badges', async () => {
    const b = expect(await A('GET', '/notifications/badges'), 200);
    if (b.notifications < 1) throw new Error('no notifications for A');
    expect(await A('POST', '/notifications/read-all'), 200);
  });

  await step('report + admin routes are protected', async () => {
    expect(await C('POST', '/reports', { targetType: 'post', targetId: post._id, reason: 'spam' }), 201);
    expect(await C('GET', '/admin/stats'), 403);
  });

  await step('owner can remove a collaborator', async () => {
    expect(await C('DELETE', `/collab/projects/${project._id}/members/${users.b._id}`), 403, 'stranger');
    expect(await A('DELETE', `/collab/projects/${project._id}/members/${users.b._id}`), 200);
    expect(await B('GET', `/workspace/${project._id}`), 403, 'after removal');
  });

  await step('comments can be reported', async () => {
    const { items } = expect(await A('GET', `/feed/posts/${post._id}/comments`), 200);
    expect(await A('POST', '/reports', { targetType: 'comment', targetId: items[0]._id, reason: 'spam' }), 201);
  });

  await step('delete project → restore (undo)', async () => {
    expect(await A('DELETE', `/projects/${transferProject._id}`), 200);
    expect(await B('GET', `/projects/${transferProject._id}`), 404);
    expect(await A('POST', `/projects/${transferProject._id}/restore`), 200);
  });

  await step('change password logs out old sessions', async () => {
    const other = client();
    expect(await other('POST', '/auth/login', { login: `check_c${tag}`, password: pw }), 200);
    expect(await C('PATCH', '/auth/password', { currentPassword: pw, newPassword: `${pw}x1` }), 200);
    expect(await other('GET', '/auth/me'), 401, 'old session');
    expect(await C('GET', '/auth/me'), 200, 'current session');
  });

  await step('delete account needs password + DELETE', async () => {
    expect(await C('DELETE', '/auth/account', { password: `${pw}x1`, confirm: 'nope' }), 400);
    expect(await C('DELETE', '/auth/account', { password: `${pw}x1`, confirm: 'DELETE' }), 200);
    expect(await C('GET', '/auth/me'), 401);
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  console.log('(test users are named check_*; run "npm run seed" for a clean database)');
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('\nCould not reach the API. Is the server running?\n', err.message);
  process.exit(1);
});
