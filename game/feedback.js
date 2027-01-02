// "Send feedback": the button, the sheet to write on, and the way into the database. The same in every project.
// It lives in the repository art81-tools, web/feedback (see README.md there). The projects hold copies: change it there, run its test, and copy it again.
//
//   Feedback.button({project, switches, who, about, goes, words, look, server})   a button for the profile. It shows itself only while the project's switch is on
//   Feedback.open({...})                                                          the sheet alone, for a page that draws its own button. Gives back "sent" or ""
//
//   project   the project's name at Firebase
//   switches  the paper in the database that holds the project's switches: "site/switches". Its field "feedback": false takes the button away from everybody
//   who       async again => ({uid, token}): the person who is signed in, and their key. again: the last key was refused, so get a new one
//   about     () => a few words that go in front of the message. Without it: the size of the window and the name of the browser
//   goes      the line that says what goes along. It has to fit to "about"
//   words     other texts, for another language. look: other colors. server: another one in place of Google's, for tests
"use strict";
window.Feedback = (() => {
  const MOST = 500, ABOUT = 180;       // letters. The rules let 700 through, both together (feedback.rules)
  const WORDS = {
    button: "Send feedback", title: "What do you think?", ask: "What do you like, what is annoying, what is broken?", goes: "The size of your window and the name of your browser go along with it.",
    send: "Send", cancel: "Cancel", close: "Close", thanks: "Sent. Thank you!",
    failed: "That couldn't be sent. Please try again.", full: "We can't take another message right now. Please try again in a few days.",
  };
  const LOOK = {paper: "#1d212c", ink: "#eef0f6", soft: "#aab1c3", edge: "#3a4152", field: "#12151d", go: "#4c8dff", goInk: "#0b1020", plain: "#2b3140", bad: "#ff8f83", font: "inherit"};
  // The first line sends the site's own style out of the sheet, so that it looks the same everywhere
  const STYLE = `
dialog.feedback, dialog.feedback * { all: revert }
dialog.feedback { position: fixed; inset: 0; margin: max(12px, 9vh) auto auto; width: min(25em, 100vw - 24px); max-height: calc(100vh - 24px); box-sizing: border-box; padding: 1.2em; overflow: auto; border: 2px solid var(--edge); border-radius: 1.2em; background: var(--paper); color: var(--ink); font-size: 16px; font-weight: 500; line-height: 1.4; font-family: var(--font); text-align: left; touch-action: manipulation }
dialog.feedback::backdrop { background: rgba(0, 0, 0, .6) }
dialog.feedback form { display: grid; gap: .7em; margin: 0 }
dialog.feedback h2 { margin: 0; font-size: 1.4em; line-height: 1.2; color: inherit }
dialog.feedback p { margin: 0; max-width: none; font-size: 1em; color: inherit } dialog.feedback .small { font-size: .84em; color: var(--soft) } dialog.feedback .bad { color: var(--bad) } dialog.feedback p:empty { display: none }
dialog.feedback textarea { display: block; width: 100%; height: 8.5em; box-sizing: border-box; margin: 0; padding: .6em .7em; resize: none; border: 2px solid var(--edge); border-radius: .7em; background: var(--field); color: var(--ink); font: inherit; user-select: text; -webkit-user-select: text }
dialog.feedback .left { text-align: right; font-variant-numeric: tabular-nums }
dialog.feedback .row { display: flex; gap: .7em } dialog.feedback .row button { flex: 1; min-height: 48px; margin: 0; padding: .5em 1em; border: 0; border-radius: .8em; background: var(--plain); color: var(--ink); font: inherit; font-weight: 700; cursor: pointer }
dialog.feedback .row .go { background: var(--go); color: var(--goInk) } dialog.feedback button:disabled { opacity: .5; cursor: default }
dialog.feedback textarea:focus-visible, dialog.feedback button:focus-visible { outline: 3px solid var(--go); outline-offset: 2px } dialog.feedback [hidden] { display: none }`;
  let draft = "", sheet = null;        // what was written stays until it is sent, also when the sheet is closed by mistake
  const papers = o => `projects/${o.project}/databases/(default)/documents`, server = o => o.server || "https://firestore.googleapis.com";
  const make = (tag, more, ...inside) => { const e = Object.assign(document.createElement(tag), more); e.append(...inside); return e; };

  // A question to the database, in the name of the person who is signed in. If their key has grown too old, once more with a new one
  async function ask(o, path, body) {
    for (let again = false; ; again = true) {
      const {uid, token} = await o.who(again), headers = {Authorization: "Bearer " + token};
      const answer = await fetch(`${server(o)}/v1/${papers(o)}${path}`, {signal: AbortSignal.timeout(20000), ...(body ? {method: "POST", headers: {...headers, "Content-Type": "application/json"}, body: JSON.stringify(body(uid))} : {headers})});
      if (answer.status !== 401 || again) return answer;
    }
  }

  // One step on the server: the message goes to the end of the person's list, whatever stands there already. Nothing has to be read first
  async function send(o, text) {
    const about = String(o.about ? o.about() : `${innerWidth} x ${innerHeight} | ${navigator.userAgent.replace(/^Mozilla\/5\.0 /, "")}`).replace(/\s+/g, " ").slice(0, ABOUT);
    const said = `${new Date().toISOString().slice(0, 16)} | ${about}\n${text}`;
    return (await ask(o, ":commit", uid => ({writes: [{update: {name: `${papers(o)}/feedback/${uid}`, fields: {}}, updateMask: {fieldPaths: []}, updateTransforms: [{fieldPath: "said", appendMissingElements: {values: [{stringValue: said}]}}]}]}))).status;
  }

  function open(o) {
    if (sheet) return sheet.answer;
    const w = {...WORDS, ...(o.goes ? {goes: o.goes} : {}), ...o.words}, look = {...LOOK, ...o.look};
    if (!document.getElementById("feedback-style")) document.head.append(make("style", {id: "feedback-style", textContent: STYLE}));
    const title = make("h2", {id: "feedback-title", textContent: w.title}), words = make("textarea", {maxLength: MOST, value: draft}), left = make("p", {className: "small left"});
    const wrong = make("p", {className: "bad"}), go = make("button", {className: "go", textContent: w.send}), no = make("button", {type: "button", textContent: w.cancel});
    const asks = [make("p", {textContent: w.ask}), words, left, make("p", {className: "small", textContent: w.goes})], form = make("form", {noValidate: true}, title, ...asks, wrong, make("div", {className: "row"}, no, go));
    const box = make("dialog", {className: "feedback"}, form); box.setAttribute("aria-labelledby", title.id); words.setAttribute("aria-label", w.title); wrong.setAttribute("role", "alert");
    for (const k in look) box.style.setProperty("--" + k, look[k]);
    let busy = false, sent = "";
    const count = () => { draft = words.value; left.textContent = `${draft.length} / ${MOST}`; go.disabled = busy || !draft.trim(); no.disabled = busy; words.readOnly = busy; };
    form.onsubmit = async event => {
      event.preventDefault(); if (busy || !draft.trim()) return;
      busy = true; wrong.textContent = ""; count(); let code = 0;
      try { code = await send(o, draft.trim()); } catch (e) { console.warn("feedback: " + e); }
      busy = false;
      if (code === 200) { sent = "sent"; words.value = ""; title.textContent = w.thanks; title.setAttribute("role", "status"); no.textContent = w.close; go.hidden = true; for (const e of asks) e.hidden = true; count(); no.focus(); }
      else { count(); wrong.textContent = code === 403 || code === 429 ? w.full : w.failed; }
    };
    words.oninput = count; no.onclick = () => box.close(); box.oncancel = event => { if (busy) event.preventDefault(); };
    for (const kind of ["keydown", "keyup", "keypress"]) box.addEventListener(kind, event => event.stopPropagation());        // the keys are for the sheet, not for what lies behind it
    form.style.pointerEvents = "none"; setTimeout(() => form.style.pointerEvents = "", 350);                                   // the tap that opened it still sends a click after itself
    const answer = new Promise(done => box.onclose = () => { box.remove(); sheet = null; done(sent); });
    sheet = {answer}; document.body.append(box); count(); box.showModal(); words.focus();
    return answer;
  }

  // The project's switch. Without the field, without the paper and without a connection the button is there; with the field only "true" keeps it there, as in the rules, which ask the same switch, so that an old page can't send either
  async function on(o) {
    try { const r = await ask(o, `/${o.switches}?mask.fieldPaths=feedback`), field = r.ok && (await r.json()).fields?.feedback; return !field || field.booleanValue === true; } catch { return true; }
  }
  const button = o => { const b = make("button", {type: "button", textContent: o.words?.button || WORDS.button}); b.style.display = "none"; b.onclick = () => open(o); on(o).then(yes => yes && (b.style.display = "")); return b; };
  return {button, open, on, MOST};
})();
