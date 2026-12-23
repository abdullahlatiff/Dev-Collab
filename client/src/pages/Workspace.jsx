import { useCallback, useEffect, useState } from 'react';
import { load, peek } from '../lib/cache';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Modal, Button, Dropdown } from 'react-bootstrap';
import api from '../lib/api';
import useFetch from '../hooks/useFetch';
import usePolling from '../hooks/usePolling';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar, ConfirmModal, Cover, EmptyState, Loader, StatusBadge } from '../components/ui';
import { dateTime, TASK_LABEL, timeAgo } from '../lib/format';

const COLUMNS = ['todo', 'in-progress', 'review', 'done'];
const COL_DOT = { todo: '#94a3b8', 'in-progress': '#fbbf24', review: '#60a5fa', done: '#34d399' };
const MEET_RX = /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}(\?.*)?$/;
const BLANK = { title: '', description: '', status: 'todo', priority: 'medium', label: '', assignee: '', dueDate: '' };

const labelColor = (l = '') => {
  const colors = ['#a78bfa', '#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#22d3ee'];
  let h = 0;
  for (const c of l) h = (h + c.charCodeAt(0)) % colors.length;
  return colors[h];
};

function TaskModal({ task, members, onHide, onSave, onDelete }) {
  const [form, setForm] = useState(() =>
    task?._id
      ? { ...BLANK, ...task, assignee: task.assignee?._id || '', dueDate: task.dueDate ? task.dueDate.slice(0, 10) : '' }
      : { ...BLANK, ...task }
  );
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submit = (e) => {
    e.preventDefault();
    onSave({
      title: form.title,
      description: form.description,
      status: form.status,
      priority: form.priority,
      label: form.label,
      assignee: form.assignee || null,
      dueDate: form.dueDate || null,
    });
  };
  return (
    <Modal show onHide={onHide} centered size="lg">
      <form onSubmit={submit}>
        <Modal.Header closeButton>
          <Modal.Title className="h5">{task?._id ? 'Edit task' : 'New task'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <div className="row g-3">
            <div className="col-12">
              <label htmlFor="t-title" className="form-label">
                Title
              </label>
              <input id="t-title" className="form-control" required maxLength={140} value={form.title} onChange={set('title')} autoFocus />
            </div>
            <div className="col-12">
              <label htmlFor="t-desc" className="form-label">
                Description
              </label>
              <textarea id="t-desc" className="form-control" rows={3} maxLength={3000} value={form.description} onChange={set('description')} />
            </div>
            <div className="col-md-4">
              <label htmlFor="t-status" className="form-label">
                Status
              </label>
              <select id="t-status" className="form-select" value={form.status} onChange={set('status')}>
                {COLUMNS.map((c) => (
                  <option key={c} value={c}>
                    {TASK_LABEL[c]}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-4">
              <label htmlFor="t-prio" className="form-label">
                Priority
              </label>
              <select id="t-prio" className="form-select" value={form.priority} onChange={set('priority')}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
            <div className="col-md-4">
              <label htmlFor="t-label" className="form-label">
                Label
              </label>
              <input id="t-label" className="form-control" maxLength={30} placeholder="Frontend, Design…" value={form.label} onChange={set('label')} />
            </div>
            <div className="col-md-6">
              <label htmlFor="t-assignee" className="form-label">
                Assignee
              </label>
              <select id="t-assignee" className="form-select" value={form.assignee} onChange={set('assignee')}>
                <option value="">Unassigned</option>
                {members.map((m) => (
                  <option key={m.user._id} value={m.user._id}>
                    {m.user.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-md-6">
              <label htmlFor="t-due" className="form-label">
                Due date
              </label>
              <input id="t-due" type="date" className="form-control" value={form.dueDate} onChange={set('dueDate')} />
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          {task?._id && (
            <Button variant="" className="btn-outline-danger me-auto" onClick={() => onDelete(task)}>
              Delete
            </Button>
          )}
          <Button variant="" className="btn-soft" onClick={onHide}>
            Cancel
          </Button>
          <Button type="submit" disabled={!form.title.trim()}>
            Save task
          </Button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}

function TaskCard({ task, onOpen, onMove, dragging, setDragging }) {
  const overdue = task.dueDate && task.status !== 'done' && new Date(task.dueDate) < new Date(new Date().toDateString());
  return (
    <div
      className={`task-card ${dragging === task._id ? 'dragging' : ''}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', task._id);
        e.dataTransfer.effectAllowed = 'move';
        setDragging(task._id);
      }}
      onDragEnd={() => setDragging(null)}
      data-id={task._id}
    >
      <div className="d-flex align-items-start gap-2 mb-1">
        {task.label && (
          <span className="label-chip" style={{ '--label': labelColor(task.label) }}>
            {task.label}
          </span>
        )}
        <i className={`bi bi-flag-fill small prio-${task.priority} ms-auto`} title={`${task.priority} priority`} aria-label={`${task.priority} priority`} />
        {/* keyboard and screen reader friendly alternative to drag and drop */}
        <Dropdown align="end">
          <Dropdown.Toggle as="button" className="btn btn-ghost btn-sm p-0 px-1 border-0" aria-label={`Move "${task.title}"`}>
            <i className="bi bi-three-dots" aria-hidden="true" />
          </Dropdown.Toggle>
          <Dropdown.Menu>
            {COLUMNS.filter((c) => c !== task.status).map((c) => (
              <Dropdown.Item key={c} onClick={() => onMove(task, c)}>
                Move to {TASK_LABEL[c]}
              </Dropdown.Item>
            ))}
            <Dropdown.Divider />
            <Dropdown.Item onClick={() => onOpen(task)}>Edit</Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown>
      </div>
      <button type="button" className="btn p-0 border-0 text-start w-100" onClick={() => onOpen(task)}>
        <div className={`fw-semibold small ${task.status === 'done' ? 'text-decoration-line-through text-muted' : ''}`}>{task.title}</div>
        {task.description && <div className="small text-muted clamp-2 mt-1">{task.description}</div>}
      </button>
      <div className="d-flex align-items-center gap-2 mt-2">
        {task.assignee ? <Avatar user={task.assignee} size={24} /> : <span className="small text-muted">Unassigned</span>}
        {task.dueDate && (
          <span className={`small ms-auto ${overdue ? 'text-danger' : 'text-muted'}`}>
            <i className="bi bi-calendar-event me-1" aria-hidden="true" />
            {overdue ? 'Overdue · ' : ''}
            {new Date(task.dueDate).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          </span>
        )}
      </div>
    </div>
  );
}

function Board({ tasks, setTasks, projectId, onOpen, onReload }) {
  const toast = useToast();
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);
  const byCol = (c) => tasks.filter((t) => t.status === c).sort((a, b) => a.order - b.order);

  const move = async (task, status, beforeId = null) => {
    const col = byCol(status).filter((t) => t._id !== task._id);
    const idx = beforeId ? col.findIndex((t) => t._id === beforeId) : col.length;
    col.splice(idx < 0 ? col.length : idx, 0, { ...task, status });
    const ids = col.map((t) => t._id);
    // optimistic update, then tell the server the new order of that column
    setTasks((all) => all.map((t) => (ids.includes(t._id) ? { ...t, status, order: ids.indexOf(t._id) } : t)));
    try {
      await api.post(`/workspace/${projectId}/tasks/reorder`, { status, ids });
    } catch (e) {
      toast(e.message, 'error');
      onReload();
    }
  };

  const onDrop = (e, status) => {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData('text/plain');
    const task = tasks.find((t) => t._id === id);
    if (!task) return;
    const card = e.target.closest('[data-id]');
    move(task, status, card && card.dataset.id !== id ? card.dataset.id : null);
  };

  return (
    <div className="board">
      {COLUMNS.map((c) => (
        <section
          key={c}
          className={`board-col ${over === c ? 'drag-over' : ''}`}
          aria-label={`${TASK_LABEL[c]} column`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(c);
          }}
          onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setOver(null)}
          onDrop={(e) => onDrop(e, c)}
        >
          <header className="d-flex align-items-center gap-2 px-1 mb-2">
            <span className="rounded-circle" style={{ width: 8, height: 8, background: COL_DOT[c] }} aria-hidden="true" />
            <h2 className="h6 mb-0 small fw-semibold">{TASK_LABEL[c]}</h2>
            <span className="chip">{byCol(c).length}</span>
            <button type="button" className="btn btn-ghost btn-sm ms-auto p-0 px-1" aria-label={`Add task to ${TASK_LABEL[c]}`} onClick={() => onOpen({ status: c })}>
              <i className="bi bi-plus-lg" aria-hidden="true" />
            </button>
          </header>
          {byCol(c).map((t) => (
            <TaskCard key={t._id} task={t} onOpen={onOpen} onMove={move} dragging={dragging} setDragging={setDragging} />
          ))}
          {byCol(c).length === 0 && <p className="small text-muted text-center py-4 mb-0">Drop tasks here</p>}
        </section>
      ))}
    </div>
  );
}

function ListView({ tasks, onOpen, onToggleDone }) {
  if (!tasks.length) return <EmptyState icon="bi-list-check" title="No tasks yet" />;
  const sorted = [...tasks].sort((a, b) => COLUMNS.indexOf(a.status) - COLUMNS.indexOf(b.status) || (a.dueDate || '9').localeCompare(b.dueDate || '9'));
  return (
    <div className="dc-card table-responsive">
      <table className="table table-hover align-middle mb-0">
        <thead>
          <tr>
            <th scope="col" style={{ width: 40 }}>
              <span className="visually-hidden">Done</span>
            </th>
            <th scope="col">Task</th>
            <th scope="col">Status</th>
            <th scope="col">Assignee</th>
            <th scope="col">Due</th>
            <th scope="col">Priority</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((t) => (
            <tr key={t._id}>
              <td>
                <input type="checkbox" className="form-check-input" checked={t.status === 'done'} onChange={() => onToggleDone(t)} aria-label={`Mark "${t.title}" done`} />
              </td>
              <td>
                <button type="button" className="btn p-0 border-0 text-start" onClick={() => onOpen(t)}>
                  <span className={t.status === 'done' ? 'text-decoration-line-through text-muted' : 'fw-semibold'}>{t.title}</span>
                </button>
                {t.label && <span className="label-chip ms-2" style={{ '--label': labelColor(t.label) }}>{t.label}</span>}
              </td>
              <td className="small">{TASK_LABEL[t.status]}</td>
              <td>{t.assignee ? <span className="d-flex align-items-center gap-2 small"><Avatar user={t.assignee} size={22} />{t.assignee.name}</span> : <span className="small text-muted">—</span>}</td>
              <td className="small">{t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—'}</td>
              <td>
                <span className={`small text-capitalize prio-${t.priority}`}>
                  <i className="bi bi-flag-fill me-1" aria-hidden="true" />
                  {t.priority}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Meetings({ projectId, isOwner }) {
  const { user } = useAuth();
  const toast = useToast();
  const { data, reload } = useFetch(`/workspace/${projectId}/meetings`);
  const [show, setShow] = useState(false);
  const [form, setForm] = useState({ title: '', agenda: '', date: '', time: '', durationMins: 30, meetUrl: '' });
  const [cancel, setCancel] = useState(null);
  const urlOk = MEET_RX.test(form.meetUrl.trim());

  const create = async (e) => {
    e.preventDefault();
    try {
      const startsAt = new Date(`${form.date}T${form.time}`).toISOString();
      await api.post(`/workspace/${projectId}/meetings`, { title: form.title, agenda: form.agenda, startsAt, durationMins: Number(form.durationMins), meetUrl: form.meetUrl.trim() });
      toast('Meeting scheduled, the team was notified');
      setShow(false);
      setForm({ title: '', agenda: '', date: '', time: '', durationMins: 30, meetUrl: '' });
      reload();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const doCancel = async () => {
    await api.delete(`/workspace/${projectId}/meetings/${cancel._id}`);
    setCancel(null);
    reload();
  };

  const card = (m, past) => {
    const start = new Date(m.startsAt);
    const live = !past && start <= new Date() && new Date(start.getTime() + m.durationMins * 60000) >= new Date();
    return (
      <div key={m._id} className="dc-card p-3 d-flex gap-3 align-items-center">
        <div className="text-center rounded-3 p-2 flex-shrink-0" style={{ background: 'var(--dc-surface-2)', width: 64 }}>
          <div className="small text-muted text-uppercase">{start.toLocaleDateString(undefined, { month: 'short' })}</div>
          <div className="h4 mb-0">{start.getDate()}</div>
        </div>
        <div className="min-w-0 flex-grow-1">
          <div className="fw-semibold d-flex align-items-center gap-2">
            {m.title} {live && <span className="chip text-danger"><i className="bi bi-record-fill" aria-hidden="true" /> Live</span>}
          </div>
          <div className="small text-muted">
            {dateTime(m.startsAt)} · {m.durationMins} min · by {m.createdBy?.name}
          </div>
          {m.agenda && <div className="small mt-1">{m.agenda}</div>}
        </div>
        {!past && (
          <div className="d-flex gap-2">
            <a href={m.meetUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
              <i className="bi bi-camera-video me-1" aria-hidden="true" /> Join
            </a>
            {(m.createdBy?._id === user._id || isOwner) && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCancel(m)} aria-label={`Cancel ${m.title}`}>
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ maxWidth: 820 }}>
      <div className="d-flex align-items-center mb-3">
        <h2 className="h5 mb-0 me-auto">Meetings</h2>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setShow(true)}>
          <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Schedule meeting
        </button>
      </div>
      {!data ? (
        <Loader />
      ) : (
        <>
          {data.upcoming.length === 0 ? <EmptyState icon="bi-camera-video" title="No upcoming meetings" text="Schedule a Google Meet call with your team." /> : <div className="d-flex flex-column gap-2">{data.upcoming.map((m) => card(m, false))}</div>}
          {data.past.length > 0 && (
            <>
              <h3 className="h6 text-muted mt-4 mb-2">Past</h3>
              <div className="d-flex flex-column gap-2" style={{ opacity: 0.7 }}>
                {data.past.map((m) => card(m, true))}
              </div>
            </>
          )}
        </>
      )}

      <Modal show={show} onHide={() => setShow(false)} centered>
        <form onSubmit={create}>
          <Modal.Header closeButton>
            <Modal.Title className="h5">Schedule a meeting</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <ol className="small text-muted ps-3">
              <li>
                Click <strong>Create Google Meet</strong>, it opens in a new tab.
              </li>
              <li>Copy the meeting link and paste it below.</li>
            </ol>
            <a href="https://meet.google.com/new" target="_blank" rel="noopener noreferrer" className="btn btn-soft w-100 mb-3">
              <i className="bi bi-camera-video me-1" aria-hidden="true" /> Create Google Meet <i className="bi bi-box-arrow-up-right ms-1 small" aria-hidden="true" />
            </a>
            <div className="mb-3">
              <label htmlFor="m-url" className="form-label">
                Google Meet link
              </label>
              <input id="m-url" className={`form-control ${form.meetUrl && !urlOk ? 'is-invalid' : ''}`} placeholder="https://meet.google.com/abc-defg-hij" value={form.meetUrl} onChange={(e) => setForm({ ...form, meetUrl: e.target.value })} required />
              <div className="invalid-feedback">That doesn't look like a Google Meet link.</div>
            </div>
            <div className="mb-3">
              <label htmlFor="m-title" className="form-label">
                Title
              </label>
              <input id="m-title" className="form-control" maxLength={100} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </div>
            <div className="row g-2 mb-3">
              <div className="col-5">
                <label htmlFor="m-date" className="form-label">
                  Date
                </label>
                <input id="m-date" type="date" className="form-control" min={new Date().toISOString().slice(0, 10)} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
              </div>
              <div className="col-4">
                <label htmlFor="m-time" className="form-label">
                  Time
                </label>
                <input id="m-time" type="time" className="form-control" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required />
              </div>
              <div className="col-3">
                <label htmlFor="m-dur" className="form-label">
                  Minutes
                </label>
                <select id="m-dur" className="form-select" value={form.durationMins} onChange={(e) => setForm({ ...form, durationMins: e.target.value })}>
                  {[15, 30, 45, 60, 90, 120].map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>
            <label htmlFor="m-agenda" className="form-label">
              Agenda (optional)
            </label>
            <textarea id="m-agenda" className="form-control" rows={2} maxLength={1000} value={form.agenda} onChange={(e) => setForm({ ...form, agenda: e.target.value })} />
          </Modal.Body>
          <Modal.Footer>
            <Button type="submit" disabled={!urlOk || !form.title || !form.date || !form.time}>
              Schedule
            </Button>
          </Modal.Footer>
        </form>
      </Modal>
      <ConfirmModal show={!!cancel} title="Cancel this meeting?" body={cancel?.title} confirmLabel="Cancel meeting" danger onConfirm={doCancel} onHide={() => setCancel(null)} />
    </div>
  );
}

function Activity({ projectId }) {
  const { data } = useFetch(`/workspace/${projectId}/activity`);
  if (!data) return <Loader />;
  if (!data.items.length) return <EmptyState icon="bi-clock-history" title="No activity yet" />;
  return (
    <ol className="list-unstyled dc-card p-3 p-md-4 mb-0 d-flex flex-column gap-3" style={{ maxWidth: 760 }}>
      {data.items.map((a) => (
        <li key={a._id} className="d-flex gap-3 align-items-start">
          <Avatar user={a.actor} size={32} />
          <div>
            <div className="small">
              <strong>{a.actor?.name || 'Someone'}</strong> {a.text}
            </div>
            <div className="small text-muted">{timeAgo(a.createdAt)}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function Workspace() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'board';
  const { data, error, loading, reload: reloadInfo } = useFetch(`/workspace/${id}`);
  const tasksUrl = `/workspace/${id}/tasks`;
  const [tasks, setTasks] = useState(() => peek(tasksUrl)?.items || null);
  const [mine, setMine] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const loadTasks = useCallback(async () => {
    const d = await load(tasksUrl);
    setTasks(d.items);
  }, [tasksUrl]);

  useEffect(() => {
    setTasks(peek(tasksUrl)?.items || null);
  }, [tasksUrl]);
  // teammates' changes show up without refreshing
  usePolling(loadTasks, data && (tab === 'board' || tab === 'list') && !editing ? 10000 : null);

  if (loading) return <Loader />;
  if (error)
    return <EmptyState icon="bi-lock" title="No access" text={error.message} action={<Link to={`/projects/${id}`} className="btn btn-primary btn-sm">View project</Link>} />;

  const { project, stats, chatId, nextMeeting, isOwner } = data;
  const shown = (tasks || []).filter((t) => !mine || t.assignee?._id === user._id);

  const saveTask = async (body) => {
    try {
      if (editing._id) {
        const { data: d } = await api.patch(`/workspace/${id}/tasks/${editing._id}`, body);
        setTasks((all) => all.map((t) => (t._id === d.task._id ? d.task : t)));
      } else {
        const { data: d } = await api.post(`/workspace/${id}/tasks`, body);
        setTasks((all) => [...all, d.task]);
      }
      setEditing(null);
      reloadInfo();
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const deleteTask = async () => {
    await api.delete(`/workspace/${id}/tasks/${deleting._id}`);
    setTasks((all) => all.filter((t) => t._id !== deleting._id));
    setDeleting(null);
    setEditing(null);
    reloadInfo();
  };

  const toggleDone = async (t) => {
    const status = t.status === 'done' ? 'todo' : 'done';
    const { data: d } = await api.patch(`/workspace/${id}/tasks/${t._id}`, { status });
    setTasks((all) => all.map((x) => (x._id === t._id ? d.task : x)));
  };

  return (
    <div className="d-flex flex-column gap-4">
      <header className="dc-card p-3 p-md-4 d-flex flex-wrap gap-3 align-items-center">
        <div style={{ width: 96 }} className="flex-shrink-0 d-none d-sm-block">
          <Cover project={project} className="fs-6" />
        </div>
        <div className="min-w-0 flex-grow-1">
          <div className="d-flex align-items-center gap-2 mb-1">
            <StatusBadge status={project.status} />
            <span className="small text-muted">Workspace</span>
          </div>
          <h1 className="h4 mb-1 text-truncate">{project.title}</h1>
          <div className="d-flex align-items-center gap-3 flex-wrap">
            <div className="avatar-stack" aria-label={`${project.members.length} members`}>
              {project.members.slice(0, 6).map((m) => (
                <Avatar key={m.user._id} user={m.user} size={28} />
              ))}
            </div>
            <div style={{ width: 160 }}>
              <div className="progress" role="progressbar" aria-label="Tasks done" aria-valuenow={stats.percent} aria-valuemin="0" aria-valuemax="100">
                <div className="progress-bar" style={{ width: `${stats.percent}%` }} />
              </div>
            </div>
            <span className="small text-muted">
              {stats.done}/{stats.total} tasks done
            </span>
          </div>
        </div>
        <div className="d-flex gap-2 flex-wrap">
          <Link to={`/messages/${chatId}`} className="btn btn-soft">
            <i className="bi bi-chat-dots me-1" aria-hidden="true" /> Team chat
          </Link>
          <Link to={`/projects/${id}`} className="btn btn-soft">
            Project page
          </Link>
        </div>
      </header>

      {nextMeeting && (
        <div className="ai-panel p-3 d-flex align-items-center gap-3 flex-wrap">
          <i className="bi bi-camera-video fs-4" style={{ color: 'var(--dc-accent)' }} aria-hidden="true" />
          <div className="flex-grow-1">
            <div className="fw-semibold">Next meeting: {nextMeeting.title}</div>
            <div className="small text-muted">{dateTime(nextMeeting.startsAt)}</div>
          </div>
          <a href={nextMeeting.meetUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
            Join Google Meet
          </a>
        </div>
      )}

      <div className="d-flex flex-wrap align-items-center gap-2">
        <ul className="nav nav-pills dc-tabs gap-1" role="tablist">
          {[
            ['board', 'Board', 'bi-kanban'],
            ['list', 'List', 'bi-list-task'],
            ['meetings', 'Meetings', 'bi-camera-video'],
            ['activity', 'Activity', 'bi-clock-history'],
          ].map(([v, l, icon]) => (
            <li key={v} className="nav-item" role="presentation">
              <button type="button" role="tab" aria-selected={tab === v} className={`nav-link ${tab === v ? 'active' : ''}`} onClick={() => setParams({ tab: v })}>
                <i className={`bi ${icon} me-1`} aria-hidden="true" /> {l}
              </button>
            </li>
          ))}
        </ul>
        {(tab === 'board' || tab === 'list') && (
          <>
            <button type="button" className={`btn btn-soft btn-sm ms-auto ${mine ? 'active' : ''}`} aria-pressed={mine} onClick={() => setMine(!mine)}>
              <i className="bi bi-person me-1" aria-hidden="true" /> My tasks
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing({ status: 'todo' })}>
              <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Add task
            </button>
          </>
        )}
      </div>

      {(tab === 'board' || tab === 'list') && !tasks && <Loader />}
      {tab === 'board' && tasks && <Board tasks={shown} setTasks={setTasks} projectId={id} onOpen={setEditing} onReload={loadTasks} />}
      {tab === 'list' && tasks && <ListView tasks={shown} onOpen={setEditing} onToggleDone={toggleDone} />}
      {tab === 'meetings' && <Meetings projectId={id} isOwner={isOwner} />}
      {tab === 'activity' && <Activity projectId={id} />}

      {editing && <TaskModal task={editing} members={project.members} onHide={() => setEditing(null)} onSave={saveTask} onDelete={setDeleting} />}
      <ConfirmModal show={!!deleting} title="Delete task?" body={deleting?.title} confirmLabel="Delete" danger onConfirm={deleteTask} onHide={() => setDeleting(null)} />
    </div>
  );
}
