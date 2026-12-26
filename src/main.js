import './styles.css';
import { icon } from './icons.js';
import { paragraphsOf, roleForTokens, coloredWords, roleLegendHtml, quickGloss } from './passage-view.js';
import { analyze, ROLES, PUNCT_INFO, esc as esc } from './analyzer.js';
import { lookupLocal, lookupOnline, readCachedOnline, cacheOnline, relationsFor, getSource, setSource, translateText, readCachedPassage, cachePassage, translateArticle } from './lexicon.js';

const SAMPLE = `Curiosity often begins with a simple question. When we pay attention to small things, ordinary moments can become surprising discoveries. Reading widely not only broadens our minds but also helps us understand people whose lives are different from our own.

Learning a new language is like opening a window. At first, unfamiliar words may seem difficult to remember. However, each word you meet in a real story has a better chance of staying with you. Instead of copying long lists, try to notice how a word works in its sentence. Gradually, the language begins to feel familiar, and you may find yourself thinking in it without even noticing. That quiet moment of discovery is what makes the journey worthwhile.

Although mistakes are a natural part of learning, they show us where our understanding can grow. So choose a small passage today, read it slowly, and let curiosity guide you. You might be surprised by how much you notice.`;
const SAVED = 'cijian.library.v1';
const DRAFT = 'cijian.draft.v1';
const THEME = 'cijian.theme.v1';
const CONTRACTIONS = {
  "'s": ['’s', '缩写 · 系动词 / 助动词', '通常是 is 或 has 的缩写，也可能是 us 的缩写。要看后面的词：is working / has finished。'],
  "n't": ['n\'t', '缩写 · 否定词 not', '与助动词连用构成否定：don’t = do not，isn’t = is not。'],
  "'re": ['’re', '缩写 · are', '通常是 are 的缩写，例如 they’re = they are。'],
  "'ve": ['’ve', '缩写 · have', '通常是 have 的缩写，例如 we’ve = we have。'],
  "'ll": ['’ll', '缩写 · will', '通常是 will 的缩写，例如 you’ll = you will。'],
  "'d": ['’d', '缩写 · would / had', '可能是 would 或 had 的缩写，要看后面的动词。'],
  "'m": ['’m', '缩写 · am', '是 am 的缩写，例如 I’m = I am。'],
};
const state = {
  view: 'home', theme: 'light', mode: 'words', analysis: null, title: '', selectedId: null, sheetOpen: false,
  lookup: null, related: null, loading: false, lookupError: '', showAllDefs: false, history: [], saved: [], toast: null,
  settingsOpen: false, source: getSource(), busy: false, highlightRole: null, lookupLoading: false,
  activeSentence: null, activeClause: 0, panelMode: 'word', focusSentence: null,
  translation: { loaded: false, panels: {}, hover: null, pinned: null }, previousMode: 'words',
};
function loadStored() {
  try { state.theme = localStorage.getItem(THEME) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); } catch {}
  try { state.saved = JSON.parse(localStorage.getItem(SAVED) || '[]').filter((x) => x && typeof x.text === 'string'); } catch { state.saved = []; }
  document.documentElement.dataset.theme = state.theme;
}
loadStored();
const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
let toastTimer;
function toast(text) {
  state.toast = text;
  clearTimeout(toastTimer);
  let node = $('#toast');
  if (!node) { node = document.createElement('div'); node.id = 'toast'; node.setAttribute('role','status'); document.body.append(node); }
  node.innerHTML = `${icon('check', 17)}<span>${esc(text)}</span>`;
  node.classList.add('show');
  toastTimer = setTimeout(() => node.classList.remove('show'), 2600);
}
function logo(dark = false) {
  return `<span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 40 40" width="38" height="38"><rect width="40" height="40" rx="12" fill="currentColor"/><path d="M11 13.5h8M11 20h15M11 26.5h9" stroke="var(--mark-line)" stroke-width="2.8" stroke-linecap="round"/><circle cx="27" cy="25.5" r="3" fill="var(--mark-dot)"/></svg></span><span class="brand-cn">词间</span>${dark ? '' : '<span class="brand-en">READ<br>BETWEEN</span>'}`;
}
function pageHeader(mode = 'home') {
  return `<header class="site-head">
    <button class="brand ghost-reset" data-action="home" aria-label="词间 · 返回首页">${logo()}</button>
    <div class="head-actions">
      ${mode === 'reader' ? `<button class="icon-btn" data-action="toggle-theme" aria-label="切换日间 / 夜间">${icon(state.theme === 'light' ? 'moon' : 'sun')}</button><button class="btn-quiet desktop-only" data-action="save-current">${icon(state.saved.some((x) => x.id === state.currentId) ? 'check' : 'save', 18)}<span>${state.saved.some((x) => x.id === state.currentId) ? '已收藏' : '收藏'}</span></button><button class="btn-quiet" data-action="library" aria-label="打开精读本">${icon('library', 20)}<span class="desktop-only">精读本</span>${state.saved.length ? `<b class="count">${state.saved.length}</b>` : ''}</button>` : `<button class="btn-quiet" data-action="library" aria-label="打开我的精读本">${icon('library', 19)}<span>我的精读本</span>${state.saved.length ? `<b class="count">${state.saved.length}</b>` : ''}</button><button class="icon-btn" data-action="toggle-theme" aria-label="切换日间 / 夜间">${icon(state.theme === 'light' ? 'moon' : 'sun')}</button>`}
    </div>
  </header>`;
}
function heroArt() {
  return `<div class="hero-art" aria-hidden="true">
    <div class="sun-stamp"><span>读<br>透</span><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="24" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2.2 4.5"/></svg></div>
    <span class="float-star star-a">${icon('spark', 28)}</span><span class="float-star star-b">${icon('spark', 19)}</span>
    <div class="word-card card-back"><div class="mini-top"><span class="mini-tag">02</span><span>读 · 长难句</span></div><div class="diagram"><span class="d-sub">The curious</span><span class="d-verb">student</span><span class="d-verb">solved</span><span class="d-obj">the problem.</span></div><div class="mini-lines"><i></i><i></i><i></i></div></div>
    <div class="word-card card-front">
      <div class="mini-top"><span class="mini-tag">点一下</span><span>就懂了</span><svg width="31" height="24" viewBox="0 0 31 24" fill="none"><path d="M3 18C9 8 21 7 26 15m0 0-7-2m7 2-1-8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
      <div class="show-word">curious</div><div class="show-phon">/ˈkjʊəriəs/ <span class="mini-pos">adj. 好奇的</span></div>
      <div class="show-rule"></div><div class="show-label">小小词族</div><div class="show-rel"><span>curiously</span><span>curiosity</span><span class="rel-dot"></span></div>
      <span class="card-pin"></span><span class="scribble">try it!</span>
    </div>
    <div class="art-caption"><span class="cap-line"></span><span>一词一句，慢慢读懂。</span></div>
  </div>`;
}
function renderHome() {
  const draft = (() => { try { return localStorage.getItem(DRAFT) || ''; } catch { return ''; } })();
  app.innerHTML = `${pageHeader()}
  <main class="home">
    <section class="hero">
      <div class="hero-copy">
        <div class="eyebrow"><span class="eyebrow-dot"></span>你的随身精读本<span class="eyebrow-en">CIJIAN READER</span></div>
        <h1>把一篇英语，<br><span class="marker-wrap">读透一点<svg viewBox="0 0 326 24" preserveAspectRatio="none" aria-hidden="true"><path d="M5 14C66 3 179 3 319 13" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round"/></svg></span>。</h1>
        <p class="lede">粘贴你的阅读理解，点词看释义，拆开每一句。<br class="desktop-only">把今天背过的词，读成明天的语感。</p>
        <div class="feature-list" aria-label="主要功能">
          <span>${icon('sun', 17)}点词知义</span><span>${icon('sentence', 17)}句式拆解</span><span>${icon('feather', 17)}专注纸感</span>
        </div>
      </div>
      ${heroArt()}
      <section class="paste-card" aria-label="粘贴文章">
        <div class="paste-top"><div><span class="kicker">START HERE</span><h2>今天想读什么？</h2></div><div class="parse-status"><span class="online-dot"></span>${icon('check', 13)} 浏览器内解析</div></div>
        <div class="editor-wrap">
          <label for="article-input" class="sr-only">粘贴英语文章或题目</label>
          <textarea id="article-input" spellcheck="false" autocomplete="off" placeholder="把生成的阅读理解粘贴到这里&#10;英语文章、七选五、十选十都可以…" maxlength="60000">${esc(draft)}</textarea>
          <div class="editor-corner">ENGLISH IN.<br>CLARITY OUT.</div>
        </div>
        <div class="paste-meta"><button class="text-btn" data-action="clear-draft">${icon('trash', 15)}<span>清空</span></button><span id="char-count">${draft.length.toLocaleString()} 字符</span></div>
        <div class="paste-actions">
          <button class="primary-btn" type="button" data-action="analyze"><span>开始精读</span>${icon('arrow', 21)}</button>
          <button class="sample-btn" type="button" data-action="sample">${icon('seed', 18)}<span>没有文章？读一篇示例</span>${icon('arrowUpRight', 16)}</button>
        </div>
        <div class="privacy-note">${icon('book', 15)}<span>专注模式，文章只在设备上解析和保存。</span></div>
      </section>
    </section>
    <section class="how" aria-label="使用方式">
      <div class="how-intro"><span class="kicker">A SMALL RITUAL</span><h2>每天一篇，就这样读。</h2></div>
      <div class="how-steps">
        <div class="how-item"><span class="step-no">01</span><div><h3>贴进来</h3><p>复制 AI 生成的阅读题，保留原文和选项。</p></div></div>
        <div class="how-arrow">${icon('arrow', 21)}</div>
        <div class="how-item"><span class="step-no">02</span><div><h3>点一点</h3><p>每个词都能点。看词义、词形和少量近反义词。</p></div></div>
        <div class="how-arrow">${icon('arrow', 21)}</div>
        <div class="how-item"><span class="step-no">03</span><div><h3>读通透</h3><p>切到句式视图，看见谁在做什么，修饰谁。</p></div></div>
      </div>
    </section>
  </main>
  <footer class="home-foot"><span>${logo()}</span><span>读得慢一点，记得久一点。 <i>·</i> 无需注册，数据留在本机。</span></footer>`;
  bindDraft();
}
function bindDraft() {
  const ta = $('#article-input'); if (!ta) return;
  const update = () => {
    const c = $('#char-count'); if (c) c.textContent = `${ta.value.length.toLocaleString()} 字符`;
    try { localStorage.setItem(DRAFT, ta.value); } catch {}
    const b = $('[data-action="clear-draft"]'); if (b) b.parentElement.classList.toggle('has-draft', ta.value.length > 0);
  };
  ta.addEventListener('input', update); update();
  // Auto-grow within reason so the composer feels like paper.
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(Math.max(ta.scrollHeight, 172), 420) + 'px'; };
  ta.addEventListener('input', fit); requestAnimationFrame(fit);
}
function titleFrom(text) {
  const first = text.trim().split('\n').find((x) => x.trim().length > 2)?.trim() || '今日精读';
  return first.length <= 56 ? first.replace(/[。.!?]+$/, '') : first.slice(0, 34).trimEnd() + '…';
}
function startAnalysis(text, id = state.currentId, savedTitle = '') {
  if (!text || !text.trim()) { toast('先粘贴一篇英语文章'); return; }
  if (state.busy) return;
  state.busy = true;
  const btn = $('[data-action="analyze"]');
  if (btn) { btn.classList.add('loading'); btn.querySelector('span').textContent = '正在读懂这篇文章…'; }
  // Yield once so the press state and progress copy are painted before local parsing.
  requestAnimationFrame(() => setTimeout(() => {
    try {
      const result = analyze(text);
      state.analysis = result; state.title = savedTitle || titleFrom(text); state.currentId = id || 'r' + Date.now(); state.selectedId = null; state.lookup = null; state.related = null; state.sheetOpen = false; state.history = []; state.mode = 'words'; state.showAllDefs = false; state.highlightRole = null; state.lookupError = ''; state.lookupLoading = false; state.activeSentence = null; state.activeClause = 0; state.panelMode = 'word'; state.focusSentence = null;
      state.translation = { loaded: false, panels: {}, hover: null, pinned: null }; state.previousMode = 'words';
      try { localStorage.setItem(DRAFT, text); } catch {}
      go('reader');
      toast(`解析完成 · ${result.wordCount} 个词，${result.sentences.length} 个句子`);
    } catch (error) {
      toast(error.message || '这段文字暂时没读懂，请检查后重试');
      if (btn) { btn.classList.remove('loading'); btn.querySelector('span').textContent = '开始精读'; }
    } finally { state.busy = false; }
  }, 50));
}
function go(view, push = true) {
  if (view !== 'home' && view !== 'library' && view !== 'reader') view = 'home';
  state.view = view;
  if (push) history.pushState({ view }, '', '#' + view);
  closeClinicIfOpen();
  if (view === 'home') renderHome(); else if (view === 'library') renderLibrary(); else renderReader();
  if (view !== 'reader') window.scrollTo({ top: 0, behavior: 'instant' });
}
window.addEventListener('resize', dismissTextPop);
window.addEventListener('scroll', (e) => { if (textPop && (e.target === document || (e.target instanceof Element && !e.target.closest('.word-pop, .sentence-clinic')))) dismissTextPop(); }, true);
window.addEventListener('popstate', (e) => { const v = e.state?.view || location.hash.replace('#','') || 'home'; if (v === 'reader' && !state.analysis) go('home', false); else { state.view = v; if (v === 'home') renderHome(); else if (v === 'library') renderLibrary(); else renderReader(); } if (v === 'reader') window.scrollTo({ top: 0, behavior: 'instant' }); });
function renderLibrary() {
  const rows = state.saved.map((a) => {
    const d = a.savedAt ? new Date(a.savedAt) : new Date();
    const date = `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
    const words = a.text.trim().split(/\s+/).filter((x) => /[A-Za-z]/.test(x)).length;
    return `<article class="lib-row">
      <div class="lib-index">${String(a.letter || 'R').toUpperCase()}</div>
      <button class="lib-main" data-action="open-saved" data-id="${esc(a.id)}"><h3>${esc(a.title || '未命名精读')}</h3><div class="lib-meta"><span>${a.isSample ? '示例文章' : '我的精读'}</span><i></i><span>${words} 词</span><i></i><span>${date}</span></div><p>${esc(a.text.trim().slice(0, 98).replace(/\s+/g, ' '))}${a.text.trim().length > 98 ? '…' : ''}</p></button>
      <button class="icon-btn lib-del" data-action="delete-saved" data-id="${esc(a.id)}" aria-label="从精读本移除 ${esc(a.title)}">${icon('trash', 18)}</button>
    </article>`;
  }).join('');
  app.innerHTML = `${pageHeader()}<main class="library-page">
    <section class="lib-head"><div><div class="eyebrow"><span class="eyebrow-dot"></span>MY READING SHELF</div><h1>我的精读本<span class="title-dot">.</span></h1><p>把喜欢的文章留在这里，想重读时，随时回来。</p></div><button class="primary-btn compact" data-action="home"><span>读一篇新的</span>${icon('plus', 19)}</button></section>
    ${state.saved.length ? `<div class="lib-list">${rows}</div>` : `<section class="lib-empty"><div class="empty-illo">${icon('feather', 46)}<span>${icon('spark', 22)}</span></div><h2>你的精读本，还在等第一篇。</h2><p>还没有收藏文章。去精读一篇，然后点右上角的「收藏」。</p><button class="primary-btn compact" data-action="sample"><span>先读示例文章</span>${icon('arrow', 19)}</button></section>`}
    <footer class="lib-foot"><button class="text-btn" data-action="settings">${icon('cloud', 16)}<span>在线补查设置</span></button><span>共 ${state.saved.length} 篇 · 仅保存在这台设备 · 清除浏览器数据会同步清空</span></footer>
  </main>`;
}
function renderReader() {
  if (!state.analysis) { go('home', false); return; }
  const a = state.analysis;
  const paragraphs = paragraphsOf(a);
  const body = state.mode === 'reading' ? readingHtml(paragraphs) : paragraphs.map((p) => `<p class="reading-line">${p.sentences.map((s) => tokenizedSentence(s, state.mode)).join(' ')}</p>`).join('');
  app.innerHTML = `${pageHeader('reader')}
    <div class="reader-progress" aria-hidden="true"><i></i></div>
    <main class="reader-layout">
      <div class="reader-main">
        <div class="reader-intro"><div class="reader-kicker"><button class="text-btn back-home" data-action="home">${icon('arrowLeft', 16)} 回到首页</button><span class="slash">/</span><span>今日精读</span></div><h1>${esc(state.title)}</h1><div class="reader-stats"><span>${a.wordCount} 个词</span><span>${a.sentences.length} 个句子</span><span>约 ${a.minutes} 分钟</span><span class="parsed-chip">${icon('check', 13)} 已完成解析</span></div></div>
        <div class="reader-toolbar">
          <div class="segmented" role="group" aria-label="阅读视图">
            <button class="seg-btn ${state.mode === 'words' ? 'active' : ''}" data-action="set-mode" data-mode="words" aria-pressed="${state.mode === 'words'}">${icon('book', 17)}<span>点词</span></button>
            <button class="seg-btn ${state.mode === 'grammar' ? 'active' : ''}" data-action="set-mode" data-mode="grammar" aria-pressed="${state.mode === 'grammar'}">${icon('sentence', 17)}<span>句式</span></button>
            <button class="seg-btn ${state.mode === 'reading' ? 'active' : ''}" data-action="set-mode" data-mode="reading" aria-pressed="${state.mode === 'reading'}">${icon('translate', 17)}<span>对照</span></button>
          </div>
          <div class="tool-hint"><span class="hint-pulse"></span>${state.mode === 'words' ? '轻点任意单词，查看释义与词族' : state.mode === 'grammar' ? '先选一个句子，再看它的结构拆解' : '中英对照，整句、整段、全文随时翻'}</div>
          <button class="icon-btn tool-copy" data-action="copy-text" aria-label="复制原文" title="复制原文">${icon('copy', 19)}</button>
        </div>
        <div id="legend-slot">${state.mode === 'grammar' ? legendHtml() : state.mode === 'reading' ? readingLegendHtml() : ''}</div>
        <article class="paper" aria-label="文章内容" data-reading-view="${state.mode === 'reading' ? 'bilingual' : 'original'}"><div class="paper-folio"><span>CIJIAN · CLOSE READING</span><span>VOL. ${String(a.sentences.length).padStart(2,'0')}</span></div><div class="reading-body" data-mode="${state.mode}">${body}</div>
          <div class="paper-bottom"><span class="paper-ornament">${icon('spark', 15)}</span><span>${state.mode === 'words' ? '点词看义，读懂每个细节。' : state.mode === 'grammar' ? '先找主干，再看修饰。' : '读懂原文，也读懂它的中文。'}</span><span class="paper-ornament">${icon('spark', 15)}</span></div>
        </article>
        <section id="grammar-cards" class="grammar-cards" ${state.mode !== 'grammar' ? 'hidden' : ''}>${state.mode === 'grammar' ? grammarCardsHtml() : ''}</section>
        <div class="reader-end"><div><span class="kicker">ONE READING AT A TIME</span><p>这一篇，读完了吗？</p></div><div class="end-actions"><button class="outline-btn" type="button" data-action="copy-text">${icon('copy', 17)}<span>复制原文</span></button><button class="outline-btn" type="button" data-action="save-current">${icon(state.saved.some((x) => x.id === state.currentId) ? 'check' : 'save', 17)}<span>${state.saved.some((x) => x.id === state.currentId) ? '已收藏' : '收藏这篇'}</span></button><button class="dark-btn" type="button" data-action="sample"><span>换一篇读</span>${icon('arrow', 18)}</button></div></div>
      </div>
      <aside class="word-dock" id="word-dock" aria-label="单词释义">
        <div class="dock-head"><span>${icon('spark', 15)} 词间小注</span><button class="icon-btn dock-close desktop-hidden" data-action="close-sheet" aria-label="关闭释义卡片">${icon('x', 20)}</button></div>
        <div id="word-panel">${panelHtml()}</div>
      </aside>
      <div class="sheet-scrim ${state.sheetOpen ? 'show' : ''}" data-action="close-sheet" aria-hidden="true"></div>
    </main>`;
  requestAnimationFrame(() => { if (state.selectedId != null) markSelected(state.selectedId); });
}
function tokenizedSentence(s, mode) {
  let out = '', last = s.start;
  for (const t of s.tokens) {
    if (t.start > last) out += ' ';
    const classes = ['token', t.isWord ? 'word' : 'punct'];
    if (mode === 'grammar' && t.role && t.roleLabel) { classes.push('has-role'); classes.push('role-' + t.role); }
    if (mode === 'grammar' && state.highlightRole && t.role !== state.highlightRole) classes.push('dimmed');
    out += `<button type="button" class="${classes.join(' ')}" style="--rc:${ROLES[t.role]?.color || '#888'}" data-token="${t.id}" aria-pressed="false" ${mode === 'grammar' && t.roleLabel ? `title="${esc(t.roleLabel)}"` : ''}>${esc(t.raw)}</button>`;
    last = t.start + t.raw.length;
  }
  return `<span class="sentence-unit" data-sentence-unit="${s.index}">${mode === 'grammar' ? `<button type="button" class="sentence-pick ${state.activeSentence === s.index ? 'active' : ''}" data-action="open-clinic" data-sentence="${s.index}" aria-label="单独精析第 ${s.index} 句" title="点这里拆开第 ${s.index} 句" aria-pressed="${state.activeSentence === s.index}">${String(s.index).padStart(2,'0')}</button>` : ''}<span class="sentence ${mode === 'grammar' ? 'sentence-focusable' : ''} ${mode === 'grammar' && state.activeSentence === s.index ? 'current' : ''}" data-sentence="${s.index}" data-action="${mode === 'grammar' ? 'open-clinic' : ''}">${out}</span></span>`;
}
function legendHtml() {
  const list = ['subject','predicate','object','predicative','comp','adverbial','attributive','nonfinite','connector'];
  return `<div class="legend"><span class="legend-title">${icon('eye', 16)} 句子成分</span>${list.map((r) => `<button class="legend-chip ${state.highlightRole === r ? 'active' : ''}" data-action="highlight-role" data-role="${r}" aria-pressed="${state.highlightRole === r}" style="--rc:${ROLES[r].color}"><i></i>${ROLES[r].label}</button>`).join('')}<span class="legend-tip">点颜色可只看某一种成分</span></div>`;
}
function sentenceChips(c) {
  const parts = (c.components || []).filter((x) => !x.clause);
  return parts.length ? `<div class="structure-chips">${parts.map((x) => `<button type="button" class="structure-chip" style="--rc:${ROLES[x.role]?.color || '#777'};--soft:${ROLES[x.role]?.soft || '#eee'}" data-action="local-highlight" data-role="${x.role}" data-ids="${x.ids.slice(0,24).join(',')}" title="点这组成分，在当前句内高亮"><b>${esc(x.label)}</b><span>${esc(x.text)}</span></button>`).join('')}</div>` : '';
}
function tr(kind, index) { return state.translation?.panels?.[kind + ':' + index] || null; }
function setTr(kind, index, patch) {
  if (!state.translation) state.translation = { loaded: true, panels: {}, hover: null, pinned: null };
  const key = kind + ':' + index;
  state.translation.panels[key] = { ...(state.translation.panels[key] || {}), ...patch };
  return state.translation.panels[key];
}
function readingLegendHtml() {
  return `<div class="legend reading-key"><span class="legend-title">${icon('layers', 16)} 三层翻译</span><span class="reading-key-item"><i class="key-dot key-sentence"></i>点英文句子 <b>看整句</b></span><span class="reading-key-item"><i class="key-dot key-paragraph"></i>点中文段落 <b>看整段</b></span><span class="reading-key-item"><i class="key-dot key-article"></i>顶部 <b>看全文</b></span><span class="legend-tip">译文按需联网，成功后暂存在本机</span></div>`;
}
function readingHtml(paragraphs) {
  const article = tr('article', 0);
  return `<div class="bilingual">
    <div class="translation-bar">
      <div><span class="kicker">READ IN TWO LANGUAGES</span><h2>读懂每一句，也读懂整篇。</h2><p>有色底纹直接对应主语、谓语、宾语等成分。点英文句子看整句中文，点整段或全文按钮获取对应译文。</p></div>
      <button type="button" class="trans-article-btn ${article?.status === 'done' ? 'done' : ''}" data-action="translate-article">${article?.status === 'loading' ? '<i class="spinner"></i> 正在翻译全文…' : article?.status === 'done' ? `${icon('check', 16)} 全文译文已就绪` : `${icon('layers', 17)} 翻译全文`}</button>
    </div>
    <div class="bilingual-body">${paragraphs.map((p) => paragraphHtml(p)).join('')}</div>
    ${article?.status === 'done' ? `<section class="article-translation" aria-label="全文翻译"><div class="article-translation-head"><div><span class="kicker">FULL TRANSLATION</span><h3>全文译文</h3></div><button type="button" class="text-btn" data-action="copy-translation" data-kind="article" data-index="0">${icon('copy', 15)} 复制全文译文</button></div><div class="article-translation-body">${article.translated.split(/\n+/).filter((x) => x.trim()).map((p) => `<p>${esc(p)}</p>`).join('')}</div><p class="translation-origin">${icon('spark', 13)} ${esc(article.origin || '在线翻译')} · 机器初译，请对照原文核对。</p></section>` : article?.status === 'error' ? `<div class="translation-error" role="status"><span>${icon('info', 16)} ${esc(article.error || '全文翻译暂时没成功，请稍后再试。')}</span><button type="button" class="outline-btn small" data-action="translate-article">重试全文翻译</button></div>` : ''}
    <p class="translation-foot">${icon('info', 14)} 英文和词义在浏览器内解析；中文译文来自免费在线翻译服务，仅点击时发送对应片段。</p>
  </div>`;
}
function paragraphHtml(p) {
  const pIndex = p.sentences[0]?.index ?? 0;
  const pt = tr('paragraph', pIndex);
  return `<section class="bilingual-para" data-bilingual-para="${pIndex}">
    <div class="bilingual-source">${p.sentences.map((s) => bilingualSentenceHtml(s)).join(' ')}</div>
    <button type="button" class="paragraph-translation ${pt?.status === 'done' ? 'done' : ''}" data-action="translate-paragraph" data-paragraph="${pIndex}" aria-expanded="${pt?.status === 'done'}">
      <span class="para-trans-label">${pt?.status === 'loading' ? '<i class="spinner"></i> 正在翻译这一段…' : pt?.status === 'done' ? `整段译文 · ${p.sentences.length} 句` : pt?.status === 'error' ? '整段翻译失败，点此重试' : `${icon('paragraph', 15)} 点这里翻译整段`}</span>
      ${pt?.status === 'done' ? `<span class="para-translation-text">${esc(pt.translated)}</span>` : ''}
    </button>
    ${pt?.status === 'error' ? `<p class="inline-trans-error" role="status">${esc(pt.error || '暂时没有拿到译文')} <button type="button" class="retry-inline" data-action="translate-paragraph" data-paragraph="${pIndex}">${icon('rotate', 12)} 重试</button></p>` : ''}
  </section>`;
}
function bilingualSentenceHtml(s) {
  const tt = tr('sentence', s.index);
  return `<span class="bilingual-sentence-wrap">
    <span class="grammar-sentence-wrap-inline"><span class="grammar-sentence ${tt?.status === 'done' ? 'translated' : ''}" data-action="translate-sentence" data-sentence="${s.index}">${coloredWords(s.tokens, { roleFor: (t) => t.role || 'other', kind: 'sentence' })}</span><button type="button" class="sentence-trans-btn" data-action="translate-sentence" data-sentence="${s.index}" aria-label="翻译第 ${s.index} 句" title="翻译这一句">${icon('translate', 13)}</button></span>
    ${tt?.status === 'loading' ? `<span class="sentence-translation loading" role="status"><i class="spinner"></i> 正在翻译这一句…</span>` : tt?.status === 'done' ? `<span class="sentence-translation" role="status">${esc(tt.translated)}</span>` : tt?.status === 'error' ? `<span class="sentence-translation error" role="status">${esc(tt.error || '这一句暂时没有翻译成功')} <button type="button" class="retry-inline" data-action="translate-sentence" data-sentence="${s.index}">${icon('rotate', 12)} 重试</button></span>` : ''}
  </span>`;
}
function sentenceTranslationBlock(s) {
  const tt = tr('sentence', s.index);
  if (!tt) return `<div class="sentence-trans-card idle"><p>整句中文译文会显示在这里，可用它核对词义和从句意思。</p><button type="button" class="primary-btn compact trans-button" data-action="translate-sentence" data-sentence="${s.index}">${icon('translate', 17)} 翻译这一句</button><span class="trans-privacy">仅翻译这一句 · 联网获取 · 成功后自动保存</span></div>`;
  return `<div class="sentence-trans-card ${tt.status}" aria-live="polite">
    <div class="sentence-trans-head"><span>${icon('translate', 14)} 整句翻译</span>${tt.status === 'done' ? `<small>${esc(tt.origin || '在线翻译')}</small>` : ''}</div>
    ${tt.status === 'loading' ? `<p class="trans-loading"><i class="spinner"></i> 正在翻译整句，请稍候…</p>` : tt.status === 'error' ? `<p class="trans-failed">${esc(tt.error || '这次没翻成功，请稍后重试。')}</p><button type="button" class="outline-btn small" data-action="translate-sentence" data-sentence="${s.index}">${icon('rotate', 15)} 重试这一句</button>` : `<p class="sentence-trans-text">${esc(tt.translated)}</p><div class="sentence-trans-actions"><span>参考译文，请对照原句核对。</span><button type="button" class="text-btn" data-action="copy-translation" data-kind="sentence" data-index="${s.index}">${icon('copy', 14)} 复制译文</button></div>`}
  </div>`;
}
function coloredSentenceControls(s, kind) {
  const roles = roleForTokens(s);
  return `<div class="grammar-sentence-panel" data-grammar-sentence="${kind}-${s.index}">${coloredWords(s.tokens, { roleFor: (t) => roles.get(t.id) || t.role || 'other', kind })}</div>`;
}
function coloredSlice(s, c, kind) {
  const tokens = s.tokens.filter((t) => t.index >= c.start && t.index < c.end);
  const roles = roleForTokens(s);
  return coloredWords(tokens, { roleFor: (t) => roles.get(t.id) || t.role || 'other', kind });
}
function grammarCardsHtml() {
  return `<div class="clinic-head"><div><span class="kicker">SENTENCE BY SENTENCE</span><h2>一句一句，拆开看。</h2></div><span class="clinic-count">${state.analysis.sentences.length} 句 · 点选精析</span></div>` + state.analysis.sentences.map((s) => {
    const open = state.activeSentence === s.index;
    const subordinate = (s.clauses || []).filter((c) => !['主句','并列分句'].includes(c.type));
    return `<article class="sentence-row ${open ? 'open' : ''}" data-sentence-row="${s.index}" style="--tone:${s.type === '简单句' ? 'var(--leaf)' : s.type === '疑问句' || s.type === '祈使句' ? 'var(--orange)' : 'var(--berry)'}">
      <button type="button" class="sentence-toggle" data-action="open-sentences" data-sentence="${s.index}" aria-expanded="${open}" aria-controls="sentence-detail-${s.index}">
        <span class="sentence-no">${String(s.index).padStart(2,'0')}</span>
        <span class="sentence-summary"><span class="sentence-tag">${esc(s.type)}${subordinate.length ? `<i>含 ${esc([...new Set(subordinate.map((c) => c.type))].slice(0,2).join('、'))}</i>` : ''}</span><span class="sentence-preview">${esc(s.raw.slice(0,72))}${s.raw.length > 72 ? '…' : ''}</span></span>
        <span class="sentence-chevron">${icon('chevron', 18)}</span>
      </button>
      ${open ? `<div class="sentence-detail" id="sentence-detail-${s.index}">
        ${sentenceTranslationBlock(s)}
        <div class="clinic-detail-original"><span>原句 · 点任意色块，在本句高亮</span>${coloredSentenceControls(s, 'detail')}</div>
        <div class="clause-map" aria-label="分句结构">${s.clauses.map((c, ci) => `<button type="button" class="clause-chip ${state.activeClause === ci ? 'active' : ''}" data-action="select-clause" data-clause="${ci}" aria-pressed="${state.activeClause === ci}"><i>${ci + 1}</i><span>${esc(c.type)}</span>${c.role === 'main' ? '' : `<small>在${c.type.includes('从句')?'主句':'句中'}中：${clauseUse(c)}</small>`}</button>`).join('<span class="clause-plus">＋</span>')}</div>
        ${s.clauses.map((c, ci) => `<section class="clause-breakdown ${state.activeClause === ci ? 'focus' : ''}" data-clause-block="${ci}">
          <div class="breakdown-head"><span class="breakdown-no">分句 ${ci + 1}</span><b>${esc(c.type)}</b>${c.role !== 'main' ? `<em>${esc(clauseUse(c))}</em>` : ''}</div>
          <div class="breakdown-text">${coloredSlice(s, c, 'detail')}</div>
          ${c.guide ? `<p class="breakdown-guide"><span>${icon('spark', 14)} 引导词</span>${esc(c.guide)}</p>` : ''}
          ${sentenceChips(c) || `<p class="fragment-note">该片段没有可独立拆出的完整成分。</p>`}
          ${c.note ? `<p class="clause-explain">${esc(c.note)}</p>` : ''}
        </section>`).join('')}
        <div class="clause-legend"><b>怎么读这张图</b><span>色块上的字 = 句中成分；点色块或原句里的单词，只在当前句与当前面板内高亮。</span></div>
        ${s.notes.filter((n) => n.label !== '提示').map((n) => `<p class="syntax-note"><b>${esc(n.label)}</b>${esc(n.text)}</p>`).join('')}
        <div class="detail-actions"><button type="button" class="outline-btn small" data-action="open-clinic" data-sentence="${s.index}">${icon('expand', 16)} 精析这一句</button><button type="button" class="text-btn" data-action="close-sentence">收起这句</button></div>
      </div>` : ''}
    </article>`;
  }).join('') + `<p class="grammar-disclaimer">${icon('info', 15)}<span>成分与从句由本地规则自动推断；省略、倒装和多义结构可能存在不同理解，请结合语境核对。中文译文为机器参考，以原文为准。</span></p>`;
}
function clauseUse(c) {
  return ({'状语从句':'作状语，修饰主句谓语或全句','时间状语从句':'作时间状语，修饰主句动作','地点状语从句':'作地点状语，说明动作发生的位置','让步状语从句':'作让步状语，表示“虽然 / 尽管”','原因状语从句':'作原因状语，说明主句动作的原因','条件状语从句':'作条件状语，说明动作发生的条件','目的状语从句':'作目的状语，说明动作的目的','结果状语从句':'作结果状语，说明动作产生的结果','比较状语从句':'作比较状语，引出比较对象','主语从句':'整体作主语，主句谓语与整个从句搭配','宾语从句':'整体作宾语，可作动词宾语或介词宾语','表语从句':'位于系动词后，说明主语的内容','定语从句':'修饰前面的名词或代词，说明“哪一个 / 什么样的”','定语从句（省略关系代词）':'修饰前面的名词；关系代词已省略','同位语从句':'解释前面抽象名词的具体内容'})[c.type] || (c.role === 'main' ? '' : '作从句成分');
}
function clauseSlice(s, c) {
  const raw = s.raw;
  let a = c.start ?? 0, b = s.tokens[Math.min(c.end ?? s.tokens.length, s.tokens.length) - 1];
  let startOffset = s.tokens[a]?.start ?? s.start, endOffset = b ? b.start + b.raw.length : s.start + raw.length;
  return raw.slice(Math.max(0, startOffset - s.start), Math.max(0, endOffset - s.start)).trim();
}
function closeClinicIfOpen() { $('#clinic-root')?.remove(); document.body.classList.remove('clinic-visible'); state.focusSentence = null; state.translation.activeWord = null; state.translation.hover = null; window.__clinicOpen = false; }
function renderReaderMode() {
  if (state.mode === 'reading') { renderReader(); return; }
  document.querySelectorAll('.seg-btn').forEach((b) => { const active = b.dataset.mode === state.mode; b.classList.toggle('active', active); b.setAttribute('aria-pressed', String(active)); });
  const a = state.analysis;
  const body = $('.reading-body');
  body.dataset.mode = state.mode;
  // Rebuild only the tokens, keeping the same sentence architecture.
  for (const s of a.sentences) { const el = body.querySelector(`.sentence-unit[data-sentence-unit="${s.index}"]`); if (el) el.outerHTML = tokenizedSentence(s, state.mode); }
  $('#legend-slot').innerHTML = state.mode === 'grammar' ? legendHtml() : '';
  $('#grammar-cards').hidden = state.mode !== 'grammar';
  if (state.mode === 'grammar') { $('#grammar-cards').innerHTML = grammarCardsHtml(); $('#legend-slot').insertAdjacentHTML('beforeend', `<p class="grammar-guide"><b>怎么拆？</b> 点正文任意一句或下方句卡，选中的句子会单独显示结构详解。</p>`); }
  $('.tool-hint').innerHTML = `<span class="hint-pulse"></span>${state.mode === 'words' ? '轻点任意单词，查看释义与词族' : '先选一个句子，再看它的结构拆解'}`;
  $('.paper-bottom').innerHTML = `<span class="paper-ornament">${icon('spark', 15)}</span><span>${state.mode === 'words' ? '点词看义，读懂每个细节。' : state.mode === 'grammar' ? '先找主干，再看修饰。' : '读懂原文，也读懂它的中文。'}</span><span class="paper-ornament">${icon('spark', 15)}</span>`;
  for (const t of a.tokens) { if (t.roleGroup && state.selectedId === t.id) markSelected(t.id); }
  if (state.selectedId != null) markSelected(state.selectedId);
}
function markSelected(id) {
  document.querySelectorAll('.token.selected').forEach((el) => { el.classList.remove('selected'); el.setAttribute('aria-pressed', 'false'); });
  document.querySelectorAll(`.token[data-token="${id}"]`).forEach((el) => { el.classList.add('selected'); el.setAttribute('aria-pressed', 'true'); });
}
function closeSheet() {
  state.sheetOpen = false;
  const dock = $('#word-dock'); if (dock) dock.classList.remove('open');
  const scrim = $('.sheet-scrim'); if (scrim) scrim.classList.remove('show');
  document.body.classList.remove('sheet-visible');
  document.querySelectorAll('.token.selected').forEach((el) => { el.classList.remove('selected'); el.setAttribute('aria-pressed', 'false'); });
  state.selectedId = null;
}
function openSheetMobile() {
  if (!state.sheetOpen) return;
  if (!matchMedia('(max-width: 960px)').matches) return;
  const dock = $('#word-dock'); if (!dock) return;
  dock.classList.add('open');
  document.body.classList.add('sheet-visible');
  $('.sheet-scrim')?.classList.add('show');
  // Keep the chosen word visible above the bottom sheet without jumping the page unnecessarily.
  if (matchMedia('(max-width: 960px)').matches) {
    const el = document.querySelector(`.token[data-token="${state.selectedId}"]`);
    const rect = el?.getBoundingClientRect();
    if (rect && rect.bottom > window.innerHeight - Math.min(window.innerHeight * 0.58, 520) - 24) {
      window.scrollBy({ top: rect.bottom - (window.innerHeight - Math.min(window.innerHeight * 0.58, 520)) + 90, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  }
}
function pulse(id) { const el = document.querySelector(`.token[data-token="${id}"]`); if (!el) return; el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1300); }
function openSentence(n) {
  dismissTextPop();
  const i = state.analysis.sentences.findIndex((s) => s.index === n); if (i < 0) return;
  if (state.activeSentence === n) { state.activeSentence = null; renderReaderMode(); return; }
  state.activeSentence = n; state.activeClause = 0;
  renderReaderMode();
  const row = document.querySelector(`.sentence-toggle[data-sentence="${n}"]`);
  row?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block:'center' });
}
function highlightSentence(n) {
  document.querySelectorAll('.sentence.current').forEach(x => x.classList.remove('current'));
  document.querySelectorAll('.sentence-pick').forEach(b => { const on = Number(b.dataset.sentence) === n; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
}
function flashTokens(ids) {
  ids = ids.filter((_,i) => i < 80).map(Number);
  document.querySelectorAll('.token.flash').forEach(x => x.classList.remove('flash'));
  ids.forEach((id) => document.querySelector(`.token[data-token="${id}"]`)?.classList.add('flash'));
  const first = document.querySelector(`.token[data-token="${ids[0]}"]`); first?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block:'center' });
  setTimeout(() => ids.forEach((id) => document.querySelector(`.token[data-token="${id}"]`)?.classList.remove('flash')), 1800);
}
function dismissTextPop() { closeTextPop(); document.querySelectorAll('.word-pop-anchor').forEach((x) => x.classList.remove('word-pop-anchor')); }
function openClinic(n) {
  dismissTextPop();
  const i = state.analysis.sentences.findIndex((s) => s.index === n); if (i < 0) return;
  state.focusSentence = n; state.activeSentence = n; state.activeClause = 0;
  if (state.sheetOpen) closeSheet();
  if (state.mode !== 'grammar') { state.mode = 'grammar'; renderReaderMode(); }
  highlightSentence(n);
  let root = $('#clinic-root'); if (!root) { root = document.createElement('div'); root.id = 'clinic-root'; document.body.append(root); }
  const s = state.analysis.sentences[i];
  const prev = i > 0 ? state.analysis.sentences[i - 1] : null, next = i + 1 < state.analysis.sentences.length ? state.analysis.sentences[i + 1] : null;
  const roles = roleForTokens(s);
  const chips = (c) => (c.components || []).filter(x => !x.clause).map(x => `<button type="button" class="clinic-token" style="--rc:${ROLES[x.role]?.color || '#777'};--soft:${ROLES[x.role]?.soft || '#eee'}" data-action="local-highlight" data-role="${x.role}" data-ids="${x.ids.join(',')}"><b>${esc(x.label)}</b><span>${esc(x.text)}</span></button>`).join('');
  root.innerHTML = `<div class="clinic-scrim" data-action="close-clinic"></div><aside class="sentence-clinic" role="dialog" aria-modal="true" aria-labelledby="clinic-title">
    <div class="clinic-top"><div><span class="kicker">SENTENCE CLINIC · ${String(s.index).padStart(2,'0')} / ${String(state.analysis.sentences.length).padStart(2,'0')}</span><h2 id="clinic-title">单句精析</h2></div><button class="icon-btn" data-action="close-clinic" aria-label="关闭单句精析">${icon('x', 20)}</button></div>
    <div class="clinic-scroll">
      <div class="clinic-type">${esc(s.type)}</div>
      ${sentenceTranslationBlock(s)}
      <div class="clinic-original-block"><span class="clinic-original-label">原句 · 点任意色词，在当前面板高亮</span><blockquote class="clinic-original">${coloredWords(s.tokens, { roleFor: (t) => roles.get(t.id) || t.role || 'other', kind: 'clinic' })}</blockquote></div>
      <div class="clinic-map"><span>先分句</span>${s.clauses.map((c, ci) => `<button type="button" class="clinic-node ${state.activeClause === ci ? 'active' : ''}" data-clinic-node="${ci}"><i>${String(ci + 1).padStart(2,'0')}</i><b>${esc(c.type)}</b>${c.role === 'main' ? '' : `<small>${esc(clauseUse(c))}</small>`}</button>`).join('<span class="clinic-arrow">→</span>')}</div>
      ${s.clauses.map((c, ci) => `<section class="clinic-section ${state.activeClause === ci ? 'focus' : ''}" data-clinic-block="${ci}">
        <div class="clinic-section-title"><span>${ci + 1}</span><h3>${esc(c.type)}</h3>${c.role === 'main' ? '<em>主干</em>' : `<em>${esc(clauseUse(c))}</em>`}</div>
        <div class="clinic-text">${coloredSlice(s, c, 'clinic')}</div>
        ${c.guide ? `<p class="clinic-guide"><span>${icon('spark', 14)} 引导词</span>${esc(c.guide)}</p>` : ''}
        <div class="clinic-tokens">${chips(c) || '<p class="fragment-note">这个片段没有可以单独拆出的成分。</p>'}</div>
        ${c.note ? `<p class="clinic-note">${esc(c.note)}</p>` : ''}
      </section>`).join('')}
      <section class="clinic-method"><b>这张图怎么看</b><p>先读每个分句，再看它充当什么。色块是<b>句子成分</b>（主语、谓语、宾语等）；<span>从句类型</span>是一个从句在整句里的<b>功能</b>。例如：宾语从句内部仍然可以有主语和谓语。</p><p>点原句里的词，就地看词义并高亮；点下方成分按钮，只在本面板标出同组词，不会跳回原文。</p></section>
      ${s.notes.map(n => `<p class="syntax-note"><b>${esc(n.label)}</b>${esc(n.text)}</p>`).join('')}
    </div>
    <div class="clinic-foot"><button class="outline-btn small" data-action="clinic-prev" ${prev ? '' : 'disabled'}>${icon('arrowLeft', 16)} 上一句</button><span>${String(s.index).padStart(2,'0')} / ${String(state.analysis.sentences.length).padStart(2,'0')}</span><button class="dark-btn small" data-action="clinic-next" ${next ? '' : 'disabled'}>下一句 ${icon('arrow', 16)}</button></div>
  </aside>`;
  if (!matchMedia('(max-width: 960px)').matches) { document.body.classList.add('clinic-visible'); }
  else { $('#word-dock')?.classList.remove('open'); document.board = false; }
  root.querySelectorAll('[data-clinic-node]').forEach((btn) => btn.addEventListener('click', () => focusClinicClause(Number(btn.dataset.clinicNode))));
  bindClinicHover(root);
  requestAnimationFrame(() => root.querySelector('[data-action="close-clinic"]')?.focus());
  clearTimeout(toastTimer); $('#toast')?.classList.remove('show');
  window.__clinicOpen = true;
}
function focusClinicClause(ci) {
  const root = $('#clinic-root'); if (!root) return; state.activeClause = ci;
  root.querySelectorAll('[data-clinic-node]').forEach((b) => b.classList.toggle('active', Number(b.dataset.clinicNode) === ci));
  root.querySelectorAll('[data-clinic-block]').forEach((b) => b.classList.toggle('focus', Number(b.dataset.clinicBlock) === ci));
  const row = document.querySelector(`.clause-chip[data-clause="${ci}"]`); if (row) { document.querySelectorAll('.clause-breakdown').forEach(x => x.classList.toggle('focus', Number(x.dataset.clauseBlock) === ci)); }
  const target = root.querySelector(`[data-clinic-block="${ci}"]`); target?.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block:'nearest'});
}
function bindClinicHover(root) {
  if (!root || root.dataset.hoverBound) return;
  root.dataset.hoverBound = 'true';
  const show = (e) => {
    const w = e.target.closest?.('.grammar-word');
    if (!w || !root.contains(w)) return;
    const role = [...w.classList].find((c) => c.startsWith('role-'))?.slice(5);
    if (!role || state.translation.hover === role) return;
    state.translation.hover = role;
    root.querySelectorAll('.clinic-token[data-role]').forEach((chip) => chip.classList.toggle('hover-match', chip.dataset.role === role));
  };
  const clear = (e) => {
    if (e.relatedTarget && root.contains(e.relatedTarget)) return;
    state.translation.hover = null;
    root.querySelectorAll('.clinic-token.hover-match').forEach((chip) => chip.classList.remove('hover-match'));
  };
  root.addEventListener('pointerover', show);
  root.addEventListener('pointerout', clear);
  root.addEventListener('focusin', show);
  root.addEventListener('focusout', clear);
}
function setTranslationPanel(kind, index, patch) {
  setTr(kind, index, patch);
  if (kind === 'article' && index === 0) {
    if (state.view === 'reader') { const top = window.scrollY; renderReader(); window.scrollTo({ top, behavior: 'instant' }); }
    return;
  }
  if (kind === 'paragraph') {
    const sec = document.querySelector(`.bilingual-para[data-bilingual-para="${index}"]`);
    if (sec) { const top = window.scrollY; sec.outerHTML = paragraphHtml(paragraphsOf(state.analysis).find((p) => p.sentences[0]?.index === Number(index))); window.scrollTo({ top, behavior: 'instant' }); }
    return;
  }
  // Sentence results appear wherever that sentence is currently open. Never
  // rerender the reader for a sentence request: no page scroll, no lost clinic.
  const tt = tr('sentence', index);
  const clinic = $('#clinic-root');
  if (clinic && Number(state.focusSentence) === Number(index)) {
    const slot = clinic.querySelector('.sentence-clinic .sentence-trans-card');
    if (slot) slot.outerHTML = sentenceTranslationBlock(state.analysis.sentences.find((s) => s.index === Number(index)));
    bindClinicHover(clinic);
  }
  const row = document.querySelector(`.sentence-row[data-sentence-row="${index}"]`);
  if (row?.classList.contains('open')) {
    const slot = row.querySelector('.sentence-trans-card');
    if (slot) {
      const tmp = document.createElement('template'); tmp.innerHTML = sentenceTranslationBlock(state.analysis.sentences.find((s) => s.index === Number(index)));
      slot.replaceWith(tmp.content.firstElementChild);
    }
  }
  if (state.mode === 'reading') {
    const sentence = state.analysis.sentences.find((s) => s.index === Number(index));
    if (sentence) { const wrap = [...document.querySelectorAll('.bilingual-sentence-wrap')].find((w) => w.querySelector('.grammar-sentence')?.dataset.sentence === String(index)); if (wrap) { const tmp = document.createElement('template'); tmp.innerHTML = bilingualSentenceHtml(sentence); wrap.replaceWith(tmp.content.firstElementChild); } }
  }
}
async function translatePassage(kind, index) {
  const a = state.analysis; if (!a) return;
  let source = '', label = '';
  if (kind === 'sentence') { const s = a.sentences.find((x) => x.index === Number(index)); if (!s) return; source = s.raw; label = `第 ${index} 句`; }
  else if (kind === 'paragraph') { const p = paragraphsOf(a).find((x) => x.sentences[0]?.index === Number(index)); if (!p) return; source = p.raw; label = '这一段'; }
  else { kind = 'article'; index = 0; source = a.text || a.sentences.map((s) => s.raw).join(' '); label = '全文'; }
  const cur = tr(kind, index);
  if (cur?.status === 'loading') return;
  if (cur?.status === 'done') { if (kind === 'article') document.querySelector('.article-translation')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' }); return; }
  const cached = kind === 'article' ? readCachedPassage(a.text || source) : readCachedPassage(source);
  if (cached) { setTranslationPanel(kind, index, { status: 'done', translated: cached.translated, origin: cached.origin, cached: true }); return; }
  dismissTextPop();
  setTranslationPanel(kind, index, { status: 'loading', error: '' });
  try {
    let res;
    if (kind === 'article') res = await translateArticle(paragraphsOf(a).map((p) => p.raw), { read: readCachedPassage });
    else res = await translateText(source);
    if (state.analysis !== a) return;
    cachePassage(kind === 'article' ? a.text || source : source, res);
    if (kind === 'article') { const groups = paragraphsOf(a), parts = res.translated.split(/\n{2,}/); groups.forEach((p, i) => { const pi = p.sentences[0]?.index ?? 0; if (parts[i]) setTr('paragraph', pi, { status:'done', translated:parts[i], origin:res.origin }); }); }
    setTranslationPanel(kind, index, { status: 'done', translated: res.translated, origin: res.origin });
  } catch (e) {
    if (state.analysis !== a) return;
    setTranslationPanel(kind, index, { status: 'error', error: e.message || '在线翻译暂时没响应，请稍后重试。' });
  }
}
let textPop = null;
function closeTextPop() { textPop?.remove(); textPop = null; }
function wordPopHtml(token, role) {
  const r = ROLES[role] || ROLES.other;
  const sub = token.role && token.role !== role && token.roleLabel ? token.roleLabel : '';
  const gloss = quickGloss(token.raw);
  return `<div class="word-pop-card" id="text-word-pop" role="dialog" aria-label="${esc(token.raw)} 的词义与成分"><div class="word-pop-head"><div><b>${esc(token.raw)}</b><span>${esc(r.label)}${sub ? ' · ' + esc(sub) : ''}</span></div><button type="button" class="icon-btn word-pop-close" data-action="close-word-pop" aria-label="关闭词义提示">${icon('x', 15)}</button></div>${gloss ? `<p>${esc(gloss)}</p>` : `<p class="word-pop-nogloss">本地词典未收录这个词；点「完整词义」可联网补查。</p>`}<div class="word-pop-foot"><span><i style="background:${r.color}"></i>${esc(r.desc)}</span><button type="button" class="text-btn" data-action="lookup-full" data-token-id="${token.id}">完整词义 ${icon('arrowUpRight', 12)}</button></div></div>`;
}
function openWordPop(token, role, anchor) {
  closeTextPop();
  const pop = document.createElement('div'); pop.className = 'word-pop'; pop.innerHTML = wordPopHtml(token, role);
  document.body.append(pop); textPop = pop;
  const rect = anchor.getBoundingClientRect(), pw = Math.min(324, innerWidth - 24), ph = pop.offsetHeight;
  let left = Math.min(Math.max(12, rect.left + rect.width / 2 - pw / 2), innerWidth - pw - 12);
  let top = rect.bottom + 9;
  if (top + ph > innerHeight - 10) top = Math.max(10, rect.top - ph - 9);
  pop.style.setProperty('--pop-left', left + 'px'); pop.style.setProperty('--pop-top', top + 'px');
  state.translation.activeWord = { id: token.id, role };
  document.querySelectorAll('.word-pop-anchor').forEach((x) => x.classList.remove('word-pop-anchor'));
  anchor.classList.add('word-pop-anchor');
  pop.querySelector('.word-pop-close')?.focus({ preventScroll: true });
}
async function localWordClick(btn) {
  // Clicking a word inside the standalone sentence analysis stays right there:
  // it highlights the word and the matching role chip, and opens a lightweight
  // in-place note. No reader rerender, no scrolling, no side/bottom dock.
  const token = state.analysis?.tokens[Number(btn.dataset.token)];
  if (!token) return;
  const kind = btn.dataset.kind || 'clinic';
  const scope = btn.closest(kind === 'clinic' ? '.sentence-clinic' : kind === 'detail' ? '.sentence-detail' : kind === 'large' ? '.large-sentence-panel' : kind === 'reading' ? '.bilingual-para' : kind === 'sentence' ? '.bilingual-sentence-wrap' : '.reading-body');
  const insideClinic = !!btn.closest('.sentence-clinic');
  const root = insideClinic ? $('#clinic-root') : scope;
  if (!root) return;
  const role = [...btn.classList].find((c) => c.startsWith('role-'))?.slice(5) || token.role || 'subject';
  const already = btn.dataset.localActive === 'true';
  // Only this panel changes. In the long bilingual view, the other paragraphs
  // and the other sentences in this paragraph keep their colors untouched.
  root.querySelectorAll('.local-selected,.local-focus,.local-linked,.word-pop-anchor').forEach((x) => { x.classList.remove('local-selected', 'local-focus', 'local-linked', 'word-pop-anchor'); delete x.dataset.localActive; });
  if (insideClinic) root.querySelectorAll('.clinic-token.selected-token,.clinic-token.hover-match').forEach((x) => x.classList.remove('selected-token', 'hover-match'));
  if (insideClinic && $('#clinic-root')) $('#clinic-root').classList.remove('filtering-role');
  // In whole-reading bilingual mode only the clicked sentence participates:
  if (kind === 'sentence') scope.querySelectorAll('.local-selected,.local-focus,.local-linked,.word-pop-anchor').forEach((x) => { x.classList.remove('local-selected', 'local-focus'); x.classList.remove('word-pop-anchor'); });
  dismissTextPop();
  if (already) return;
  // Standalone clinic and expanded detail: link words of the same role only
  // inside this sentence so the student can see all subjects/predicates at once.
  btn.classList.add('local-selected'); btn.dataset.localActive = 'true';
  const sameSentence = btn.closest('.clinic-original, .grammar-sentence-panel, .large-sentence-panel, .grammar-sentence');
  if (sameSentence) {
    sameSentence.querySelectorAll(`.grammar-word.role-${role}:not(.local-selected)`).forEach((x) => x.classList.add('local-focus'));
  }
  root.querySelectorAll(`.clinic-token[data-role="${role}"]`).forEach((x) => x.classList.add('selected-token'));
  openWordPop(token, role, btn);
}
function filterTranslationRole(role) {
  state.translation.hover = state.translation.hover === role ? null : role;
  document.querySelectorAll('.trans-legend-chip').forEach((b) => { const on = b.dataset.role === state.translation.hover; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); });
  document.querySelectorAll('.reading-body').forEach((b) => { b.classList.toggle('filtering-role', !!state.translation.hover); if (state.translation.hover) b.style.setProperty('--filter-role', state.translation.hover); else b.style.removeProperty('--filter-role'); });
  const root = $('#clinic-root'); if (root) { root.classList.toggle('filtering-role', !!state.translation.hover); if (state.translation.hover) root.style.setProperty('--filter-role', state.translation.hover); else root.style.removeProperty('--filter-role'); }
}
async function selectToken(id, { noScroll = false } = {}) {
  const token = state.analysis.tokens.find((t) => t.id === id); if (!token) return;
  if (state.selectedId === id && state.sheetOpen) { closeSheet(); return; }
  state.selectedId = id; state.sheetOpen = true; state.lookup = null; state.related = null; state.lookupError = ''; state.loading = false; state.showAllDefs = false;
  markSelected(id);
  if (!noScroll) openSheetMobile();
  const paint = () => renderPanel({ noScroll });
  const key = token.key;
  if (!token.isWord) { paint(); return; }
  if (CONTRACTIONS[key]) { paint(); return; }
  const local = lookupLocal(key);
  if (local) {
    state.lookup = local; state.loading = false; paint();
    const base = local.forms.lemma || local.headword;
    const rel = await relationsFor(base);
    if (state.selectedId === id) { state.related = rel; paint(); }
    return;
  }
  const cached = readCachedOnline(key);
  if (cached) { state.lookup = cached; paint(); return; }
  state.loading = true; state.lookupLoading = true; paint();
  const requestWord = key;
  try {
    const online = await lookupOnline(key);
    if (!online) throw new Error('暂未查到释义');
    cacheOnline(key, online);
    if (state.selectedId === id && state.analysis.tokens.find((t) => t.id === id)?.key === requestWord) { state.lookup = online; state.loading = false; paint(); }
  } catch (e) {
    if (state.selectedId === id) { state.lookupError = e.message || '在线翻译暂时未响应。'; state.loading = false; paint(); }
  } finally { if (state.selectedId === id) state.lookupLoading = false; }
}
async function relatedLookup(word) {
  if (!word) return;
  const next = lookupLocal(word);
  state.sheetOpen = true; state.selectedId = null; state.lookup = next || null; state.related = null; state.lookupError = ''; state.loading = !next; state.showAllDefs = false;
  document.querySelectorAll('.token.selected').forEach((el) => { el.classList.remove('selected'); el.setAttribute('aria-pressed','false'); });
  renderPanel(); pulseIfPresent(word);
  if (next) { state.related = await relationsFor(next.forms.lemma || next.headword); renderPanel(); return; }
  try {
    let online = readCachedOnline(word);
    if (!online) { online = await lookupOnline(word); if (online) cacheOnline(word, online); }
    if (state.lookup === null) { state.lookup = online; state.loading = false; if (online?.word === word) { state.related = await relationsFor(word); renderPanel(); } }
    else if (state.lookup?.word === word) { state.loading = false; renderPanel(); }
  } catch (e) { if (state.lookup === null) { state.lookupError = e.message || '暂未查到补充释义。'; state.loading = false; renderPanel(); } }
}
function pulseIfPresent(word) { /* related chips are not necessarily in the passage */ }
function panelHtml() {
  const id = state.selectedId, token = id != null ? state.analysis?.tokens.find((t) => t.id === id) : null;
  if (token && !token.isWord) {
    const info = PUNCT_INFO[token.raw] || ['标点符号', '标点帮助我们判断停顿、语气和句子结构。'];
    return `<div class="panel-token punct-panel"><div class="word-title-row"><div><span class="panel-eyebrow">标点小注 · PUNCTUATION</span><div class="big-glyph">${esc(token.raw)}</div></div><span class="family-badge other">标点</span></div><p class="punct-name">${esc(info[0])}</p><p class="meaning-lede">${esc(info[1])}</p><div class="tip-card"><span>${icon('spark', 16)}</span><p>小声读到这里，停一停。问自己：作者是想补充、转折，还是结束这句话？</p></div></div>`;
  }
  if (token && CONTRACTIONS[token.key]) {
    const c = CONTRACTIONS[token.key];
    return `<div class="panel-token"><div class="word-title-row"><div><span class="panel-eyebrow">缩写小注 · CONTRACTION</span><div class="word-heading">${esc(token.raw)}</div></div><button class="icon-btn speak-btn" data-speak="${esc(token.raw)}" aria-label="朗读 ${esc(token.raw)}">${icon('volume', 20)}</button></div><div class="meaning-block single"><span class="pos-pill">${esc(c[1])}</span></div><p class="meaning-lede">${esc(c[2])}</p>${token.roleLabel ? roleBlock(token) : ''}</div>`;
  }
  if (!token) {
    if (state.lookup) return lookupHtml(state.lookup);
    return `<div class="dock-empty"><div class="empty-orbit"><span>word</span><i></i><i></i><i></i></div><h3>点一个词，<br><em>认识它。</em></h3><p>右侧会在这里显示中文释义、词形变化和几组像它、相反的词。</p><div class="empty-guide"><span>${icon('chevron', 15)}</span>试着点文中的 <b>curious</b> 或 <b>serendipity</b></div></div>`;
  }
  if (state.loading) return `<div class="panel-token"><div class="panel-wordline"><span class="panel-eyebrow">正在查词</span><div class="word-heading">${esc(state.lookupLoading ? token.raw : '词族小抄')}</div></div><div class="skeleton-line wide"></div><div class="skeleton-line"></div><div class="skeleton-line short"></div><p class="loading-note"><i class="spinner"></i>${state.lookupLoading ? '内置词典未收录，正在请求在线补查…' : '正在整理这个词的词族…'}</p></div>`;
  if (state.lookupError) return `<div class="panel-token"><span class="panel-eyebrow">这次没查到</span><div class="word-heading">${esc(token.raw)}</div><p class="error-copy">${esc(state.lookupError)}</p><div class="error-actions"><button class="outline-btn small" data-retry-word="${esc(token.key)}">${icon('rotate', 16)}重试在线查询</button><button class="text-btn" data-action="settings">配置自己的翻译线路 ${icon('arrowUpRight', 14)}</button></div><p class="muted-note">也可以先结合上下文猜词义，再把整句放进常用翻译工具核对。</p></div>`;
  if (state.lookup) return lookupHtml(state.lookup);
  return '';
}
function roleBlock(token) {
  const r = ROLES[token.role] || ROLES.other;
  return `<div class="role-box" style="--rc:${r.color};--soft:${r.soft}"><div class="role-head"><span class="role-mark"><i></i>在句中的角色</span><b>${esc(token.roleLabel || r.label)}</b></div><p>${esc(r.desc)}</p></div>`;
}
function lookupHtml(lookup) {
  let body = '', head = lookup.word, phon = lookup.phonetic || '';
  if (lookup.source === 'local') {
    const groups = lookup.groups || [];
    const visible = state.showAllDefs ? groups : groups.slice(0, 1);
    const moreGroups = Math.max(0, groups.length - 1);
    const hasMoreDefs = moreGroups > 0 || visible.some((g) => g.defs.length > 2);
    body += visible.map((g) => `<div class="meaning-block"><span class="pos-pill">${esc(g.pos)}</span><p>${g.defs.slice(0, state.showAllDefs ? 99 : 2).map(esc).join('；')}${!state.showAllDefs && g.defs.length > 2 ? '<span class="more-dots"> …</span>' : ''}</p></div>`).join('');
    if (groups.length > 1 || groups.some((g) => g.defs.length > 2)) body += `<button class="expand-defs" data-action="toggle-defs">${state.showAllDefs ? '收起释义' : `更多释义${moreGroups ? `（另有 ${moreGroups} 个词性组）` : ''}`}<span>${state.showAllDefs ? '−' : '+'}</span></button>`;
    if (!groups.length) body += `<p class="meaning-lede muted-note">词典里有这个词条，但暂未整理出简明中文释义。</p>`;
    if (lookup.matchedBy) { const base = lookup.headword || lookup.forms.lemma; body += `<p class="inflect-note" data-related="${esc(base)}">${icon('rotate', 14)}<span>文中 <b>${esc(head)}</b> 是 <button class="inline-word" data-related="${esc(base)}">${esc(base)}</button> 的变形。点击看原形。</span></p>`; }
    else if (lookup.forms.other.length) { const forms = [...new Set(lookup.forms.other)].slice(0, 4); body += `<div class="forms-row"><span class="section-label">常见变形</span>${forms.map((f) => `<button class="tiny-chip" data-related="${esc(f)}">${esc(f)}</button>`).join('')}</div>`; }
  } else {
    body += `<div class="meaning-block"><span class="pos-pill online">在线翻译</span><p class="online-line">${esc(lookup.translated || '')}</p></div><p class="online-origin">${icon('spark', 13)} 来自 ${esc(lookup.origin || 'MyMemory')}，已暂存到本机。机器译法请结合原句核对。</p>`;
  }
  const t = state.selectedId != null ? state.analysis?.tokens.find((x) => x.id === state.selectedId) : null;
  const rel = state.related;
  const relGroups = rel ? [['派生词', rel.derived], ['近义词', rel.similar], ['反义词', rel.antonym]].filter(([, arr]) => arr && arr.length) : [];
  const role = t ? roleBlock(t) : '';
  return `<div class="panel-token">
    <div class="panel-head-row"><div><span class="panel-eyebrow">${lookup.source === 'local' ? `离线词典 · ${(lookup.tags || []).includes('gk') ? '高考 / ' : ''}${lookup.tags?.includes('cet4') || lookup.tags?.includes('cet6') ? '四六级 / ' : ''}${lookup.tags?.includes('ielts') ? '雅思 / ' : ''}常用词` : '在线补查释义'}</span><div class="word-heading">${esc(lookup.word || head)}</div></div><button class="icon-btn speak-btn" data-speak="${esc(lookup.forms?.lemma || lookup.headword || head)}" aria-label="朗读 ${esc(head)}">${icon('volume', 21)}</button></div>
    ${phon ? `<div class="phon-line">${esc(phon)}</div>` : ''}
    ${lookup.source === 'local' ? `<div class="source-line"><span class="source-dot"></span>${esc(lookup.origin || '本地词典')} · 即查即得</div>` : `<div class="source-line online"><span class="source-dot"></span>${esc(lookup.origin || 'MyMemory')} · 实时补查</div>`}
    <div class="meaning-list">${body}</div>
    ${relGroups.length ? `<div class="relations"><div class="rel-title"><span>词族小抄</span><em>只留几个，够用就好</em></div>${relGroups.map(([name, arr]) => `<div class="rel-row"><span class="rel-type ${name}">${name}</span><div class="rel-words">${arr.map((w) => `<button class="rel-word" data-related="${esc(w)}">${esc(w)}</button>`).join('')}</div></div>`).join('')}</div>` : state.related === null && lookup.source === 'local' ? `<div class="relations rel-pending"><div class="rel-title"><span>词族小抄</span></div><div class="skeleton-line short"></div></div>` : ''}
    ${role}
    <div class="panel-footnote">${icon('info', 14)}<span>${lookup.source === 'local' ? '先抓文中最贴合的意思。发音为浏览器合成语音。' : '在线结果可能含机器翻译误差，请结合上下文使用。'}</span></div>
  </div>`;
}
function renderPanel(options = {}) {
  const p = $('#word-panel'); if (p) p.innerHTML = panelHtml();
  if (options.noScroll) {
    // Full definition requested from a sentence note: keep the sentence in place.
    const dock = $('#word-dock'); if (dock) dock.classList.add('open');
    if (matchMedia('(max-width: 960px)').matches) { document.body.classList.add('sheet-visible'); $('.sheet-scrim')?.classList.add('show'); }
    document.body.classList.remove('word-sheet-opening');
    clearTimeout(toastTimer); $('#toast')?.classList.remove('show');
  }
}
function toggleSave() {
  if (!state.analysis) return;
  const idx = state.saved.findIndex((x) => x.id === state.currentId);
  if (idx >= 0) { state.saved.splice(idx, 1); toast('已从精读本移除'); }
  else {
    state.saved.unshift({ id:state.currentId, title:state.title, text:state.analysis.text, savedAt:Date.now(), letter:'R', isSample:state.isSample });
    toast('已收进你的精读本');
  }
  persistSaved();
  if (state.view === 'reader') renderReader(); else if (state.view === 'library') renderLibrary(); else renderHome();
}
function persistSaved() { try { localStorage.setItem(SAVED, JSON.stringify(state.saved.slice(0, 60))); } catch { toast('浏览器存储空间不足，收藏未能保存'); } }
function darkBtnIcon() { return icon(state.theme === 'light' ? 'moon' : 'sun'); }
document.addEventListener('click', async (e) => {
  if (textPop && !e.target.closest('.word-pop') && !e.target.closest('.grammar-word')) dismissTextPop();
  const el = e.target.closest('[data-action], [data-related], [data-retry-word], [data-speak]');
  if (!el) return;
  const action = el.dataset.action;
  if (action === 'trans-word') { await localWordClick(el); return; }
  if (action === 'close-word-pop') { closeTextPop(); document.querySelectorAll('.local-selected,.local-focus,.local-linked,.word-pop-anchor').forEach((x) => x.classList.remove('local-selected', 'local-focus', 'local-linked', 'word-pop-anchor')); document.querySelectorAll('.clinic-token.selected-token,.clinic-token.hover-match,.structure-chip.active-part').forEach((x) => x.classList.remove('selected-token', 'hover-match', 'active-part')); return; }
  if (action === 'lookup-full') { const id = Number(el.dataset.tokenId); dismissTextPop(); state.translation.activeWord = null; closeClinicIfOpen(); await selectToken(id, { noScroll: true }); return; }
  if (action === 'translate-sentence') { await translatePassage('sentence', Number(el.dataset.sentence)); return; }
  if (action === 'translate-paragraph') { await translatePassage('paragraph', Number(el.dataset.paragraph)); return; }
  if (action === 'translate-article') { await translatePassage('article', 0); return; }
  if (action === 'trans-filter') { filterTranslationRole(el.dataset.role); return; }
  if (action === 'copy-translation') { const t = tr(el.dataset.kind, Number(el.dataset.index)); const text = t?.translated || ''; if (!text) return; try { await navigator.clipboard.writeText(text); toast('译文已复制'); } catch { toast('复制没成功，可以手动选择译文'); } return; }
  if (action === 'local-highlight') {
    const scope = el.closest('.sentence-clinic') || el.closest('.sentence-detail') || el.closest('.reading-body');
    if (!scope) return;
    const role = el.dataset.role, ids = el.dataset.ids.split(',').filter(Boolean).map(Number);
    const words = [...scope.querySelectorAll('.grammar-word')].filter((w) => ids.includes(Number(w.dataset.token)));
    const already = el.classList.contains('active-part');
    scope.querySelectorAll('.local-selected,.local-focus,.local-linked').forEach((x) => x.classList.remove('local-selected', 'local-focus', 'local-linked'));
    el.closest('.clause-breakdown, .clinic-section, .sentence-detail, .sentence-clinic')?.querySelectorAll('.structure-chip.active-part, .clinic-token.selected-token').forEach((x) => x.classList.remove('active-part', 'selected-token'));
    if (already) return;
    el.classList.add('active-part');
    scope.querySelectorAll(`.grammar-word.role-${role}:not(.local-selected)`).forEach((w) => w.classList.add('local-linked'));
    words.forEach((w) => w.classList.add('local-selected'));
    // Only scroll inside a clinic whose content overflows; the page itself
    // never moves and expanding a lower card never jumps back to the paragraph.
    scope.querySelectorAll(`.clinic-token[data-role="${role}"]`).forEach((x) => x.classList.add('selected-token'));
    return;
  }
  if (action === 'clinic-highlight') { return; }
  const tokenBtn = e.target.closest('.token[data-token]');
  if (tokenBtn) { await selectToken(Number(tokenBtn.dataset.token)); return; }
  if (el.dataset.speak) {
    const word = el.dataset.speak; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(word); u.lang = 'en-US'; u.rate = 0.86; speechSynthesis.speak(u); el.classList.add('speaking'); u.onend = () => el.classList.remove('speaking'); } catch { toast('这台设备暂不支持朗读'); } return;
  }
  if (el.dataset.related) { await relatedLookup(el.dataset.related); return; }
  if (el.dataset.retryWord) { const id = state.analysis.tokens.find((t) => t.key === el.dataset.retryWord)?.id; if (id != null) { state.selectedId = null; await selectToken(id); } else { state.lookup = null; state.lookupError = ''; state.loading = true; state.sheetOpen = true; renderPanel(); try { const r = await lookupOnline(el.dataset.retryWord); if (r) { cacheOnline(el.dataset.retryWord, r); state.lookup = r; } } catch (er) { state.lookupError = er.message || '在线翻译暂时未响应。'; } state.loading = false; renderPanel(); } return; }
  if (action === 'toggle-theme') {
    state.theme = state.theme === 'light' ? 'dark' : 'light'; document.documentElement.dataset.theme = state.theme; try { localStorage.setItem(THEME, state.theme); } catch {}
    // Avoid rebuilding a reader and losing a word selection while changing the ambient theme.
    el.innerHTML = darkBtnIcon(); document.querySelector('meta[name="theme-color"]')?.setAttribute('content', state.theme === 'dark' ? '#172721' : '#f6f3eb'); return;
  }
  if (action === 'home') {
    if (state.analysis) { try { localStorage.setItem(DRAFT, state.analysis.text); } catch {} }
    if (state.view === 'home') { window.scrollTo({ top:0, behavior:'smooth' }); $('#article-input')?.focus(); return; }
    go('home'); return;
  }
  if (action === 'library') { go(state.view === 'library' ? 'reader' : 'library'); return; }
  if (action === 'clear-draft') { const ta = $('#article-input'); if (ta) { ta.value = ''; ta.dispatchEvent(new Event('input')); ta.focus(); } return; }
  if (action === 'sample') { state.isSample = true; startAnalysis(SAMPLE, null, 'The Quiet Power of Curiosity'); return; }
  if (action === 'analyze') { const ta = $('#article-input'); state.isSample = false; startAnalysis(ta.value, null); return; }
  if (action === 'set-mode') { dismissTextPop(); const next = el.dataset.mode; const prevY = window.scrollY; state.mode = next; state.highlightRole = null; state.translation.hover = null; if (next === 'reading') { closeClinicIfOpen(); closeSheet(); renderReader(); } else if (state.previousMode === 'reading') { closeSheet(); renderReader(); } else renderReaderMode(); state.previousMode = next; requestAnimationFrame(() => window.scrollTo({ top: prevY, behavior: 'instant' })); return; }
  if (action === 'highlight-role') { const r = el.dataset.role; state.highlightRole = state.highlightRole === r ? null : r; renderReaderMode(); $('.legend')?.scrollIntoView({ block:'nearest' }); return; }
  if (action === 'open-sentences') {
    const n = Number(el.dataset.sentence); openSentence(n); return;
  }
  if (action === 'close-sentence') { state.activeSentence = null; renderReaderMode(); return; }
  if (action === 'open-clinic') { openClinic(Number(el.dataset.sentence)); return; }
  if (action === 'select-clause') { state.activeClause = Number(el.dataset.clause); renderReaderMode(); return; }
  if (action === 'clinic-prev' || action === 'clinic-next') { const n = state.activeSentence || state.analysis.sentences[0].index; const sentences = state.analysis.sentences; const at = sentences.findIndex(s => s.index === n); const next = sentences[Math.min(sentences.length - 1, Math.max(0, at + (action === 'clinic-next' ? 1 : -1)))]; if (next) { const top = window.scrollY; openClinic(next.index); window.scrollTo({ top, behavior: 'instant' }); } return; }
  if (action === 'close-clinic') { dismissTextPop(); state.focusSentence = null; state.translation.activeWord = null; state.translation.hover = null; window.__clinicOpen = false; $('#clinic-root')?.remove(); document.body.classList.remove('clinic-visible'); document.querySelectorAll('.sentence.current').forEach(x => x.classList.remove('current')); return; }
  if (action === 'jump-sentence') { const sy = $('.syntax-card[data-card="'+el.dataset.sentence+'"]'); const inner = sy?.querySelector('.syntax-inner'); const wasCollapsed = inner && getComputedStyle(inner).display === 'none'; if (inner) inner.style.display = wasCollapsed ? 'block' : 'none'; sy?.classList.toggle('open', !!wasCollapsed); return; }
  if (action === 'copy-text') { try { await navigator.clipboard.writeText(state.analysis?.text || ''); toast('原文已复制'); } catch { const ta = document.createElement('textarea'); ta.value = state.analysis?.text || ''; document.body.append(ta); ta.select(); try { document.execCommand('copy'); toast('原文已复制'); } catch { toast('复制没成功，可以手动选择文本'); } ta.remove(); } return; }
  if (action === 'save-current') { toggleSave(); return; }
  if (action === 'open-saved') { const a = state.saved.find((x) => x.id === el.dataset.id); if (!a) return; state.isSample = !!a.isSample; try { localStorage.setItem(DRAFT, a.text); } catch {}; startAnalysis(a.text, a.id, a.title); return; }
  if (action === 'delete-saved') { const id = el.dataset.id; const old = state.saved.find((x) => x.id === id); state.saved = state.saved.filter((x) => x.id !== id); persistSaved(); renderLibrary(); if (old) toast('已从精读本移除'); return; }
  if (action === 'toggle-defs') { state.showAllDefs = !state.showAllDefs; renderPanel(); return; }
  if (action === 'close-sheet') { closeSheet(); return; }
  if (action === 'settings') { state.settingsOpen = true; renderSettings(); return; }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (textPop) { closeTextPop(); $('.word-pop-anchor')?.classList.remove('word-pop-anchor'); return; } if ($('#clinic-root')) { $('[data-action="close-clinic"]')?.click(); return; } if (state.settingsOpen) { closeSettings(); return; } if (state.sheetOpen && state.selectedId != null) closeSheet(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.sentence-focusable') && !e.target.closest('.clinic-visible')) { e.preventDefault(); openSentence(Number(e.target.dataset.sentence)); }
  // Ctrl / Cmd + Enter starts reading from the composer.
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && document.activeElement?.id === 'article-input') $('[data-action="analyze"]')?.click();
});
document.addEventListener('input', (e) => { if (e.target.matches?.('.syntax-card')) return; });
function renderSettings() {
  let back = $('#modal-root'); if (!back) { back = document.createElement('div'); back.id = 'modal-root'; document.body.append(back); }
  const s = getSource();
  back.innerHTML = `<div class="modal-backdrop" data-close-settings="true"><section class="settings-sheet" role="dialog" aria-modal="true" aria-labelledby="settings-title"><div class="modal-head"><div><span class="kicker">TRANSLATION SOURCE</span><h2 id="settings-title">翻译线路</h2></div><button class="icon-btn" data-close-settings="true" aria-label="关闭设置">${icon('x', 21)}</button></div><p class="modal-lede">常用词用内置离线词典，点词即查。生僻词需要在线补查；整句、整段和全文中文译文也通过这里的在线线路获取。</p><label class="switch-row"><span><b>启用在线补查与段落翻译</b><small>默认使用 Azure 免费翻译（每月 200 万字符），用尽时自动回退 MyMemory；词义和译文成功后自动缓存</small></span><input type="checkbox" id="online-toggle" ${s.online ? 'checked' : ''}><i></i></label><div class="field-block"><label for="endpoint-input">自定义翻译线路 <span>可选</span></label><input id="endpoint-input" type="url" inputmode="url" placeholder="https://你的域名/translate" value="${esc(s.endpoint || '')}" autocomplete="off" spellcheck="false"><p>支持 LibreTranslate 兼容接口（POST JSON），或 MyMemory GET 格式。遇到自建或学校提供的免费线路，可以填在这里。</p></div><div class="modal-actions"><button class="outline-btn" data-close-settings="true">取消</button><button class="primary-btn compact" id="save-settings">保存设置</button></div><p class="modal-note">文章解析和草稿保存在本机。只有你点外语义或整句、整段、全文翻译时，才把对应文字发送到所选翻译服务；不会在打开文章时自动上传。</p></section></div>`;
  const close = () => { back.innerHTML = ''; state.settingsOpen = false; };
  back.querySelectorAll('[data-close-settings]').forEach((el) => el.addEventListener('click', (e) => { if (e.target === el) close(); }));
  $('#save-settings').addEventListener('click', () => {
    const endpoint = $('#endpoint-input').value.trim();
    if (endpoint && !/^https?:\/\//i.test(endpoint)) { toast('线路地址需要以 https:// 开头'); return; }
    setSource({ online:$('#online-toggle').checked, endpoint }); state.source = getSource(); close(); toast('查词线路已保存');
  });
  $('#settings-title')?.focus?.();
  requestAnimationFrame(() => $('#online-toggle')?.focus());
}
function closeSettings() { const b = $('#modal-root'); if (b) b.innerHTML = ''; state.settingsOpen = false; }
// Support initial direct links only when a readable draft exists. We don't pretend a reloaded #reader is saved.
if (location.hash === '#library') go('library', false); else {
  renderHome();
  if (location.hash === '#reader') {
    try { const d = localStorage.getItem(DRAFT); if (d && d.trim()) startAnalysis(d, null); else history.replaceState(null, '', '#home'); } catch {}
  }
}
// Expose a tiny read-only debug marker for smoke tests; no application data leaves the page.
window.__CIJIAN_READY__ = true;
