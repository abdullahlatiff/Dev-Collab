import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../lib/api';
import useFetch from '../hooks/useFetch';
import { useToast } from '../context/ToastContext';
import ProjectCard from '../components/ProjectCard';
import { ConfirmModal, EmptyState, ErrorBox, PageHeader, SkeletonCards } from '../components/ui';
import { timeAgo } from '../lib/format';

const TABS = [
  ['published', 'Published', 'bi-globe2'],
  ['drafts', 'Drafts', 'bi-pencil-square'],
  ['collaborating', 'Collaborating', 'bi-people'],
  ['purchased', 'Purchased', 'bi-bag-check'],
  ['trash', 'Trash', 'bi-trash'],
];

const EMPTY = {
  published: ['Nothing published yet', 'Share a project you started, finished or gave up on.'],
  drafts: ['No drafts', 'Drafts save automatically while you write.'],
  collaborating: ['Not on any team yet', 'Find a project that needs your skills and ask to join.'],
  purchased: ['No purchased copies', 'Projects you buy a copy of show up here with their files.'],
  trash: ['Trash is empty', 'Deleted projects stay here for 30 days.'],
};

export default function MyProjects() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'published';
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(`/projects/mine?tab=${tab}`);
  const [purge, setPurge] = useState(null);

  const restore = async (id) => {
    await api.post(`/projects/${id}/restore`);
    toast('Project restored');
    reload();
  };

  const remove = async () => {
    try {
      await api.delete(`/projects/${purge._id}/permanent`);
      toast('Deleted for good', 'info');
      reload();
    } catch (e) {
      toast(e.message, 'error');
    }
    setPurge(null);
  };

  const footerFor = (p) => {
    if (tab === 'trash')
      return (
        <div className="d-flex gap-2 align-items-center">
          <span className="small text-muted me-auto">
            {p.removedByAdmin ? 'Removed by an admin' : 'Deleted'} {timeAgo(p.deletedAt)}
          </span>
          {!p.removedByAdmin && (
            <button type="button" className="btn btn-soft btn-sm" onClick={() => restore(p._id)}>
              Restore
            </button>
          )}
          <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => setPurge(p)}>
            Delete forever
          </button>
        </div>
      );
    if (tab === 'drafts')
      return (
        <Link to={`/projects/${p._id}/edit`} className="btn btn-primary btn-sm w-100">
          Continue editing
        </Link>
      );
    if (tab === 'published' || tab === 'collaborating')
      return (
        <Link to={`/workspace/${p._id}`} className="btn btn-soft btn-sm w-100">
          <i className="bi bi-kanban me-1" aria-hidden="true" /> Workspace
        </Link>
      );
    return null;
  };

  return (
    <div>
      <PageHeader
        title="My projects"
        subtitle="Everything you own, build or bought."
        actions={
          <Link to="/projects/new" className="btn btn-gradient">
            <i className="bi bi-plus-lg me-1" aria-hidden="true" /> New project
          </Link>
        }
      />
      <ul className="nav nav-pills dc-tabs gap-1 mb-4 flex-nowrap overflow-auto" role="tablist">
        {TABS.map(([v, label, icon]) => (
          <li key={v} className="nav-item" role="presentation">
            <button type="button" role="tab" aria-selected={tab === v} className={`nav-link text-nowrap ${tab === v ? 'active' : ''}`} onClick={() => setParams({ tab: v })}>
              <i className={`bi ${icon} me-1`} aria-hidden="true" /> {label}
            </button>
          </li>
        ))}
      </ul>

      <ErrorBox error={error} onRetry={reload} />
      {loading ? (
        <SkeletonCards n={3} />
      ) : data?.items.length === 0 ? (
        <EmptyState
          icon={TABS.find((t) => t[0] === tab)[2]}
          title={EMPTY[tab][0]}
          text={EMPTY[tab][1]}
          action={
            tab === 'published' || tab === 'drafts' ? (
              <Link to="/projects/new" className="btn btn-primary btn-sm">
                Share a project
              </Link>
            ) : tab === 'collaborating' ? (
              <Link to="/explore?openToCollab=true" className="btn btn-primary btn-sm">
                Find projects
              </Link>
            ) : null
          }
        />
      ) : (
        <div className="row g-3">
          {data?.items.map((p) => (
            <div key={p._id} className="col-sm-6 col-xl-4">
              <ProjectCard project={p} footer={footerFor(p)} />
            </div>
          ))}
        </div>
      )}

      <ConfirmModal show={!!purge} title="Delete forever?" body={`"${purge?.title}" and its workspace, tasks and chat will be removed. This can't be undone.`} confirmLabel="Delete forever" danger onConfirm={remove} onHide={() => setPurge(null)} />
    </div>
  );
}
