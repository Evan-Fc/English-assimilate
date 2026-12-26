// Bilingual reading browser checks. The transport is stubbed so tests are fast
// and deterministic; the live MyMemory request is checked separately.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const url = process.env.SITE_URL || 'http://127.0.0.1:4173/';
const out = 'tests/__shots__';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const chinese = [
  [/^Curiosity often/, '好奇心往往始于一个简单的问题。'],
  [/^When we pay/, '当我们关注小事时，平凡的时刻也能成为惊人的发现。'],
  [/^Reading widely/, '广泛阅读不仅能开阔我们的视野，还能帮助我们理解生活与我们不同的人。'],
  [/^Learning a new/, '学习一门新语言就像打开一扇窗。'],
  [/^That quiet moment/, '正是那个安静的发现时刻，让这段旅程变得值得。'],
  [/^Although mistakes/, '尽管错误是学习的自然组成部分，它们也让我们看到理解可以在哪里成长。'],
  [/^So choose/, '所以，今天就选一小段文字，慢慢读，让好奇心引导你。'],
];
function answer(q) {
  if (/^Curiosity often/.test(q) && /Reading widely/.test(q)) return '好奇心往往始于一个简单的问题。当我们关注小事时，平凡的时刻也能成为惊人的发现。广泛阅读不仅能开阔我们的视野，还能帮助我们理解与自己不同的人。';
  return chinese.find(([r]) => r.test(q))?.[1] || '这是这一段的参考译文。';
}

async function open(viewport, { fail = false, endpoint = '' } = {}) {
  const ctx = await browser.newContext({ viewport, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
  const page = await ctx.newPage();
  const errors = [], calls = [];
  page.setDefaultTimeout(7000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (endpoint) await page.route(endpoint, async (route) => {
    const q = JSON.parse(route.request().postData() || '{}').q || '';
    calls.push(q);
    await route.fulfill({ status:200, contentType:'application/json', body:JSON.stringify({ translatedText:fail ? '' : answer(q) }) });
  });
  else {
    await page.route('https://api.cognitive.microsofttranslator.com/**', async (route) => {
      let q = '';
      try { q = JSON.parse(route.request().postData() || '[]')?.[0]?.Text || ''; } catch {}
      calls.push(q);
      await route.fulfill({ status: fail ? 403 : 200, contentType:'application/json', body: JSON.stringify(fail
        ? { error:{ code:403001, message:'quota exceeded' } }
        : [{ translations:[{ text:answer(q), to:'zh-Hans' }] }]) });
    });
    await page.route('https://api.mymemory.translated.net/get**', async (route) => {
      const q = new URL(route.request().url()).searchParams.get('q') || '';
      calls.push(q);
      await route.fulfill({ status: fail ? 429 : 200, contentType:'application/json', body: JSON.stringify(fail
        ? { responseStatus:429, quotaFinished:true, responseData:{ translatedText:'MYMEMORY WARNING: USED ALL AVAILABLE FREE TRANSLATIONS' } }
        : { responseStatus:200, responseData:{ translatedText:answer(q) } }) });
    });
  }
  await page.goto(url, { waitUntil:'networkidle' });
  await page.locator('[data-action="sample"]').click();
  await page.waitForSelector('.reading-body');
  await page.waitForTimeout(1400); // let the parse toast retire before inspecting layout
  return { page, ctx, calls, errors };
}
function noOverflow(page) { return page.evaluate(() => document.documentElement.scrollWidth - innerWidth); }

try {
  const { page, ctx, calls, errors } = await open({ width:390, height:844 });
  await page.locator('[data-action="set-mode"][data-mode="reading"]').click();
  await page.waitForSelector('.bilingual');
  assert.equal(await page.locator('.bilingual-para').count(), 3);
  assert.equal(await page.locator('.bilingual .grammar-word').count(), 158);
  assert.ok(await page.locator('.bilingual .word-block').count() > 40, 'colored phrase backgrounds wrap complete components');
  assert.equal(calls.length, 0, 'opening bilingual view never uploads the passage');
  assert.ok((await noOverflow(page)) <= 0);
  await page.screenshot({ path: out + '/30-bilingual-mobile.png', fullPage:true });

  // Clicking a word in the bilingual page highlights and explains it in place.
  const attention = page.locator('.bilingual-source .grammar-word').filter({ hasText:/^attention$/ }).first();
  await attention.scrollIntoViewIfNeeded();
  const top = await page.evaluate(() => scrollY);
  await attention.click();
  await page.waitForSelector('.word-pop');
  assert.match(await page.locator('.word-pop').innerText(), /宾语/);
  assert.match(await page.locator('.word-pop').innerText(), /注意/);
  assert.deepEqual(await page.locator('.local-selected').allInnerTexts(), ['attention']);
  assert.equal(await page.evaluate(() => scrollY), top, 'word lookup does not scroll the page');
  await page.screenshot({ path: out + '/31-word-in-place.png' });

  // Paragraph translation sends one natural chunk per request (not the page).
  await page.locator('.bilingual-para').first().locator('[data-action="translate-paragraph"]').click();
  await page.waitForSelector('.para-translation-text');
  assert.equal(calls.length, 1);
  assert.equal(calls[0], 'Curiosity often begins with a simple question. When we pay attention to small things, ordinary moments can become surprising discoveries. Reading widely not only broadens our minds but also helps us understand people whose lives are different from our own.');
  assert.ok(calls.every((q) => q.length <= 450), 'the paragraph fits the free endpoint cap');
  const p1 = await page.locator('.bilingual-para').first().locator('.para-translation-text').innerText();
  assert.match(p1, /好奇心/); assert.match(p1, /平凡的时刻/); assert.match(p1, /广泛阅读/);
  const beforeReuse = calls.length;
  await page.locator('.article-translation').count();
  await page.locator('[data-action="translate-article"]').click();
  await page.waitForSelector('.article-translation');
  assert.equal(calls.length, beforeReuse + 3, 'full article reuses the cached paragraph and sends only the two other paragraphs');
  assert.deepEqual(calls.slice(beforeReuse).map((q) => q.length), [385, 68, 221], 'long middle paragraph splits at a sentence end');
  assert.ok(calls.every((q) => q.length <= 450), 'every article chunk fits the free endpoint cap');
  assert.equal(await page.locator('.article-translation-body p').count(), 3, 'full translation keeps three source paragraphs');
  assert.equal(await page.locator('.paragraph-translation.done').count(), 3);
  assert.ok(await page.locator('.article-translation-body').innerText().then((x) => x.includes('尽管错误')));
  assert.ok((await noOverflow(page)) <= 0);
  await page.locator('.article-translation').scrollIntoViewIfNeeded();
  await page.screenshot({ path: out + '/32-article-mobile.png' });
  await page.locator('[data-action="translate-article"]').click();
  await page.waitForTimeout(80);
  assert.equal(calls.length, beforeReuse + 3, 'completed whole translation is not requested again');
  await page.reload({ waitUntil:'networkidle' });
  await page.locator('[data-action="open-saved"]').first().click().catch(async () => {
    // fresh browser contexts don't save the article until asked; reopen the sample and reuse cache.
    await page.locator('[data-action="home"]').first().click();
    await page.locator('[data-action="sample"]').click();
  });
  await page.waitForSelector('.reading-body'); await page.waitForTimeout(120);
  await page.locator('[data-action="set-mode"][data-mode="reading"]').click();
  const cachedBefore = calls.length;
  await page.locator('[data-action="translate-article"]').click();
  await page.waitForSelector('.article-translation');
  assert.equal(calls.length, cachedBefore, 'completed article translation survives page reload on this device');
  assert.deepEqual(errors, [], 'no uncaught errors in bilingual mode');
  await ctx.close();

  // Desktop: colored original dominates the expanded detail, chips highlight only in place.
  const desk = await open({ width:1440, height:1000 });
  await desk.page.locator('[data-action="set-mode"][data-mode="grammar"]').click();
  await desk.page.locator('.sentence-toggle[data-sentence="9"]').click();
  await desk.page.waitForSelector('.sentence-row.open .sentence-detail');
  assert.equal(await desk.page.locator('.sentence-detail .grammar-word').count(), 11);
  assert.equal(await desk.page.locator('.sentence-detail .word-block').count(), 6);
  assert.deepEqual(await desk.page.locator('.sentence-detail .grammar-word').evaluateAll((els) => [...new Set(els.map((x) => [...x.classList].find((c) => c.startsWith('role-'))))]), ['role-subject','role-predicate','role-object','role-comp']);
  await desk.page.locator('.sentence-detail').scrollIntoViewIfNeeded();
  await desk.page.waitForTimeout(100);
  const y = await desk.page.evaluate(() => scrollY);
  await desk.page.locator('.sentence-detail .structure-chip').first().click();
  assert.equal(await desk.page.locator('.sentence-detail .local-selected').count(), 5);
  assert.equal(await desk.page.evaluate(() => scrollY), y, 'expanded-card chip does not jump to original text');
  assert.equal(await desk.page.locator('.sentence-clinic').count(), 0);
  await desk.page.locator('.sentence-detail .grammar-word').filter({ hasText:/^worthwhile$/ }).click();
  await desk.page.waitForSelector('.word-pop');
  assert.match(await desk.page.locator('.word-pop').innerText(), /宾补/);
  assert.deepEqual(await desk.page.locator('.local-selected').allInnerTexts(), ['worthwhile']);
  assert.equal(await desk.page.evaluate(() => scrollY), y);
  assert.equal(await desk.page.locator('#word-dock #word-pop').count(), 0);
  assert.equal(await desk.page.locator('.sentence-clinic').count(), 0, 'a local word note does not open the sentence clinic or move the reader');
  await desk.page.locator('.sentence-detail [data-action="translate-sentence"]').first().click();
  await desk.page.waitForSelector('.sentence-detail .sentence-trans-text');
  assert.match(await desk.page.locator('.sentence-detail .sentence-trans-text').innerText(), /安静的发现时刻/);
  assert.equal(await desk.page.evaluate(() => scrollY), y, 'sentence translation doesn’t scroll the reader');
  assert.equal(desk.calls.length, 1);
  await desk.page.screenshot({ path: out + '/33-sentence-detail-desktop.png' });

  await desk.page.locator('.sentence-pick[data-sentence="9"]').click();
  await desk.page.waitForSelector('.sentence-clinic');
  assert.equal(await desk.page.locator('.clinic-original .word-block').count(), 6);
  const cy = await desk.page.evaluate(() => scrollY);
  await desk.page.locator('.clinic-original .grammar-word').filter({ hasText:/^journey$/ }).click();
  await desk.page.waitForSelector('.word-pop');
  assert.match(await desk.page.locator('.word-pop').innerText(), /旅程/);
  assert.match(await desk.page.locator('.word-pop').innerText(), /宾语/);
  assert.equal(await desk.page.locator('.sentence-clinic').count(), 1);
  assert.equal(await desk.page.evaluate(() => scrollY), cy);
  await desk.page.locator('.clinic-token').filter({ hasText:/^宾语/ }).first().click();
  assert.deepEqual(await desk.page.locator('.clinic-original .local-selected').allInnerTexts(), ['the','journey']);
  assert.equal(await desk.page.locator('.sentence-clinic').count(), 1);
  assert.equal(await desk.page.evaluate(() => scrollY), cy);
  // In the standalone sentence panel, the same sentence can be translated
  // locally even if it wasn’t translated from the expanded card first.
  const fresh = await open({ width:1200, height:900 });
  await fresh.page.locator('[data-action="set-mode"][data-mode="grammar"]').click();
  await fresh.page.locator('.sentence-pick[data-sentence="10"]').click();
  await fresh.page.waitForSelector('.sentence-clinic');
  await fresh.page.locator('.clinic-original .grammar-word').filter({ hasText:/^Although$/ }).click();
  await fresh.page.waitForSelector('.word-pop');
  await fresh.page.locator('.sentence-clinic [data-action="translate-sentence"]').first().click();
  await fresh.page.waitForSelector('.sentence-clinic .sentence-trans-text');
  assert.match(await fresh.page.locator('.sentence-clinic .sentence-trans-text').innerText(), /尽管错误/);
  assert.equal(fresh.calls.length, 1);
  assert.equal(await fresh.page.locator('.word-pop').count(), 0, 'starting a translation dismisses the previous word note');
  assert.equal(await fresh.page.locator('.sentence-clinic').count(), 1, 'the sentence clinic stays open after translation');
  await fresh.ctx.close();
  await desk.page.keyboard.press('Escape');
  assert.equal(await desk.page.locator('.sentence-clinic').count(), 0);
  assert.deepEqual(desk.errors, []);
  await desk.ctx.close();

  // Failure is explicit, never cached, and retryable without reloading the reader.
  const errorsCase = await open({ width:390, height:844 }, { fail:true });
  await errorsCase.page.locator('[data-action="set-mode"][data-mode="grammar"]').click();
  await errorsCase.page.locator('.sentence-toggle[data-sentence="1"]').click();
  await errorsCase.page.locator('.sentence-detail [data-action="translate-sentence"]').first().click();
  await errorsCase.page.waitForSelector('.sentence-detail .sentence-trans-card.error');
  assert.match(await errorsCase.page.locator('.sentence-detail .sentence-trans-card.error').innerText(), /额度|限额|稍后/);
  assert.equal(await errorsCase.page.evaluate(() => localStorage.getItem('cijian.translations.v1')), null, 'failed translations are not cached');
  assert.equal(await errorsCase.page.locator('.sentence-row.open .sentence-detail').count(), 1);
  await errorsCase.ctx.close();

  console.log('bilingual reading:', '3 source paragraphs, 158 colored words, sentence/paragraph/article OK');
  console.log('sentence detail:', 'color blocks, in-panel chips, inline note, sentence translation, no scroll jump');
  console.log('sentence clinic:', 'colored original, in-place word note, role chips, translation, Esc close');
  console.log('passage translation:', 'max chunk <=450, cache reuse, full failure UI, no uncaught errors');
} finally { await browser.close(); }
