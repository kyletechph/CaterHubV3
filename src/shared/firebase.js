// Free real SMS codes through Firebase Phone Authentication.
// Firebase only texts and checks the code; Supabase then marks the phone as confirmed (see supabase/functions/confirm-phone).
// Turned on only when the VITE_FIREBASE_* values exist in .env.
const cfg = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
export const firebaseOn = !!(cfg.apiKey && cfg.projectId);
let confirmation = null,
  verifier = null;
const load = async () => {
  const [{ initializeApp, getApps }, mod] = await Promise.all([import('firebase/app'), import('firebase/auth')]);
  const app = getApps()[0] || initializeApp(cfg);
  return { auth: mod.getAuth(app), mod };
};
const friendly = (e) => {
  const c = e?.code || '';
  if (c.includes('too-many-requests')) return 'Too many attempts. Please wait a while and try again.';
  if (c.includes('invalid-phone-number')) return 'That phone number is not valid.';
  if (c.includes('quota-exceeded')) return 'The free SMS limit for today is used up. Try again tomorrow.';
  if (c.includes('billing-not-enabled')) return 'SMS is not available on this Firebase plan yet.';
  if (c.includes('operation-not-allowed')) return 'Phone sign-in or this country is not enabled in Firebase.';
  if (c === 'timeout') return 'The SMS request took too long. Reload the page and try again.';
  if (c.includes('captcha')) return 'Security check failed. Reload the page and try again.';
  if (c.includes('invalid-app-credential') || c.includes('internal-error')) return `Firebase refused the request (${c}). Check the API key restrictions and that billing/plan allows SMS.`;
  return `Could not send the SMS code (${c || e?.message || 'unknown'}). Please try again.`;
};
export async function sendPhoneCode(e164) {
  const { auth, mod } = await load();
  try {
    verifier?.clear();
  } catch {}
  // Firebase refuses to render twice in the same element, so every attempt gets a brand new empty one
  const host = document.getElementById('recaptcha-box');
  host.innerHTML = '';
  const box = document.createElement('div');
  host.appendChild(box);
  verifier = new mod.RecaptchaVerifier(auth, box, { size: 'invisible' });
  try {
    confirmation = await Promise.race([
      mod.signInWithPhoneNumber(auth, e164, verifier),
      new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout', message: 'timed out' }), 25000)),
    ]);
  } catch (e) {
    console.error('Firebase phone error', e);
    try {
      verifier.clear();
    } catch {}
    verifier = null;
    throw new Error(friendly(e));
  }
}
// returns a Firebase ID token that proves the person received the code
export async function confirmPhoneCode(code) {
  if (!confirmation) throw new Error('Please request a new code first.');
  let cred;
  try {
    cred = await confirmation.confirm(code);
  } catch {
    throw new Error('That code is wrong or expired.');
  }
  const token = await cred.user.getIdToken();
  const { auth } = await load();
  await auth.signOut(); // Firebase is only used for the SMS check, not as a login
  confirmation = null;
  return token;
}
