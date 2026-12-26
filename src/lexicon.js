// Bilingual lookup: bundled exam dictionary first, keyless online fallback on a miss.
// Online results are cached in localStorage; a custom proxy URL is optional.
import bundled from './lexicon-data.json' with { type: 'json' };
const MEMORY = new Map();
const CACHE_KEY = 'cijian.lexicon.v1';
const CACHE_LIMIT = 360;
let relations = null;
let cache;
let prefs = { endpoint:'', online:true };
try {
  cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
  prefs = { ...prefs, ...JSON.parse(localStorage.getItem('cijian.source.v1') || '{}') };
} catch { cache = {}; }

const POS_NAMES = { n:'名词', v:'动词', vi:'不及物动词', vt:'及物动词', a:'形容词', adj:'形容词', ad:'副词', adv:'副词', prep:'介词', conj:'连词', pron:'代词', num:'数词', int:'感叹词', aux:'助动词', det:'限定词', suf:'后缀', pref:'前缀', abbr:'缩写', pl:'复数', art:'冠词' };
const CN_POS_ABBR = /\b(vt|vi|aux|prep|pron|conj|num|int|adj|adv|abbr|det|art)\./g;

function tidyTranslation(raw) {
  let s = String(raw || '').replace(/^(?:\[[^\]]+\]\s*)+/, '').replace(/\r/g, '');
  s = s.replace(/\\n/g, '\n').split(/\n|\[计\]|\[医\]|\[网络\]|\[化\]|\[法\]|\[经\]|\[律\]|\[机\]|\[电\]|\[数\]/i)[0];
  s = s.replace(/\b[a-z]{1,5}\.$/m, '');
  return s.trim();
}
function formatDictionary(entry) {
  const lines = tidyTranslation(entry[1] || '').split(/\n+/).filter(Boolean).map((line) => {
    line = line.trim().replace(CN_POS_ABBR, (m) => ({ vt:'vt.', vi:'vi.', adj:'adj.', adv:'adv.' }[m] || m));
    const m = line.match(/^([a-z]{1,5})\.\s*(.+)$/i);
    if (m && POS_NAMES[m[1].toLowerCase()]) return { pos:POS_NAMES[m[1].toLowerCase()], text:m[2].trim() };
    return { pos:'释义', text:line };
  });
  // Merge same pos lines. Keep max 3 groups so the mobile panel stays readable.
  const groups = [];
  for (const l of lines) {
    let g = groups.find((x) => x.pos === l.pos);
    if (!g) { g = { pos:l.pos, defs:[] }; groups.push(g); }
    l.text.split(/[；;]/).forEach((d) => { d = d.replace(/[。.]$/g, '').trim(); if (d && !g.defs.includes(d) && g.defs.length < 4) g.defs.push(d); });
  }
  return groups;
}
function formTags(exchange) {
  if (!exchange) return { lemma:'', other:[] };
  const out = { lemma:'', other:[] };
  for (const item of exchange.split('/')) {
    const [k, v] = item.split(/:(.+)/);
    if (!v) continue;
    if (k === '0') out.lemma = v;
    else if (k === 'p') out.other.push(v);
    else if (k === 'd') out.other.push(v);
    else if (k === 'i') out.other.push(v);
    else if (k === '3') out.other.push(v);
    else if (k === 's') out.other.push(v);
    else if (k === 'r') out.other.push(v);
    else if (k === 't') out.other.push(v);
  }
  return out;
}

export function lookupLocal(rawKey) {
  if (!rawKey) return null;
  if (MEMORY.has(rawKey)) { const hit = MEMORY.get(rawKey); return hit?.source === 'local' ? hit : null; }
  let entry = bundled?.entries?.[rawKey];
  let matched = rawKey;
  if (!entry) {
    // Possessives and contractions before lemma fallback.
    const candidates = [];
    if (rawKey.endsWith("'s")) candidates.push(rawKey.slice(0,-2));
    if (rawKey.endsWith("'")) candidates.push(rawKey.slice(0,-1));
    const k = rawKey;
    if (k.endsWith('ies') && k.length > 4) candidates.push(k.slice(0,-3) + 'y');
    if (k.endsWith('ing')) { candidates.push(k.slice(0,-3), k.slice(0,-3)+'e', k.slice(0,-4)); if (k.match(/(.)\1ing$/)) candidates.push(k.slice(0,-4)); }
    if (k.endsWith('ed')) { candidates.push(k.slice(0,-2), k.slice(0,-1), k.slice(0,-3)); if (k.match(/(.)\1ed$/)) candidates.push(k.slice(0,-3)); }
    if (k.endsWith('es')) candidates.push(k.slice(0,-2), k.slice(0,-1));
    else if (k.endsWith('s') && !k.endsWith('ss')) candidates.push(k.slice(0,-1));
    if (k.endsWith('er')) candidates.push(k.slice(0,-2),k.slice(0,-1));
    if (k.endsWith('est')) candidates.push(k.slice(0,-3),k.slice(0,-2));
    for (const c of candidates) { if (c.length > 1 && bundled?.entries?.[c]) { entry = bundled.entries[c]; matched = c; break; } }
  }
  if (!entry) return null;
  const forms = formTags(entry[2]);
  const result = { source:'local', word:rawKey, headword:matched, phonetic:entry[0] ? `/${entry[0]}/` : '', groups:formatDictionary(entry), exchange:entry[2] || '', forms, tags:entry[3] ? entry[3].split(' ').filter(Boolean) : [], online:false };
  if (matched !== rawKey) result.matchedBy = forms.lemma ? '词形变化' : '基础形式';
  // Custom-relay entries use the same minimal shape as online records.
  result.origin = '离线词典';
  MEMORY.set(rawKey, result);
  return result;
}

export async function loadRelations() {
  if (relations) return relations;
  // The standalone local file embeds this optional index, because fetch() is
  // unavailable on file:// in Chromium. The hosted app still loads it lazily.
  if (typeof window !== 'undefined' && window.__CIJIAN_RELATIONS__) {
    relations = window.__CIJIAN_RELATIONS__;
    return relations;
  }
  try {
    const res = await fetch('./lexicon/relations.json');
    if (!res.ok) throw new Error(String(res.status));
    relations = await res.json();
  } catch { relations = {}; }
  return relations;
}
export async function relationsFor(lemma) {
  const all = await loadRelations();
  return all[lemma] || null;
}
export function getSource() { return prefs; }
export function setSource(next) {
  prefs = { ...prefs, ...next };
  try { localStorage.setItem('cijian.source.v1', JSON.stringify(prefs)); } catch {}
}

// A free online lookup is deliberately last. MyMemory's anonymous endpoint needs no key.
// The custom LibreTranslate-compatible URL is optional and may point at your own relay.
function validateTranslation(value, fallback = false) {
  if (typeof value !== 'string') return '';
  const v = value.trim();
  if (!v || v.length > 120 || /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID LANGUAGE|NO QUERY SPECIFIED|<\w+|https?:\/\//i.test(v)) return '';
  if (!fallback && !/[\u3400-\u9fff]/.test(v)) return '';
  return v;
}
// Azure AI Translator F0 免费层：每月 200 万字符，超出后只停用不会扣费。
// Key 不写进仓库：本地构建由 .env.local 提供，GitHub Pages 部署由仓库 Secrets 注入。
// 静态网页没有后端，构建后的前端代码里仍会包含 Key；额度用完会自动回退 MyMemory，也可以在 Azure 门户重新生成 Key。
function azureConfig() {
  const env = (typeof import.meta !== 'undefined' && import.meta.env) || {};
  return {
    key: env.VITE_AZURE_TRANSLATOR_KEY || globalThis.__CIJIAN_AZURE__?.key || '',
    region: env.VITE_AZURE_TRANSLATOR_REGION || globalThis.__CIJIAN_AZURE__?.region || 'eastasia',
  };
}
const AZURE_TRANSLATOR_ENDPOINT = 'https://api.cognitive.microsofttranslator.com';
function hasAzure() { const { key, region } = azureConfig(); return Boolean(key && region); }
async function azureTranslate(text, { signal } = {}) {
  const { key, region } = azureConfig();
  const res = await fetch(`${AZURE_TRANSLATOR_ENDPOINT}/translate?api-version=3.0&from=en&to=zh-Hans`, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'Ocp-Apim-Subscription-Key': key,
      'Ocp-Apim-Subscription-Region': region,
    },
    body: JSON.stringify([{ Text: text }]),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const status = res.status;
    const err = new Error(status === 403 ? 'Azure 翻译本月免费额度或权限受限，已切换备用线路。' : status === 429 ? 'Azure 翻译请求太频繁，请稍后再试。' : status === 401 ? 'Azure 翻译密钥无效，请检查 Key 或区域。' : `Azure 翻译暂时未响应（${status}）。`);
    err.status = status;
    throw err;
  }
  const translated = Array.isArray(data) ? data?.[0]?.translations?.[0]?.text : '';
  if (typeof translated !== 'string' || !translated.trim()) throw new Error('Azure 翻译返回了空结果。');
  return translated.trim();
}
// MyMemory：匿名每天 5,000 字符；带上 de（联系邮箱）后 50,000 字符/天。
// de 必须是独立的查询参数，不能和 langpair 一起被 encodeURIComponent 编码。
const MYMEMORY_EMAIL = '3031341819@qq.com';
function myMemoryUrl(text) {
  return `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent('en|zh-CN')}&de=${encodeURIComponent(MYMEMORY_EMAIL)}`;
}
export async function lookupOnline(word, { signal } = {}) {
  if (!prefs.online) throw new Error('在线补查目前未开启。');
  if (!/^[a-zA-Z][a-zA-Z' -]{0,48}$/.test(word)) throw new Error('这个词需要先在原文里确认拼写。');
  let lastError = '';
  if (prefs.endpoint) {
    try {
      const endpoint = prefs.endpoint.replace(/\/+$/, '');
      const isGet = endpoint.includes('/get?') || endpoint.endsWith('/get');
      const u = isGet ? endpoint + '&q=' + encodeURIComponent(word) + '&langpair=' + encodeURIComponent('en|zh-CN') : endpoint;
      const res = await fetch(u, isGet ? { signal } : { method:'POST', signal, headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ q:word, source:'en', target:'zh', format:'text', alternatives:0 }) });
      if (!res.ok) throw new Error('status ' + res.status);
      const data = await res.json();
      const translated = isGet ? (data?.responseData?.translatedText || data?.matches?.[0]?.translation) : (Array.isArray(data?.translatedText) ? data.translatedText.join('；') : data?.translatedText || data?.result);
      const safe = validateTranslation(translated);
      if (!safe) throw new Error('empty');
      return { source:'online', origin:'自设翻译线路', word, translated:safe, online:true };
    } catch (e) { if (e.name === 'AbortError') throw e; lastError = e.message; }
  }
  let azureError = '';
  if (hasAzure()) {
    try {
      const translated = await azureTranslate(word, { signal });
      const safe = validateTranslation(translated);
      if (!safe) throw new Error('empty');
      return { source:'online', origin:'Azure 在线翻译', word, translated:safe, online:true };
    } catch (e) { if (e.name === 'AbortError') throw e; azureError = e.message; }
  }
  try {
    const url = myMemoryUrl(word);
    const res = await fetch(url, { signal });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) throw new Error(res.status === 429 ? '免费额度暂时用尽，稍后再试。' : '在线翻译暂时未响应。');
    const translated = validateTranslation(data?.responseData?.translatedText, true);
    const matches = Array.isArray(data?.matches) ? data.matches : [];
    // For a single word, prefer the short human-reviewed match if the primary is a long sentence.
    const maybe = matches.map((m) => validateTranslation(m?.translation)).find((m) => m && m.length <= 32) || translated;
    if (data?.quotaFinished || data?.responseStatus === 429 || !maybe) throw new Error('今天的免费翻译额度暂时用尽，稍后再试。');
    return { source:'online', origin:'MyMemory 在线翻译', word, translated:maybe, online:true, notice: matches.length ? '' : '这是机器初译，建议结合上下文核对。' };
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    const hints = [lastError && `自设线路：${lastError}`, azureError && `Azure：${azureError}`].filter(Boolean).join('；');
    throw new Error(e.message ? (hints ? `${e.message}（${hints}）` : e.message) : '在线翻译暂时未响应，请稍后重试。' + (hints ? `（${hints}）` : ''));
  }
}
export function cacheOnline(rawKey, result) {
  cache['online:' + rawKey] = { ...result, cachedAt: Date.now() };
  const keys = Object.keys(cache);
  if (keys.length > CACHE_LIMIT) for (const k of keys.slice(0, keys.length - CACHE_LIMIT)) delete cache[k];
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch {}
}
export function readCachedOnline(rawKey) { const c = cache['online:' + rawKey]; return c || null; }

// Passage translation goes through the same optional relay as word lookup. MyMemory's
// free endpoint accepts at most 500 characters per request, so callers split longer
// paragraphs/sentences first. Translation is only attempted when the user asks for it.
// A free GET request has a ~500-character ceiling; keep whole article requests
// below a practical bound so a single tap doesn't fan out into hundreds of calls.
const MAX_PASSAGE_CHARS = 12000;
const CJK = /[\u3400-\u9fff]/;
const PROVIDER_NOTICE = /MYMEMORY WARNING|QUERY LENGTH LIMIT|USED ALL AVAILABLE|INVALID LANGUAGE|NO QUERY SPECIFIED|PLEASE SELECT TWO LANGUAGES/i;
function passageError(raw = '') {
  if (/USED ALL AVAILABLE FREE TRANSLATIONS|QUOTA|TOO MANY REQUESTS|MYMEMORY WARNING/i.test(raw)) return '免费翻译额度或频率已达当前限额，请稍后再试，或在设置里配置自己的翻译线路。';
  if (/LENGTH LIMIT|QUERY LENGTH|TOO LONG/i.test(raw)) return '这一段文本超过免费线路的长度上限，请缩短文本后重试。';
  return '';
}
function safePassage(raw) {
  if (typeof raw !== 'string') return { error: '翻译服务返回了无法识别的内容。' };
  const v = raw.replace(/\r\n?/g, '\n').trim();
  if (!v || v.length > 12000) return { error: '翻译服务返回了空结果或过长的内容，请重试。' };
  if (PROVIDER_NOTICE.test(v) || /<\s*(?:script|iframe|img|html|body|a\b)|https?:\/\//i.test(v) || !CJK.test(v)) return { error: passageError(v) || '暂时没有拿到中文译文，请稍后重试。' };
  return { text: v };
}
async function requestPassageChunk(text, { signal } = {}) {
  if (!prefs.online) throw new Error('联网翻译目前未开启，请先在翻译设置中打开。');
  let lastError = '';
  if (prefs.endpoint) {
    try {
      const endpoint = prefs.endpoint.replace(/\/+$/, '');
      const isGet = endpoint.includes('/get?') || endpoint.endsWith('/get');
      const url = isGet ? endpoint + '&q=' + encodeURIComponent(text) + '&langpair=' + encodeURIComponent('en|zh-CN') : endpoint;
      const res = await fetch(url, isGet ? { signal } : { method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: text, source: 'en', target: 'zh', format: 'text', alternatives: 0 }) });
      const data = await res.json().catch(() => null);
      const raw = isGet ? (data?.responseData?.translatedText || data?.matches?.[0]?.translation) : (Array.isArray(data?.translatedText) ? data.translatedText.join('') : data?.translatedText || data?.result);
      if (!res.ok) throw new Error(passageError(raw || data?.error || '') || `自设翻译线路返回 ${res.status}。`);
      const checked = safePassage(raw);
      if (checked.error) throw new Error(passageError(raw) || '自设翻译线路没有返回可用的中文译文。');
      return { translated: checked.text, origin: '自设翻译线路' };
    } catch (e) { if (e.name === 'AbortError') throw e; lastError = e.message; }
  }
  let azureError = '';
  if (hasAzure()) {
    try {
      const raw = await azureTranslate(text, { signal });
      const checked = safePassage(raw);
      if (checked.error) throw new Error(checked.error);
      return { translated: checked.text, origin: 'Azure 在线翻译' };
    } catch (e) { if (e.name === 'AbortError') throw e; azureError = e.message; }
  }
  try {
    // MyMemory caps a single GET query at 500 characters (about 450 is safe once
    // whitespace/punctuation is encoded). Longer text is split by translateCached.
    const url = myMemoryUrl(text);
    const res = await fetch(url, { signal });
    const data = await res.json().catch(() => null);
    const raw = data?.responseData?.translatedText || '';
    if (res.status === 429 || data?.quotaFinished || data?.responseStatus === 429) throw new Error('免费翻译额度或频率已达当前限额，请稍后再试，或在设置里配置自己的翻译线路。');
    if (/LENGTH LIMIT|QUERY LENGTH/i.test(raw)) throw new Error('这一段文本超过免费线路的长度上限，请缩短文本后重试。');
    if (/MYMEMORY WARNING|USED ALL AVAILABLE/i.test(raw)) throw new Error('免费翻译额度或频率已达当前限额，请稍后再试，或在设置里配置自己的翻译线路。');
    if (!res.ok || !data) throw new Error('在线翻译暂时未响应，请稍后重试。');
    const checked = safePassage(raw);
    if (checked.error) throw new Error(passageError(raw) || checked.error);
    return { translated: checked.text, origin: 'MyMemory 在线翻译' };
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    if (e.message && (/额度|限额|长度|译文|翻译线路/.test(e.message))) throw e;
    const hint = [lastError && `自设线路：${lastError}`, azureError && `Azure：${azureError}`].filter(Boolean).join('；');
    throw new Error(/Failed to fetch|NetworkError|Load failed|fetch/i.test(e.message || '') ? '无法连接在线翻译，请检查网络，或稍后重试。' : '在线翻译暂时未响应，请稍后重试。' + (hint ? `（${hint}）` : ''));
  }
}
export async function translateText(text, { signal } = {}) {
  const source = String(text || '').replace(/\s+/g, ' ').trim();
  if (!source) throw new Error('这段内容没有可翻译的英文。');
  if (source.length > MAX_PASSAGE_CHARS) throw new Error('文章过长，请分成较小的部分再翻译。');
  if (!prefs.online) throw new Error('联网翻译目前未开启，请先在翻译设置中打开。');
  let translated = '';
  let origin = '';
  for (const chunk of splitPassage(source, 450)) {
    const result = await requestPassageChunk(chunk, { signal });
    // Keep paragraphs legible: CJK output does not need spaces, but separate chunks
    // whose boundary was a sentence end should not run into each other either.
    const prev = translated.at(-1) || '', first = result.translated[0] || '';
    const punct = /[。！？；：，、”’）》]/;
    translated += translated && !punct.test(prev) && !punct.test(first) ? ' ' + result.translated : result.translated;
    origin = result.origin;
  }
  return { translated, origin, source };
}
// Whole article: translate each native paragraph separately so the Chinese
// result keeps the same paragraph breaks as the source. Already translated
// paragraphs are reused without sending them again (including local cache).
export async function translateArticle(paragraphs, { read = readCachedPassage, signal } = {}) {
  const sources = (paragraphs || []).map((p) => String(p || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!sources.length) throw new Error('这篇内容没有可翻译的英文。');
  if (sources.reduce((n, p) => n + p.length, 0) > MAX_PASSAGE_CHARS) throw new Error('全文较长，请分篇翻译，或先翻译需要的段落。');
  const parts = [];
  let origin = '', reused = 0;
  for (const source of sources) {
    const hit = read(source);
    if (hit?.translated) { parts.push(hit.translated); origin = hit.origin || origin; reused++; continue; }
    const r = await translateText(source, { signal });
    parts.push(r.translated); origin = r.origin;
  }
  return { translated: parts.join('\n\n'), origin, source: sources.join('\n\n'), reused, translatedCount: sources.length - reused };
}
// Split at the strongest natural boundary that fits. Lossless after whitespace normalization.
export function splitPassage(text, max = 450) {
  let rest = String(text || '').replace(/\s+/g, ' ').trim();
  const limit = Math.max(40, Math.min(450, max));
  const out = [];
  while (rest.length > limit) {
    const window = rest.slice(0, limit + 1);
    let cut = -1;
    // Prefer a sentence end inside the window, then a semicolon/comma, then a space.
    for (let i = window.length - 1; i >= 0; i--) {
      if (!/[.!?。！？]/.test(window[i])) continue;
      let j = i + 1;
      while (j < window.length && /["'”’)\]]/.test(window[j])) j++;
      if (j >= window.length || /\s/.test(window[j])) { cut = j; break; }
    }
    if (cut <= 0) { const semi = rest.lastIndexOf(';', limit); if (semi > limit * 0.55) cut = semi + 1; }
    if (cut <= 0) { const comma = rest.lastIndexOf(',', limit); if (comma > limit * 0.55) cut = comma + 1; }
    if (cut <= 0) cut = rest.lastIndexOf(' ', limit) + 1;
    if (cut <= Math.floor(limit * 0.3)) cut = limit;
    const piece = rest.slice(0, cut).trim();
    if (piece) out.push(piece);
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

// Completed sentence translations are reusable across articles and offline re-reads.
// Only successful Chinese results are kept; failures are never cached.
const PASSAGE_KEY = 'cijian.translations.v1';
const PASSAGE_LIMIT = 240;
let passageCache;
try { passageCache = JSON.parse(localStorage.getItem(PASSAGE_KEY) || '{}'); } catch { passageCache = {}; }
if (!passageCache || typeof passageCache !== 'object' || Array.isArray(passageCache)) passageCache = {};
const passageKey = (text) => String(text || '').replace(/\s+/g, ' ').trim();
export function readCachedPassage(text) {
  const entry = passageCache[passageKey(text)];
  return entry && typeof entry.translated === 'string' && entry.translated ? entry : null;
}
export function cachePassage(text, result) {
  if (!result || typeof result.translated !== 'string' || !result.translated.trim()) return;
  passageCache[passageKey(text)] = { translated: result.translated, origin: result.origin || '在线翻译', cachedAt: Date.now() };
  const keys = Object.keys(passageCache);
  if (keys.length > PASSAGE_LIMIT) {
    keys.sort((a, b) => (passageCache[a].cachedAt || 0) - (passageCache[b].cachedAt || 0));
    for (const k of keys.slice(0, keys.length - PASSAGE_LIMIT)) delete passageCache[k];
  }
  try { localStorage.setItem(PASSAGE_KEY, JSON.stringify(passageCache)); }
  catch {
    // Storage full: drop the oldest half and retry once. Failure to persist never
    // discards the translation already shown in memory.
    const old = Object.keys(passageCache).sort((a, b) => (passageCache[a].cachedAt || 0) - (passageCache[b].cachedAt || 0));
    for (const k of old.slice(0, Math.ceil(old.length / 2))) delete passageCache[k];
    try { localStorage.setItem(PASSAGE_KEY, JSON.stringify(passageCache)); } catch {}
  }
}
