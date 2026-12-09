import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router-dom';
import '@fontsource-variable/inter';
import '@fontsource-variable/sora';
import 'bootstrap/dist/css/bootstrap-reboot.min.css';
import 'bootstrap/dist/css/bootstrap-utilities.min.css';
import './styles/tokens.css';
import './styles/base.css';
import './components/ui/ui.css';
import './components/layout/layout.css';
import './components/artwork/artwork.css';
import './components/media/media.css';
import './components/player/player.css';
import './components/assistant/assistant.css';
import './pages/pages.css';
import './styles/mobile.css';
import { createAppStore } from './app/store.js';
import { createRouter } from './app/router.jsx';
import { initPlayback } from './services/playback/playbackService.js';
import { setupAccountSync } from './features/auth/accountSync.js';
import { initPwa } from './services/pwa.js';

const store = createAppStore();
initPlayback(store);
setupAccountSync(store);
initPwa();
const router = createRouter();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>
  </StrictMode>,
);
