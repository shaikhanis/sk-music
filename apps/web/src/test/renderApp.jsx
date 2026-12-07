import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { createAppStore } from '../app/store.js';
import { bootstrapAuth } from '../features/auth/authSlice.js';
import { routes } from '../app/router.jsx';

/**
 * Renders the real route table at `path` with a fresh, non-persisting store.
 * `auth` is what the session check found (default: a guest on a deployment with accounts);
 * pass null to leave it "checking".
 */
export function renderApp(path = '/', { auth = { user: null, server: true } } = {}) {
  const store = createAppStore({ persist: false });
  if (auth) store.dispatch(bootstrapAuth.fulfilled(auth, 'test'));
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const utils = render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { ...utils, store, router };
}
