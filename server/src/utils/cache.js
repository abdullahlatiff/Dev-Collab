// Short-lived memory for answers that need several trips to the database.
// Any write through the API forgets everything, so people always see their own changes.
const MAX = 300;
const store = new Map();
let version = 0;

export function forgetAll() {
  version += 1;
  store.clear();
}

// returns the remembered answer, or loads it. Requests that arrive together share one load.
export function remember(key, ms, load) {
  const hit = store.get(key);
  if (hit && hit.until > Date.now()) return hit.value;

  const startedAt = version;
  const value = Promise.resolve().then(load);
  const entry = { value, until: Date.now() + ms };
  if (store.size >= MAX) store.delete(store.keys().next().value);
  store.set(key, entry);
  value.then(
    (v) => {
      // nothing found (e.g. an unknown user) is not worth remembering
      if ((v === null || startedAt !== version) && store.get(key) === entry) store.delete(key);
    },
    () => {
      if (store.get(key) === entry) store.delete(key);
    }
  );
  return value;
}

// forget just before the answer to a write goes out, so the next read is already fresh
export function forgetOnWrite(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const writeHead = res.writeHead;
  res.writeHead = function (...args) {
    forgetAll();
    return writeHead.apply(this, args);
  };
  res.on('close', forgetAll); // also when the visitor left before the answer
  next();
}
