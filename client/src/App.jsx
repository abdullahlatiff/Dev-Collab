import { lazy, Suspense, useEffect, useLayoutEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import { Loader } from './components/ui';
import { pages } from './lib/pages';

const Landing = lazy(pages.Landing);
const About = lazy(pages.About);
const Login = lazy(pages.Login);
const Register = lazy(pages.Register);
const Feed = lazy(pages.Feed);
const PostView = lazy(pages.PostView);
const Explore = lazy(pages.Explore);
const ProjectView = lazy(pages.ProjectView);
const ProjectWizard = lazy(pages.ProjectWizard);
const MyProjects = lazy(pages.MyProjects);
const Profile = lazy(pages.Profile);
const Settings = lazy(pages.Settings);
const People = lazy(pages.People);
const Requests = lazy(pages.Requests);
const Orders = lazy(pages.Orders);
const Checkout = lazy(pages.Checkout);
const Messages = lazy(pages.Messages);
const Notifications = lazy(pages.Notifications);
const Workspace = lazy(pages.Workspace);
const Admin = lazy(pages.Admin);
const NotFound = lazy(pages.NotFound);

function RequireAuth({ children, admin = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (admin && user.role !== 'admin') return <Navigate to="/feed" replace />;
  return children;
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  return user ? <Navigate to="/feed" replace /> : children;
}

function Home() {
  const { user, loading } = useAuth();
  if (loading) return <Loader />;
  return user ? <Navigate to="/feed" replace /> : <Landing />;
}

const scrolls = new Map(); // how far down each visited page was
const lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// On every page change: fade the new page in, start at the top (or where you were, when going back)
// and move focus to the page, which helps screen readers.
function RouteFocus() {
  const { pathname, key } = useLocation();
  const type = useNavigationType();
  const at = useRef(key);
  const last = useRef(pathname);

  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    const onScroll = () => scrolls.set(at.current, window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useLayoutEffect(() => {
    at.current = key;
  }, [key]);

  useLayoutEffect(() => {
    window.scrollTo({ top: type === 'POP' ? scrolls.get(key) || 0 : 0, behavior: 'instant' });
    const main = document.getElementById('main');
    main?.focus({ preventScroll: true });
    const from = last.current;
    last.current = pathname;
    const betweenChats = from.startsWith('/messages') && pathname.startsWith('/messages');
    if (from === pathname || betweenChats || lessMotion.matches) return;
    main?.animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

const auth = (el, admin) => <RequireAuth admin={admin}>{el}</RequireAuth>;

export default function App() {
  return (
    <Suspense fallback={<Loader />}>
      <RouteFocus />
      <Routes>
        <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
        <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="about" element={<About />} />
          <Route path="feed" element={<Feed />} />
          <Route path="feed/post/:id" element={<PostView />} />
          <Route path="explore" element={<Explore />} />
          <Route path="people" element={<People />} />
          <Route path="u/:username" element={<Profile />} />
          <Route path="projects/new" element={auth(<ProjectWizard />)} />
          <Route path="projects/:id" element={<ProjectView />} />
          <Route path="projects/:id/edit" element={auth(<ProjectWizard />)} />
          <Route path="my-projects" element={auth(<MyProjects />)} />
          <Route path="settings" element={auth(<Settings />)} />
          <Route path="requests" element={auth(<Requests />)} />
          <Route path="orders" element={auth(<Orders />)} />
          <Route path="checkout/:projectId" element={auth(<Checkout />)} />
          <Route path="messages" element={auth(<Messages />)} />
          <Route path="messages/:id" element={auth(<Messages />)} />
          <Route path="notifications" element={auth(<Notifications />)} />
          <Route path="workspace/:id" element={auth(<Workspace />)} />
          <Route path="admin" element={auth(<Admin />, true)} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
