import { lazy, Suspense, useEffect, type ComponentType, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { can } from '../shared/access';
import type { User } from '../shared/types';
import Layout from './components/Layout';
import { api } from './lib/api';
import { useSession } from './lib/session';
import { firstPage, NAV } from './nav';
import Login from './pages/Login';

const pages: Record<string, ComponentType> = {
  '/': lazy(() => import('./pages/Today')),
  '/occupancy': lazy(() => import('./pages/Occupancy')),
  '/bookings': lazy(() => import('./pages/Bookings')),
  '/services': lazy(() => import('./pages/Services')),
  '/history': lazy(() => import('./pages/History')),
  '/guests': lazy(() => import('./pages/Guests')),
  '/reports': lazy(() => import('./pages/Reports')),
  '/room-details': lazy(() => import('./pages/RoomDetails')),
  '/rooms': lazy(() => import('./pages/Rooms')),
  '/staff': lazy(() => import('./pages/Staff')),
  '/users': lazy(() => import('./pages/Users')),
  '/settings': lazy(() => import('./pages/Settings')),
};
const ChangePassword = lazy(() => import('./pages/ChangePassword'));

function SignedIn({ children }: { children: ReactNode }) {
  const { token, user, setUser } = useSession();
  const location = useLocation();

  // Picks up changed rights; a sign-in that ended sends them to the first page
  useEffect(() => {
    if (token) api<{ user: User }>('GET', '/api/auth/me').then(r => setUser(r.user)).catch(() => {});
  }, [token, setUser]);

  if (!token || !user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (user.forceChangePw && location.pathname !== '/change-password') return <Navigate to="/change-password" replace />;
  return children;
}

function Page({ path }: { path: string }) {
  const user = useSession(s => s.user)!;
  const item = NAV.find(n => n.to === path)!;
  useEffect(() => { document.title = `${item.label} · Loyadham Utara`; }, [item]);
  // Someone without this page lands on the first one they do have
  if (!can(user, item.rule)) return <Navigate to={firstPage(user)} replace />;
  const View = pages[path];
  return <Suspense fallback={<div className="skeleton h-64" role="status" aria-label="Loading" />}><View /></Suspense>;
}

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/change-password" element={<SignedIn><Suspense><ChangePassword /></Suspense></SignedIn>} />
        <Route element={<SignedIn><Layout /></SignedIn>}>
          {NAV.map(({ to }) => <Route key={to} path={to} element={<Page path={to} />} />)}
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}
