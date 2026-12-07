import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { createAppStore } from '../app/store.js';
import { routes } from '../app/router.jsx';

/** Renders the real route table at `path` with a fresh, non-persisting store. */
export function renderApp(path = '/') {
  const store = createAppStore({ persist: false });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const utils = render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  return { ...utils, store, router };
}
