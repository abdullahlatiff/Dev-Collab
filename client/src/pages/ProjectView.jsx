import { useState } from 'react';
import Img from '../components/Img';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Modal, Button, Dropdown } from 'react-bootstrap';
import api, { imageUrl, fileUrl } from '../lib/api';
import useFetch from '../hooks/useFetch';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Avatar, ConfirmModal, Cover, EmptyState, Loader, StatusBadge } from '../components/ui';
import Markdown from '../components/Markdown';
import ReportModal from '../components/ReportModal';
import ImageViewer from '../components/ImageViewer';
import { fileSize, money, timeAgo } from '../lib/format';

function RevivalPlan({ project, onSaved }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const plan = project.revivalPlan;

  const generate = async () => {
    setBusy(true);
    try {
      const { data } = await api.post(`/projects/${project._id}/ai/revival`);
      onSaved(data.plan);
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="ai-panel p-4" aria-labelledby="revival">
      <div className="d-flex align-items-center gap-2 mb-2">
        <i className="bi bi-stars" style={{ color: 'var(--dc-accent)' }} aria-hidden="true" />
        <h2 id="revival" className="h6 mb-0">
          AI Revival Plan
        </h2>
        <span className="small text-muted ms-auto">Only you can see this</span>
      </div>
      {!plan ? (
        <>
          <p className="text-muted small">Get a step-by-step plan to get this project moving again, based on its description and progress.</p>
          <button type="button" className="btn btn-gradient btn-sm" onClick={generate} disabled={busy}>
            {busy ? 'Thinking…' : 'Generate plan'}
          </button>
        </>
      ) : (
        <>
          <p className="small">{plan.diagnosis}</p>
          <ol className="d-flex flex-column gap-2 ps-3 mb-3">
            {plan.steps?.map((s, i) => (
              <li key={i}>
                <div className="fw-semibold small">
                  {s.title} {s.effort && <span className="chip ms-1">{s.effort}</span>}
                </div>
                <div className="small text-muted">{s.detail}</div>
              </li>
            ))}
          </ol>
          {plan.quickWins?.length > 0 && (
            <p className="small mb-2">
              <strong>Quick wins:</strong> {plan.quickWins.join(' · ')}
            </p>
          )}
          {plan.rolesNeeded?.length > 0 && (
            <p className="small mb-3">
              <strong>Roles to look for:</strong> {plan.rolesNeeded.join(', ')}
            </p>
          )}
          <button type="button" className="btn btn-soft btn-sm" onClick={generate} disabled={busy}>
            {busy ? 'Thinking…' : 'Regenerate'}
          </button>
        </>
      )}
    </section>
  );
}

function CollaboratorMatch({ project }) {
  const toast = useToast();
  const [state, setState] = useState({ loading: false, items: null });
  const [invite, setInvite] = useState(null);
  const [form, setForm] = useState({ role: '', message: '' });

  const find = async () => {
    setState({ loading: true, items: null });
    try {
      const { data } = await api.get(`/collab/projects/${project._id}/match`);
      setState({ loading: false, items: data.items });
    } catch (e) {
      toast(e.message, 'error');
      setState({ loading: false, items: null });
    }
  };

  const send = async () => {
    try {
      await api.post('/collab/invites', { projectId: project._id, userId: invite.user._id, ...form });
      toast(`Invite sent to ${invite.user.name}`);
      setState((s) => ({ ...s, items: s.items.map((i) => (i.user._id === invite.user._id ? { ...i, pending: true } : i)) }));
      setInvite(null);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <section className="dc-card p-4" aria-labelledby="match">
      <div className="d-flex align-items-center gap-2 mb-2">
        <i className="bi bi-person-check" style={{ color: 'var(--dc-accent)' }} aria-hidden="true" />
        <h2 id="match" className="h6 mb-0">
          Collaborator Match
        </h2>
      </div>
      {!state.items && (
        <>
          <p className="small text-muted">Find people whose skills fit this project and invite them.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={find} disabled={state.loading}>
            {state.loading ? 'Matching…' : 'Find collaborators'}
          </button>
        </>
      )}
      {state.items?.length === 0 && <p className="small text-muted mb-0">No good matches right now. Try adding more tech or roles to the project.</p>}
      {state.items?.length > 0 && (
        <div className="d-flex flex-column gap-3">
          {state.items.map((m) => (
            <div key={m.user._id} className="d-flex gap-2 align-items-start">
              <Avatar user={m.user} size={38} link online={m.user.availability === 'open'} />
              <div className="min-w-0 flex-grow-1">
                <div className="d-flex align-items-center gap-2">
                  <Link to={`/u/${m.user.username}`} className="fw-semibold small text-reset text-truncate">
                    {m.user.name}
                  </Link>
                  <span className="chip chip-accent">{m.score}% fit</span>
                </div>
                <div className="small text-muted">{m.reason}</div>
              </div>
              <button type="button" className="btn btn-soft btn-sm" disabled={m.pending} onClick={() => setInvite(m)}>
                {m.pending ? 'Pending' : 'Invite'}
              </button>
            </div>
          ))}
        </div>
      )}
      <Modal show={!!invite} onHide={() => setInvite(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h5">Invite {invite?.user.name}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <label htmlFor="inv-role" className="form-label">
            Role
          </label>
          <input id="inv-role" className="form-control mb-3" placeholder="e.g. Frontend developer" maxLength={60} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} />
          <label htmlFor="inv-msg" className="form-label">
            Message
          </label>
          <textarea id="inv-msg" className="form-control" rows={3} maxLength={600} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="" className="btn-soft" onClick={() => setInvite(null)}>
            Cancel
          </Button>
          <Button onClick={send}>Send invite</Button>
        </Modal.Footer>
      </Modal>
    </section>
  );
}

export default function ProjectView() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { data, setData, loading, error, reload } = useFetch(`/projects/${id}`);
  const history = useFetch(`/projects/${id}/history`);
  const [joinOpen, setJoinOpen] = useState(false);
  const [join, setJoin] = useState({ role: '', message: '' });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [removing, setRemoving] = useState(null); // the member the owner is about to remove
  const [report, setReport] = useState(false);

  if (loading) return <Loader />;
  if (error)
    return (
      <EmptyState
        icon="bi-folder-x"
        title="Project not found"
        text="It may be private, deleted or never existed."
        action={
          <Link to="/explore" className="btn btn-primary btn-sm">
            Explore projects
          </Link>
        }
      />
    );

  const { project, access } = data;
  const forSale = project.sale.mode !== 'none' && !project.deletedAt;
  const requireLogin = () => navigate('/login', { state: { from: `/projects/${id}` } });

  const sendJoin = async () => {
    try {
      const { data: r } = await api.post('/collab/requests', { projectId: project._id, ...join });
      setData({ ...data, access: { ...access, pendingRequestId: r.request._id } });
      setJoinOpen(false);
      toast('Request sent! The owner will be notified.');
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  const cancelJoin = async () => {
    await api.patch(`/collab/requests/${access.pendingRequestId}`, { action: 'cancel' });
    setData({ ...data, access: { ...access, pendingRequestId: null } });
    toast('Request cancelled', 'info');
  };

  const messageOwner = async () => {
    if (!user) return requireLogin();
    const { data: c } = await api.post('/chat/conversations/direct', { userId: project.owner._id });
    navigate(`/messages/${c.conversation._id}`);
  };

  const remove = async () => {
    try {
      await api.delete(`/projects/${project._id}`);
      setConfirmDelete(false);
      navigate('/my-projects');
      toast('Project moved to trash', 'info', {
        label: 'Undo',
        onClick: async () => {
          await api.post(`/projects/${project._id}/restore`);
          navigate(`/projects/${project._id}`);
        },
      }, 8000);
    } catch (e) {
      setConfirmDelete(false);
      toast(e.message, 'error');
    }
  };

  const duplicate = async () => {
    const { data: d } = await api.post(`/projects/${project._id}/duplicate`);
    toast('Copy created as a draft (files are not copied)');
    navigate(`/projects/${d.project._id}/edit`);
  };

  const leave = async () => {
    await api.delete(`/collab/projects/${project._id}/members/${user._id}`);
    setConfirmLeave(false);
    toast('You left the team', 'info');
    reload();
  };

  const removeMember = async () => {
    try {
      await api.delete(`/collab/projects/${project._id}/members/${removing._id}`);
      setData({ ...data, project: { ...project, members: project.members.filter((m) => m.user?._id !== removing._id) } });
      toast(`${removing.name} was removed from the team`, 'info');
    } catch (e) {
      toast(e.message, 'error');
    }
    setRemoving(null);
  };

  return (
    <div className="row g-4">
      <div className="col-lg-8 d-flex flex-column gap-4">
        {project.isDraft && !project.deletedAt && (
          <div className="alert alert-warning mb-0">
            This is a draft. Only you can see it. <Link to={`/projects/${project._id}/edit`}>Finish and publish it</Link>.
          </div>
        )}
        {project.deletedAt &&
          (access.boughtCopy && !access.isOwner ? (
            <div className="alert alert-info mb-0">This project is no longer listed. You bought a copy, so you can still download its files.</div>
          ) : (
            <div className="alert alert-danger mb-0">{project.removedByAdmin ? 'This project was removed by an admin.' : 'This project is in the trash.'}</div>
          ))}

        <Cover project={project} className="display-6" />

        <header>
          <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
            <StatusBadge status={project.status} />
            <span className="chip">{project.category}</span>
            {project.openToCollab && (
              <span className="chip chip-accent">
                <i className="bi bi-people" aria-hidden="true" /> Open to collaborate
              </span>
            )}
          </div>
          <h1 className="h2 mb-2">{project.title}</h1>
          <p className="lead text-muted mb-3">{project.summary}</p>
          <div className="d-flex align-items-center gap-3 small text-muted flex-wrap">
            <span>
              <i className="bi bi-eye me-1" aria-hidden="true" />
              {project.views} views
            </span>
            <span>
              <i className="bi bi-clock me-1" aria-hidden="true" />
              Updated {timeAgo(project.updatedAt)}
            </span>
            {project.salesCount > 0 && (
              <span>
                <i className="bi bi-bag-check me-1" aria-hidden="true" />
                {project.salesCount} sold
              </span>
            )}
          </div>
          <div className="mt-3" style={{ maxWidth: 320 }}>
            <div className="d-flex justify-content-between small mb-1">
              <span className="text-muted">Progress</span>
              <span>{project.progress}%</span>
            </div>
            <div className="progress" role="progressbar" aria-label="Project progress" aria-valuenow={project.progress} aria-valuemin="0" aria-valuemax="100">
              <div className="progress-bar" style={{ width: `${project.progress}%` }} />
            </div>
          </div>
        </header>

        {access.isOwner && ['abandoned', 'in-progress', 'idea'].includes(project.status) && !project.isDraft && (
          <RevivalPlan project={project} onSaved={(plan) => setData({ ...data, project: { ...project, revivalPlan: plan } })} />
        )}

        <section className="dc-card p-4">
          <Markdown>{project.description || '_No description yet._'}</Markdown>
        </section>

        {project.images.length > 0 && (
          <section aria-label="Gallery">
            <div className="row g-2">
              {project.images.map((img, i) => (
                <div key={img.fileId} className="col-6 col-md-4">
                  <button type="button" className="img-open rounded-3 overflow-hidden" onClick={() => setViewing(i)}>
                    <Img src={imageUrl(img.fileId)} alt={`${project.title} screenshot ${i + 1}`} className="w-100 d-block" style={{ aspectRatio: '4/3', objectFit: 'cover' }} />
                  </button>
                </div>
              ))}
            </div>
            <ImageViewer images={project.images.map((img, i) => ({ src: imageUrl(img.fileId), alt: `${project.title} screenshot ${i + 1}` }))} start={viewing} onHide={() => setViewing(null)} />
          </section>
        )}

        {project.files.length > 0 && (
          <section className="dc-card p-4" aria-labelledby="files">
            <h2 id="files" className="h6 mb-3">
              Project files
            </h2>
            <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
              {project.files.map((f) => (
                <li key={f.fileId || f.name} className="d-flex align-items-center gap-2">
                  <i className={`bi ${f.locked ? 'bi-lock' : 'bi-file-earmark-zip'} text-muted`} aria-hidden="true" />
                  <span className="text-truncate">{f.name}</span>
                  <span className="small text-muted">{fileSize(f.size)}</span>
                  {access.canDownload ? (
                    <a href={fileUrl(project._id, f.fileId)} className="btn btn-soft btn-sm ms-auto">
                      <i className="bi bi-download me-1" aria-hidden="true" /> Download
                    </a>
                  ) : (
                    <span className="small text-muted ms-auto">{forSale ? 'Buy to unlock' : 'Team only'}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {history.data?.items?.length > 1 && (
          <section className="dc-card p-4" aria-labelledby="owners">
            <h2 id="owners" className="h6 mb-3">
              Ownership history
            </h2>
            <ul className="list-unstyled mb-0 small d-flex flex-column gap-2">
              {history.data.items.map((h) => (
                <li key={h._id} className="d-flex gap-2 align-items-center">
                  <i className="bi bi-arrow-right-circle text-muted" aria-hidden="true" />
                  {h.reason === 'created' ? (
                    <span>
                      Created by <strong>{h.to?.name || 'a deleted user'}</strong>
                    </span>
                  ) : (
                    <span>
                      {h.reason === 'refund' ? 'Returned' : 'Transferred'} from <strong>{h.from?.name || 'deleted user'}</strong> to <strong>{h.to?.name || 'deleted user'}</strong>
                    </span>
                  )}
                  <span className="text-muted ms-auto">{timeAgo(h.createdAt)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <aside className="col-lg-4">
        <div className="rail">
          <section className="dc-card p-4">
            {forSale && (
              <div className="mb-3">
                <div className="small text-muted">{project.sale.mode === 'transfer' ? 'Full ownership transfer' : 'Buy a copy (files + code)'}</div>
                <div className="h2 mb-0">{money(project.sale.price)}</div>
                <div className="small text-muted">Simulated checkout · 7-day refund</div>
              </div>
            )}
            <div className="d-grid gap-2">
              {project.deletedAt ? null : access.isOwner || access.isMember ? (
                <>
                  {!project.isDraft && (
                    <Link to={`/workspace/${project._id}`} className="btn btn-gradient">
                      <i className="bi bi-kanban me-1" aria-hidden="true" /> Open workspace
                    </Link>
                  )}
                  {access.isOwner && (
                    <Link to={`/projects/${project._id}/edit`} className="btn btn-soft">
                      <i className="bi bi-pencil me-1" aria-hidden="true" /> Edit project
                    </Link>
                  )}
                </>
              ) : (
                <>
                  {forSale &&
                    (access.boughtCopy ? (
                      <span className="btn btn-soft disabled">
                        <i className="bi bi-check2-circle me-1" aria-hidden="true" /> You own a copy
                      </span>
                    ) : (
                      <Link to={user ? `/checkout/${project._id}` : '/login'} state={{ from: `/checkout/${project._id}` }} className="btn btn-gradient">
                        {project.sale.mode === 'transfer' ? 'Buy ownership' : 'Buy a copy'}
                      </Link>
                    ))}
                  {project.openToCollab &&
                    (access.pendingRequestId ? (
                      <button type="button" className="btn btn-soft" onClick={cancelJoin}>
                        Request pending · Cancel
                      </button>
                    ) : (
                      <button type="button" className={`btn ${forSale ? 'btn-soft' : 'btn-gradient'}`} onClick={() => (user ? setJoinOpen(true) : requireLogin())}>
                        <i className="bi bi-person-plus me-1" aria-hidden="true" /> Request to join
                      </button>
                    ))}
                  <button type="button" className="btn btn-soft" onClick={messageOwner}>
                    <i className="bi bi-chat-dots me-1" aria-hidden="true" /> Message owner
                  </button>
                </>
              )}
            </div>
            {(project.repoUrl || project.demoUrl) && (
              <div className="d-flex gap-2 mt-3">
                {project.repoUrl && (
                  <a href={project.repoUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                    <i className="bi bi-github me-1" aria-hidden="true" /> Repository
                  </a>
                )}
                {project.demoUrl && (
                  <a href={project.demoUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                    <i className="bi bi-box-arrow-up-right me-1" aria-hidden="true" /> Live demo
                  </a>
                )}
              </div>
            )}
            {user && !project.deletedAt && (
              <div className="d-flex justify-content-end mt-2">
                <Dropdown align="end">
                  <Dropdown.Toggle as="button" className="btn btn-ghost btn-sm border-0">
                    More
                  </Dropdown.Toggle>
                  <Dropdown.Menu>
                    {access.isOwner && <Dropdown.Item onClick={duplicate}>Duplicate</Dropdown.Item>}
                    {access.isOwner && (
                      <Dropdown.Item className="text-danger" onClick={() => setConfirmDelete(true)}>
                        Delete
                      </Dropdown.Item>
                    )}
                    {access.isMember && !access.isOwner && <Dropdown.Item onClick={() => setConfirmLeave(true)}>Leave team</Dropdown.Item>}
                    {!access.isOwner && <Dropdown.Item onClick={() => setReport(true)}>Report</Dropdown.Item>}
                  </Dropdown.Menu>
                </Dropdown>
              </div>
            )}
          </section>

          <section className="dc-card p-4">
            <h2 className="h6 mb-3">Team</h2>
            <div className="d-flex flex-column gap-3">
              {project.members.map((m) => (
                <div key={m.user?._id} className="d-flex align-items-center gap-2">
                  <Avatar user={m.user} size={36} link />
                  <div className="min-w-0">
                    <Link to={`/u/${m.user?.username}`} className="small fw-semibold text-reset d-block text-truncate">
                      {m.user?.name}
                    </Link>
                    <div className="small text-muted">{m.role === 'owner' ? 'Owner' : m.title || 'Collaborator'}</div>
                  </div>
                  {access.isOwner && !project.deletedAt && m.user && m.user._id !== user._id && (
                    <button type="button" className="btn btn-ghost btn-sm ms-auto" aria-label={`Remove ${m.user.name} from the team`} title="Remove from team" onClick={() => setRemoving(m.user)}>
                      <i className="bi bi-person-dash" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {project.rolesNeeded.length > 0 && (
              <>
                <h3 className="h6 mt-4 mb-2 small text-muted">Looking for</h3>
                <div className="d-flex flex-wrap gap-1">
                  {project.rolesNeeded.map((r) => (
                    <span key={r} className="chip chip-accent">
                      {r}
                    </span>
                  ))}
                </div>
              </>
            )}
          </section>

          {project.techStack.length > 0 && (
            <section className="dc-card p-4">
              <h2 className="h6 mb-3">Tech stack</h2>
              <div className="d-flex flex-wrap gap-1">
                {project.techStack.map((t) => (
                  <Link key={t} to={`/explore?tech=${encodeURIComponent(t)}`} className="chip">
                    {t}
                  </Link>
                ))}
              </div>
              {project.tags.length > 0 && (
                <div className="d-flex flex-wrap gap-1 mt-2">
                  {project.tags.map((t) => (
                    <Link key={t} to={`/explore?q=${encodeURIComponent(t)}`} className="chip">
                      #{t}
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )}

          {access.isOwner && !project.isDraft && project.openToCollab && <CollaboratorMatch project={project} />}
        </div>
      </aside>

      <Modal show={joinOpen} onHide={() => setJoinOpen(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h5">Join "{project.title}"</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <label htmlFor="join-role" className="form-label">
            What would you work on?
          </label>
          <input id="join-role" list="roles-needed" className="form-control mb-3" placeholder="e.g. Frontend developer" maxLength={60} value={join.role} onChange={(e) => setJoin({ ...join, role: e.target.value })} />
          <datalist id="roles-needed">
            {project.rolesNeeded.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
          <label htmlFor="join-msg" className="form-label">
            Message to the owner
          </label>
          <textarea id="join-msg" className="form-control" rows={4} maxLength={600} placeholder="Say hi and explain how you can help" value={join.message} onChange={(e) => setJoin({ ...join, message: e.target.value })} />
        </Modal.Body>
        <Modal.Footer>
          <Button variant="" className="btn-soft" onClick={() => setJoinOpen(false)}>
            Cancel
          </Button>
          <Button onClick={sendJoin}>Send request</Button>
        </Modal.Footer>
      </Modal>

      <ConfirmModal show={confirmDelete} title="Delete this project?" body="It goes to the trash for 30 days. You can undo right after deleting or restore it from My projects → Trash." confirmLabel="Move to trash" danger onConfirm={remove} onHide={() => setConfirmDelete(false)} />
      <ConfirmModal show={confirmLeave} title="Leave the team?" body="You will lose access to the workspace and the team chat." confirmLabel="Leave" danger onConfirm={leave} onHide={() => setConfirmLeave(false)} />
      <ConfirmModal show={!!removing} title={`Remove ${removing?.name || 'member'}?`} body="They will lose access to the workspace, the team chat and the project files." confirmLabel="Remove" danger onConfirm={removeMember} onHide={() => setRemoving(null)} />
      <ReportModal show={report} onHide={() => setReport(false)} targetType="project" targetId={project._id} />
    </div>
  );
}
