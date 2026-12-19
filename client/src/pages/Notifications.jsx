import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { Avatar, EmptyState, ErrorBox, Loader, PageHeader, Pagination } from '../components/ui';
import { timeAgo } from '../lib/format';

const ICONS = {
  collab_request: 'bi-person-plus',
  collab_invite: 'bi-envelope-paper',
  collab_accepted: 'bi-check2-circle',
  collab_rejected: 'bi-x-circle',
  collab_removed: 'bi-person-dash',
  message: 'bi-chat-dots',
  group_added: 'bi-people',
  sale: 'bi-cash-coin',
  purchase: 'bi-bag-check',
  refund: 'bi-arrow-counterclockwise',
  follow: 'bi-person-heart',
  like: 'bi-heart',
  comment: 'bi-chat-left-text',
  task: 'bi-check2-square',
  meeting: 'bi-camera-video',
  moderation: 'bi-shield-exclamation',
};

export default function Notifications() {
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const { refreshBadges } = useAuth();
  const navigate = useNavigate();
  const { data, setData, loading, error, reload } = useFetch(`/notifications?page=${page}${unreadOnly ? '&unread=true' : ''}`);

  const open = async (n) => {
    if (!n.read) {
      await api.patch(`/notifications/${n._id}/read`);
      refreshBadges();
    }
    if (n.link) navigate(n.link);
    else setData({ ...data, items: data.items.map((x) => (x._id === n._id ? { ...x, read: true } : x)) });
  };

  const readAll = async () => {
    await api.post('/notifications/read-all');
    refreshBadges();
    reload();
  };

  const remove = async (id) => {
    await api.delete(`/notifications/${id}`);
    setData({ ...data, items: data.items.filter((x) => x._id !== id) });
    refreshBadges();
  };

  return (
    <div style={{ maxWidth: 760 }}>
      <PageHeader
        title="Notifications"
        actions={
          <>
            <div className="form-check form-switch align-self-center me-2">
              <input id="unread" type="checkbox" role="switch" className="form-check-input" checked={unreadOnly} onChange={(e) => { setUnreadOnly(e.target.checked); setPage(1); }} />
              <label htmlFor="unread" className="form-check-label">
                Unread only
              </label>
            </div>
            <button type="button" className="btn btn-soft btn-sm" onClick={readAll}>
              <i className="bi bi-check2-all me-1" aria-hidden="true" /> Mark all read
            </button>
          </>
        }
      />
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? (
        <Loader />
      ) : !data?.items.length ? (
        <EmptyState icon="bi-bell" title="You're all caught up" text="Requests, messages, sales and likes will show up here." />
      ) : (
        <div className="dc-card overflow-hidden">
          <ul className="list-unstyled mb-0">
            {data.items.map((n) => (
              <li key={n._id} className={`notif-item d-flex gap-3 align-items-start p-3 border-bottom ${n.read ? '' : 'unread'}`}>
                {n.actor ? (
                  <Avatar user={n.actor} size={40} />
                ) : (
                  <span className="d-grid rounded-circle flex-shrink-0" style={{ width: 40, height: 40, placeItems: 'center', background: 'var(--dc-surface-2)' }}>
                    <i className={`bi ${ICONS[n.type] || 'bi-bell'}`} aria-hidden="true" />
                  </span>
                )}
                <button type="button" className="btn p-0 text-start flex-grow-1 min-w-0 border-0" onClick={() => open(n)}>
                  <div className={n.read ? '' : 'fw-semibold'}>{n.title}</div>
                  {n.body && <div className="small text-muted text-truncate">{n.body}</div>}
                  <div className="small text-muted">
                    <i className={`bi ${ICONS[n.type] || 'bi-bell'} me-1`} aria-hidden="true" />
                    {timeAgo(n.createdAt)}
                  </div>
                </button>
                {!n.read && <span className="rounded-circle mt-2" style={{ width: 8, height: 8, background: 'var(--dc-accent)' }} aria-label="Unread" />}
                <button type="button" className="btn btn-ghost btn-sm" aria-label="Delete notification" onClick={() => remove(n._id)}>
                  <i className="bi bi-x" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Pagination page={page} pages={data?.pages} onChange={setPage} />
    </div>
  );
}
