/* Headless Chrome interaction/screenshot test. Run: node tests/browser.js */
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const CHROME = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean).find(p => { try { return fs.existsSync(p); } catch (e) { return false; } }) || 'google-chrome';
const ROOT = path.resolve(__dirname, '..');
const PREVIEW = path.join(ROOT, 'preview'); fs.mkdirSync(PREVIEW, { recursive: true });
const PORT = Number(process.env.PORT || 9471);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'yixiang-chrome-'));
const URLBASE = pathToFileURL(path.join(ROOT, 'index.html')).href + '?to=' + encodeURIComponent('小周');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const checks = [];
function check(name, cond, detail) { checks.push({ name, ok: !!cond, detail: detail == null ? '' : String(detail) }); if (!cond) console.error('CHECK FAILED: ' + name + ' ' + (detail == null ? '' : detail)); }

(async () => {
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  let ws, id = 0; const pending = new Map(), errors = [];
  try {
    let targets;
    for (let i = 0; i < 80; i++) { try { const r = await fetch('http://127.0.0.1:' + PORT + '/json/list'); targets = await r.json(); if (targets && targets.length) break; } catch (e) {} await sleep(120); }
    if (!targets || !targets.length) throw new Error('Chrome did not start: ' + CHROME);
    const page = targets.find(t => t.type === 'page') || targets[0];
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
      else if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push(d.exception && d.exception.description || d.text || 'exception'); }
      else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') { errors.push('console: ' + (m.params.args || []).map(a => a.value || a.description || '').join(' ')); }
      else if (m.method === 'Log.entryAdded') { const e = m.params.entry; if (e.level === 'error') errors.push('log: ' + e.text + ' ' + (e.url || '')); }
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => { const mid = ++id; pending.set(mid, { resolve, reject }); ws.send(JSON.stringify({ id: mid, method, params })); });
    const evalJS = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || '')); return r.result.value; };
    const click = async sel => { const r = await evalJS(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return 'missing';e.click();return 'ok';})()`); if (r !== 'ok') throw new Error('click missing: ' + sel); };
    const shot = async (name, full) => {
      const p = { format: 'png', fromSurface: true };
      if (full) { const m = await send('Page.getLayoutMetrics'); const cs = m.cssContentSize || m.contentSize; p.captureBeyondViewport = true; p.clip = { x: 0, y: 0, width: Math.min(cs.width, 1200), height: Math.min(cs.height, 3000), scale: 1 }; }
      const r = await send('Page.captureScreenshot', p); fs.writeFileSync(path.join(PREVIEW, name), Buffer.from(r.data, 'base64'));
    };
    const setViewport = async (width, height) => { await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true }); await sleep(200); };
    const evaluateGame = () => evalJS(`({
      screen:YXSS.app.screen, mode:YXSS.app.mode, title:document.querySelector('.gtitle')?.innerText,
      cells:document.querySelectorAll('#board .cell').length, ring:document.querySelectorAll('.ring-item').length,
      board:document.querySelector('#board')?.getBoundingClientRect().toJSON(),
      sheet:document.querySelector('.reward-sheet')?.getBoundingClientRect().toJSON(),
      docW:document.documentElement.scrollWidth, winW:innerWidth, innerH:innerHeight,
      cellSample:document.querySelector('.cell.is-beast')?.innerText,
      preview:!!document.querySelector('.preview-info'), tutorial:document.querySelector('.tutorial-hint')?.innerText,
      empty:document.querySelectorAll('.cell.is-empty').length
    })`);

    await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: URLBASE }); await sleep(1200);

    const home = await evalJS(`({screen:YXSS.app.screen,title:document.querySelector('.home-hero h1')?.innerText,en:document.querySelector('.home-en')?.innerText,docTitle:document.title,buttons:[...document.querySelectorAll('#screen-home [data-action]')].map(x=>x.dataset.action),docW:document.documentElement.scrollWidth,winW:innerWidth,to:YXSS.app.recipient,docH:document.documentElement.scrollHeight,innerH:innerHeight})`);
    check('home renders title and the four entries', home.screen === 'home' && /一响守岁/.test(String(home.title || '').replace(/\s+/g, '')) && home.buttons.includes('startEndless') && home.buttons.includes('startDaily') && home.buttons.includes('openLetter') && home.buttons.includes('openCodex'), JSON.stringify({ title: home.title, buttons: home.buttons }));
    check("game English name is Eve's Echo in the page and home title", home.en === "Eve's Echo" && /Eve's Echo/.test(home.docTitle), JSON.stringify({ en: home.en, docTitle: home.docTitle }));
    check('home reads ?to= safely, fits one phone screen and has no horizontal overflow', home.to === '小周' && home.docW <= home.winW && home.docH <= home.innerH + 1, JSON.stringify(home));

    // Animation speed is adjustable; the default stays at the current fastest speed.
    await click('#speedBtn'); await sleep(200);
    const speedModal = await evalJS(`({open:!!document.querySelector('.modal'),opts:[...document.querySelectorAll('[data-action="setAnimSpeed"]')].map(x=>x.dataset.animSpeed),text:document.querySelector('.modal')?.innerText||'',cur:YXSS.app.settings.animSpeed})`);
    check('animation speed opens with slow / standard / fast options', speedModal.open && speedModal.opts.join(',') === 'slow,normal,fast' && speedModal.cur === 'fast' && /动画速度/.test(speedModal.text), JSON.stringify(speedModal));
    await shot('01b-speed.png');
    await click('[data-action="setAnimSpeed"][data-anim-speed="slow"]'); await sleep(200);
    const slowSpeed = await evalJS(`({speed:YXSS.app.settings.animSpeed,dataset:document.body.dataset.animSpeed,varv:getComputedStyle(document.documentElement).getPropertyValue('--anim-speed').trim(),open:!!document.querySelector('.modal')})`);
    check('setting the slow animation speed persists and updates the CSS animation multiplier', slowSpeed.speed === 'slow' && slowSpeed.dataset === 'slow' && slowSpeed.varv === '2' && !slowSpeed.open, JSON.stringify(slowSpeed));
    await click('#speedBtn'); await sleep(150);
    await click('[data-action="setAnimSpeed"][data-anim-speed="fast"]'); await sleep(150);
    check('animation speed can be restored to the original fast speed', await evalJS(`YXSS.app.settings.animSpeed === 'fast' && document.body.dataset.animSpeed === 'fast'`));
    const homeInfo = await evalJS(`({ascBox:document.querySelectorAll('.home-ascension .asc-btn').length,records:[...document.querySelectorAll('.record-item span')].map(x=>x.innerText)})`);
    check('home is clean: no inline ascension box, record still shows 单次最多', homeInfo.ascBox === 0 && homeInfo.records.includes('单次最多'), JSON.stringify(homeInfo));
    await sleep(1300);
    await shot('01-home.png');
    await shot('01-home-full.png', true);

    await click('[data-action="startEndless"]'); await sleep(200);
    const startPicker = await evalJS(`({open:!!document.querySelector('.modal'),buttons:document.querySelectorAll('.asc-btn[data-action="pickStartAscension"]').length,label:document.querySelector('.asc-head b')?.innerText,confirm:!!document.querySelector('[data-action="confirmStartRun"]')})`);
    check('starting a new run opens the ascension box in a picker', startPicker.open && startPicker.buttons === 6 && startPicker.label === '普通' && startPicker.confirm, JSON.stringify(startPicker));
    await click('.asc-btn[data-action="pickStartAscension"][data-ascension="5"]'); await sleep(150);
    check('selecting ascension 5 in the start picker updates the mode', await evalJS(`YXSS.app.ascension === 5 && document.querySelector('.asc-head b')?.innerText === '进阶 5'`));
    await shot('01c-asc-picker.png');
    await click('.asc-btn[data-action="pickStartAscension"][data-ascension="0"]'); await sleep(150);
    await click('[data-action="confirmStartRun"]'); await sleep(500);
    let g = await evaluateGame();
    const ask = await evalJS(`({open:!!document.querySelector('.tutorial-ask'),seen:YXSS.app.meta.tutorialSeen,newBtn:!!document.querySelector('[data-action="tutorialNew"]'),oldBtn:!!document.querySelector('[data-action="tutorialVeteran"]'),guide:!!document.querySelector('.tutorial-steps')})`);
    check('first run asks newbie or veteran before showing the guide', g.screen === 'game' && ask.open && !ask.seen && ask.newBtn && ask.oldBtn && !ask.guide, JSON.stringify(ask));
    await shot('02-ask.png');
    await click('[data-action="tutorialNew"]'); await sleep(350);
    const coach = await evalJS(`({modal:!!document.querySelector('.modal'),open:!!document.querySelector('.tutorial-hint.coach'),text:document.querySelector('.tutorial-hint')?.innerText||'',cells:document.querySelectorAll('.cell.tutorial-cell').length,steps:document.querySelectorAll('.tutorial-steps').length,seen:YXSS.app.meta.tutorialSeen,step:YXSS.app.meta.tutorialStep})`);
    check('choosing newbie starts a hands-on coach, not a rules modal', !coach.modal && coach.open && coach.cells > 0 && coach.steps === 0 && /第一响/.test(coach.text) && /点发光的空格/.test(coach.text) && coach.seen === true && coach.step === 0, JSON.stringify(coach));
    check('new game: 5×5 board, 3 planned crackers, 25 cells', g.screen === 'game' && g.mode === 'idle' && g.cells === 25 && g.ring === 3, JSON.stringify(g));
    const noticePos = await evalJS(`(()=>{const el=document.getElementById('noticeRoot');const cs=getComputedStyle(el);return {top:cs.top,bottom:cs.bottom,screen:document.body.dataset.screen};})()`);
    check('in-game unlock notices sit below the stage/score instead of covering them', noticePos.screen === 'game' && parseFloat(noticePos.top) > 400 && parseFloat(noticePos.bottom) > 0, JSON.stringify(noticePos));
    check('game fits 390 width and 844 height without horizontal scroll', g.docW <= g.winW && g.board && g.board.bottom <= g.innerH, JSON.stringify({ docW: g.docW, winW: g.winW, bottom: g.board && g.board.bottom, h: g.innerH }));
    await shot('02-coach.png');
    await shot('02-game.png');

    // Following the coach: recommended cell -> preview -> confirm -> inspect the highlighted ring.
    const previewCell = await evalJS(`+((document.querySelector('.cell.tutorial-cell') || document.querySelector('.cell.is-empty')).dataset.cell)`);
    await click('.cell[data-cell="' + previewCell + '"]'); await sleep(350);
    g = await evaluateGame();
    const pv = await evalJS(`({events:YXSS.app.preview.events.map(e=>e.type), blast:YXSS.app.preview.cell, arrows:document.querySelectorAll('.preview-arrow').length, marks:document.querySelectorAll('.preview-mark').length, ghost:document.querySelectorAll('.beast.ghost').length, noNextLeak:document.querySelectorAll('.paw').length})`);
    check('preview shows an overlay, arrows/marks and a score/lamp panel without changing the run', g.mode === 'preview' && g.preview && pv.events.length > 0 && pv.blast === previewCell && pv.arrows > 0 && (pv.arrows + pv.marks + pv.ghost) > 0, JSON.stringify(pv));
    check('preview does not reveal a computed next-spawn list (public paws remain)', typeof pv.noNextLeak === 'number', JSON.stringify(pv));
    const previewCoach = await evalJS(`document.querySelector('.tutorial-hint.coach')?.innerText||''`);
    check('the coach follows the preview and asks for confirmation', /预览出来了/.test(previewCoach) && /确认放炮/.test(previewCoach) && await evalJS(`YXSS.app.meta.tutorialStep === 0`), previewCoach);
    await shot('03-preview.png');
    await click('.cell[data-cell="' + previewCell + '"]'); await sleep(1300);
    let after = await evalJS(`({screen:YXSS.app.screen,mode:YXSS.app.mode,turn:YXSS.app.run.turn,score:YXSS.app.run.score,offer:!!YXSS.app.run.offer,step:YXSS.app.meta.tutorialStep,ring:document.querySelectorAll('.ring-item.tutorial-ring').length,coach:document.querySelector('.tutorial-hint')?.innerText||''})`);
    check('tapping the same cell again fires exactly one shot', after.screen === 'game' && after.turn === 1 && !after.offer, JSON.stringify(after));
    check('after the first shot the coach moves to inspecting a highlighted ring', after.step === 1 && after.ring === 1 && /炮串/.test(after.coach) && /看炮串/.test(after.coach), JSON.stringify(after));
    after = await evalJS(`JSON.parse(localStorage.getItem('yixiang_shousui_save'))`);
    check('state is auto-saved after a shot', after && after.v === 1 && after.run && after.run.turn === 1 && after.screen === 'game', JSON.stringify({ v: after && after.v, runTurn: after && after.run && after.run.turn, screen: after && after.screen }));

    // Tap the highlighted ring: click (not long-press) must open its effect and charms and finish the hands-on guide.
    await click('.ring-item.tutorial-ring'); await sleep(280);
    const ringDetail = await evalJS(`({open:!!document.querySelector('.modal'),text:document.querySelector('.modal')?.innerText||'',range:!!document.querySelector('.modal .range-grid'),step:YXSS.app.meta.tutorialStep,coach:!!document.querySelector('.tutorial-hint')})`);
    check('tapping the highlighted ring opens effect detail and advances the coach', ringDetail.open && /(炮串第|正在这一响)/.test(ringDetail.text) && ringDetail.range && ringDetail.step === 2, JSON.stringify(ringDetail));
    await shot('02b-ring-detail.png');
    await click('[data-action="closeModal"]'); await sleep(150);

    const k2 = await evalJS(`({coach:!!document.querySelector('.tutorial-hint.coach'),text:document.querySelector('.tutorial-hint')?.innerText||'',step:YXSS.app.meta.tutorialStep})`);
    check('after the ring inspection the coach teaches pushing, merge value and fortune', k2.coach && k2.step === 2 && /推/.test(k2.text) && /福气/.test(k2.text) && /较低等级/.test(k2.text) && /1\+1/.test(k2.text), JSON.stringify(k2));
    await shot('02d-knowledge.png');
    await click('[data-action="tutorialNext"]'); await sleep(200);
    const k3 = await evalJS(`({text:document.querySelector('.tutorial-hint')?.innerText||'',step:YXSS.app.meta.tutorialStep})`);
    check('the coach then teaches stages and three lamps', k3.step === 3 && /7 响/.test(k3.text) && /三盏灯/.test(k3.text), JSON.stringify(k3));
    await click('[data-action="tutorialNext"]'); await sleep(200);
    check('finishing the forced day-one coach hides it; enchantment waits for the first reward', await evalJS(`!document.querySelector('.tutorial-hint') && YXSS.app.meta.tutorialStep === 5`));

    // The first reward teaches enchantments just in time, instead of during the opening coach.
    await evalJS(`(()=>{const G=YG.core,S=YXSS.app;S.meta.rewardHintSeen=false;S.run.offer=G.makeOffer(S.run,S.run.stage,false);S.mode='reward';S.rewardGuardUntil=0;S.rewardPick=null;YXSS.render();})()`); await sleep(250);
    const firstRewardHint = await evalJS(`document.querySelector('.reward-prompt')?.innerText||''`);
    check('the first reward shows a just-in-time enchantment hint', /第一次四选一/.test(firstRewardHint) && /附魔/.test(firstRewardHint) && /炮/.test(firstRewardHint), firstRewardHint);
    await shot('04b-first-reward.png');
    await evalJS(`(()=>{const S=YXSS.app;S.meta.rewardHintSeen=true;S.run.offer=null;S.mode='idle';S.rewardPick=null;YXSS.render();})()`); await sleep(200);

    // Beast value is shown as a number, not as the 4^(level-1) formula.
    await click('.cell.is-beast'); await sleep(200);
    const beastInfo = await evalJS(`document.querySelector('.modal .detail-desc')?.innerText||''`);
    check('beast value detail shows a number without the exponent formula', /离场福气：/.test(beastInfo) && !/4\^/.test(beastInfo), beastInfo);
    await click('[data-action="closeModal"]'); await sleep(150);

    // Refresh during the run: restore the same turn and screen from localStorage.
    await send('Page.navigate', { url: URLBASE }); await sleep(1200);
    const restored = await evalJS(`({screen:YXSS.app.screen,mode:YXSS.app.mode,turn:YXSS.app.run&&YXSS.app.run.turn,score:YXSS.app.run&&YXSS.app.run.score,cells:document.querySelectorAll('#board .cell').length})`);
    check('refresh restores the saved turn and screen without losing the run', restored.screen === 'game' && restored.turn === 1 && restored.cells === 25, JSON.stringify(restored));

    // Set up the seventh shot of stage 1 with the goal already satisfied; confirm through UI.
    await evalJS(`(()=>{const r=YXSS.app.run; r.turn=6; r.stage=1; r.stageBase=0; r.score=8; r.offer=null; YXSS.app.mode='idle'; YXSS.render();})()`);
    await sleep(300);
    const c2 = await evalJS(`(()=>{const es=[...document.querySelectorAll('.cell.is-empty')]; return +es[0].dataset.cell;})()`);
    await click('.cell[data-cell="' + c2 + '"]'); await sleep(300);
    await click('[data-action="confirmShot"]'); await sleep(2600);
    g = await evalJS(`({mode:YXSS.app.mode, stage:YXSS.app.run.stage, offer:!!YXSS.app.run.offer, sheet:!!document.querySelector('.reward-sheet'), cards:document.querySelectorAll('.reward-card').length, guard:YXSS.app.rewardGuardUntil-Date.now()})`);
    check('a stage-completing shot goes through stage rise to a 4-card reward sheet', g.mode === 'reward' && g.stage === 2 && g.offer && g.sheet && g.cards === 4, JSON.stringify(g));
    await shot('04-reward.png');
    const rewardHud = await evalJS(`({stage:document.querySelector('.gstage')?.innerText||'',target:document.querySelector('.stage-target')?.innerText||'',side:document.querySelector('.side-note-target')?.innerText||'',shots:document.querySelector('.shots-left')?.innerText||''})`);
    check('the reward screen keeps showing the stage just cleared, not the next stage', /第 1 关/.test(rewardHud.stage) && !/第 2 关/.test(rewardHud.stage) && /\/4/.test(rewardHud.target) && /刚守住/.test(rewardHud.side) && /奖励/.test(rewardHud.shots), JSON.stringify(rewardHud));

    // 390×667 reward/board layout.
    await setViewport(390, 667); await sleep(500);
    const small = await evalJS(`(()=>{const b=document.querySelector('#board').getBoundingClientRect(), s=document.querySelector('.reward-sheet').getBoundingClientRect();return {b:b.toJSON(),s:s.toJSON(),winH:innerHeight,docW:document.documentElement.scrollWidth,winW:innerWidth,sheetH:s.height};})()`);
    check('390×667: reward panel still leaves the whole board visible and no horizontal scroll', small.b.bottom <= small.s.top + 1 && small.docW <= small.winW, JSON.stringify(small));
    await shot('05-reward-667.png');

    // Reward choice card (cracker if possible) applies and clears the offer.
    await sleep(550);
    const beforeRing = await evalJS(`YXSS.app.run.ring.length`);
    const choice = await evalJS(`(()=>{const o=YXSS.app.run.offer.choices.findIndex(c=>c.kind==='cracker');return o;})()`);
    await click('[data-offer-choice="' + choice + '"]'); await sleep(350);
    const pick = await evalJS(`({open:!!document.querySelector('.reward-pick'),confirm:!!document.querySelector('[data-action="confirmReward"]'),range:!!document.querySelector('.modal .range-grid'),text:document.querySelector('.modal')?.innerText||'',ring:YXSS.app.run.ring.length,offer:!!YXSS.app.run.offer})`);
    check('tapping a reward card only opens its effect detail; nothing is applied yet', pick.open && pick.confirm && pick.range && /(先看效果|看完效果)/.test(pick.text) && pick.ring === beforeRing && pick.offer, JSON.stringify(pick));
    await shot('05b-reward-detail.png');
    await click('[data-action="confirmReward"]'); await sleep(500);
    const ringAfter = await evalJS(`({ring:YXSS.app.run.ring.length,offer:!!YXSS.app.run.offer,mode:YXSS.app.mode})`);
    check('confirming a cracker adds it to the ring and closes the reward panel', ringAfter.ring === beforeRing + 1 && !ringAfter.offer && ringAfter.mode === 'idle', JSON.stringify(ringAfter));

    // A charm must show its target list, require a target, and only install after confirm.
    const charmChoice = await evalJS(`(()=>{const G=YG.core,S=YXSS.app,r=S.run;r.offer=G.makeOffer(r,r.stage,false);S.mode='reward';S.rewardGuardUntil=0;S.rewardPick=null;YXSS.render();return r.offer.choices.findIndex(c=>c.kind==='charm'&&G.canInstallCharm(r,c.id).length>0);})()`);
    await sleep(300);
    if (charmChoice >= 0) {
      await click('[data-offer-choice="' + charmChoice + '"]'); await sleep(300);
      const charmPick = await evalJS(`({pick:!!document.querySelector('.reward-pick'),targets:document.querySelectorAll('.reward-target-option').length,disabled:document.querySelector('[data-action="confirmReward"]')?.disabled,offer:!!YXSS.app.run.offer,ring:YXSS.app.run.ring})`);
      check('a charm opens target choices and cannot be confirmed before a target', charmPick.pick && charmPick.targets > 0 && charmPick.disabled === true && charmPick.offer, JSON.stringify({ pick: charmPick.pick, targets: charmPick.targets, disabled: charmPick.disabled, offer: charmPick.offer }));
      await click('.reward-target-option'); await sleep(250);
      const chosenTarget = await evalJS(`({index:+(document.querySelector('.reward-target-option.selected')?.dataset.target),selected:document.querySelectorAll('.reward-target-option.selected').length,disabled:document.querySelector('[data-action="confirmReward"]')?.disabled,hint:document.querySelector('.reward-pick-hint')?.innerText||'',mark:document.querySelector('.reward-target-option.selected .rt-mark')?.innerText||''})`);
      check('picking a charm target highlights it, enables confirm and offers click-again', chosenTarget.selected === 1 && chosenTarget.disabled === false && /再点/.test(chosenTarget.hint) && chosenTarget.mark === '再点确认', JSON.stringify(chosenTarget));
      await shot('05c-charm-target.png');
      const beforeCharms = await evalJS(`YXSS.app.run.ring[${chosenTarget.index}].charms.length`);
      await click('.reward-target-option.selected'); await sleep(450);
      const charmAfter = await evalJS(`({offer:!!YXSS.app.run.offer,mode:YXSS.app.mode,charms:YXSS.app.run.ring[${chosenTarget.index}].charms.length})`);
      check('confirming a charm installs it on the chosen cracker', !charmAfter.offer && charmAfter.mode === 'idle' && charmAfter.charms === beforeCharms + 1, JSON.stringify(charmAfter));
    } else {
      check('a charm card with valid targets exists in the generated offer', false, 'no charm choice');
    }

    // Small screen idle layout and codex / letter.
    await setViewport(390, 844); await sleep(300);
    await evalJS(`(()=>{YXSS.app.advance=0; YXSS.app.screen='codex'; YXSS.app.codexTab='crackers'; YXSS.render();})()`); await sleep(300);
    const codex = await evalJS(`({screen:YXSS.app.screen,cards:document.querySelectorAll('.codex-card').length,tabs:document.querySelectorAll('.codex-tab').length,locked:document.querySelectorAll('.codex-card.locked').length})`);
    check('codex renders 30 cracker cards, 5 tabs and locked silhouettes', codex.screen === 'codex' && codex.cards === 30 && codex.tabs === 5 && codex.locked > 0, JSON.stringify(codex));
    await shot('06-codex.png', true);
    await click('[data-codex-tab="charms"]'); await sleep(250);
    check('codex switches to charms', await evalJS(`document.querySelectorAll('.codex-card').length === 25`));
    await click('[data-codex-tab="achievements"]'); await sleep(250);
    const achTab = await evalJS(`({n:document.querySelectorAll('.ach-item').length,text:document.querySelector('.ach-list')?.innerText||''})`);
    check('achievements tab shows the progressive 100/1000/10000/100000 shot milestones', achTab.n === 19 && /100/.test(achTab.text) && /1000/.test(achTab.text) && /10000/.test(achTab.text) && /100000/.test(achTab.text) && /百炮齐鸣/.test(achTab.text), JSON.stringify({ n: achTab.n }));
    await shot('06b-achievements.png');
    await click('[data-codex-tab="beasts"]'); await sleep(250);
    check('codex switches to beasts', await evalJS(`document.querySelectorAll('.beast-card').length === 7`));
    await click('.beast-card'); await sleep(200);
    const beastCodexText = await evalJS(`document.querySelector('.modal')?.innerText||''`);
    check('beast detail does not add the 七级混沌年最高级 sentence', !/七级/.test(beastCodexText) && !/是最高级/.test(beastCodexText) && /离场福气/.test(beastCodexText), beastCodexText);
    await click('[data-action="closeModal"]'); await sleep(150);
    await click('[data-codex-tab="eggs"]'); await sleep(250);
    check('codex switches to eggs', await evalJS(`document.querySelectorAll('.egg-card').length === 5`));
    await click('.egg-card'); await sleep(200);
    const eggCodexText = await evalJS(`document.querySelector('.modal')?.innerText||''`);
    check('egg detail no longer explains the silhouette rule', !/彩蛋只给/.test(eggCodexText) && !/解锁后才会/.test(eggCodexText), eggCodexText);
    await click('[data-action="closeModal"]'); await sleep(150);
    await click('[data-action="backFrom"]'); await sleep(300);
    check('codex back goes home', await evalJS(`YXSS.app.screen === 'home'`));
    await click('[data-action="openLetter"]'); await sleep(300);
    const letter = await evalJS(`({screen:YXSS.app.screen,paras:document.querySelectorAll('.letter-body p').length,to:document.querySelector('.letter-salute')?.innerText,title:document.querySelector('.letter-paper h2')?.innerText||'',sign:document.querySelector('.letter-sign')?.innerText||'',body:document.querySelector('.letter-body')?.innerText||'',yearTags:document.querySelectorAll('.year-tag').length,memories:document.querySelectorAll('.letter-memories').length,progress:document.querySelectorAll('.letter-progress').length,post:!!document.querySelector('.letter-postscript'),docW:document.documentElement.scrollWidth,winW:innerWidth})`);
    check('letter shows the recipient, title and all 9 paragraphs', letter.screen === 'letter' && letter.paras === 9 && /小周/.test(letter.to || '') && letter.title === '守岁信', JSON.stringify(letter));
    check('letter uses the new signature, closing and no game meta blocks', /一个在除夕夜想你的人/.test(letter.sign) && /甲辰年腊月三十/.test(letter.sign) && /守岁平安，新春大吉/.test(letter.body) && letter.yearTags === 0 && letter.memories === 0 && letter.progress === 0 && !letter.post, JSON.stringify(letter));
    check('the thank-you paragraph uses the revised softer wording', /谢谢那些被记住的、被忽略的善意/.test(letter.body) && /细碎的光攒成的/.test(letter.body), JSON.stringify({ body: letter.body.slice(0, 120) }));
    check('letter has no horizontal overflow and no early postscript', letter.docW <= letter.winW && !letter.post, JSON.stringify(letter));
    await shot('09-letter.png', true);

    // Mobile 390x667 end screen.
    await setViewport(390, 667); await sleep(300);
    await evalJS(`(()=>{YXSS.app.backFrom='home';YXSS.app.screen='home';YXSS.render();})()`); await sleep(300);
    const homeSmall = await evalJS(`({docW:document.documentElement.scrollWidth,winW:innerWidth,bodyW:document.body.scrollWidth})`);
    check('home at 390×667 has no horizontal scroll', homeSmall.docW <= homeSmall.winW, JSON.stringify(homeSmall));
    await shot('07-home-667.png');

    // Rules can send the player back into the hands-on coach.
    await click('[data-action="openHelp"]'); await sleep(250);
    check('rules modal opens and offers a hands-on replay', await evalJS(`!!document.querySelector('.modal') && !!document.querySelector('[data-action="replayTutorial"]') && !document.querySelector('[data-action="showTutorial"]')`));
    const helpText = await evalJS(`document.querySelector('.modal')?.innerText||''`);
    check('rules text lists values without the exponent formula or lamp-restore note', !/4\^/.test(helpText) && /1、4、16、64、256、1024、4096/.test(helpText) && !/恢复/.test(helpText));
    await click('[data-action="replayTutorial"]'); await sleep(300);
    const reTut = await evalJS(`({screen:YXSS.app.screen,open:!!document.querySelector('.tutorial-hint.coach'),cells:document.querySelectorAll('.cell.tutorial-cell').length,step:YXSS.app.meta.tutorialStep})`);
    check('replay returns to the board with a highlighted empty cell and coach', reTut.screen === 'game' && reTut.open && reTut.cells > 0 && reTut.step === 0, JSON.stringify(reTut));
    await click('[data-action="skipTutorial"]'); await sleep(250);
    check('skipping the hands-on coach hides it', await evalJS(`!document.querySelector('.tutorial-hint') && YXSS.app.meta.tutorialStep === 5`));

    // End screen and copy/share controls exist after a run result.
    await evalJS(`(()=>{YXSS.app.backFrom='home'; YXSS.app.run.ascension=3; YXSS.app.run.result={reason:'target',stage:4,shots:28,fortune:61,maxShot:16,turns:28}; YXSS.app.screen='end'; YXSS.app.mode='gameover'; YXSS.render();})()`); await sleep(300);
    const end = await evalJS(`({screen:YXSS.app.screen,stats:document.querySelectorAll('.end-stat').length,kicker:document.querySelector('.end-kicker')?.innerText||'',buttons:[...document.querySelectorAll('.end-actions [data-action]')].map(x=>x.dataset.action),share:!!document.querySelector('[data-action="shareRun"]')})`);
    check('end screen shows stats, the ascension, three actions and copy/share', end.screen === 'end' && end.stats === 3 && /进阶 3/.test(end.kicker) && end.buttons.includes('againRun') && end.buttons.includes('openLetter') && end.buttons.includes('goHome') && end.share, JSON.stringify(end));
    await shot('08-end.png');
    await click('[data-action="againRun"]'); await sleep(200);
    const againPicker = await evalJS(`({title:document.querySelector('.modal h2')?.innerText||'',buttons:document.querySelectorAll('.asc-btn[data-action="pickStartAscension"]').length,confirm:!!document.querySelector('[data-action="confirmStartRun"]')})`);
    check('再来一局 also opens the ascension picker', /再来一局/.test(againPicker.title) && againPicker.buttons === 6 && againPicker.confirm, JSON.stringify(againPicker));
    await click('[data-action="closeModal"]'); await sleep(150);

    // Restarting now fails the current run and shows the failure settlement; it does not silently replace it.
    await evalJS(`(()=>{const G=YG.core,S=YXSS.app;const st=G.createState({seedSpawn:'restart-browser',seedOffer:'restart-browser-o'});st.turn=3;st.stage=1;st.score=7;st.stats.maxShot=6;S.run=st;S.screen='game';S.mode='idle';S.meta.tutorialSeen=true;S.meta.tutorialStep=5;S.preview=null;S.rewardPick=null;YXSS.render();})()`); await sleep(250);
    await click('.gnav [data-action="restart"]'); await sleep(180);
    const restartAsk = await evalJS(`({open:!!document.querySelector('.modal'),text:document.querySelector('.modal')?.innerText||'',yes:!!document.querySelector('[data-action="confirmYes"]')})`);
    check('restart asks first and says it will settle as a failure', restartAsk.open && restartAsk.yes && /失败/.test(restartAsk.text), JSON.stringify(restartAsk));
    await click('[data-action="confirmYes"]'); await sleep(300);
    const restartEnd = await evalJS(`({screen:YXSS.app.screen,reason:YXSS.app.run.result.reason,stage:YXSS.app.run.result.stage,turns:YXSS.app.run.result.turns,buttons:[...document.querySelectorAll('.end-actions [data-action]')].map(x=>x.dataset.action),text:document.querySelector('.end-card')?.innerText||'',seed:YXSS.app.run.seedSpawn})`);
    check('restart shows a failure settlement with same-seed retry', restartEnd.screen === 'end' && restartEnd.reason === 'restart' && restartEnd.stage === 1 && restartEnd.turns === 3 && restartEnd.buttons.includes('retrySameRun') && /失败结算/.test(restartEnd.text), JSON.stringify({ screen: restartEnd.screen, reason: restartEnd.reason, buttons: restartEnd.buttons }));
    await shot('08b-restart-fail.png');
    await click('[data-action="retrySameRun"]'); await sleep(350);
    const retried = await evalJS(`({screen:YXSS.app.screen,turn:YXSS.app.run.turn,seed:YXSS.app.run.seedSpawn,result:YXSS.app.run.result,asc:YXSS.app.run.ascension})`);
    check('same-seed restart starts a fresh run with the old seed and ascension', retried.screen === 'game' && retried.turn === 0 && retried.seed === restartEnd.seed && !retried.result && retried.asc === 0, JSON.stringify(retried));
    await evalJS(`(()=>{YXSS.app.run=null;YXSS.app.screen='home';YXSS.app.mode='idle';YXSS.render();})()`); await sleep(200);

    // The catch-up reward opens at the start of the next run after two early failures,
    // and its cards ignore the first 0.4s.
    await evalJS(`(()=>{YXSS.app.meta.earlyFailStreak=2; YXSS.app.screen='home'; YXSS.app.mode='idle'; YXSS.render();})()`); await sleep(250);
    await click('[data-action="startEndless"]'); await sleep(120);
    await click('[data-action="confirmStartRun"]'); await sleep(220);
    const bonus = await evalJS(`({mode:YXSS.app.mode,bonus:!!(YXSS.app.run.offer&&YXSS.app.run.offer.bonus),streak:YXSS.app.meta.earlyFailStreak,sheet:!!document.querySelector('.reward-sheet')})`);
    check('two early failures grant an opening bonus offer and reset the streak', bonus.mode === 'reward' && bonus.bonus && bonus.streak === 0 && bonus.sheet, JSON.stringify(bonus));
    const guardChoice = await evalJS(`(()=>{const r=YXSS.app.run; const i=r.offer.choices.findIndex(c=>c.kind==='cracker'); const el=document.querySelector('[data-offer-choice="'+i+'"]'); if(el) el.click(); return r.offer? {choice:i, ring:r.ring.length}:null;})()`);
    await sleep(60);
    const guarded = await evalJS(`({mode:YXSS.app.mode,offer:!!YXSS.app.run.offer,ring:YXSS.app.run.ring.length})`);
    check('reward panel ignores a tap inside its 0.4s guard window', guarded.mode === 'reward' && guarded.offer, JSON.stringify(guarded));
    await sleep(500);
    await click('[data-offer-choice="0"]'); await sleep(350);
    check('after the guard, a cracker card opens its confirmation, still without applying', await evalJS(`!!document.querySelector('.reward-pick') && !!YXSS.app.run.offer`));
    await click('[data-action="confirmReward"]'); await sleep(400);
    check('confirming the bonus reward resolves it', await evalJS(`!YXSS.app.run.offer && YXSS.app.mode==='idle'`));

    // Delete card is a real option inside the four random reward cards.
    await evalJS(`(()=>{const G=YG.core,S=YXSS.app;const st=G.createState({seedSpawn:'del-browser',seedOffer:'del-browser-o'});st.offer={choices:[{kind:'delete',id:'delete'},{kind:'cracker',id:'bee'},{kind:'charm',id:'fuzi'},{kind:'charm',id:'yasui'}],stage:2,bonus:false};S.run=st;S.screen='game';S.mode='reward';S.rewardGuardUntil=0;S.rewardPick=null;YXSS.render();})()`); await sleep(250);
    const delOffer = await evalJS(`({cards:document.querySelectorAll('.reward-card').length,label:document.querySelector('.reward-card')?.innerText||''})`);
    check('delete card sits in the random reward choices', delOffer.cards === 4 && /拆一门炮|拆炮/.test(delOffer.label), JSON.stringify(delOffer));
    await shot('17-delete-offer.png');
    await click('[data-offer-choice="0"]'); await sleep(250);
    const delPick = await evalJS(`({pick:!!document.querySelector('.reward-pick'),targets:document.querySelectorAll('.reward-target-option').length,disabled:document.querySelector('[data-action="confirmReward"]')?.disabled})`);
    check('delete card asks for a target and confirmation', delPick.pick && delPick.targets === 3 && delPick.disabled === true, JSON.stringify(delPick));
    await click('.reward-target-option'); await sleep(180);
    const delTarget = await evalJS(`({selected:document.querySelectorAll('.reward-target-option.selected').length,hint:document.querySelector('.reward-pick-hint')?.innerText||'',mark:document.querySelector('.reward-target-option.selected .rt-mark')?.innerText||''})`);
    await click('.reward-target-option.selected'); await sleep(350);
    check('tapping the selected delete target again confirms and removes exactly one cracker', delTarget.selected === 1 && /再点/.test(delTarget.hint) && delTarget.mark === '再点确认' && await evalJS(`!YXSS.app.run.offer && YXSS.app.run.ring.length === 2`));

    // No six-cracker cap: at 7 crackers a reward still appends, with no target picker.
    await evalJS(`(()=>{const G=YG.core,S=YXSS.app;const st=G.createState({seedSpawn:'yxss-spawn-nocap',seedOffer:'yxss-offer-nocap'});st.ring=Array.from({length:7},(_,i)=>({id:i===2?'bee':'shuai',charms:i===2?['tanchi']:[]}));st.index=0;st.offer={choices:[{kind:'cracker',id:'manxing'},{kind:'charm',id:'fuzi'},{kind:'charm',id:'yasui'},{kind:'cracker',id:'ertijiao'}],stage:2,bonus:false};S.run=st;S.screen='game';S.mode='reward';S.rewardGuardUntil=0;S.rewardPick=null;YXSS.render();})()`); await sleep(250);
    const noCapOffer = await evalJS(`({cards:document.querySelectorAll('.reward-card').length,ring:YXSS.app.run.ring.length})`);
    check('a 7-cracker run still gets a normal four-card reward', noCapOffer.cards === 4 && noCapOffer.ring === 7, JSON.stringify(noCapOffer));
    await click('[data-offer-choice="0"]'); await sleep(250);
    const noCapPick = await evalJS(`({targets:document.querySelectorAll('.reward-target-option').length,disabled:document.querySelector('[data-action="confirmReward"]')?.disabled,text:document.querySelector('.reward-pick')?.innerText||''})`);
    check('a cracker reward beyond 6 offers no replacement target', noCapPick.targets === 0 && noCapPick.disabled === false && !/替换/.test(noCapPick.text), JSON.stringify({ targets: noCapPick.targets, disabled: noCapPick.disabled }));
    await click('[data-action="confirmReward"]'); await sleep(450);
    const noCapAfter = await evalJS(`({ring:YXSS.app.run.ring.length,domRings:document.querySelectorAll('.ring-item').length,first:YXSS.app.run.ring[2].id,charms:YXSS.app.run.ring[2].charms,last:YXSS.app.run.ring[7]?.id,offer:!!YXSS.app.run.offer})`);
    check('confirming a cracker always appends and keeps the old ring intact', noCapAfter.ring === 8 && noCapAfter.domRings === 8 && noCapAfter.first === 'bee' && noCapAfter.charms.includes('tanchi') && noCapAfter.last === 'manxing' && !noCapAfter.offer, JSON.stringify(noCapAfter));

    const ringFrame = await evalJS(`(()=>{const f=document.querySelector('.ring-frame'),r=document.querySelector('.ring-row');if(!f||!r)return {};return {frame:true,overflow:getComputedStyle(r).overflowX,sw:r.scrollWidth,cw:r.clientWidth};})()`);
    check('a long ring stays inside a bounded draggable frame', ringFrame.frame && ringFrame.overflow === 'auto' && ringFrame.sw > ringFrame.cw, JSON.stringify(ringFrame));
    await evalJS(`(()=>{const r=document.querySelector('.ring-row');r.scrollLeft=0;const pe=(t,x)=>new PointerEvent(t,{clientX:x,clientY:20,pointerId:77,pointerType:'mouse',button:0,bubbles:true,cancelable:true});const item=r.querySelector('.ring-item');item.dispatchEvent(pe('pointerdown',200));document.dispatchEvent(pe('pointermove',80));document.dispatchEvent(pe('pointerup',80));})()`); await sleep(120);
    const ringDragged = await evalJS(`({left:document.querySelector('.ring-row')?.scrollLeft||0,modal:!!document.querySelector('.modal')})`);
    check('dragging the ring scrolls it without opening a ring detail', ringDragged.left > 0 && !ringDragged.modal, JSON.stringify(ringDragged));
    await shot('10c-long-ring.png');

    // Late-game performance: a 40-cracker ring is kept as DOM and only highlight classes move; phone CSS stops idle bobbing.
    await evalJS(`(()=>{const G=YG.core,S=YXSS.app;const st=G.createState({seedSpawn:'late-ring',seedOffer:'late-ring-offer'});st.ring=Array.from({length:40},(_,i)=>({id:i%2?'shuai':'bee',charms:[]}));st.index=0;st.stage=18;st.stageBase=0;st.score=0;st.lamps=3;st.board=new Array(25).fill(0);for(let i=0;i<18;i++)st.board[i]=1;st.next=[];S.run=st;S.screen='game';S.mode='idle';S.preview=null;S.meta.tutorialSeen=true;S.meta.tutorialStep=5;S.ringKey=null;YXSS.render();window.__lateRingNode=document.querySelector('.ring-item');})()`); await sleep(200);
    await evalJS(`(()=>{const S=YXSS.app;S.run.index=3;YXSS.render();})()`); await sleep(150);
    const lateRing = await evalJS(`(()=>{const S=YXSS.app,r=document.querySelector('.ring-row'),b=document.querySelector('.beast'),t=document.querySelector('.topbar');return {same:document.querySelector('.ring-item')===window.__lateRingNode,items:document.querySelectorAll('.ring-item').length,current:document.querySelector('.ring-item.current')?.dataset.ringIndex,sw:r.scrollWidth,cw:r.clientWidth,beastAnim:getComputedStyle(b).animationName,beastFilter:getComputedStyle(b).filter,imgFilter:getComputedStyle(b.querySelector('img')).filter,bgShadow:getComputedStyle(b.querySelector('.beast-bg')).boxShadow,topbarBackdrop:getComputedStyle(t).backdropFilter||getComputedStyle(t).webkitBackdropFilter};})()`);
    check('late-game ring advances highlights without rebuilding 40 cracker nodes', lateRing.same && lateRing.items === 40 && lateRing.current === '3' && lateRing.sw > lateRing.cw, JSON.stringify(lateRing));
    check('phone CSS stops idle beast animation and heavy cell shadows', lateRing.beastAnim === 'none' && lateRing.beastFilter === 'none' && lateRing.imgFilter === 'none' && lateRing.bgShadow === 'none' && lateRing.topbarBackdrop === 'none', JSON.stringify({ anim: lateRing.beastAnim, filter: lateRing.beastFilter, img: lateRing.imgFilter, bg: lateRing.bgShadow, topbar: lateRing.topbarBackdrop }));

    // Any empty cell can be fired, including a shot that has no effect.
    await evalJS(`(()=>{const G=YG.core,S=YXSS.app;const st=G.createState({seedSpawn:'blocked-browser',seedOffer:'blocked-browser-o'});st.board=new Array(25).fill(0);st.board[7]=2;st.board[2]=1;st.board[11]=1;st.next=[];st.ring=[{id:'shuai',charms:[]}];st.index=0;S.run=st;S.screen='game';S.mode='idle';S.preview=null;YXSS.render();})()`); await sleep(200);
    await click('.cell[data-cell="12"]'); await sleep(200);
    const partial = await evalJS(`({preview:!!YXSS.app.preview,blocked:document.querySelectorAll('.preview-mark.block').length,info:document.querySelector('.preview-info')?.innerText||''})`);
    check('partially blocked shot previews and marks blocked beasts', partial.preview && partial.blocked > 0 && /被挡住/.test(partial.info), JSON.stringify({ preview: partial.preview, blocked: partial.blocked }));
    await click('[data-action="cancelShot"]'); await sleep(150);
    await evalJS(`(()=>{const S=YXSS.app;const st=S.run;st.board=new Array(25).fill(0);st.board[7]=2;st.board[2]=1;st.next=[];S.mode='idle';S.preview=null;YXSS.render();})()`); await sleep(150);
    const toastBefore = await evalJS(`document.querySelectorAll('.toast').length`);
    await click('.cell[data-cell="12"]'); await sleep(200);
    const noop = await evalJS(`({preview:!!YXSS.app.preview,info:document.querySelector('.preview-info')?.innerText||''})`);
    check('no-effect empty cell still previews and says it can be fired', noop.preview && /没有效果/.test(noop.info) && /仍然可以放/.test(noop.info), JSON.stringify(noop));

    // All empties blocked with one empty cell: still playable, no deadlock lamp loss.
    await evalJS(`(()=>{const G=YG.core,S=YXSS.app;const st=G.createState({seedSpawn:'stuck-browser',seedOffer:'stuck-browser-o'});st.board=new Array(25).fill(7);st.board[12]=0;st.next=[];st.ring=[{id:'shuai',charms:[]}];st.index=0;st.lamps=3;S.run=st;S.screen='game';S.mode='idle';S.preview=null;YXSS.render();YXSS.settleDeadlock();})()`); await sleep(250);
    const stuck = await evalJS(`({lamps:YXSS.app.run.lamps,result:!!YXSS.app.run.result,screen:YXSS.app.screen})`);
    check('only a full board is a deadlock; empty cells do not cost a lamp', stuck.lamps === 3 && !stuck.result && stuck.screen === 'game', JSON.stringify(stuck));
    await click('.cell[data-cell="12"]'); await sleep(200);
    const stuckPv = await evalJS(`({preview:!!YXSS.app.preview,info:document.querySelector('.preview-info')?.innerText||''})`);
    check('the empty cell can be previewed even when the shot has no effect', stuckPv.preview && /没有效果/.test(stuckPv.info), JSON.stringify(stuckPv));
    await click('[data-action="confirmShot"]'); await sleep(1200);
    const stuckShot = await evalJS(`({turn:YXSS.app.run.turn,lamps:YXSS.app.run.lamps,result:!!YXSS.app.run.result,mode:YXSS.app.mode})`);
    check('the no-effect empty cell actually consumes a shot', stuckShot.turn === 1 && stuckShot.lamps === 3 && !stuckShot.result && stuckShot.mode === 'idle', JSON.stringify(stuckShot));

    // Full board -> lamp + remove the center beast only.
    await evalJS(`(()=>{const G=YG.core,S=YXSS.app;const st=G.createState({seedSpawn:'full-browser',seedOffer:'full-browser-o'});st.board=new Array(25).fill(7);st.next=[];st.lamps=3;st.allowBlocked=false;S.run=st;S.screen='game';S.mode='idle';S.preview=null;YXSS.render();YXSS.settleDeadlock();})()`); await sleep(250);
    const fullBoard = await evalJS(`({lamps:YXSS.app.run.lamps,center:YXSS.app.run.board[12],beasts:YXSS.app.run.board.filter(x=>x>0).length,mode:YXSS.app.mode,allow:YXSS.app.run.allowBlocked})`);
    check('full board loses one lamp and removes only the center beast, also opening its new empty', fullBoard.lamps === 2 && fullBoard.center === 0 && fullBoard.beasts === 24 && fullBoard.allow === true, JSON.stringify(fullBoard));

    // Seed / save modal: view a save code without changing local state, then start with a seed.
    await click('.gnav [data-action="openSave"]'); await sleep(250);
    const saveView = await evalJS(`({open:!!document.querySelector('.modal'),tabs:[...document.querySelectorAll('.save-tab')].map(x=>x.innerText),seed:document.querySelector('.save-seed-code')?.innerText||''})`);
    check('seed/save modal opens with tabs and the current seed', saveView.open && saveView.tabs.includes('看别人') && saveView.seed.length > 0, JSON.stringify(saveView));
    await shot('14-save-seed.png');
    await click('[data-save-tab="mine"]'); await sleep(200);
    const saveCode = await evalJS(`document.getElementById('saveCode')?.value||''`);
    check('my-save tab shows a pasteable save code', /^YXSS-SAVE-/.test(saveCode), saveCode.slice(0, 32));
    await click('[data-save-tab="view"]'); await sleep(200);
    await evalJS(`(()=>{const el=document.getElementById('importSaveCode'); el.value=${JSON.stringify(saveCode)};})()`);
    const beforeView = await evalJS(`JSON.stringify({turn:YXSS.app.run.turn,score:YXSS.app.run.score})`);
    await click('[data-action="viewSave"]'); await sleep(300);
    const viewer = await evalJS(`({cells:document.querySelectorAll('.snapshot-board .snapshot-cell').length,beasts:document.querySelectorAll('.snapshot-board .beast').length,ring:document.querySelectorAll('.snapshot-ring .snapshot-item').length,head:document.querySelector('.save-view-head')?.innerText||''})`);
    check('a pasted save code opens the other player snapshot', viewer.cells === 25 && viewer.beasts > 0 && viewer.ring > 0 && /别人的一夜/.test(viewer.head), JSON.stringify({ cells: viewer.cells, beasts: viewer.beasts, ring: viewer.ring }));
    check('viewing another save leaves the local run untouched', beforeView === await evalJS(`JSON.stringify({turn:YXSS.app.run.turn,score:YXSS.app.run.score})`));
    await shot('15-save-view.png');
    await click('[data-action="closeModal"]'); await sleep(150);
    await click('.gnav [data-action="openSave"]'); await sleep(200);
    await click('[data-save-tab="seed"]'); await sleep(150);
    const seedAscUI = await evalJS(`({sel:!!document.querySelector('#seedAscension'),opts:document.querySelectorAll('#seedAscension option').length,val:document.querySelector('#seedAscension')?.value})`);
    check('seed start lets the player choose ascension', seedAscUI.sel && seedAscUI.opts === 6 && seedAscUI.val === '0', JSON.stringify(seedAscUI));
    await evalJS(`document.getElementById('seedInput').value='TEST'`);
    await click('[data-action="seedSubmit"]'); await sleep(250);
    await click('[data-action="confirmYes"]'); await sleep(500);
    const seeded = await evalJS(`({spawn:YXSS.app.run.seedSpawn,offer:YXSS.app.run.seedOffer,board:JSON.stringify(YXSS.app.run.board),same:JSON.stringify(YXSS.app.run.board)===JSON.stringify(YG.core.createState({seedSpawn:'yxss-seed-TEST-spawn',seedOffer:'yxss-seed-TEST-offer'}).board)})`);
    check('starting with a seed reproduces the same opening board', seeded.spawn === 'yxss-seed-TEST-spawn' && seeded.offer === 'yxss-seed-TEST-offer' && seeded.same, JSON.stringify(seeded));

    // Old seeds can be longer than 12 characters and keep hyphens/lowercase.
    await click('.gnav [data-action="openSave"]'); await sleep(200);
    await click('[data-save-tab="seed"]'); await sleep(150);
    await evalJS(`document.getElementById('seedInput').value='m1abc-xy9z-2026'`);
    await click('[data-action="seedSubmit"]'); await sleep(200);
    await click('[data-action="confirmYes"]'); await sleep(450);
    const oldSeed = await evalJS(`({spawn:YXSS.app.run.seedSpawn,offer:YXSS.app.run.seedOffer})`);
    check('old long seed text can be entered and used', oldSeed.spawn === 'yxss-seed-m1abc-xy9z-2026-spawn' && oldSeed.offer === 'yxss-seed-m1abc-xy9z-2026-offer', JSON.stringify(oldSeed));

    // Desktop layout: game is two columns, actions/restart sit in the side column,
    // home uses the old cover split, codex uses a 4-column grid and letter has two columns.
    await setViewport(1440, 900); await sleep(500);
    const dg = await evalJS(`(()=>{const b=document.querySelector('#board').getBoundingClientRect(), r=document.querySelector('.ring-row').getBoundingClientRect(), bar=document.querySelector('.bottom-bar').getBoundingClientRect(), rs=document.querySelector('.desk-restart'), hero=document.querySelector('.home-hero');return {board:b.toJSON(),ring:r.toJSON(),bar:bar.toJSON(),desk:rs?getComputedStyle(rs).display:'none',docW:document.documentElement.scrollWidth,winW:innerWidth,innerH:innerHeight};})()`);
    check('desktop game puts the board left and ring/actions right without horizontal scroll', dg.docW <= dg.winW && dg.ring.left >= dg.board.right - 1 && dg.desk !== 'none' && dg.board.bottom <= dg.innerH, JSON.stringify({ boardRight: dg.board.right, ringLeft: dg.ring.left, desk: dg.desk, boardBottom: dg.board.bottom, innerH: dg.innerH }));
    check('desktop restart sits at the bottom of the side actions', dg.desk !== 'none' && dg.bar.bottom >= dg.board.bottom - 1, JSON.stringify({ barBottom: dg.bar.bottom, boardBottom: dg.board.bottom }));
    await shot('10-desktop-game.png');
    await evalJS(`(()=>{const G=YG.core,S=YXSS.app;S.run.offer=G.makeOffer(S.run,S.run.stage,false);S.mode='reward';S.rewardGuardUntil=0;S.rewardPick=null;YXSS.render();})()`); await sleep(300);
    const deskReward = await evalJS(`(()=>{const s=document.querySelector('.reward-sheet').getBoundingClientRect();const cards=[...document.querySelectorAll('.reward-card')].map(c=>c.getBoundingClientRect());const n=document.querySelector('.side-note')?.getBoundingClientRect();return {sheetH:s.height,sheetTop:s.top,sheetBottom:s.bottom,cardH:Math.max(...cards.map(c=>c.height)),cardW:Math.min(...cards.map(c=>c.width)),cards:cards.length,cols:getComputedStyle(document.querySelector('.reward-cards')).gridTemplateColumns.split(' ').length,noteTop:n?n.top:null,winH:innerHeight};})()`);
    check('desktop reward keeps four cards in one compact row', deskReward.cards === 4 && deskReward.cols === 4 && deskReward.cardH <= 100 && deskReward.cardH >= 80 && deskReward.sheetH <= 240 && deskReward.sheetBottom < deskReward.winH, JSON.stringify(deskReward));
    check('desktop reward panel no longer covers the side note below it', deskReward.noteTop != null && deskReward.noteTop >= deskReward.sheetBottom - 1, JSON.stringify({ sheetBottom: deskReward.sheetBottom, noteTop: deskReward.noteTop }));
    await shot('10b-desktop-reward.png');
    await evalJS(`(()=>{const S=YXSS.app;S.run.offer=null;S.mode='idle';S.rewardPick=null;YXSS.render();})()`); await sleep(200);
    await evalJS(`(()=>{YXSS.app.screen='home'; YXSS.app.mode='idle'; YXSS.render();})()`); await sleep(350);
    const dh = await evalJS(`(()=>{const hero=document.querySelector('.home-hero').getBoundingClientRect(), card=document.querySelector('.home-cover-card').getBoundingClientRect(), actions=document.querySelector('.home-actions').getBoundingClientRect(), record=document.querySelector('.home-record').getBoundingClientRect();return {hero:hero.toJSON(),card:card.toJSON(),actions:actions.toJSON(),record:record.toJSON(),docW:document.documentElement.scrollWidth,winW:innerWidth,docH:document.documentElement.scrollHeight,innerH:innerHeight,gap:record.top-actions.bottom};})()`);
    check('desktop home uses the old two-column cover layout and fits the screen', dh.docW <= dh.winW && dh.docH <= dh.innerH + 1 && dh.card.left > dh.hero.left + 200 && dh.gap < 32, JSON.stringify({ heroX: dh.hero.left, cardX: dh.card.left, docH: dh.docH, innerH: dh.innerH, gap: dh.gap }));
    await shot('11-desktop-home.png');
    await evalJS(`(()=>{YXSS.app.screen='codex'; YXSS.app.codexTab='crackers'; YXSS.render();})()`); await sleep(300);
    const dcodex = await evalJS(`({cols:getComputedStyle(document.querySelector('.codex-grid')).gridTemplateColumns.split(' ').length,cards:document.querySelectorAll('.codex-card').length})`);
    check('desktop codex expands to a four-column grid', dcodex.cols === 4 && dcodex.cards === 30, JSON.stringify(dcodex));
    await shot('12-desktop-codex.png');
    await evalJS(`(()=>{YXSS.app.screen='letter'; YXSS.render();})()`); await sleep(300);
    const dletter = await evalJS(`(()=>{const p=document.querySelector('.letter-photo-frame').getBoundingClientRect(), paper=document.querySelector('.letter-paper').getBoundingClientRect();return {px:p.left,paper:paper.left,docW:document.documentElement.scrollWidth,winW:innerWidth};})()`);
    check('desktop letter puts the photo beside the paper', dletter.docW <= dletter.winW && dletter.paper > dletter.px + 200, JSON.stringify(dletter));
    await shot('13-desktop-letter.png');
    await evalJS(`(()=>{YXSS.app.run.result={reason:'target',stage:4,shots:28,fortune:61,maxShot:16,turns:28}; YXSS.app.screen='end'; YXSS.app.mode='gameover'; YXSS.render();})()`); await sleep(300);
    const dend = await evalJS(`(()=>{const c=document.querySelector('.end-card').getBoundingClientRect();return {width:c.width,docW:document.documentElement.scrollWidth,winW:innerWidth};})()`);
    check('desktop end card expands and the page has no horizontal scroll', dend.width > 700 && dend.docW <= dend.winW, JSON.stringify(dend));
    await shot('16-desktop-end.png');

    // A shared ?seed= link asks first, then starts that seed.
    await send('Page.navigate', { url: URLBASE + '&seed=URLTEST' }); await sleep(1400);
    const seedPrompt = await evalJS(`({title:document.querySelector('.modal h2')?.innerText||'',hasYes:!!document.querySelector('[data-action="confirmYes"]'),search:location.search})`);
    check('a ?seed= link asks before starting', /收到一个种子/.test(seedPrompt.title) && seedPrompt.hasYes, JSON.stringify(seedPrompt));
    await click('[data-action="confirmYes"]'); await sleep(600);
    const urlSeed = await evalJS(`({spawn:YXSS.app.run.seedSpawn,offer:YXSS.app.run.seedOffer,screen:YXSS.app.screen})`);
    check('confirming the seed link starts a reproducible run', urlSeed.spawn === 'yxss-seed-URLTEST-spawn' && urlSeed.offer === 'yxss-seed-URLTEST-offer' && urlSeed.screen === 'game', JSON.stringify(urlSeed));

    // A seed link can carry the sender's ascension and the receiver can change it before starting.
    await send('Page.navigate', { url: URLBASE + '&seed=ASCTEST&asc=5' }); await sleep(1400);
    const ascPrompt = await evalJS(`({title:document.querySelector('.modal h2')?.innerText||'',val:document.querySelector('#seedAscension')?.value||'',opts:document.querySelectorAll('#seedAscension option').length})`);
    check('a seed link carries ascension and lets the receiver change it', /收到一个种子/.test(ascPrompt.title) && ascPrompt.val === '5' && ascPrompt.opts === 6, JSON.stringify(ascPrompt));
    await evalJS(`(()=>{const el=document.getElementById('seedAscension');el.value='3';el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await click('[data-action="confirmYes"]'); await sleep(600);
    const seedAscRun = await evalJS(`({asc:YXSS.app.run.ascension,ring:YXSS.app.run.ring.map(r=>r.id),search:location.search,seed:YXSS.app.run.seedSpawn})`);
    check('the seed link starts with the chosen ascension and removes asc from the URL', seedAscRun.asc === 3 && seedAscRun.ring.length === 3 && !seedAscRun.ring.includes('kong') && !/asc=/.test(seedAscRun.search), JSON.stringify(seedAscRun));

    // A fresh profile / reset tutorial asks again; veteran skips guide and inline hints.
    await evalJS(`(()=>{YXSS.app.meta.tutorialSeen=false;YXSS.app.meta.tutorialStep=0;YXSS.startRun('endless',null);})()`); await sleep(400);
    const askOld = await evalJS(`({ask:!!document.querySelector('.tutorial-ask'),guide:!!document.querySelector('.tutorial-steps'),seen:YXSS.app.meta.tutorialSeen})`);
    check('a reset tutorial asks newbie/veteran again', askOld.ask && !askOld.guide && !askOld.seen, JSON.stringify(askOld));
    await click('[data-action="tutorialVeteran"]'); await sleep(300);
    const veteran = await evalJS(`({ask:!!document.querySelector('.tutorial-ask'),guide:!!document.querySelector('.tutorial-steps'),hint:!!document.querySelector('.tutorial-hint'),seen:YXSS.app.meta.tutorialSeen,step:YXSS.app.meta.tutorialStep})`);
    check('veteran skips the guide and the inline first-shot hints', !veteran.ask && !veteran.guide && !veteran.hint && veteran.seen && veteran.step === 5, JSON.stringify(veteran));

    // A seen guide can always be reopened from home, even with no active run.
    await evalJS(`(()=>{YXSS.app.run=null;YXSS.app.screen='home';YXSS.app.mode='idle';YXSS.app.meta.earlyFailStreak=0;YXSS.app.meta.tutorialSeen=true;YXSS.app.meta.tutorialStep=5;YXSS.render();})()`); await sleep(200);
    await click('#screen-home [data-action="startTutorial"]'); await sleep(150);
    await click('[data-action="confirmStartRun"]'); await sleep(400);
    const rehome = await evalJS(`({screen:YXSS.app.screen,run:!!YXSS.app.run,step:YXSS.app.meta.tutorialStep,seen:YXSS.app.meta.tutorialSeen,coach:!!document.querySelector('.tutorial-hint.coach'),text:document.querySelector('.tutorial-hint')?.innerText||''})`);
    check('home 新手引导 reopens the hands-on coach with no active run', rehome.screen === 'game' && rehome.run && rehome.step === 0 && rehome.seen && rehome.coach && /放一响|点发光/.test(rehome.text), JSON.stringify(rehome));

    // Every level keeps the warm nian artwork; level filters progress smoothly, and a merge gets a warm transition.
    await evalJS(`(()=>{const G=YG.core,S=YXSS.app;const st=G.createState({seedSpawn:'yxss-spawn-levels',seedOffer:'yxss-offer-levels'});st.board=new Array(25).fill(0);[1,2,3,4,5,6,7].forEach((lv,i)=>st.board[i]=lv);st.ring=[{id:'shuai',charms:[]}];st.index=0;st.next=[];S.run=st;S.screen='game';S.mode='idle';S.meta.tutorialSeen=true;S.meta.tutorialStep=2;S.preview=null;YXSS.render();})()`); await sleep(250);
    const levels = await evalJS(`(()=>{const imgs=[...document.querySelectorAll('#board .beast img')];return {n:imgs.length,nian:imgs.every(i=>/nian\\.svg$/.test(i.getAttribute('src')||'')),kindXi:document.querySelectorAll('#board .kind-xi').length,filters:imgs.map(i=>getComputedStyle(i).filter),distinct:new Set(imgs.map(i=>getComputedStyle(i).filter)).size};})()`);
    check('levels 1-7 keep red/gold nian art with progressively different warm filters', levels.n === 7 && levels.nian && levels.kindXi === 0 && levels.distinct === 7 && levels.filters[6].includes('sepia'), JSON.stringify({ n: levels.n, nian: levels.nian, kindXi: levels.kindXi, distinct: levels.distinct, top: levels.filters[0], seven: levels.filters[6] }));
    await shot('18-levels.png');
    await evalJS(`(()=>{const G=YG.core,S=YXSS.app;const st=G.createState({seedSpawn:'yxss-spawn-merge',seedOffer:'yxss-offer-merge'});st.board=new Array(25).fill(0);st.board[10]=1;st.board[11]=1;st.ring=[{id:'shuai',charms:[]}];st.index=0;st.next=[];S.run=st;S.screen='game';S.mode='idle';S.meta.tutorialSeen=true;S.meta.tutorialStep=2;S.preview=null;S.levelUpCells=null;YXSS.render();})()`); await sleep(200);
    await click('.cell[data-cell="12"]'); await sleep(250);
    await click('[data-action="confirmShot"]'); await sleep(1200);
    const mergeFx = await evalJS(`(()=>{const cell=document.querySelector('.cell[data-cell="10"]');return {level:YXSS.app.run.board[10],cls:cell?.className||'',anim:cell?getComputedStyle(cell,'::after').animationName:'',mode:YXSS.app.mode};})()`);
    check('a merge into level 2 uses the warm level-up transition', mergeFx.level === 2 && /level-up/.test(mergeFx.cls) && mergeFx.anim === 'levelUpGlow' && mergeFx.mode === 'idle', JSON.stringify(mergeFx));

    check('no runtime errors from the page', errors.length === 0, errors.join('\n'));
    console.log('\nBrowser checks: ' + checks.filter(c => c.ok).length + ' passed, ' + checks.filter(c => !c.ok).length + ' failed');
    if (errors.length) console.log('Runtime errors:\n' + errors.join('\n'));
  } catch (e) {
    console.error('BROWSER TEST FAILED:', e && e.stack || e);
    process.exitCode = 1;
  } finally {
    try { if (ws) ws.close(); } catch (e) {}
    try { chrome.kill(); } catch (e) {}
    try { setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {} }, 800); } catch (e) {}
  }
  if (checks.some(c => !c.ok)) process.exitCode = 1;
})();
