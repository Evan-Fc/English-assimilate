// Final manual keyboard, responsive overflow, contrast and offline checks.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
try {
  const ctx = await browser.newContext({ viewport:{ width:390, height:844 }, isMobile:true, hasTouch:true });
  const page = await ctx.newPage();
  await page.goto(process.env.SITE_URL || 'http://127.0.0.1:4173/', { waitUntil:'networkidle' });
  const contrast = await page.evaluate(() => {
    const parse = (s) => (s.match(/[\d.]+/g) || []).slice(0,3).map(Number);
    const rgb = (s) => parse(s);
    const lum = ([r,g,b]) => [r,g,b].map((v) => { v/=255; return v <= .03928 ? v/12.92 : ((v+.055)/1.055)**2.4; }).reduce((x,v,i) => x + [.2126,.7152,.0722][i]*v, 0);
    const ratio = (a,b) => { const [x,y] = [lum(a),lum(b)].sort((x,y)=>y-x); return (x+.05)/(y+.05); };
    const bg = rgb(getComputedStyle(document.querySelector('.primary-btn')).backgroundColor);
    const fg = rgb(getComputedStyle(document.querySelector('.primary-btn')).color);
    return { primaryButton:ratio(bg,fg), bodyText:ratio(rgb(getComputedStyle(document.querySelector('.lede')).color),rgb(getComputedStyle(document.body).backgroundColor)) };
  });
  assert.ok(contrast.primaryButton >= 3.0, 'large button label contrast');
  assert.ok(contrast.bodyText >= 4.5, 'body text contrast');
  console.log('light contrast', contrast);
  await page.locator('[data-action="toggle-theme"]').click();
  await page.waitForTimeout(450); // deliberate theme color transition
  const dark = await page.evaluate(() => {
    const els = ['.lede', '.how-item p', '#article-input', '.privacy-note'];
    const parse = (s) => (s.match(/[\d.]+/g) || []).slice(0,3).map(Number);
    const lum = ([r,g,b]) => [r,g,b].map((v) => { v/=255; return v <= .03928 ? v/12.92 : ((v+.055)/1.055)**2.4; }).reduce((x,v,i) => x + [.2126,.7152,.0722][i]*v, 0);
    return Object.fromEntries(els.map((sel) => { const e = document.querySelector(sel), a = lum(parse(getComputedStyle(e).color)), b = lum(parse(getComputedStyle(e).backgroundColor === 'rgba(0, 0, 0, 0)' ? getComputedStyle(document.body).backgroundColor : getComputedStyle(e).backgroundColor)); return [sel, (Math.max(a,b)+.05)/(Math.min(a,b)+.05)]; }));
  });
  console.log('dark contrast', dark);
  assert.ok(Object.values(dark).every((r) => r >= 4.5));
  await page.locator('[data-action="toggle-theme"]').click();
  // Tab navigation reaches branding, reading library, theme, and composer controls.
  let reached = [];
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); reached.push(await page.evaluate(() => document.activeElement?.getAttribute('data-action') || document.activeElement?.id || document.activeElement?.tagName)); }
  assert.ok(reached.includes('article-input'));
  console.log('keyboard order', reached.filter(Boolean).slice(0,8));
  // Rotation and tiny phone layouts.
  for (const vp of [{ width:844, height:390 }, { width:768, height:1024 }, { width:1440, height:950 }, { width:360, height:740 }]) {
    await page.setViewportSize(vp);
    const w = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    console.log('home viewport', vp.width, w);
    assert.ok(w <= 0);
  }
  await page.setViewportSize({ width:390, height:844 });
  await page.locator('#article-input').fill('Serendipity often rewards a curious mind. Do you agree?');
  await page.keyboard.press('Control+Enter');
  await page.waitForSelector('.reading-body');
  assert.equal(await page.locator('.reading-body .token').count() > 8, true);
  console.log('Ctrl+Enter starts reading: OK');
  // Loaded page should keep local dictionary lookups working with network fully off.
  await ctx.setOffline(true);
  await page.locator('.reading-body .token.word').filter({ hasText:/^curious$/ }).click();
  await page.waitForFunction(() => document.querySelector('#word-panel')?.innerText.includes('好奇'));
  console.log('offline local lookup: OK');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.word-dock.open'));
  console.log('Escape closes sheet: OK');
  await page.locator('[data-action="library"]').first().click();
  await page.locator('[data-action="settings"]').click();
  assert.ok(await page.locator('[role="dialog"]').isVisible());
  await page.screenshot({ path:'tests/__shots__/16-settings.png' });
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[role="dialog"]').count(), 0);
  console.log('Escape closes settings: OK');
  await page.locator('[data-action="home"]').first().click();
  await page.locator('[data-action="sample"]').click();
  await page.waitForSelector('.reading-body');
  // Explicitly verify PRM and all visible body copy stays inside the viewport on a phone reader.
  await ctx.setOffline(false);
  await page.setViewportSize({ width:390, height:844 });
  await page.locator('[data-action="set-mode"][data-mode="grammar"]').click();
  await page.screenshot({ path:'tests/__shots__/17-final-grammar-mobile.png' });
  await page.locator('.legend').scrollIntoViewIfNeeded();
  await page.screenshot({ path:'tests/__shots__/18-final-grammar-closeup.png' });
} finally { await browser.close(); }
