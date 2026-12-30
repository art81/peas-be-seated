// Google's sign-in window, for the page at the game's own address. index.html fetches this once the game runs, and never where the page is shown inside
// another one: there a browser keeps nothing, and Google won't be asked from there. It is the only piece of Google's program in the game, and the only
// thing about accounts that is special to browsers. Everything after the window has closed is Cloud.cs, the same on every device.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {initializeAuth, inMemoryPersistence, browserPopupRedirectResolver, GoogleAuthProvider, signInWithPopup} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';

// The game keeps the key to the account itself, so this forgets it at once.
const auth = initializeAuth(initializeApp(window.PEAS_ACCOUNT), {persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver});
const google = new GoogleAuthProvider();
google.setCustomParameters({prompt: 'select_account'});   // on a computer that several people use, one wants to be asked

const why = {
  'auth/popup-blocked': 'Your browser stopped the sign-in window. Allow pop-ups for this page and try again.',
  'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/user-cancelled': '',   // they changed their mind
  'auth/network-request-failed': 'There is no connection right now.',
  'auth/web-storage-unsupported': 'This browser blocks what signing in needs. A private window?',
  'auth/user-disabled': 'This account has been switched off.',
};
// Called while a finger or the mouse comes up, because only then may a page open a window. What it gives back is what Cloud.Key reads.
window.peasSignIn = async () => {
  try {
    const {user} = await signInWithPopup(auth, google);
    return {uid: user.uid, mail: user.email || '', refresh: user.refreshToken, id: await user.getIdToken(true), trouble: ''};
  } catch (e) {
    return {trouble: why[e.code] ?? 'Signing in did not work (' + (e.code || e.message || e) + '). Try again in a moment.'};
  }
};
