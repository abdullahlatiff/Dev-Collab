import { lazy, Suspense } from 'react';
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Dropdown } from 'react-bootstrap';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Avatar } from './ui';
import SearchBar from './SearchBar';

// the assistant (and its markdown renderer) loads after the page
const AskAssistant = lazy(() => import('./AskAssistant'));

function Side({ to, icon, label, count, end }) {
  return (
    <NavLink to={to} end={end} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}>
      <i className={`bi ${icon}`} aria-hidden="true" />
      <span>{label}</span>
      {count > 0 && (
        <span className="count-pill" aria-label={`${count} new`}>
          {count > 99 ? '99+' : count}
        </span>
      )}
    </NavLink>
  );
}

export default function Layout() {
  const { user, badges, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // the floating assistant would cover the send button in chats
  const showAssistant = user && !pathname.startsWith('/messages');

  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <aside className="app-sidebar" aria-label="Main navigation">
        <Link to={user ? '/feed' : '/'} className="brand">
          <img src="/logo.svg" alt="" /> Dev-Collab
        </Link>
        <nav className="d-flex flex-column gap-1">
          <Side to="/feed" icon="bi-house" label="Home" />
          <Side to="/explore" icon="bi-compass" label="Explore" />
          <Side to="/people" icon="bi-people" label="People" />
          {user && (
            <>
              <div className="side-section">Your space</div>
              <Side to="/my-projects" icon="bi-kanban" label="My projects" />
              <Side to="/messages" icon="bi-chat-dots" label="Messages" count={badges.messages} />
              <Side to="/requests" icon="bi-person-plus" label="Requests" count={badges.requests} />
              <Side to="/orders" icon="bi-bag" label="Orders" />
              <Side to="/notifications" icon="bi-bell" label="Notifications" count={badges.notifications} />
              {user.role === 'admin' && <Side to="/admin" icon="bi-shield-check" label="Admin" count={badges.reports} />}
            </>
          )}
        </nav>
        {user && (
          <Link to="/projects/new" className="btn btn-gradient mt-3">
            <i className="bi bi-plus-lg me-1" aria-hidden="true" /> New project
          </Link>
        )}
        <div className="mt-auto small text-muted px-2">
          <Link to="/about" className="text-muted">
            About
          </Link>{' '}
          · Simulated payments only
        </div>
      </aside>

      <div className="min-w-0 d-flex flex-column">
        <header className="app-topbar dc-glass">
          <Link to={user ? '/feed' : '/'} className="d-lg-none" aria-label="Dev-Collab home">
            <img src="/logo.svg" alt="" width="30" height="30" />
          </Link>
          <SearchBar />
          <div className="ms-auto d-flex align-items-center gap-1">
            <button type="button" className="btn btn-ghost btn-icon" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
              <i className={`bi ${theme === 'dark' ? 'bi-sun' : 'bi-moon-stars'}`} aria-hidden="true" />
            </button>
            {user ? (
              <>
                <Link to="/notifications" className="btn btn-ghost btn-icon position-relative" aria-label={`Notifications${badges.notifications ? `, ${badges.notifications} unread` : ''}`}>
                  <i className="bi bi-bell" aria-hidden="true" />
                  {badges.notifications > 0 && <span className="dot-badge" />}
                </Link>
                <Dropdown align="end">
                  <Dropdown.Toggle as="button" className="btn btn-ghost p-1 d-flex align-items-center gap-2 border-0" aria-label="Account menu">
                    <Avatar user={user} size={34} />
                  </Dropdown.Toggle>
                  <Dropdown.Menu>
                    <div className="px-3 py-2">
                      <div className="fw-semibold">{user.name}</div>
                      <div className="small text-muted">@{user.username}</div>
                    </div>
                    <Dropdown.Divider />
                    <Dropdown.Item as={Link} to={`/u/${user.username}`}>
                      <i className="bi bi-person me-2" aria-hidden="true" />
                      Profile
                    </Dropdown.Item>
                    <Dropdown.Item as={Link} to="/settings">
                      <i className="bi bi-gear me-2" aria-hidden="true" />
                      Settings
                    </Dropdown.Item>
                    <Dropdown.Item as={Link} to="/my-projects">
                      <i className="bi bi-kanban me-2" aria-hidden="true" />
                      My projects
                    </Dropdown.Item>
                    <Dropdown.Item as={Link} to="/orders">
                      <i className="bi bi-bag me-2" aria-hidden="true" />
                      Orders
                    </Dropdown.Item>
                    {user.role === 'admin' && (
                      <Dropdown.Item as={Link} to="/admin">
                        <i className="bi bi-shield-check me-2" aria-hidden="true" />
                        Admin
                      </Dropdown.Item>
                    )}
                    <Dropdown.Divider />
                    <Dropdown.Item
                      onClick={async () => {
                        await logout();
                        navigate('/');
                      }}
                    >
                      <i className="bi bi-box-arrow-right me-2" aria-hidden="true" />
                      Log out
                    </Dropdown.Item>
                  </Dropdown.Menu>
                </Dropdown>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost">
                  Log in
                </Link>
                <Link to="/register" className="btn btn-primary">
                  Sign up
                </Link>
              </>
            )}
          </div>
        </header>

        <main id="main" className="app-main" tabIndex={-1}>
          <Outlet />
        </main>
      </div>

      {user && (
        <nav className="bottom-nav dc-glass" aria-label="Mobile navigation">
          <NavLink to="/feed">
            <i className="bi bi-house" aria-hidden="true" />
            Home
          </NavLink>
          <NavLink to="/explore">
            <i className="bi bi-compass" aria-hidden="true" />
            Explore
          </NavLink>
          <NavLink to="/projects/new" aria-label="New project">
            <i className="bi bi-plus-circle-fill" style={{ color: 'var(--dc-accent)', fontSize: '1.6rem' }} aria-hidden="true" />
          </NavLink>
          <NavLink to="/messages">
            <i className="bi bi-chat-dots" aria-hidden="true" />
            Chats
            {badges.messages > 0 && <span className="dot-badge" />}
          </NavLink>
          <NavLink to="/my-projects">
            <i className="bi bi-kanban" aria-hidden="true" />
            Projects
          </NavLink>
        </nav>
      )}

      {showAssistant && (
        <Suspense fallback={null}>
          <AskAssistant />
        </Suspense>
      )}
    </div>
  );
}
