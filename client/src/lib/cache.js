import api from './api';

// Remembers what each page loaded, in memory only, so going back shows it at once while a fresh copy loads.
// It is emptied whenever the signed-in person changes.
const SHOW_FOR = 10 * 60 * 1000; // older copies are not shown
const FRESH_FOR = 5 * 1000; // newer copies (a link that was just hovered) are not asked for again
const MAX = 60;

const store = new Map();
const inflight = new Map();
let session = 0;

// Changes to chats, notifications and posts only outdate their own area. Anything else outdates everything.
const AREAS = ['/chat', '/notifications', '/feed'];
const changes = { all: 0 };
const areaOf = (url) => AREAS.find((a) => url === a || url.startsWith(`${a}/`) || url.startsWith(`${a}?`)) || 'all';
const versionOf = (url) => `${session}.${changes.all}.${changes[areaOf(url)] || 0}`;

const isWrite = (config) => !['get', 'head'].includes((config?.method || 'get').toLowerCase());
function noteChange(url = '') {
  const area = areaOf(url);
  changes[area] = (changes[area] || 0) + 1;
}

api.interceptors.request.use((config) => {
  if (isWrite(config)) noteChange(config.url);
  return config;
});
api.interceptors.response.use(
  (res) => {
    if (isWrite(res.config)) {
      noteChange(res.config.url);
      const area = areaOf(res.config.url);
      [...store.keys()].forEach((k) => (area === 'all' || areaOf(k) === area) && store.delete(k));
    }
    return res;
  },
  (err) => {
    // it may still have reached the server
    if (err.config && isWrite(err.config)) noteChange(err.config.url);
    return Promise.reject(err);
  }
);

export const currentSession = () => session;

export function resetCache() {
  session += 1;
  store.clear();
  inflight.clear();
}

export function peek(url) {
  const hit = store.get(url);
  return hit && Date.now() - hit.at < SHOW_FOR ? hit.data : null;
}

export const isFresh = (url) => Date.now() - (store.get(url)?.loadedAt || 0) < FRESH_FOR;

// what is on screen, including local edits. Ignored if it belongs to someone who has since logged out.
export function remember(url, data, fromSession, loadedAt = 0) {
  if (fromSession !== session || !data) return;
  store.delete(url);
  store.set(url, { data, at: Date.now(), loadedAt });
  if (store.size > MAX) store.delete(store.keys().next().value);
}

// Loads a URL. Two callers at once share one request, and an answer that was overtaken
// by a change (a like, a save) is thrown away and asked for again.
export function load(url) {
  const running = inflight.get(url);
  if (running && running.version === versionOf(url)) return running.promise;
  const job = { version: versionOf(url) };
  job.promise = (async () => {
    for (let attempt = 1; ; attempt += 1) {
      job.version = versionOf(url);
      const from = session;
      const { data } = await api.get(url);
      if (job.version === versionOf(url)) {
        remember(url, data, from, Date.now());
        return data;
      }
      if (attempt === 3) return data;
    }
  })().finally(() => {
    if (inflight.get(url) === job) inflight.delete(url);
  });
  inflight.set(url, job);
  return job.promise;
}
