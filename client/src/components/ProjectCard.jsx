import { Link } from 'react-router-dom';
import { Avatar, Cover, StatusBadge } from './ui';
import { money, timeAgo } from '../lib/format';

export default function ProjectCard({ project, reason, footer }) {
  const forSale = project.sale?.mode && project.sale.mode !== 'none';
  return (
    <article className="dc-card dc-card-hover project-card h-100 d-flex flex-column overflow-hidden position-relative">
      <Cover project={project}>
        {forSale && (
          <span className="price-tag">
            {money(project.sale.price)} · {project.sale.mode === 'transfer' ? 'Ownership' : 'Copy'}
          </span>
        )}
      </Cover>
      <div className="p-3 d-flex flex-column flex-grow-1 gap-2">
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <StatusBadge status={project.status} />
          {project.openToCollab && (
            <span className="chip">
              <i className="bi bi-people" aria-hidden="true" /> Open to collab
            </span>
          )}
        </div>
        <h3 className="h6 mb-0">
          <Link to={`/projects/${project._id}`} className="stretched-link text-reset">
            {project.title}
          </Link>
        </h3>
        <p className="text-muted small mb-0 clamp-2">{project.summary}</p>
        {reason && (
          <p className="small mb-0" style={{ color: 'var(--dc-accent)' }}>
            <i className="bi bi-stars me-1" aria-hidden="true" />
            {reason}
          </p>
        )}
        <div className="d-flex flex-wrap gap-1 mt-1">
          {(project.techStack || []).slice(0, 4).map((t) => (
            <span key={t} className="chip">
              {t}
            </span>
          ))}
        </div>
        <div className="mt-auto pt-2 d-flex align-items-center gap-2 small text-muted">
          {project.owner?.name && (
            <>
              <Avatar user={project.owner} size={22} />
              <span className="text-truncate">{project.owner.name}</span>
            </>
          )}
          <span className="ms-auto text-nowrap">{timeAgo(project.updatedAt)}</span>
        </div>
        {footer && <div className="position-relative" style={{ zIndex: 2 }}>{footer}</div>}
      </div>
    </article>
  );
}
