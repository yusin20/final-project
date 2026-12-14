import { firebaseConfig } from './firebase-config.js?v=20261211-firebase-cloud-3';

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId
);

let clientPromise;
let clientInstance;

export function getFirebaseClientSync() {
  return clientInstance;
}

export function getFirebaseClient() {
  if (!firebaseConfigured) {
    const error = new Error('尚未填入 Firebase Web 應用程式設定。');
    error.code = 'firebase/not-configured';
    return Promise.reject(error);
  }

  if (!clientPromise) {
    clientPromise = Promise.all([
      import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js')
    ]).then(([appSdk, authSdk, firestoreSdk]) => {
      const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(firebaseConfig);
      const auth = authSdk.getAuth(app);
      auth.languageCode = 'zh-TW';
      clientInstance = { app, auth, db: firestoreSdk.getFirestore(app), authSdk, firestoreSdk };
      return clientInstance;
    }).catch(error => {
      clientPromise = null;
      clientInstance = null;
      throw error;
    });
  }

  return clientPromise;
}
