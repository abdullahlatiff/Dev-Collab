import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import { Loader } from './components/ui';

// each page is its own chunk, so the first load stays small
const Landing = lazy(() => import('./pages/Landing'));
const About = lazy(() => import('./pages/About'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Feed = lazy(() => import('./pages/Feed'));
const PostView = lazy(() => import('./pages/PostView'));
const Explore = lazy(() => import('./pages/Explore'));
const ProjectView = lazy(() => import('./pages/ProjectView'));
const ProjectWizard = lazy(() => import('./pages/ProjectWizard'));
const MyProjects = lazy(() => import('./pages/MyProjects'));
const Profile = lazy(() => import('./pages/Profile'));
const Settings = lazy(() => import('./pages/Settings'));
const People = lazy(() => import('./pages/People'));
const Requests = lazy(() => import('./pages/Requests'));
const Orders = lazy(() => import('./pages/Orders'));
const Checkout = lazy(() => import('./pages/Checkout'));
const Messages = lazy(() => import('./pages/Messages'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Workspace = lazy(() => import('./pages/Workspace'));
const Admin = lazy(() => import('./pages/Admin'));
const NotFound = lazy(() => import('./pages/NotFound'));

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

// move focus to the page and back to the top on every route change (helps screen readers)
function RouteFocus() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [pathname]);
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
