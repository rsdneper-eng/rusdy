import { initializeApp, getApp, getApps } from 'firebase/app';
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase App gracefully
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
// Add required scope for spreadsheets
provider.addScope('https://www.googleapis.com/auth/spreadsheets');

let isSigningIn = false;
let cachedAccessToken: string | null = null;

// Helper to get cached token from localStorage if valid
const getStoredToken = (): string | null => {
  try {
    const token = localStorage.getItem('si_beta_google_access_token');
    const expiresStr = localStorage.getItem('si_beta_google_access_token_expires');
    if (token && expiresStr) {
      const expiresAt = parseInt(expiresStr, 10);
      if (Date.now() < expiresAt) {
        return token;
      }
    }
  } catch (e) {
    console.error('Failed to read cached token', e);
  }
  return null;
};

// Initialize auth state listener
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user) => {
    if (user) {
      const storedToken = getStoredToken();
      if (storedToken) {
        cachedAccessToken = storedToken;
        if (onAuthSuccess) onAuthSuccess(user, storedToken);
      } else if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else {
        // If we have a user but no cached token (e.g., page refresh expired),
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      localStorage.removeItem('si_beta_google_access_token');
      localStorage.removeItem('si_beta_google_access_token_expires');
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Google sign-in
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal mendapatkan token akses dari Google.');
    }

    cachedAccessToken = credential.accessToken;
    // Cache token and expires of 55 minutes to be safe (Google token lasts 60m)
    const expiresAt = Date.now() + 55 * 60 * 1000;
    localStorage.setItem('si_beta_google_access_token', cachedAccessToken);
    localStorage.setItem('si_beta_google_access_token_expires', expiresAt.toString());
    // Also save a marker to indicate they logged in with Google Sheets sync activated
    localStorage.setItem('si_beta_sheets_oauth_active', 'true');
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error('Sign in error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  const stored = getStoredToken();
  if (stored) {
    cachedAccessToken = stored;
  }
  return cachedAccessToken;
};

export const logoutGoogleSheets = async () => {
  await signOut(auth);
  cachedAccessToken = null;
  localStorage.removeItem('si_beta_google_access_token');
  localStorage.removeItem('si_beta_google_access_token_expires');
  localStorage.removeItem('si_beta_sheets_oauth_active');
};
