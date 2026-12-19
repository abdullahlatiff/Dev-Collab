import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../lib/api';
import { useAuth } from '../context/AuthContext';
import PostCard from '../components/PostCard';
import PostComposer from '../components/PostComposer';
import { UserRow, FollowButton } from '../components/UserCard';
import { EmptyState, ErrorBox, StatusBadge } from '../components/ui';
import useFetch from '../hooks/useFetch';

const TABS = [
  ['for-you', 'For you'],
  ['following', 'Following'],
  ['saved', 'Saved'],
];

function Rail() {
  const { user } = useAuth();
  const tags = useFetch('/feed/trending-tags');
  const people = useFetch(user ? '/users/suggested' : null);
  const recs = useFetch(user ? '/browse/recommended' : null);

  return (
    <aside className="rail" aria-label="Suggestions">
      {user && recs.data?.items?.length > 0 && (
        <section className="dc-card p-3">
          <h2 className="h6 d-flex align-items-center gap-2 mb-3">
            <i className="bi bi-stars" style={{ color: 'var(--dc-accent)' }} aria-hidden="true" /> Projects for you
          </h2>
          <div className="d-flex flex-column gap-3">
            {recs.data.items.slice(0, 4).map(({ project, reason }) => (
              <Link key={project._id} to={`/projects/${project._id}`} className="text-reset">
                <div className="d-flex align-items-center justify-content-between gap-2">
                  <span className="fw-semibold small text-truncate">{project.title}</span>
                  <StatusBadge status={project.status} />
                </div>
                <div className="small text-muted text-truncate">{reason}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="dc-card p-3">
        <h2 className="h6 mb-3">Trending tags</h2>
        {tags.data?.length ? (
          <ol className="list-unstyled mb-0 d-flex flex-column gap-2">
            {tags.data.map((t, i) => (
              <li key={t.tag} className="d-flex align-items-center gap-3">
                <span className="text-muted small" style={{ width: 14 }}>
                  {i + 1}
                </span>
                <div>
                  <Link to={`/feed?tag=${t.tag}`} className="fw-semibold small">
                    #{t.tag}
                  </Link>
                  <div className="small text-muted">{t.posts} posts</div>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="small text-muted mb-0">No tags this week yet.</p>
        )}
      </section>

      {user && people.data?.length > 0 && (
        <section className="dc-card p-3">
          <div className="d-flex justify-content-between mb-3">
            <h2 className="h6 mb-0">Suggested for you</h2>
            <Link to="/people" className="small">
              View all
            </Link>
          </div>
          <div className="d-flex flex-column gap-3">
            {people.data.map((p) => (
              <UserRow key={p._id} person={p} action={<FollowButton userId={p._id} />} />
            ))}
          </div>
        </section>
      )}
    </aside>
  );
}

export default function Feed() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'for-you';
  const tag = params.get('tag') || '';
  const [posts, setPosts] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(
    async (after) => {
      setLoading(true);
      setError(null);
      try {
        const { data } = await api.get('/feed', { params: { tab, tag: tag || undefined, cursor: after || undefined } });
        setPosts((cur) => (after ? [...cur, ...data.items] : data.items));
        setCursor(data.nextCursor);
      } catch (e) {
        setError(e);
      } finally {
        setLoading(false);
      }
    },
    [tab, tag]
  );

  useEffect(() => {
    load();
  }, [load]);

  const setTab = (t) => {
    const next = new URLSearchParams(params);
    next.set('tab', t);
    next.delete('tag');
    setParams(next);
  };

  return (
    <div className="with-rail">
      <div className="d-flex flex-column gap-3 min-w-0">
        {user && <PostComposer onPosted={(p) => setPosts((cur) => [p, ...cur])} />}

        <div className="d-flex align-items-center gap-2 flex-wrap">
          <ul className="nav nav-pills dc-tabs gap-1" role="tablist">
            {TABS.filter(([v]) => user || v === 'for-you').map(([v, label]) => (
              <li key={v} className="nav-item" role="presentation">
                <button type="button" role="tab" aria-selected={tab === v} className={`nav-link ${tab === v ? 'active' : ''}`} onClick={() => setTab(v)}>
                  {label}
                </button>
              </li>
            ))}
          </ul>
          {tag && (
            <span className="chip chip-accent ms-auto">
              #{tag}
              <button type="button" className="btn-close btn-close-sm" style={{ fontSize: '0.55rem' }} aria-label="Clear tag filter" onClick={() => setTab(tab)} />
            </span>
          )}
        </div>

        <ErrorBox error={error} onRetry={() => load()} />

        {posts.map((p) => (
          <PostCard key={p._id} post={p} onDeleted={(id) => setPosts((cur) => cur.filter((x) => x._id !== id))} />
        ))}

        {loading &&
          [0, 1].map((i) => (
            <div key={i} className="dc-card p-4" aria-hidden="true">
              <div className="d-flex gap-2 mb-3">
                <div className="skeleton rounded-circle" style={{ width: 42, height: 42 }} />
                <div className="flex-grow-1">
                  <div className="skeleton mb-2" style={{ height: 12, width: '30%' }} />
                  <div className="skeleton" style={{ height: 10, width: '20%' }} />
                </div>
              </div>
              <div className="skeleton mb-2" style={{ height: 12 }} />
              <div className="skeleton" style={{ height: 12, width: '80%' }} />
            </div>
          ))}

        {!loading && !error && posts.length === 0 && (
          <EmptyState
            icon={tab === 'saved' ? 'bi-bookmark' : 'bi-chat-square-text'}
            title={tab === 'saved' ? 'No saved posts' : tab === 'following' ? 'Nothing from people you follow yet' : 'No posts yet'}
            text={tab === 'following' ? 'Follow developers and designers to fill this feed.' : 'Be the first to share what you are building.'}
            action={
              tab === 'following' && (
                <Link to="/people" className="btn btn-primary btn-sm">
                  Find people
                </Link>
              )
            }
          />
        )}

        {cursor && !loading && (
          <button type="button" className="btn btn-soft align-self-center" onClick={() => load(cursor)}>
            Load more
          </button>
        )}
      </div>
      <Rail />
    </div>
  );
}
