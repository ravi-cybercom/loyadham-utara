import { lazy, Suspense, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { t } from './i18n';
import { can } from '../shared/access';
import { CalendarX } from 'lucide-react';
import Layout from './components/Layout';
import { Empty } from './components/ui';
import { refreshMe } from './lib/api';
import { useEvent, useSession } from './lib/session';
import { firstPage, NAV } from './nav';
import Login from './pages/Login';

const pages: Record<string, ComponentType> = {
  '/': lazy(() => import('./pages/Today')),
  '/occupancy': lazy(() => import('./pages/Occupancy')),
  '/bookings': lazy(() => import('./pages/Bookings')),
  '/services': lazy(() => import('./pages/Services')),
  '/requests': lazy(() => import('./pages/Requests')),
  '/guests': lazy(() => import('./pages/Guests')),
  '/reports': lazy(() => import('./pages/Reports')),
  '/room-details': lazy(() => import('./pages/RoomDetails')),
  '/rooms': lazy(() => import('./pages/Rooms')),
  '/staff': lazy(() => import('./pages/Staff')),
  '/users': lazy(() => import('./pages/Users')),
  '/events': lazy(() => import('./pages/Events')),
  '/settings': lazy(() => import('./pages/Settings')),
};
const Request = lazy(() => import('./pages/Request'));
const Pass = lazy(() => import('./pages/Pass'));
const ChangePassword = lazy(() => import('./pages/ChangePassword'));

function SignedIn({ children }: { children: ReactNode }) {
  const { token, user, events } = useSession();
  const location = useLocation();
  const [asked, setAsked] = useState(false);

  // Picks up changed rights; a sign-in that ended sends them to the first page
  useEffect(() => {
    if (token) void refreshMe().finally(() => setAsked(true));
  }, [token]);

  if (!token || !user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.forceChangePw && location.pathname !== '/change-password') return <Navigate to="/change-password" replace />;
  if (!events.length && !asked) return <div className="skeleton m-6 h-64" role="status" aria-label="Loading" />;
  return children;
}

function Page({ path }: { path: string }) {
  const user = useSession(s => s.user)!;
  const event = useEvent();
  const item = NAV.find(n => n.to === path)!;
  useEffect(() => { document.title = t(`${item.label} · Loyadham Utara`); }, [item]);
  if (!event && path !== '/events') {
    if (user.role === 'Owner') return <Navigate to="/events" replace />;
    return <div className="card"><Empty icon={CalendarX} title="You’re not in an event yet">Ask the Owner to add you to one, then load this page again.</Empty></div>;
  }
  // Someone without this page lands on the first one they do have
  if (!can(user, item.rule)) return <Navigate to={firstPage(user)} replace />;
  const View = pages[path];
  // The key starts each page afresh when the event changes
  return <Suspense fallback={<div className="skeleton h-64" role="status" aria-label="Loading" />}><View key={path === '/events' ? path : event?.id} /></Suspense>;
}

/** A pass that was scanned with the phone's own camera */
const Scanned = () => <Navigate to={`/bookings?pass=${useParams().id}`} replace />;

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/request/:token" element={<Suspense><Request /></Suspense>} />
        <Route path="/pass/:id" element={<Suspense><Pass /></Suspense>} />
        <Route path="/scan/:id" element={<Scanned />} />
        <Route path="/change-password" element={<SignedIn><Suspense><ChangePassword /></Suspense></SignedIn>} />
        <Route element={<SignedIn><Layout /></SignedIn>}>
          {NAV.map(({ to }) => <Route key={to} path={to} element={<Page path={to} />} />)}
        </Route>
        {/* the name of the Guests page until December 2026 */}
        <Route path="/history" element={<Navigate to="/guests" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
