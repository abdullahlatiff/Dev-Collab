import { Link } from 'react-router-dom';
import useFetch from '../hooks/useFetch';
import ProjectCard from '../components/ProjectCard';
import { SkeletonCards } from '../components/ui';

const PILLARS = [
  { icon: 'bi-life-preserver', title: 'Rescue ideas', text: 'Give unfinished or abandoned projects a second life. Find a new owner, sell a copy or bring in help.' },
  { icon: 'bi-people', title: 'Connect people', text: 'A network of developers, designers and creators. Follow people, share progress, get noticed.' },
  { icon: 'bi-chat-square-text', title: 'Communicate', text: 'Private messages, group chats and a team chat for every project, plus Google Meet meetings.' },
  { icon: 'bi-kanban', title: 'Build together', text: 'Every team gets a workspace with a task board, meetings and an activity timeline.' },
];

export default function Landing() {
  const { data: trending, loading } = useFetch('/browse/trending');

  return (
    <div className="d-flex flex-column gap-5">
      <section className="hero">
        <div className="position-relative" style={{ maxWidth: 720 }}>
          <span className="chip chip-accent mb-3">
            <i className="bi bi-stars" aria-hidden="true" /> AI coach, revival plans and collaborator match
          </span>
          <h1 className="display-5 fw-bold mb-3" style={{ letterSpacing: '-0.04em' }}>
            Every unfinished project deserves <span className="gradient-text">a team that finishes it.</span>
          </h1>
          <p className="lead text-muted mb-4">
            Share what you started, find people who want to build it with you, or hand it over to someone who will. Dev-Collab is where side projects come back to life.
          </p>
          <div className="d-flex flex-wrap gap-2">
            <Link to="/register" className="btn btn-gradient btn-lg">
              Get started, it's free
            </Link>
            <Link to="/explore" className="btn btn-soft btn-lg">
              Explore projects
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="pillars">
        <h2 id="pillars" className="visually-hidden">
          What you can do
        </h2>
        <div className="row g-3">
          {PILLARS.map((p) => (
            <div key={p.title} className="col-sm-6 col-xl-3">
              <div className="dc-card p-4 h-100">
                <div className="d-grid rounded-3 mb-3" style={{ width: 44, height: 44, placeItems: 'center', background: 'var(--dc-accent-soft)' }}>
                  <i className={`bi ${p.icon} fs-5`} style={{ color: 'var(--dc-accent)' }} aria-hidden="true" />
                </div>
                <h3 className="h6">{p.title}</h3>
                <p className="text-muted small mb-0">{p.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="trending">
        <div className="d-flex align-items-center justify-content-between mb-3">
          <h2 id="trending" className="h4 mb-0">
            Trending right now
          </h2>
          <Link to="/explore?sort=trending">See all</Link>
        </div>
        {loading ? (
          <SkeletonCards n={3} />
        ) : (
          <div className="row g-3">
            {(trending || []).map((p) => (
              <div key={p._id} className="col-sm-6 col-xl-4">
                <ProjectCard project={p} />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
