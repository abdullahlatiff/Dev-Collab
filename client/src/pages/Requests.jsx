import { Link, useSearchParams } from 'react-router-dom';
import api from '../lib/api';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar, EmptyState, ErrorBox, Loader, PageHeader } from '../components/ui';
import { timeAgo } from '../lib/format';

const STATUS_STYLE = { pending: 'chip-accent', accepted: 'text-success', rejected: 'text-danger', cancelled: '' };

export default function Requests() {
  const [params, setParams] = useSearchParams();
  const box = params.get('box') === 'outgoing' ? 'outgoing' : 'incoming';
  const { refreshBadges } = useAuth();
  const toast = useToast();
  const { data, setData, loading, error, reload } = useFetch(`/collab/requests?box=${box}`);

  const act = async (r, action) => {
    try {
      const { data: res } = await api.patch(`/collab/requests/${r._id}`, { action });
      setData({ items: data.items.map((x) => (x._id === r._id ? res.request : x)) });
      refreshBadges();
      if (action === 'accept') toast(r.type === 'invite' ? `You joined "${r.project?.title}"` : `${r.from.name} joined your team`);
      else toast(action === 'cancel' ? 'Cancelled' : 'Declined', 'info');
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const describe = (r) => {
    const project = <Link to={`/projects/${r.project?._id}`}>{r.project?.title || 'a deleted project'}</Link>;
    if (box === 'incoming')
      return r.type === 'invite' ? (
        <>
          <strong>{r.from?.name}</strong> invited you to join {project}
        </>
      ) : (
        <>
          <strong>{r.from?.name}</strong> wants to join {project}
        </>
      );
    return r.type === 'invite' ? (
      <>
        You invited <strong>{r.to?.name}</strong> to {project}
      </>
    ) : (
      <>
        You asked to join {project}
      </>
    );
  };

  return (
    <div style={{ maxWidth: 860 }}>
      <PageHeader title="Collaboration requests" subtitle="Join requests and invites for your projects." />
      <ul className="nav nav-pills dc-tabs gap-1 mb-4" role="tablist">
        {[
          ['incoming', 'Received'],
          ['outgoing', 'Sent'],
        ].map(([v, l]) => (
          <li key={v} className="nav-item" role="presentation">
            <button type="button" role="tab" aria-selected={box === v} className={`nav-link ${box === v ? 'active' : ''}`} onClick={() => setParams({ box: v })}>
              {l}
            </button>
          </li>
        ))}
      </ul>
      <ErrorBox error={error} onRetry={reload} />
      {loading ? (
        <Loader />
      ) : !data?.items.length ? (
        <EmptyState icon="bi-person-plus" title={box === 'incoming' ? 'No requests yet' : "You haven't sent any requests"} text={box === 'incoming' ? 'When someone asks to join your project or invites you, it shows up here.' : 'Find a project you like and ask to join.'} />
      ) : (
        <div className="d-flex flex-column gap-3">
          {data.items.map((r) => {
            const other = box === 'incoming' ? r.from : r.to;
            return (
              <article key={r._id} className="dc-card p-3 p-md-4 d-flex gap-3">
                <Avatar user={other} size={44} link />
                <div className="flex-grow-1 min-w-0">
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <span>{describe(r)}</span>
                    <span className={`chip ${STATUS_STYLE[r.status]} text-capitalize ms-auto`}>{r.status}</span>
                  </div>
                  <div className="small text-muted">
                    {r.role && <>As {r.role} · </>}
                    {timeAgo(r.createdAt)}
                  </div>
                  {r.message && (
                    <p className="mb-0 mt-2 p-2 rounded-3 small" style={{ background: 'var(--dc-surface-2)', whiteSpace: 'pre-wrap' }}>
                      {r.message}
                    </p>
                  )}
                  {r.status === 'pending' && (
                    <div className="d-flex gap-2 mt-3">
                      {box === 'incoming' ? (
                        <>
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => act(r, 'accept')}>
                            Accept
                          </button>
                          <button type="button" className="btn btn-soft btn-sm" onClick={() => act(r, 'reject')}>
                            Decline
                          </button>
                          <Link to={`/u/${other?.username}`} className="btn btn-ghost btn-sm">
                            View profile
                          </Link>
                        </>
                      ) : (
                        <button type="button" className="btn btn-soft btn-sm" onClick={() => act(r, 'cancel')}>
                          Cancel request
                        </button>
                      )}
                    </div>
                  )}
                  {r.status === 'accepted' && (
                    <Link to={`/workspace/${r.project?._id}`} className="btn btn-soft btn-sm mt-3">
                      Open workspace
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
