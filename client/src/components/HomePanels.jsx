import { useState } from 'react';
import { Link } from 'react-router-dom';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import Reserve from './Reserve';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function Row({ icon, name, text, done, children }) {
  return (
    <li className={`todo-row ${done ? 'done' : ''}`}>
      <span className="ico">
        <i className={`bi ${done ? 'bi-check-lg' : icon}`} aria-hidden="true" />
      </span>
      <div className="flex-grow-1 min-w-0">
        <div className="name fw-semibold">
          {name}
          {done && <span className="visually-hidden"> (done)</span>}
        </div>
        {text && !done && <div className="small text-muted">{text}</div>}
      </div>
      {children}
    </li>
  );
}

// things waiting for this person, hidden when there is nothing to do
export function NeedsAttention() {
  const { badges, badgesReady } = useAuth();
  // asked again whenever the nav badge changes, so answered requests drop off
  const { data, loading } = useFetch('/collab/requests?status=pending', [badges.requests]);
  const requests = data?.items || [];
  const more = requests.length - 3;
  const ready = badgesReady && !loading;
  const any = requests.length > 0 || badges.messages > 0 || badges.reports > 0;
  if (!ready || !any) return <Reserve name="attention" ready={ready} />;

  return (
    <Reserve name="attention" ready>
    <section className="dc-card p-3 px-md-4 pb-1" aria-labelledby="attention">
      <h2 id="attention" className="h6 mb-3">
        Needs your attention
      </h2>
      <ul className="list-unstyled mb-0">
        {requests.slice(0, 3).map((r) => (
          <Row
            key={r._id}
            icon={r.type === 'invite' ? 'bi-envelope-open' : 'bi-person-plus'}
            name={r.type === 'invite' ? `${r.from?.name} invited you to ${r.project?.title}` : `${r.from?.name} wants to join ${r.project?.title}`}
            text={r.role && `As ${r.role}`}
          >
            <Link to="/requests" className="btn btn-primary btn-sm" aria-label={`Review request from ${r.from?.name}`}>
              Review
            </Link>
          </Row>
        ))}
        {more > 0 && (
          <Row icon="bi-people" name={`${plural(more, 'more request')}`}>
            <Link to="/requests" className="btn btn-soft btn-sm">
              View all
            </Link>
          </Row>
        )}
        {badges.messages > 0 && (
          <Row icon="bi-chat-dots" name={`${plural(badges.messages, 'unread chat')}`}>
            <Link to="/messages" className="btn btn-soft btn-sm">
              Open
            </Link>
          </Row>
        )}
        {badges.reports > 0 && (
          <Row icon="bi-flag" name={`${plural(badges.reports, 'open report')}`}>
            <Link to="/admin" className="btn btn-soft btn-sm">
              Open admin
            </Link>
          </Row>
        )}
      </ul>
    </section>
    </Reserve>
  );
}

// first steps for new accounts, disappears once everything is done or dismissed
export function GettingStarted() {
  const { user } = useAuth();
  const key = `dc-start-hidden-${user._id}`;
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  });
  // a fresh copy of the user, the one in context doesn't follow the follow count
  const me = useFetch(hidden ? null : '/auth/me');
  const mine = useFetch(hidden ? null : '/projects/mine');
  if (hidden || me.error || mine.error) return null;
  if (!me.data || !mine.data) return <Reserve name="start" ready={false} />;

  const u = me.data.user;
  const steps = [
    { icon: 'bi-tools', name: 'Add your skills', text: 'Three or more, so we can suggest projects that fit you.', to: '/settings', cta: 'Add', done: u.skills?.length >= 3 },
    { icon: 'bi-people', name: 'Follow someone', text: 'Their updates show up here on Home.', to: '/people', cta: 'Find people', done: u.followingCount > 0 },
    { icon: 'bi-rocket-takeoff', name: 'Publish a project', text: 'Finished, half done or just an idea.', to: '/projects/new', cta: 'Start', done: mine.data.items.length > 0 },
  ];
  const left = steps.filter((s) => !s.done).length;
  if (!left) return <Reserve name="start" ready />;

  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(key, '1');
    } catch {
      // storage blocked, it comes back on the next visit
    }
  };

  return (
    <Reserve name="start" ready>
    <section className="dc-card p-3 px-md-4 pb-1" aria-labelledby="start">
      <div className="d-flex align-items-center gap-2 mb-2">
        <h2 id="start" className="h6 mb-0">
          Get started
        </h2>
        <span className="small text-muted">
          {steps.length - left} of {steps.length} done
        </span>
        <button type="button" className="btn btn-ghost btn-sm ms-auto" onClick={dismiss}>
          Hide
        </button>
      </div>
      <ul className="list-unstyled mb-0">
        {steps.map((s) => (
          <Row key={s.name} {...s}>
            {!s.done && (
              <Link to={s.to} className="btn btn-soft btn-sm text-nowrap">
                {s.cta}
              </Link>
            )}
          </Row>
        ))}
      </ul>
    </section>
    </Reserve>
  );
}
