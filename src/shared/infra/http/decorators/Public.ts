import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

export function Public() {
  return SetMetadata(IS_PUBLIC_KEY, true);
}

export const IS_PUBLIC_WHEN_SIGNED_KEY = 'isPublicWhenSigned';

// Spec 152 FR 16: the route is open to a request that carries a `sig` query parameter (the use case verifies the HMAC);
// without it the JWT is required as for any other route.
export function PublicWhenSigned() {
  return SetMetadata(IS_PUBLIC_WHEN_SIGNED_KEY, true);
}
