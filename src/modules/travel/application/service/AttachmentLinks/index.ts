import { FileDisposition, FileVariant, IFileTokenSigner } from '@shared/infra/file-token/types';

export const ATTACHMENT_FILE_PATH = '/api/v1/travel/attachments';

export interface SignedLink {
  expiresAt: Date;
  url: string;
}

// Spec 152 FR 16: `/api/v1/travel/attachments/:id/file?variant&disposition&uid&exp&sig`. `uid` is the signing user: the
// HMAC covers it, so it cannot be swapped.
export function signedLink(
  signer: IFileTokenSigner,
  params: {
    attachmentId: string;
    disposition: FileDisposition;
    now: Date;
    ttlSeconds: number;
    userId: string;
    variant: FileVariant;
  },
): SignedLink {
  const exp = Math.floor(params.now.getTime() / 1000) + params.ttlSeconds;
  const sig = signer.sign({
    attachmentId: params.attachmentId,
    disposition: params.disposition,
    exp,
    userId: params.userId,
    variant: params.variant,
  });
  const query = new URLSearchParams({
    disposition: params.disposition,
    exp: String(exp),
    sig,
    uid: params.userId,
    variant: params.variant,
  });

  return {
    expiresAt: new Date(exp * 1000),
    url: `${ATTACHMENT_FILE_PATH}/${params.attachmentId}/file?${query.toString()}`,
  };
}
