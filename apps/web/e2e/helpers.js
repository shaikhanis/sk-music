/** Collects console errors and uncaught page errors so each test can assert there were none. */
export function trackErrors(page) {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

export const ROUTES = [
  '/',
  '/search?q=arijit%20sad%20songs',
  '/explore',
  '/explore/decade/1990s',
  '/artists',
  '/artist/kishore-kumar',
  '/movies',
  '/movie/ddlj',
  '/album/divide',
  '/playlist/pl-evening-chai',
  '/playlist/sk-midnight-drive',
  '/mix/mix-discovery',
  '/library',
  '/library/liked',
  '/library/history',
  '/family',
  '/assistant',
  '/mood',
  '/login',
  '/register',
  '/profile',
  '/settings',
  '/admin',
  '/admin/users',
  '/admin/providers',
  '/admin/catalogue',
  '/no-such-page',
];
