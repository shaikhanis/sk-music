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
  capabilities: { search: true, metadata: true, artwork: 'generated', playback: 'none', download: false, lyrics: false },
  requirements: [],
  compliance: 'Editorial metadata only. No audio is held. Songs play only when an authorised version is found at a streaming provider; otherwise SK shows “Playback unavailable”.',
};

/** Live in the hybrid player. Each needs a server-side credential to search; see .env.example. */
export const STREAMING_PROVIDERS = [
  {
    id: 'youtube',
    name: 'YouTube (official embedded player)',
    status: 'active',
    phase: 3,
    capabilities: { search: true, metadata: true, artwork: 'licensed', playback: 'youtube_embed', download: false, lyrics: false },
    requirements: ['YOUTUBE_API_KEY (server-side) for search and metadata', 'Google API Services Terms acceptance', 'Quota planning: a search costs 100 of 10,000 daily units'],
    compliance:
      'Discovery through the YouTube Data API; playback only in the official IFrame player, visible at 200×200px or larger, with YouTube’s controls, branding and ads. Never extracts audio, never plays hidden or in the background.',
  },
  {
    id: 'jamendo',
    name: 'Jamendo (Creative Commons licensed audio)',
    status: 'active',
    phase: 3,
    capabilities: { search: true, metadata: true, artwork: 'licensed', playback: 'direct_audio', download: false, lyrics: false },
    requirements: ['JAMENDO_CLIENT_ID (server-side)', 'Jamendo API Terms: non-commercial use; commercial use needs a Jamendo licence', 'Per-track licence and attribution display'],
    compliance: 'Streams the artist’s own Creative Commons recordings through HTML audio, always showing artist, licence and a link to Jamendo. No downloads.',
  },
  {
    id: 'audius',
    name: 'Audius (artist-uploaded, free streaming)',
    status: 'active',
    phase: 3,
    capabilities: { search: true, metadata: true, artwork: 'licensed', playback: 'direct_audio', download: false, lyrics: false },
    requirements: ['No key: requests carry app_name=SKMusic', 'Audius API Terms', 'Gated (paid or follower-only) tracks are never played'],
    compliance: 'Streams tracks that artists made streamable through Audius’s public API, from Audius’s own stream endpoint. For catalogue songs only the artist’s own VERIFIED account is accepted. No downloads.',
  },
];

/** Integrations planned for later phases. Each needs credentials, licences or approvals. */
export const PLANNED_PROVIDERS = [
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
