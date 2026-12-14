import { firebaseConfigured, getFirebaseClient, getFirebaseClientSync } from './firebase-client.js?v=20261214-synchronous-popup-1';

const toUser = user => user ? {
  uid: user.uid,
  displayName: user.displayName || 'Google 使用者',
  email: user.email || '',
  photoURL: user.photoURL || ''
} : null;

export const firebaseAuth = {
  isConfigured: firebaseConfigured,

  async watch(onUser, onError = () => {}) {
    if (!firebaseConfigured) return () => {};
    const { auth, authSdk } = await getFirebaseClient();
    try {
      // Resolve an OAuth redirect before publishing the initial auth state.
      // Otherwise mobile Safari can briefly report `null` and clear local state
      // while the redirect result is still being restored.
      await authSdk.getRedirectResult(auth);
    } catch (error) {
      onError(error);
    }
    return authSdk.onAuthStateChanged(auth, user => onUser(toUser(user)), onError);
  },

  signIn() {
    const begin = ({ auth, authSdk }) => {
      const provider = new authSdk.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const ua = navigator.userAgent || '';
      const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
      const isMobile = navigator.userAgentData?.mobile || /iPhone|iPad|iPod|Android|Mobile/i.test(ua) || isIPadOS;
      const isMobileSafari = isMobile && /Safari/i.test(ua) && !/(CriOS|FxiOS|EdgiOS|OPiOS)/i.test(ua);
      // If Firebase is already initialized, invoke popup in the original tap
      // handler. Safari otherwise loses the user gesture after an awaited load.
      return authSdk.signInWithPopup(auth, provider).then(result => toUser(result.user)).catch(error => {
        const canRedirect = isMobile && !isMobileSafari && ['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(error?.code);
        if (!canRedirect) throw error;
        return authSdk.signInWithRedirect(auth, provider).then(() => null);
      });
    };
    const readyClient = getFirebaseClientSync();
    if (readyClient) return begin(readyClient);
    return getFirebaseClient().then(begin);
  },

  async signOut() {
    const { auth, authSdk } = await getFirebaseClient();
    return authSdk.signOut(auth);
  }
};
