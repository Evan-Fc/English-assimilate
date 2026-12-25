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
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(word)}&langpair=${encodeURIComponent('en|zh-CN')}`;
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
    throw new Error(e.message || '在线翻译暂时未响应。' + (lastError ? `（自设线路：${lastError}）` : ''));
  }
}
export function cacheOnline(rawKey, result) {
  cache['online:' + rawKey] = { ...result, cachedAt: Date.now() };
  const keys = Object.keys(cache);
  if (keys.length > CACHE_LIMIT) for (const k of keys.slice(0, keys.length - CACHE_LIMIT)) delete cache[k];
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch {}
}
export function readCachedOnline(rawKey) { const c = cache['online:' + rawKey]; return c || null; }
