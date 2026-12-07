/**
 * Provider capability contract. Each music source declares what it can actually do,
 * so the UI renders from capabilities instead of hard-coding provider names.
 *
 * @typedef {Object} ProviderCapabilities
 * @property {boolean} search
 * @property {boolean} metadata
 * @property {'licensed' | 'generated' | 'none'} artwork
 * @property {'simulated' | 'direct-stream' | 'official-embed' | 'user-upload' | 'none'} playback
 * @property {boolean} download
 * @property {boolean} lyrics
 *
 * @typedef {Object} ProviderDescriptor
 * @property {string} id
 * @property {string} name
 * @property {'active' | 'planned' | 'disabled' | 'degraded'} status
 * @property {number} phase              Delivery phase the integration is planned for
 * @property {ProviderCapabilities} capabilities
 * @property {string[]} requirements     Credentials, licences or approvals needed
 * @property {string} compliance         Plain-language rules the adapter must follow
 */

export const PROVIDER_STATUSES = ['active', 'planned', 'disabled', 'degraded'];

export function validateProvider(provider) {
  const problems = [];
  if (!provider?.id) problems.push('id is required');
  if (!provider?.name) problems.push('name is required');
  if (!PROVIDER_STATUSES.includes(provider?.status)) problems.push('status is not supported');
  const caps = provider?.capabilities;
  if (!caps || typeof caps.search !== 'boolean' || typeof caps.download !== 'boolean') {
    problems.push('capabilities must declare search and download');
  }
  if (!Array.isArray(provider?.requirements)) problems.push('requirements must be an array');
  return problems;
}
