const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Server-generated IDs are always `crypto.randomUUID()`. Any `:id` route
 * param must pass this check before it is used to build a filesystem path --
 * never trust a client-supplied ID for a new path. */
export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}
