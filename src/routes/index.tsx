import { Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import Layout from '~/layout';
import { Chat } from '~/components/chat/Chat.client';
import NotFound from '~/components/NotFound';

const RedirectToChat = () => <Navigate to="/chat" replace />;

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      {
        index: true,
        element: <RedirectToChat />,
      },
      {
        path: 'chat',
        element: (
          <Suspense fallback={null}>
            <Chat />
          </Suspense>
        ),
      },
      {
        path: 'chat/:id',
        element: (
          <Suspense fallback={null}>
            <Chat />
          </Suspense>
        ),
      },
      {
        path: '*',
        element: <NotFound />,
      },
    ],
  },
]);

export const addNewRoute = (router: any, path: string, element: React.ReactNode) => {
  const mainRoute = router.routes[0];
  mainRoute.children.push({ path, element });
};
