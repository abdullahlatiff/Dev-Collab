import { Link } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';

// shared split layout for login and register
export default function AuthFrame({ title, subtitle, children }) {
  const { theme, toggle } = useTheme();
  return (
    <div className="min-vh-100 d-grid" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
      <div className="row g-0 min-vh-100">
        <div className="col-lg-6 d-none d-lg-flex hero rounded-0 border-0 flex-column justify-content-between p-5">
          <Link to="/" className="brand p-0">
            <img src="/logo.svg" alt="" /> Dev-Collab
          </Link>
          <div style={{ maxWidth: 460 }}>
            <h2 className="display-6 fw-bold mb-3" style={{ letterSpacing: '-0.04em' }}>
              Rescue ideas. <span className="gradient-text">Build together.</span>
            </h2>
            <p className="text-muted mb-0">Share unfinished projects, find collaborators, chat with your team and ship in a shared workspace.</p>
          </div>
          <p className="small text-muted mb-0">Institute of Space Technology · Web Technologies</p>
        </div>
        <main className="col-lg-6 d-flex align-items-center justify-content-center p-4" id="main">
          <div className="w-100" style={{ maxWidth: 420 }}>
            <div className="d-flex align-items-center justify-content-between mb-4">
              <Link to="/" className="brand p-0 d-lg-none">
                <img src="/logo.svg" alt="" /> Dev-Collab
              </Link>
              <button type="button" className="btn btn-ghost btn-icon ms-auto" onClick={toggle} aria-label="Toggle theme">
                <i className={`bi ${theme === 'dark' ? 'bi-sun' : 'bi-moon-stars'}`} aria-hidden="true" />
              </button>
            </div>
            <h1 className="h3 mb-1">{title}</h1>
            <p className="text-muted mb-4">{subtitle}</p>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
