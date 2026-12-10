const INVITE_TOKEN_SEGMENT = /(\/family-invites\/)[^/?#]+/g;
// Spec 153 FR 13: the calendar link is a bearer secret in the path.
const CALENDAR_TOKEN_SEGMENT = /(\/travel\/calendar\/)[^/?#\s"]+/g;

// Secrets that travel in the URL path must not be echoed back (proxies/clients may log the response).
export function redactSensitivePath(url: string): string {
  return url.replace(INVITE_TOKEN_SEGMENT, '$1:token').replace(CALENDAR_TOKEN_SEGMENT, '$1[token]');
}
