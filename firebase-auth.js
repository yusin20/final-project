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
    const unsubscribe = authSdk.onAuthStateChanged(auth, user => onUser(toUser(user)), onError);
    try {
      await authSdk.getRedirectResult(auth);
    } catch (error) {
      onError(error);
    }
    return unsubscribe;
  },

  async signIn() {
    const { auth, authSdk } = await getFirebaseClient();
    const provider = new authSdk.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    if (/iPhone|iPad|Android/i.test(navigator.userAgent)) {
      await authSdk.signInWithRedirect(auth, provider);
      return null;
    }
    const result = await authSdk.signInWithPopup(auth, provider);
    return toUser(result.user);
  },

  async signOut() {
    const { auth, authSdk } = await getFirebaseClient();
    return authSdk.signOut(auth);
  }
};
