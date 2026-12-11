import { adminAuth } from '../lib/firebase-admin.ts';

export interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseIdentity> {
  const decoded = await adminAuth.verifyIdToken(idToken);
  if (!decoded.email || !decoded.email_verified) {
    throw new Error('Google account must have a verified email address.');
  }

  return {
    uid: decoded.sub,
    email: decoded.email.toLowerCase(),
    emailVerified: true,
    name: typeof decoded.name === 'string' && decoded.name.trim()
      ? decoded.name.trim()
      : decoded.email.split('@')[0],
  };
}
