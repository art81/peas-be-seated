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

const pair = 'mail-wrong-pair';
const why = {
  'auth/popup-blocked': 'mail-popup-blocked',
  'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '', 'auth/user-cancelled': '',   // they changed their mind
  'auth/network-request-failed': 'mail-no-connection',
  'auth/web-storage-unsupported': 'mail-browser-blocks',
  'auth/user-disabled': 'mail-switched-off',
  'auth/invalid-credential': pair, 'auth/invalid-login-credentials': pair, 'auth/wrong-password': pair, 'auth/user-not-found': pair,
  'auth/email-already-in-use': 'mail-has-account',
  'auth/weak-password': 'mail-short-password', 'auth/password-does-not-meet-requirements': 'mail-easy-password', 'auth/missing-password': 'mail-no-password',
  'auth/invalid-email': 'mail-not-an-address', 'auth/missing-email': 'mail-no-address',
  'auth/too-many-requests': 'mail-too-many-tries',
  'auth/operation-not-allowed': 'mail-not-on',
};
const say = window.peasSay;   // the words are in Unity/Assets/Resources/Words/loading.txt, and these are their names there
const trouble = e => e.code in why ? why[e.code] && say(why[e.code]) : say('mail-other-trouble', {what: e.code || e.message || e});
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
.peas-mail textarea { width: 100%; box-sizing: border-box; height: 9.5em; margin: 0; padding: .55em .7em; resize: none; border: 2px solid #b08f6f; border-radius: .7em; background: #fffaf0; color: #3a1d16; color-scheme: light; font: inherit; font-size: max(16px, 1em); user-select: text; -webkit-user-select: text } .peas-mail textarea:focus-visible, .peas-mail input:focus-visible, .peas-mail button:focus-visible { outline: 3px solid #1f8f8a; outline-offset: 1px } .peas-mail input:read-only { background: #f0dfb8; border-color: transparent }
.peas-mail span { position: relative; display: block } .peas-mail span input { padding-right: 4.4em } .peas-mail span button { position: absolute; right: .3em; top: 50%; transform: translateY(-50%); padding: .5em .7em; font-size: .95em }
.peas-mail button { appearance: none; border: 0; border-radius: .9em; padding: .6em; background: none; color: #5c3a2b; font: inherit; font-size: .9em; cursor: pointer }
.peas-mail .go { background: #ffc83d; color: #3a1d16; font-size: 1.15em; font-weight: 800; box-shadow: 0 4px 0 #3a1d16; margin-bottom: 4px } .peas-mail .go:active { transform: translateY(3px); box-shadow: 0 1px 0 #3a1d16 } .peas-mail .go[disabled] { opacity: .6 } .peas-mail .end { background: #d9402f; color: #fff3d6 }
.peas-mail .more { background: #ecd3a0; color: #3a1d16 } .peas-mail .quiet { padding: .25em; text-decoration: underline; text-underline-offset: .2em } .peas-mail [hidden] { display: none }`;
const FORM = () => `<form novalidate><h2></h2><p class="says"></p>
<label>${say('mail-email')}<input name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
<label>${say('mail-password')}<span><input name="password" type="password" autocapitalize="off" autocorrect="off" spellcheck="false"><button type="button" class="show">${say('mail-show')}</button></span></label>
<p class="wrong" role="alert"></p><button class="go"></button><button type="button" class="quiet forgot">${say('mail-forgot')}</button><button type="button" class="more turn"></button><button type="button" class="more cancel">${say('mail-cancel')}</button></form>`;
const PAGES = {   // title, what it says, the button, and the way to the other page
  in: ['mail-sign-in', '', 'mail-sign-in', 'mail-new-here'],
  new: ['mail-new-account', 'mail-choose', 'mail-make', 'mail-have'],
  end: ['mail-delete-title', 'mail-delete-says', 'mail-delete', ''],
};
// What both forms need. The keys are for the form and not for the game. And the tap that opened it still sends a click after itself: that one must not press anything here, nor take the cursor out of the field
const sheet = (inside, cancel) => {
  if (!document.getElementById('peas-mail')) document.head.append(Object.assign(document.createElement('style'), {id: 'peas-mail', textContent: STYLE}));
  const over = Object.assign(document.createElement('div'), {className: 'peas-mail', innerHTML: inside}), form = over.firstElementChild;
  for (const kind of ['keydown', 'keyup', 'keypress']) over.addEventListener(kind, event => { event.stopPropagation(); if (kind === 'keydown' && event.key === 'Escape') cancel(); });
  form.style.pointerEvents = 'none'; setTimeout(() => form.style.pointerEvents = '', 350); over.addEventListener('mousedown', event => { if (event.target === over) event.preventDefault(); });
  return over;
};
// A sheet to write on to whoever makes the game. draft: what stands there already. It gives back the words; sending them is the game's part (Cloud.Say).
const MOST = 500;   // as many letters as Cloud.Longest
window.peasWrite = draft => new Promise(done => {
  const over = sheet(`<form novalidate><h2>${say('feedback-title')}</h2><p>${say('feedback-says')}</p><textarea name="words" maxlength="${MOST}" aria-label="${say('feedback-title')}"></textarea><p class="left"></p><button class="go">${say('feedback-send')}</button><button type="button" class="more cancel">${say('mail-cancel')}</button></form>`, () => close(''));
  const form = over.firstElementChild, {words} = form.elements, close = text => { over.remove(); done({trouble: '', words: text}); };
  const count = () => { form.querySelector('.left').textContent = `${words.value.length} / ${MOST}`; form.querySelector('.go').disabled = !words.value.trim(); };
  form.onsubmit = event => { event.preventDefault(); if (words.value.trim()) close(words.value.trim()); };
  form.querySelector('.cancel').onclick = () => close(''); words.oninput = count; words.value = draft; count(); document.body.append(over); words.focus();
});
// who: the email address that stands there already. end: the account is to be deleted, so it has to be this one.
window.peasMail = (who, end) => new Promise(done => {
  const over = sheet(FORM(), () => $('.cancel').click()), form = over.firstElementChild, $ = name => form.querySelector(name), {email, password} = form.elements;
  let page, busy = false;
  const tell = (wrong, says) => { $('.wrong').textContent = wrong; if (says !== undefined) $('.says').textContent = says; };
  const turn = to => {
    page = to; const [title, says, go, other] = PAGES[to]; $('h2').textContent = say(title); $('.go').textContent = say(go); $('.go').classList.toggle('end', to === 'end'); $('.turn').textContent = other && say(other); $('.turn').hidden = !other; $('.forgot').hidden = to === 'new';
    password.autocomplete = to === 'new' ? 'new-password' : 'current-password'; tell('', says && say(says));
  };
  const close = answer => { over.remove(); done(answer); };
  const work = async what => {   // one thing at a time, and what goes wrong is said in the form
    if (busy) return; busy = true; const go = $('.go'), was = go.textContent; go.disabled = true; go.textContent = say('mail-one-moment'); tell('');
    try { await what(); } catch (e) { tell(page === 'end' && why[e.code] === pair ? say('mail-wrong-password') : trouble(e)); }
    busy = false; go.disabled = false; go.textContent = was;
  };
  form.onsubmit = event => {
    event.preventDefault(); const mail = email.value.trim(), word = password.value; if (!mail || !word) { tell(say(why[mail ? 'auth/missing-password' : 'auth/missing-email'])); (mail ? password : email).focus(); return; }
    work(async () => {
      if (page !== 'new') { close(await key((await signInWithEmailAndPassword(auth, mail, word)).user, {how: 'mail'})); return; }
      const {user} = await createUserWithEmailAndPassword(auth, mail, word), sent = await sendEmailVerification(user).then(() => true, () => false);
      close(await key(user, {how: 'mail', said: say(sent ? 'mail-welcome-sent' : 'mail-welcome')}));
    });
  };
  $('.forgot').onclick = () => { const mail = email.value.trim(); if (!mail) { tell(say('mail-address-first')); email.focus(); return; } work(async () => { await sendPasswordResetEmail(auth, mail); tell('', say('mail-link-sent', {mail})); }); };
  form.oninput = () => tell('');   // what was wrong is being put right
  $('.turn').onclick = () => { if (!busy) turn(page === 'in' ? 'new' : 'in'); };
  $('.show').onclick = event => { const hidden = password.type === 'password'; password.type = hidden ? 'text' : 'password'; event.target.textContent = say(hidden ? 'mail-hide' : 'mail-show'); password.focus(); };
  $('.cancel').onclick = () => { if (!busy) close({trouble: ''}); };
  email.value = who; email.readOnly = end; turn(end ? 'end' : 'in'); document.body.append(over); (who ? password : email).focus();
});
