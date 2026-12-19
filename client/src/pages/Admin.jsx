import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Dropdown, Modal, Button } from 'react-bootstrap';
import api from '../lib/api';
import useFetch from '../hooks/useFetch';
import useDebounce from '../hooks/useDebounce';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar, EmptyState, ErrorBox, Loader, PageHeader, Pagination, StatusBadge } from '../components/ui';
import { money, STATUS_LABEL, timeAgo } from '../lib/format';

function Bars({ days, field, label }) {
  const max = Math.max(1, ...days.map((d) => d[field]));
  const total = days.reduce((s, d) => s + d[field], 0);
  return (
    <figure className="dc-card p-3 h-100 mb-0">
      <figcaption className="d-flex justify-content-between mb-3">
        <span className="fw-semibold small">{label}</span>
        <span className="small text-muted">{field === 'revenue' ? money(total) : total} in 14 days</span>
      </figcaption>
      <div className="bar-chart" role="img" aria-label={`${label}: ${days.map((d) => `${d.date} ${d[field]}`).join(', ')}`}>
        {days.map((d) => (
          <div key={d.date} className="bar" style={{ height: `${(d[field] / max) * 100}%` }} title={`${d.date}: ${d[field]}`} />
        ))}
      </div>
      <div className="d-flex justify-content-between small text-muted mt-2">
        <span>{days[0]?.date.slice(5)}</span>
        <span>{days.at(-1)?.date.slice(5)}</span>
      </div>
    </figure>
  );
}

function Overview() {
  const { data, loading, error } = useFetch('/admin/stats');
  if (loading) return <Loader />;
  if (error) return <ErrorBox error={error} />;
  const t = data.totals;
  const tiles = [
    ['Users', t.users, 'bi-people'],
    ['Live projects', t.projects, 'bi-folder2-open'],
    ['For sale', t.forSale, 'bi-tag'],
    ['Orders', t.orders, 'bi-bag'],
    ['Revenue (sim.)', money(t.revenue), 'bi-cash-coin'],
    ['Posts', t.posts, 'bi-chat-square-text'],
    ['Open reports', t.openReports, 'bi-flag'],
  ];
  const totalStatus = Object.values(data.byStatus).reduce((a, b) => a + b, 0) || 1;
  return (
    <div className="d-flex flex-column gap-3">
      <div className="row g-3">
        {tiles.map(([l, v, icon]) => (
          <div key={l} className="col-6 col-md-4 col-xl">
            <div className="dc-card stat-tile h-100">
              <div className="d-flex justify-content-between text-muted small">
                {l} <i className={`bi ${icon}`} aria-hidden="true" />
              </div>
              <div className="value">{v}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="row g-3">
        <div className="col-lg-4">
          <Bars days={data.days} field="signups" label="New users" />
        </div>
        <div className="col-lg-4">
          <Bars days={data.days} field="sales" label="Sales" />
        </div>
        <div className="col-lg-4">
          <div className="dc-card p-3 h-100">
            <div className="fw-semibold small mb-3">Projects by status</div>
            {Object.keys(STATUS_LABEL).map((s) => (
              <div key={s} className="mb-2">
                <div className="d-flex justify-content-between small mb-1">
                  <StatusBadge status={s} />
                  <span>{data.byStatus[s] || 0}</span>
                </div>
                <div className="progress">
                  <div className="progress-bar" style={{ width: `${((data.byStatus[s] || 0) / totalStatus) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Reports({ onChange }) {
  const toast = useToast();
  const [status, setStatus] = useState('open');
  const [page, setPage] = useState(1);
  const { data, loading, reload } = useFetch(`/admin/reports?status=${status}&page=${page}`);
  const [acting, setActing] = useState(null);
  const [resolution, setResolution] = useState('');

  const resolve = async (st, action) => {
    try {
      await api.patch(`/admin/reports/${acting._id}`, { status: st, action, resolution });
      toast(st === 'resolved' ? 'Report resolved' : 'Report dismissed');
      setActing(null);
      setResolution('');
      reload();
      onChange();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const actions = (r) =>
    ({
      post: [['hide', 'Hide post']],
      comment: [['hide', 'Hide comment']],
      project: [['remove', 'Remove project']],
      user: [],
    })[r.targetType];

  return (
    <div>
      <div className="btn-group mb-3" role="group" aria-label="Report status">
        {['open', 'resolved', 'dismissed'].map((s) => (
          <button key={s} type="button" className={`btn btn-soft btn-sm text-capitalize ${status === s ? 'active' : ''}`} onClick={() => { setStatus(s); setPage(1); }}>
            {s}
          </button>
        ))}
      </div>
      {loading ? (
        <Loader />
      ) : !data?.items.length ? (
        <EmptyState icon="bi-flag" title={`No ${status} reports`} />
      ) : (
        <div className="d-flex flex-column gap-2">
          {data.items.map((r) => (
            <div key={r._id} className="dc-card p-3 d-flex gap-3 align-items-start flex-wrap">
              <span className="chip text-capitalize">{r.targetType}</span>
              <div className="flex-grow-1 min-w-0">
                <div className="fw-semibold">
                  {r.target ? <Link to={r.target.link}>{r.target.label}</Link> : <span className="text-muted">Deleted content</span>}
                  {r.target?.state && <span className="small text-muted ms-2">({r.target.state})</span>}
                </div>
                <div className="small">
                  <span className="text-capitalize fw-semibold">{r.reason}</span>
                  {r.details && <> · {r.details}</>}
                </div>
                <div className="small text-muted">
                  by @{r.reporter?.username} · {timeAgo(r.createdAt)}
                  {r.resolvedBy && <> · {r.status} by {r.resolvedBy.name}: {r.resolution}</>}
                </div>
              </div>
              {r.status === 'open' && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setActing(r)}>
                  Review
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <Pagination page={page} pages={data?.pages} onChange={setPage} />

      <Modal show={!!acting} onHide={() => setActing(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h5">Review report</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="mb-2">
            <strong className="text-capitalize">{acting?.reason}</strong> on {acting?.targetType}: {acting?.target?.label}
          </p>
          <label htmlFor="res" className="form-label">
            Note (saved in the audit log)
          </label>
          <input id="res" className="form-control" maxLength={300} value={resolution} onChange={(e) => setResolution(e.target.value)} />
        </Modal.Body>
        <Modal.Footer className="flex-wrap">
          <Button variant="" className="btn-soft me-auto" onClick={() => resolve('dismissed', 'none')}>
            Dismiss
          </Button>
          {acting &&
            actions(acting).map(([a, l]) => (
              <Button key={a} variant="warning" onClick={() => resolve('resolved', a)}>
                {l}
              </Button>
            ))}
          <Button variant="danger" onClick={() => resolve('resolved', 'ban')}>
            Ban author
          </Button>
          <Button onClick={() => resolve('resolved', 'none')}>Resolve, no action</Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

function Users() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const [page, setPage] = useState(1);
  const { data, setData, loading } = useFetch(`/admin/users?q=${encodeURIComponent(dq)}&page=${page}`);

  const patch = async (u, body) => {
    try {
      const { data: d } = await api.patch(`/admin/users/${u._id}`, body);
      setData({ ...data, items: data.items.map((x) => (x._id === u._id ? { ...x, ...d.user } : x)) });
      toast('User updated');
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <div>
      <input className="form-control mb-3" style={{ maxWidth: 360 }} placeholder="Search name, username or email" aria-label="Search users" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      {loading && !data ? (
        <Loader />
      ) : (
        <div className="dc-card table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Joined</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((u) => (
                <tr key={u._id}>
                  <td>
                    <div className="d-flex align-items-center gap-2">
                      <Avatar user={u} size={30} />
                      <div>
                        <Link to={`/u/${u.username}`} className="fw-semibold text-reset">
                          {u.name}
                        </Link>
                        <div className="small text-muted">@{u.username}</div>
                      </div>
                    </div>
                  </td>
                  <td className="small">{u.email}</td>
                  <td>
                    <span className={`chip ${u.role === 'admin' ? 'chip-accent' : ''}`}>{u.role}</span>
                  </td>
                  <td className="small">{timeAgo(u.createdAt)}</td>
                  <td>{u.isBanned ? <span className="chip text-danger">Banned</span> : <span className="chip text-success">Active</span>}</td>
                  <td className="text-end">
                    {u._id !== me._id && (
                      <Dropdown align="end">
                        <Dropdown.Toggle as="button" className="btn btn-ghost btn-sm border-0" aria-label={`Actions for ${u.name}`}>
                          <i className="bi bi-three-dots" aria-hidden="true" />
                        </Dropdown.Toggle>
                        <Dropdown.Menu>
                          <Dropdown.Item onClick={() => patch(u, { isBanned: !u.isBanned })}>{u.isBanned ? 'Unban' : 'Ban'}</Dropdown.Item>
                          <Dropdown.Item onClick={() => patch(u, { role: u.role === 'admin' ? 'user' : 'admin' })}>{u.role === 'admin' ? 'Remove admin' : 'Make admin'}</Dropdown.Item>
                        </Dropdown.Menu>
                      </Dropdown>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} pages={data?.pages} onChange={setPage} />
    </div>
  );
}

function Projects() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 300);
  const [deleted, setDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const { data, loading, reload } = useFetch(`/admin/projects?q=${encodeURIComponent(dq)}&page=${page}${deleted ? '&deleted=true' : ''}`);

  const act = async (p) => {
    try {
      if (p.deletedAt) await api.post(`/admin/projects/${p._id}/restore`);
      else {
        const note = window.prompt(`Why remove "${p.title}"? (shown to the owner)`, '');
        if (note === null) return;
        await api.delete(`/admin/projects/${p._id}`, { data: { note } });
      }
      toast('Done');
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <div>
      <div className="d-flex gap-3 align-items-center mb-3 flex-wrap">
        <input className="form-control" style={{ maxWidth: 360 }} placeholder="Search title" aria-label="Search projects" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <div className="form-check form-switch mb-0">
          <input id="deleted" type="checkbox" role="switch" className="form-check-input" checked={deleted} onChange={(e) => { setDeleted(e.target.checked); setPage(1); }} />
          <label htmlFor="deleted" className="form-check-label">
            Removed only
          </label>
        </div>
      </div>
      {loading && !data ? (
        <Loader />
      ) : (
        <div className="dc-card table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th scope="col">Project</th>
                <th scope="col">Owner</th>
                <th scope="col">Status</th>
                <th scope="col">Sale</th>
                <th scope="col">Views</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((p) => (
                <tr key={p._id}>
                  <td>
                    <Link to={`/projects/${p._id}`}>{p.title}</Link>
                    {p.isDraft && <span className="chip ms-2">Draft</span>}
                    {p.deletedAt && <span className="chip text-danger ms-2">Removed</span>}
                  </td>
                  <td className="small">{p.owner ? `@${p.owner.username}` : '—'}</td>
                  <td>
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="small">{p.sale.mode === 'none' ? '—' : `${money(p.sale.price)} ${p.sale.mode}`}</td>
                  <td className="small">{p.views}</td>
                  <td className="text-end">
                    <button type="button" className={`btn btn-sm ${p.deletedAt ? 'btn-soft' : 'btn-outline-danger'}`} onClick={() => act(p)}>
                      {p.deletedAt ? 'Restore' : 'Remove'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={page} pages={data?.pages} onChange={setPage} />
    </div>
  );
}

function Orders() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const { data, loading, reload } = useFetch(`/admin/orders?page=${page}`);
  const refund = async (o) => {
    const reason = window.prompt('Reason for the refund', 'Refunded by admin');
    if (reason === null) return;
    try {
      await api.post(`/admin/orders/${o._id}/refund`, { reason });
      toast('Refunded');
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  if (loading && !data) return <Loader />;
  return (
    <div>
      <div className="dc-card table-responsive">
        <table className="table table-hover align-middle mb-0">
          <thead>
            <tr>
              <th scope="col">Project</th>
              <th scope="col">Buyer</th>
              <th scope="col">Seller</th>
              <th scope="col">Type</th>
              <th scope="col">Amount</th>
              <th scope="col">Date</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((o) => (
              <tr key={o._id}>
                <td>{o.projectTitle}</td>
                <td className="small">@{o.buyer?.username || '—'}</td>
                <td className="small">@{o.seller?.username || '—'}</td>
                <td className="small">{o.mode}</td>
                <td>{money(o.amount)}</td>
                <td className="small">{timeAgo(o.createdAt)}</td>
                <td>
                  <span className={`chip ${o.status === 'paid' ? 'text-success' : 'text-warning'}`}>{o.status}</span>
                </td>
                <td className="text-end">
                  {o.status === 'paid' && (
                    <button type="button" className="btn btn-soft btn-sm" onClick={() => refund(o)}>
                      Refund
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pages={data?.pages} onChange={setPage} />
    </div>
  );
}

function Audit() {
  const [page, setPage] = useState(1);
  const { data, loading } = useFetch(`/admin/audit?page=${page}`);
  if (loading && !data) return <Loader />;
  return (
    <div>
      <div className="dc-card table-responsive">
        <table className="table align-middle mb-0">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Admin</th>
              <th scope="col">Action</th>
              <th scope="col">Target</th>
              <th scope="col">Details</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.map((a) => (
              <tr key={a._id}>
                <td className="small text-nowrap">{new Date(a.createdAt).toLocaleString()}</td>
                <td className="small">@{a.admin?.username}</td>
                <td>
                  <code>{a.action}</code>
                </td>
                <td className="small">{a.targetType}</td>
                <td className="small">{a.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={page} pages={data?.pages} onChange={setPage} />
    </div>
  );
}

const TABS = [
  ['overview', 'Overview', 'bi-speedometer2'],
  ['reports', 'Reports', 'bi-flag'],
  ['users', 'Users', 'bi-people'],
  ['projects', 'Projects', 'bi-folder2'],
  ['orders', 'Orders', 'bi-receipt'],
  ['audit', 'Audit log', 'bi-journal-text'],
];

export default function Admin() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'overview';
  const { badges, refreshBadges } = useAuth();
  return (
    <div>
      <PageHeader title="Admin dashboard" subtitle="Every admin action is written to the audit log." />
      <ul className="nav nav-pills dc-tabs gap-1 mb-4 flex-nowrap overflow-auto" role="tablist">
        {TABS.map(([v, l, icon]) => (
          <li key={v} className="nav-item" role="presentation">
            <button type="button" role="tab" aria-selected={tab === v} className={`nav-link text-nowrap ${tab === v ? 'active' : ''}`} onClick={() => setParams({ tab: v })}>
              <i className={`bi ${icon} me-1`} aria-hidden="true" /> {l}
              {v === 'reports' && badges.reports > 0 && <span className="count-pill ms-2">{badges.reports}</span>}
            </button>
          </li>
        ))}
      </ul>
      {tab === 'overview' && <Overview />}
      {tab === 'reports' && <Reports onChange={refreshBadges} />}
      {tab === 'users' && <Users />}
      {tab === 'projects' && <Projects />}
      {tab === 'orders' && <Orders />}
      {tab === 'audit' && <Audit />}
    </div>
  );
}
