import { Suspense, lazy } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { Layout } from './Layout.jsx';
import { ErrorBoundary } from '../components/ErrorBoundary.jsx';
import { copy } from '../copy.js';

const OffTrack = lazy(() => import('../pages/OffTrack.jsx'));
const Styleguide = lazy(() => import('../pages/Styleguide.jsx'));
const Auth = lazy(() => import('../pages/Auth.jsx'));
const Practice = lazy(() => import('../pages/Practice.jsx'));
const Home = lazy(() => import('../pages/Home.jsx'));
const RoomNew = lazy(() => import('../pages/RoomNew.jsx'));
const Race = lazy(() => import('../pages/Race.jsx'));
const Profile = lazy(() => import('../pages/Profile.jsx'));
const Result = lazy(() => import('../pages/Result.jsx'));
const Leaderboard = lazy(() => import('../pages/Leaderboard.jsx'));
const TextSubmit = lazy(() => import('../pages/TextSubmit.jsx'));
const Admin = lazy(() => import('../pages/Admin/index.jsx'));
import { BlockAdminRacing, RequireRole } from './guards.jsx';

function RouteFallback() {
  return (
    <div className="py-12 font-mono text-xs uppercase tracking-widest text-pending">
      {copy.status.booting}
    </div>
  );
}

function wrap(node) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<RouteFallback />}>{node}</Suspense>
    </ErrorBoundary>
  );
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: wrap(<Home />) },
      { path: 'auth', element: wrap(<Auth />) },
      {
        path: 'race/:code',
        element: wrap(
          <BlockAdminRacing>
            <Race />
          </BlockAdminRacing>
        ),
      },
      {
        path: 'room/new',
        element: wrap(
          <BlockAdminRacing>
            <RequireRole allowed={['RACER']}>
              <RoomNew />
            </RequireRole>
          </BlockAdminRacing>
        ),
      },
      {
        path: 'practice',
        element: wrap(
          <BlockAdminRacing>
            <RequireRole allowed={['RACER']}>
              <Practice />
            </RequireRole>
          </BlockAdminRacing>
        ),
      },
      { path: 'u/:username', element: wrap(<Profile />) },
      { path: 'result/:raceId', element: wrap(<Result />) },
      { path: 'leaderboard', element: wrap(<Leaderboard />) },
      {
        path: 'texts/submit',
        element: wrap(
          <RequireRole allowed={['RACER']}>
            <TextSubmit />
          </RequireRole>
        ),
      },
      {
        path: 'admin',
        element: wrap(
          <RequireRole allowed={['ADMIN']}>
            <Admin />
          </RequireRole>
        ),
      },
      { path: 'styleguide', element: wrap(<Styleguide />) },
      { path: '*', element: wrap(<OffTrack />) },
    ],
  },
]);
