import { lazy, Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Dropdown } from 'react-bootstrap';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { watchLinks, warmUp } from '../lib/pages';
import { Avatar, Loader } from './ui';
import SearchBar from './SearchBar';

// the assistant (and its markdown renderer) loads after the page
const AskAssistant = lazy(() => import('./AskAssistant'));

function NavItem({ to, icon, label, count }) {
  return (
    <NavLink to={to} title={label} className={({ isActive }) => `island-link ${isActive ? 'active' : ''}`}>
      <i className={`bi ${icon}`} aria-hidden="true" />
      <span className="label">{label}</span>
      {count > 0 && (
        <span className="count-pill" aria-label={`${count} new`}>
          {count > 99 ? '99+' : count}
        </span>
      )}
    </NavLink>
  );
}

function MenuItem({ to, icon, label, count }) {
  return (
    <Dropdown.Item as={Link} to={to} className="d-flex align-items-center gap-2 py-2">
      <i className={`bi ${icon}`} aria-hidden="true" />
      {label}
      {count > 0 && (
        <span className="count-pill ms-auto" aria-label={`${count} waiting`}>
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Dropdown.Item>
  );
}

// the highlight behind the current page's link glides from one link to the next
function useGlide(deps) {
  const nav = useRef(null);
  const pill = useRef(null);

  const place = (glide) => {
    const el = pill.current;
    const active = nav.current?.querySelector('.island-link.active');
    if (!el) return;
    if (!active?.offsetWidth) {
      el.style.opacity = '0';
      return;
    }
    const jump = !glide || el.style.opacity !== '1';
    if (jump) el.style.transition = 'none';
    el.style.width = `${active.offsetWidth}px`;
    el.style.transform = `translateX(${active.offsetLeft}px)`;
    el.style.opacity = '1';
    if (jump) {
      el.getBoundingClientRect(); // apply it before turning the movement back on
      el.style.transition = '';
    }
  };

  useLayoutEffect(() => place(true), deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // fonts loading, badges and window size all change the widths
    let width = nav.current?.offsetWidth;
    const watcher = new ResizeObserver(() => {
      if (nav.current?.offsetWidth === width) return;
      width = nav.current?.offsetWidth;
      place(false);
    });
    if (nav.current) watcher.observe(nav.current);
    return () => watcher.disconnect();
  }, []);
  return { nav, pill };
}

export default function Layout() {
  const { user, pending, badges, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const signedIn = !!user || pending;
  const { nav, pill } = useGlide([pathname, signedIn, badges.messages]);

  useEffect(() => watchLinks(!!user), [user]);
  useEffect(() => warmUp(!!user), [user]);

  // the floating assistant would cover the send button in chats
  const showAssistant = user && !pathname.startsWith('/messages');

  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        Skip to content
      </a>

      <header className="island glass">
        <Link to={user ? '/feed' : '/'} className="brand" aria-label="Dev-Collab home">
          <img src="/logo.svg" alt="" /> <span>Dev-Collab</span>
        </Link>
        <nav ref={nav} className="island-links" aria-label="Main navigation">
          <span ref={pill} className="island-pill" aria-hidden="true" />
          <NavItem to="/feed" icon="bi-house" label="Home" />
          <NavItem to="/explore" icon="bi-compass" label="Explore" />
          <NavItem to="/people" icon="bi-people" label="People" />
          {signedIn && (
            <>
              <NavItem to="/my-projects" icon="bi-kanban" label="Projects" />
              <NavItem to="/messages" icon="bi-chat-dots" label="Messages" count={badges.messages} />
            </>
          )}
        </nav>
        <SearchBar compact={!signedIn} />
        <div className="d-flex align-items-center gap-1 flex-shrink-0">
          {user && (
            <Link to="/projects/new" className="btn btn-gradient btn-icon d-none d-lg-inline-grid" aria-label="New project" title="New project">
              <i className="bi bi-plus-lg" aria-hidden="true" />
            </Link>
          )}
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
                <Dropdown.Toggle as="button" className="btn btn-ghost p-1 d-flex align-items-center border-0 position-relative" aria-label={`Account menu${badges.requests + badges.reports > 0 ? `, ${badges.requests + badges.reports} waiting` : ''}`}>
                  <Avatar user={user} size={36} />
                  {badges.requests + badges.reports > 0 && <span className="dot-badge" style={{ top: 1, right: 1 }} />}
                </Dropdown.Toggle>
                <Dropdown.Menu>
                  <div className="px-3 py-2">
                    <div className="fw-semibold">{user.name}</div>
                    <div className="small text-muted">@{user.username}</div>
                  </div>
                  <Dropdown.Divider />
                  <MenuItem to={`/u/${user.username}`} icon="bi-person" label="Profile" />
                  <MenuItem to="/requests" icon="bi-person-plus" label="Requests" count={badges.requests} />
                  <MenuItem to="/orders" icon="bi-bag" label="Orders" />
                  <MenuItem to="/settings" icon="bi-gear" label="Settings" />
                  {user.role === 'admin' && <MenuItem to="/admin" icon="bi-shield-check" label="Admin" count={badges.reports} />}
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
          ) : pending ? (
            <span className="skeleton rounded-circle mx-1" style={{ width: 36, height: 36 }} aria-hidden="true" />
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost text-nowrap">
                Log in
              </Link>
              <Link to="/register" className="btn btn-primary text-nowrap">
                Sign up
              </Link>
            </>
          )}
        </div>
      </header>

      <main id="main" className="app-main" tabIndex={-1}>
        <Suspense fallback={<Loader />}>
          <Outlet />
        </Suspense>
      </main>

      <footer className="app-footer">
        <Link to="/about" className="text-muted">
          About
        </Link>{' '}
        · Simulated payments only
      </footer>

      {signedIn && (
        <nav className="bottom-nav glass" aria-label="Mobile navigation">
          <NavLink to="/feed">
            <i className="bi bi-house" aria-hidden="true" />
            Home
          </NavLink>
          <NavLink to="/explore">
            <i className="bi bi-compass" aria-hidden="true" />
            Explore
          </NavLink>
          <NavLink to="/projects/new" className="new" aria-label="New project">
            <i className="bi bi-plus-lg" aria-hidden="true" />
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
