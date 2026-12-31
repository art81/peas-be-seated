// Signing in, for the page at the game's own address: Google's window, or a form for an email address and a password. index.html fetches this once the
// game runs, and never where the page is shown inside another one: there a browser keeps nothing, and Google won't be asked from there. It is the only
// piece of Google's program in the game, and the only thing about accounts that is special to browsers. Everything afterwards is Cloud.cs, the same on
// every device.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {initializeAuth, inMemoryPersistence, browserPopupRedirectResolver, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';

// The game keeps the key to the account itself, so this forgets it at once.
const auth = initializeAuth(initializeApp(window.PEAS_ACCOUNT), {persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver});
const google = new GoogleAuthProvider();
google.setCustomParameters({prompt: 'select_account'});   // on a computer that several people use, one wants to be asked

const pair = "That email and password don't go together. If you signed in with Google before, use the Google button.";
const why = {
  'auth/popup-blocked': 'Your browser stopped the sign-in window. Allow pop-ups for this page and try again.',
  'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/user-cancelled': '',   // they changed their mind
  'auth/network-request-failed': 'There is no connection right now.',
  'auth/web-storage-unsupported': 'This browser blocks what signing in needs. A private window?',
  'auth/user-disabled': 'This account has been switched off.',
  'auth/invalid-credential': pair, 'auth/invalid-login-credentials': pair, 'auth/wrong-password': pair, 'auth/user-not-found': pair,
  'auth/email-already-in-use': 'This email has an account already. Sign in with your password, or with Google if you began that way.',
  'auth/weak-password': 'The password needs at least 6 characters.', 'auth/password-does-not-meet-requirements': 'That password is too easy to guess. Make it longer.', 'auth/missing-password': 'The password is missing.',
  'auth/invalid-email': "That doesn't look like an email address.", 'auth/missing-email': 'Your email address is missing.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
  'auth/operation-not-allowed': "Email sign-in isn't switched on yet. Use Google for now.",
};
const trouble = e => why[e.code] ?? 'Signing in did not work (' + (e.code || e.message || e) + '). Try again in a moment.';
// What the game gets, and Cloud.Key reads
const key = async (user, more) => ({uid: user.uid, mail: user.email || '', refresh: user.refreshToken, id: await user.getIdToken(true), trouble: '', ...more});

// Called while a finger or the mouse comes up, because only then may a page open a window.
window.peasSignIn = async () => {
  try {
    return await key((await signInWithPopup(auth, google)).user);
  } catch (e) {
    return {trouble: trouble(e)};
  }
};

// The form lies over the game and is made of ordinary fields, so that a phone shows its keyboard and a password manager can fill it in. It says itself what went wrong; the game only hears of it when they are in, or have changed their mind.
const STYLE = `
.peas-mail { position: fixed; inset: 0; z-index: 9; display: grid; justify-items: center; align-items: start; overflow: auto; padding: max(12px, 9vh) 12px 12px; box-sizing: border-box; background: rgba(28, 15, 12, .6); touch-action: manipulation; font: 600 16px/1.35 Poppins, system-ui, sans-serif; font-size: clamp(16px, min(4.1vw, 1.9vh), 24px) }
.peas-mail form { display: grid; gap: .7em; width: 100%; max-width: 20.5em; box-sizing: border-box; margin: 0; padding: 1.1em 1.2em 1.2em; border-radius: 1.3em; background: #fff3d6; color: #3a1d16; border: 2px solid #4d2f22; border-bottom-width: 7px }
.peas-mail h2 { margin: 0; font-size: 1.5em; font-weight: 800; line-height: 1.15; text-align: center; color: #d9402f }
.peas-mail p { margin: 0; max-width: none; font-size: .84em; text-align: center } .peas-mail p:empty { display: none } .peas-mail .wrong { color: #b02a1b }
.peas-mail label { display: grid; gap: .2em; font-size: .84em; color: #5c3a2b }
.peas-mail input { width: 100%; box-sizing: border-box; margin: 0; padding: .55em .7em; border: 2px solid #b08f6f; border-radius: .7em; background: #fffaf0; color: #3a1d16; color-scheme: light; font: inherit; font-size: max(16px, 1.15em); user-select: text; -webkit-user-select: text }
.peas-mail input:focus-visible, .peas-mail button:focus-visible { outline: 3px solid #1f8f8a; outline-offset: 1px } .peas-mail input:read-only { background: #f0dfb8; border-color: transparent }
.peas-mail span { position: relative; display: block } .peas-mail span input { padding-right: 4.4em } .peas-mail span button { position: absolute; right: .3em; top: 50%; transform: translateY(-50%); padding: .5em .7em; font-size: .95em }
.peas-mail button { appearance: none; border: 0; border-radius: .9em; padding: .6em; background: none; color: #5c3a2b; font: inherit; font-size: .9em; cursor: pointer }
.peas-mail .go { background: #ffc83d; color: #3a1d16; font-size: 1.15em; font-weight: 800; box-shadow: 0 4px 0 #3a1d16; margin-bottom: 4px } .peas-mail .go:active { transform: translateY(3px); box-shadow: 0 1px 0 #3a1d16 } .peas-mail .go[disabled] { opacity: .6 } .peas-mail .end { background: #d9402f; color: #fff3d6 }
.peas-mail .more { background: #ecd3a0; color: #3a1d16 } .peas-mail .quiet { padding: .25em; text-decoration: underline; text-underline-offset: .2em } .peas-mail [hidden] { display: none }`;
const FORM = `<form novalidate><h2></h2><p class="says"></p>
<label>Email<input name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
<label>Password<span><input name="password" type="password" autocapitalize="off" autocorrect="off" spellcheck="false"><button type="button" class="show">Show</button></span></label>
<p class="wrong" role="alert"></p><button class="go"></button><button type="button" class="quiet forgot">Forgot your password?</button><button type="button" class="more turn"></button><button type="button" class="more cancel">Cancel</button></form>`;
const PAGES = {   // title, what it says, the button, and the way to the other page
  in: ['Sign in', '', 'Sign in', 'New here? Make an account'],
  new: ['New account', 'Choose a password with at least 6 characters.', 'Make my account', 'I have an account already'],
  end: ['Delete your account?', 'Type your password to delete the account and the progress saved in it. That is for good.', 'Delete it', ''],
};
// who: the email address that stands there already. end: the account is to be deleted, so it has to be this one.
window.peasMail = (who, end) => new Promise(done => {
  if (!document.getElementById('peas-mail')) document.head.append(Object.assign(document.createElement('style'), {id: 'peas-mail', textContent: STYLE}));
  const over = Object.assign(document.createElement('div'), {className: 'peas-mail', innerHTML: FORM}), form = over.firstElementChild, $ = name => form.querySelector(name), {email, password} = form.elements;
  let page, busy = false;
  const say = (wrong, says) => { $('.wrong').textContent = wrong; if (says !== undefined) $('.says').textContent = says; };
  const turn = to => {
    page = to; const [title, says, go, other] = PAGES[to]; $('h2').textContent = title; $('.go').textContent = go; $('.go').classList.toggle('end', to === 'end'); $('.turn').textContent = other; $('.turn').hidden = !other; $('.forgot').hidden = to === 'new';
    password.autocomplete = to === 'new' ? 'new-password' : 'current-password'; say('', says);
  };
  const close = answer => { over.remove(); done(answer); };
  const work = async what => {   // one thing at a time, and what goes wrong is said in the form
    if (busy) return; busy = true; const go = $('.go'), was = go.textContent; go.disabled = true; go.textContent = 'One moment...'; say('');
    try { await what(); } catch (e) { say(page === 'end' && why[e.code] === pair ? "That isn't the password of this account." : trouble(e)); }
    busy = false; go.disabled = false; go.textContent = was;
  };
  form.onsubmit = event => {
    event.preventDefault(); const mail = email.value.trim(), word = password.value; if (!mail || !word) { say(why[mail ? 'auth/missing-password' : 'auth/missing-email']); (mail ? password : email).focus(); return; }
    work(async () => {
      if (page !== 'new') { close(await key((await signInWithEmailAndPassword(auth, mail, word)).user, {how: 'mail'})); return; }
      const {user} = await createUserWithEmailAndPassword(auth, mail, word), sent = await sendEmailVerification(user).then(() => true, () => false);
      close(await key(user, {how: 'mail', said: sent ? 'Welcome! We have sent you a mail. Tap the link in it, so that we know the address is yours.' : 'Welcome! Your account is ready.'}));
    });
  };
  $('.forgot').onclick = () => { const mail = email.value.trim(); if (!mail) { say('Type your email address first.'); email.focus(); return; } work(async () => { await sendPasswordResetEmail(auth, mail); say('', 'If ' + mail + ' has an account here, a mail with a link for a new password is on its way. Look in the spam folder too.'); }); };
  form.oninput = () => say('');   // what was wrong is being put right
  $('.turn').onclick = () => { if (!busy) turn(page === 'in' ? 'new' : 'in'); };
  $('.show').onclick = event => { const hidden = password.type === 'password'; password.type = hidden ? 'text' : 'password'; event.target.textContent = hidden ? 'Hide' : 'Show'; password.focus(); };
  $('.cancel').onclick = () => { if (!busy) close({trouble: ''}); };
  // The keys are for the form and not for the game. And the tap that opened it still sends a click after itself: that one must not press anything here, nor take the cursor out of the field
  for (const kind of ['keydown', 'keyup', 'keypress']) over.addEventListener(kind, event => { event.stopPropagation(); if (kind === 'keydown' && event.key === 'Escape') $('.cancel').click(); });
  form.style.pointerEvents = 'none'; setTimeout(() => form.style.pointerEvents = '', 350); over.addEventListener('mousedown', event => { if (event.target === over) event.preventDefault(); });
  email.value = who; email.readOnly = end; turn(end ? 'end' : 'in'); document.body.append(over); (who ? password : email).focus();
});
