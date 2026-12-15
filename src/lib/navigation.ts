const DEFAULT_DESTINATION = "/dashboard";

/**
 * Only allow redirects to paths inside this app, so a crafted `?next=`
 * cannot bounce someone to another site after they sign in.
 */
export function safeNext(
  value: string | string[] | undefined,
  fallback = DEFAULT_DESTINATION,
): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate) return fallback;
  if (!candidate.startsWith("/")) return fallback;
  if (candidate.startsWith("//")) return fallback;
  return candidate;
}
