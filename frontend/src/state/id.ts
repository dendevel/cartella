// Client-side id generator for nested CV document content (entry items,
// entry groups, experience positions, ...). These are not filesystem-path
// route params -- unlike `:id` route params (profile/application/attachment
// ids), which are always server-generated -- so it's safe to mint them here.
// The whole CvDocument is round-tripped wholesale via PUT, not addressed by
// per-entry endpoints.
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}
