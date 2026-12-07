import { createApp } from '@sk/api';

/**
 * Vercel function for the SK API (/api/v1/*). vercel.json rewrites every /api/v1 path here;
 * Express routes on the original URL. Configuration comes from the project's environment
 * variables (MONGODB_URI, JWT_ACCESS_SECRET, …); see docs/DEPLOYMENT.md.
 */
const app = createApp();
export default app;
