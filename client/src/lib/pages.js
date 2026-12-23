import { isFresh, load } from './cache';

// each page is its own chunk, so the first load stays small
export const pages = {
  Landing: () => import('../pages/Landing'),
  About: () => import('../pages/About'),
  Login: () => import('../pages/Login'),
  Register: () => import('../pages/Register'),
  Feed: () => import('../pages/Feed'),
  PostView: () => import('../pages/PostView'),
  Explore: () => import('../pages/Explore'),
  ProjectView: () => import('../pages/ProjectView'),
  ProjectWizard: () => import('../pages/ProjectWizard'),
  MyProjects: () => import('../pages/MyProjects'),
  Profile: () => import('../pages/Profile'),
  Settings: () => import('../pages/Settings'),
  People: () => import('../pages/People'),
  Requests: () => import('../pages/Requests'),
  Orders: () => import('../pages/Orders'),
  Checkout: () => import('../pages/Checkout'),
  Messages: () => import('../pages/Messages'),
  Notifications: () => import('../pages/Notifications'),
  Workspace: () => import('../pages/Workspace'),
  Admin: () => import('../pages/Admin'),
  NotFound: () => import('../pages/NotFound'),
};

export const feedUrl = (tab, tag) => `/feed?${new URLSearchParams(tag ? { tab, tag } : { tab })}`;

// [path, page, what it loads]. Project pages load no data early on purpose: opening one counts as a view.
const ROUTES = [
  [/^\/feed$/, 'Feed', (q, user) => [feedUrl(q.get('tab') || 'for-you', q.get('tag')), '/feed/trending-tags', ...(user ? ['/users/suggested', '/browse/recommended'] : [])]],
  [/^\/explore$/, 'Explore', (q) => [`/browse/projects?${q}`, '/browse/meta']],
  [/^\/people$/, 'People', (q) => [`/users?${q}`]],
  [/^\/my-projects$/, 'MyProjects', (q) => [`/projects/mine?tab=${q.get('tab') || 'published'}`]],
  [/^\/messages/, 'Messages', () => ['/chat/conversations']],
  [/^\/notifications$/, 'Notifications', () => ['/notifications?page=1']],
  [/^\/requests$/, 'Requests', () => ['/collab/requests?box=incoming']],
  [/^\/orders$/, 'Orders', () => ['/market/orders?as=buyer']],
  [/^\/u\/([^/]+)$/, 'Profile', (q, user, m) => [`/users/${m[1]}`]],
  [/^\/workspace\/([^/]+)$/, 'Workspace', (q, user, m) => [`/workspace/${m[1]}`, `/workspace/${m[1]}/tasks`]],
  [/^\/projects\/new$/, 'ProjectWizard', () => ['/browse/meta']],
  [/^\/projects\/[^/]+\/edit$/, 'ProjectWizard'],
  [/^\/projects\/[^/]+$/, 'ProjectView'],
  [/^\/feed\/post\//, 'PostView'],
  [/^\/settings$/, 'Settings'],
  [/^\/admin$/, 'Admin'],
  [/^\/login$/, 'Login'],
  [/^\/register$/, 'Register'],
];

const savingData = () => navigator.connection?.saveData;
const quiet = () => {}; // a failed early load is simply tried again by the page itself

function prefetch(href, user) {
  const url = new URL(href, window.location.origin);
  if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
  for (const [path, page, data] of ROUTES) {
    const match = url.pathname.match(path);
    if (match) {
      pages[page]().catch(quiet);
      data?.(url.searchParams, user, match).filter((u) => !isFresh(u)).forEach((u) => load(u).catch(quiet));
      return;
    }
  }
}

// starts loading a page when someone points at, tabs to or touches its link
export function watchLinks(user) {
  if (savingData()) return undefined;
  let timer;
  const linkOf = (e) => e.target.closest?.('a[href]:not([download]):not([target="_blank"])');
  const soon = (e) => {
    clearTimeout(timer);
    const link = linkOf(e);
    // a short pause, so sweeping the mouse across the page loads nothing
    if (link) timer = setTimeout(() => prefetch(link.href, user), e.type === 'touchstart' ? 0 : 70);
  };
  const events = ['pointerover', 'focusin', 'touchstart'];
  events.forEach((name) => document.addEventListener(name, soon, { passive: true }));
  return () => {
    clearTimeout(timer);
    events.forEach((name) => document.removeEventListener(name, soon));
  };
}

// fetches the code (not the data) of the main pages once the browser has nothing better to do
export function warmUp(user) {
  if (savingData()) return undefined;
  const names = user ? ['Feed', 'Explore', 'People', 'MyProjects', 'Messages', 'ProjectView', 'Profile'] : ['Explore', 'ProjectView', 'Login', 'Register'];
  const run = () => names.forEach((n) => pages[n]().catch(quiet));
  const t = setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(run) : run()), 1500);
  return () => clearTimeout(t);
}
