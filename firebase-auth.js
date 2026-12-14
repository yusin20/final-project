import { firebaseConfigured, getFirebaseClient } from './firebase-client.js?v=20261211-firebase-cloud-3';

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

  async signIn() {
    const { auth, authSdk } = await getFirebaseClient();
    const provider = new authSdk.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    const isMobile = navigator.userAgentData?.mobile || /iPhone|iPad|iPod|Android|Mobile/i.test(navigator.userAgent) || isIPadOS;
    if (isMobile) {
      try {
        // A popup avoids cross-site storage restrictions on mobile browsers.
        // If the browser blocks it, fall back to the full-page redirect flow.
        const result = await authSdk.signInWithPopup(auth, provider);
        return toUser(result.user);
      } catch (error) {
        if (!['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(error?.code)) throw error;
        await authSdk.signInWithRedirect(auth, provider);
        return null;
      }
    }
    const result = await authSdk.signInWithPopup(auth, provider);
    return toUser(result.user);
  },

  async signOut() {
    const { auth, authSdk } = await getFirebaseClient();
    return authSdk.signOut(auth);
  }
};
