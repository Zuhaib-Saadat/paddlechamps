// The start, when everything is well and when something is wrong with the phone or the line.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { KNOWN, URL_, finish, open, sleep } from './browser.ts';

after(finish);

test('the game starts, and starts again without internet', async () => {
  const p = await open({ saved: KNOWN });
  assert.equal(await p.at(), 'title');
  await p.page.evaluate('navigator.serviceWorker.ready');
  await p.page.waitForFunction('caches.keys().then(k => k.length > 0)');
  await p.context.setOffline(true);
  await p.page.reload();
  await p.page.waitForFunction("window.game?.ui.get().screen === 'title'");
  await p.do("g.sensorAsked = true; g.begin('rally')");
  await p.until("return u.screen === 'play'");
  await p.close(/getRegistration|ServiceWorker|fetching the script/);
});
test('a program that does not arrive is no empty page', async () => {
  const p = await open({ fails: true, before: x => x.route('**/*.js', r => r.abort()) });
  await p.reads(/didn't load.*Try again/);
  await p.close();
  const name = /src="([^"]+\.js)"/.exec(await (await fetch(URL_)).text())![1]!,
    whole = Buffer.from(await (await fetch(new URL(name, URL_))).arrayBuffer());
  // One cut in twenty falls between two statements, and what is left is a program without a mistake. The bracket rules that out.
  const body = Buffer.concat([whole.subarray(0, whole.length >> 1), Buffer.from('(')]),
    q = await open({ fails: true, before: x => x.route('**/assets/*.js', r => r.fulfill({ contentType: 'text/javascript', body })) });
  await q.reads(/didn't start.*Try again/);
  await q.close(/SyntaxError/);
});
test('fonts that never arrive hold nobody up for long', async () => {
  const p = await open({ before: x => x.route('**/*.woff2', () => undefined) });
  assert.equal(await p.at(), 'title');
  await p.close();
});
test('a phone that saves nothing says so, and the game goes on', async () => {
  const p = await open({
    before: x => x.addInitScript("Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); }"),
  });
  await p.do('g.set({ sound: 0 })');
  await p.reads(/Nothing gets saved/);
  await p.tap(/^OK/);
  await p.do("g.begin('rally')");
  await p.until("return u.screen === 'play'");
  await p.close();
  const q = await open({
    before: x =>
      x.addInitScript("Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } })"),
  });
  assert.equal(await q.at(), 'title');
  await q.close();
});
test('the first start asks when somebody was born, once, and gives no hint', async () => {
  const p = await open({ asked: true });
  assert.equal(await p.at(), 'age');
  const text = await p.read();
  assert.match(text, /When were you born/);
  assert.doesNotMatch(text, /\b(13|online|friend|old enough|parent)/i, 'nothing says what the answer is good for');
  const done = p.page.locator('.btn.main'),
    turn = (i: number, rows: number) =>
      p.page
        .locator('.dial')
        .nth(i)
        .evaluate((d, n) => d.scrollTo({ top: (n * d.scrollHeight) / d.childElementCount }), rows);
  assert.ok(await done.isDisabled(), 'nothing is filled in');
  await turn(0, 5);
  await sleep(300);
  assert.ok(await done.isDisabled(), 'the year is still missing');
  await turn(1, 31);
  await p.until("return !document.querySelector('.btn.main').disabled");
  await turn(1, 0);
  await p.until("return document.querySelector('.btn.main').disabled");
  await p.page.locator('.dial').nth(1).focus();
  await p.page.keyboard.press('ArrowDown');
  await p.until("return !document.querySelector('.btn.main').disabled");
  await turn(1, 31);
  await p.until("return document.querySelectorAll('.dial .on')[1].innerText !== String(new Date().getFullYear())");
  await sleep(300);
  await p.tap(/^Done/);
  await p.until("return u.screen === 'title'");
  assert.deepEqual(await p.do('return g.saved.born'), { y: new Date().getFullYear() - 30, m: 5 });
  await p.reads(/Play online/);
  await p.page.reload();
  await p.page.waitForFunction("window.game?.ui.get().screen === 'title'");
  await p.close();
});
test('somebody who is too young plays everything but online, and a link says why', async () => {
  const p = await open({ asked: true, saved: { ...KNOWN, born: undefined }, query: '?with=ABCDEF' });
  assert.equal(await p.at(), 'age', 'somebody who has played before is asked as well');
  await p.do('g.company.told({ y: new Date().getFullYear() - 9, m: 1 })');
  await p.reads(/Online play is for players aged 13 and over/);
  assert.equal(await p.page.evaluate('location.search'), '');
  await p.tap(/^OK/);
  await p.until('return !u.panel');
  const q = await open({ asked: true });
  await q.do('g.company.told({ y: new Date().getFullYear() - 9, m: 1 })');
  await q.reads(/Online play is for players aged 13 and over/);
  await q.close();
  const r = await open({ asked: true });
  await r.do('g.company.told({ y: 1990, m: 1 })');
  assert.equal(await r.at(), 'title', 'whoever is old enough sees no note');
  await r.close();
  assert.doesNotMatch(await p.read(), /Play online/);
  await p.do('g.lobby.toOnline(); g.lobby.enterLobby()');
  assert.equal(await p.at(), 'title');
  assert.equal(await p.do('return g.club'), null);
  await p.do("g.begin('rally')");
  await p.until("return u.screen === 'play'");
  await p.close();
});
test('without 3D there is an explanation', async () => {
  const p = await open({ fails: true, before: x => x.addInitScript('HTMLCanvasElement.prototype.getContext = () => null') });
  await p.reads(/no WebGL/);
  await p.close();
});
test('an error that keeps coming back ends on a page with a way out, and nothing is lost', async () => {
  const p = await open({ saved: { ...KNOWN, stars: { gramps: 2 } } });
  await p.do("g.paint = () => { throw new Error('made by the test'); }");
  await p.page.waitForSelector('.broken');
  const t = await p.page.innerText('.broken');
  assert.match(t, /Something broke/);
  assert.match(t, /Load again/);
  assert.match(t, /Copy details/);
  assert.equal(await p.page.evaluate('JSON.parse(localStorage.pongerchamps).stars.gramps'), 2);
  await p.close(/made by the test/);
});
test('graphics that the phone takes away pause the match, and it goes on when they are back', async () => {
  const p = await open({ saved: KNOWN });
  await p.do("g.begin('rally')");
  await p.until("return u.screen === 'play'");
  await p.do("window.chip = g.world.stage.gl.getContext().getExtension('WEBGL_lose_context'); window.chip.loseContext()");
  await sleep(200);
  assert.equal(await p.at(), 'play/pause');
  await p.do('window.chip.restoreContext()');
  await sleep(7000);
  assert.equal(await p.at(), 'play/pause', 'not given up on');
  await p.tap(/^Continue/);
  await p.until("return u.screen === 'play' && !u.panel");
  await p.close();
});
test('a browser that is too old is told so', async () => {
  const p = await open({
    fails: true,
    before: x =>
      x.addInitScript('const s = CSS.supports.bind(CSS); CSS.supports = (...a) => !String(a[0]).includes("container") && s(...a);'),
  });
  await p.reads(/too old/);
  await sleep(1500);
  await p.reads(/too old/);
  await p.close();
});
test('the keys stay inside an open panel and go back to where they were', async () => {
  const p = await open({ saved: KNOWN }),
    inside = () => p.page.evaluate("!!document.activeElement.closest('[role=dialog]')");
  await p.page.evaluate("document.querySelector('#ui button').focus()");
  await p.do("g.panel('settings')");
  await p.until("return u.panel === 'settings' && !!document.querySelector('[role=dialog]')");
  for (let i = 0; i < 60; i++) {
    await p.page.keyboard.press(i < 50 ? 'Tab' : 'Shift+Tab');
    assert.ok(await inside(), `step ${i}`);
  }
  assert.equal(await p.page.locator('[role=group][aria-label="Music"]').count(), 1);
  await p.do('g.closePanel()');
  await p.until("return !document.querySelector('[role=dialog]')");
  assert.equal(await p.page.evaluate('document.activeElement.tagName'), 'BUTTON');
  await p.close();
});
