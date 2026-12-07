import { validateProvider } from '@sk/api-contracts';

/**
 * Provider capability registry. Every music source registers a descriptor declaring what
 * it can do. The UI and the playback service read capabilities from here, so adding a
 * provider never requires changing frontend components.
 */
export function createProviderRegistry() {
  const providers = new Map();
  return {
    register(descriptor) {
      const problems = validateProvider(descriptor);
      if (problems.length) throw new Error(`Invalid provider "${descriptor?.id}": ${problems.join('; ')}`);
      providers.set(descriptor.id, Object.freeze({ ...descriptor }));
      return this;
    },
    get: (id) => providers.get(id) ?? null,
    list: () => [...providers.values()],
    active: () => [...providers.values()].filter((p) => p.status === 'active'),
    withCapability: (capability) =>
      [...providers.values()].filter((p) => p.status === 'active' && Boolean(p.capabilities[capability]) && p.capabilities[capability] !== 'none'),
  };
}

/** The only provider live in Phase 1. */
export const DEMO_PROVIDER = {
  id: 'sk-demo',
  name: 'SK Demo Catalogue',
  status: 'active',
  phase: 1,
  capabilities: { search: true, metadata: true, artwork: 'generated', playback: 'simulated', download: false, lyrics: false },
  requirements: [],
  compliance: 'Static metadata only. No audio is licensed or bundled; the player simulates playback with an in-browser generated tone.',
};

/** Integrations planned for later phases. Each needs credentials, licences or approvals. */
export const PLANNED_PROVIDERS = [
  {
    id: 'jamendo',
    name: 'Jamendo (Creative Commons)',
    status: 'planned',
    phase: 3,
    capabilities: { search: true, metadata: true, artwork: 'licensed', playback: 'direct-stream', download: false, lyrics: false },
    requirements: ['Jamendo API client ID', 'Per-track licence and attribution display', 'Commercial-use review'],
    compliance: 'Stream only tracks whose licence permits it; always show artist attribution and licence.',
  },
  {
    id: 'youtube-embed',
    name: 'YouTube (Data API + official embed)',
    status: 'planned',
    phase: 3,
    capabilities: { search: true, metadata: true, artwork: 'licensed', playback: 'official-embed', download: false, lyrics: false },
    requirements: ['YouTube Data API key (server-side)', 'Google API Services Terms acceptance', 'Quota planning'],
    compliance: 'Discovery via the Data API and playback only through the official IFrame player. Never extract audio, hide ads or play in the background against the terms.',
  },
  {
    id: 'personal-uploads',
    name: 'Personal uploads',
    status: 'planned',
    phase: 4,
    capabilities: { search: true, metadata: true, artwork: 'none', playback: 'user-upload', download: false, lyrics: false },
    requirements: ['Authenticated accounts', 'Private object storage with signed URLs', 'Upload scanning and size limits'],
    compliance: 'Uploads stay private to the owner and invited family room members; users confirm they own the rights.',
  },
  {
    id: 'licensed-partner',
    name: 'Licensed catalogue partner',
    status: 'planned',
    phase: 7,
    capabilities: { search: true, metadata: true, artwork: 'licensed', playback: 'direct-stream', download: false, lyrics: true },
    requirements: ['Commercial licensing agreement', 'DRM / partner SDK as required', 'Royalty reporting'],
    compliance: 'Required for mainstream Bollywood and international catalogue playback. Not available until a contract exists.',
  },
];
