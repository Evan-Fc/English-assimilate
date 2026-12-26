import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/analyzer.js';
import { lookupLocal, lookupOnline, cacheOnline, readCachedOnline, setSource, splitPassage, translateText, translateArticle, readCachedPassage, cachePassage } from '../src/lexicon.js';
import { roleForTokens, coloredWords } from '../src/passage-view.js';

const one = (text) => analyze(text).sentences[0];
const roles = (s) => s.tokens.filter((t) => t.isWord).map((t) => `${t.raw}:${t.role}`);
const has = (s, pairs) => { for (const [word, role] of pairs) assert.ok(s.tokens.some((t) => t.raw.toLowerCase() === word.toLowerCase() && (t.role === role || t.roles.includes(role))), `${word} should be ${role}:\n${roles(s)}\n${s.tokens.map((t) => t.roleLabel).join(' ')}`); };

test('basic SVO and modifiers', () => {
  const s = one('The curious student quickly solved the difficult problem.');
  has(s, [['student','subject'],['solved','predicate'],['problem','object'],['quickly','adverbial']]);
  assert.equal(s.tokens.find((t) => t.raw === 'solved').form, 'VBD');
  assert.equal(one('She reads every morning.').tokens.find((t) => t.raw === 'morning').role, 'adverbial');
});

test('copula + predicative adjective, auxiliary + V-ing and past participle', () => {
  has(one('The children are excited.'), [['children','subject'],['are','predicate'],['excited','predicative']]);
  has(one('She is reading a book.'), [['is','predicate'],['reading','predicate'],['book','object']]);
  has(one('The letter was written by Tom last week.'), [['letter','subject'],['was','predicate'],['written','predicate']]);
});

test('subordinate + main clause with reduced relative', () => {
  const s = one('Although the heavy rain stopped, the children playing in the park still seemed excited.');
  assert.equal(s.type, '复合句');
  assert.equal(s.clauses.length, 2);
  has(s, [['Although','connector'],['rain','subject'],['stopped','predicate'],['children','subject'],['still','adverbial'],['seemed','predicate'],['excited','predicative']]);
  const playing = s.tokens.find((t) => t.raw === 'playing');
  const group = s.components.find((c) => c.role === 'attributive' && c.text.startsWith('playing'));
  assert.ok(group, 'post-nominal participle is a postmodifier (后置定语):\n' + JSON.stringify(s.components));
  assert.ok(['NOUN','VERB'].includes(playing.pos), 'playing is recognised as a word form in the subject');
  assert.match(playing.roleLabel, /名词修饰语|后置定语|补充成分/);
});

test('gerund subject; infinitive result stays bounded (known limit)', () => {
  has(one('Reading books can improve our vocabulary.'), [['Reading','subject'],['can','predicate'],['improve','predicate'],['vocabulary','object']]);
  // A fronted infinitive subject is one constituent, not two subjects.
  const inf = one('To learn a language takes time.');
  assert.equal(inf.tokens.find((t) => t.raw === 'takes').role, 'predicate');
  assert.ok(inf.tokens.find((t) => t.raw === 'learn').role !== 'predicate');
});

test('ditransitive verb and punctuation', () => {
  const s = one('She gave me a book yesterday.');
  has(s, [['She','subject'],['gave','predicate'],['yesterday','adverbial']]);
  assert.ok(['indirect','object'].includes(s.tokens.find((t) => t.raw === 'me').role));
  assert.ok(s.tokens.some((t) => t.raw === '.' && t.pos === 'PUNCT'));
  assert.match(s.raw, /\.$/);
});

test('relative clause and wh-subject clause don’t throw', () => {
  const r = one('The book which I bought is useful.');
  assert.equal(r.type, '复合句');
  assert.ok(r.components.length > 0);
  has(r, [['book','subject'],['is','predicate'],['useful','predicative']]);
  assert.deepEqual(r.clauses.find((c) => c.type === '定语从句').components.map((c) => [c.role, c.text]), [['subject','I'],['predicate','bought'],['object','which']]);
  const w = one('What makes learning words enjoyable is using them in stories.');
  assert.ok(w.components.some((c) => c.label === '主语'));
  assert.ok(w.clauses.some((c) => c.type === '主语从句'));
  assert.ok(w.clauses.some((c) => c.components.some((x) => x.label === '谓语')));
  assert.ok(w.clauses.some((c) => c.type === '主语从句'));
  assert.ok(w.clauses.some((c) => c.type === '主语从句'));
  const cleft = one('That quiet moment of discovery is what makes the journey worthwhile.');
  assert.ok(cleft.clauses.some((c) => c.type === '表语从句'));
  assert.match(w.clauses[0].note, /what/i);
});

test('questions and imperative', () => {
  has(one('Can you help me?'), [['you','subject'],['Can','predicate'],['help','predicate'],['me','object']]);
  const q = analyze('Is it useful?').sentences[0];
  assert.equal(q.type, '疑问句');
  const i = one('Read every day.');
  assert.equal(i.type, '祈使句');
  assert.equal(i.tokens.find((t) => t.raw === 'Read').role, 'predicate');
});

test('contractions, Unicode punctuation and option text are preserved', () => {
  const a = analyze("Don't stop. It’s fine. A) curiosity B) wisdom");
  assert.deepEqual(a.sentences.map((s) => s.raw), ["Don't stop.", 'It’s fine.', 'A) curiosity B) wisdom']);
  assert.equal(a.text, "Don't stop. It’s fine. A) curiosity B) wisdom");
  for (const s of a.sentences) assert.ok(s.tokens.map((t) => t.raw).join('').replace(/\s+/g, '') === s.raw.replace(/\s+/g, ''), 'rendering never drops or duplicates a character');
});

test('empty input and large input fail visibly, never silently', () => {
  assert.throws(() => analyze('   '), /还没有文章/);
  assert.throws(() => analyze('12345 !!!'), /没有找到英文/);
  assert.throws(() => analyze('a '.repeat(40000)), /超过/);
});

test('local dictionary resolves inflections and returns a tidy Chinese gloss', () => {
  const r = lookupLocal('children');
  assert.equal(r.source, 'local');
  assert.ok(['child','children'].includes(r.headword));
  assert.ok(r.groups[0].defs.join(' ').includes('孩子') || r.groups[0].defs.join(' ').includes('儿童'));
  assert.ok(lookupLocal('discoveries').groups[0].defs[0].includes('发现'));
  assert.ok(lookupLocal('improvements').groups[0].defs[0].includes('改善'));
  assert.equal(lookupLocal('zzznotaword'), null);
});

test('online fallback is isolated from local hits; errors are clear', async () => {
  const original = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = { getItem:(k) => store.get(k) ?? null, setItem:(k,v) => store.set(k,v) };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok:true, json:async () => ({ responseStatus:200, responseData:{ translatedText:'偶然发现' }, matches:[] }) });
  setSource({ online:true, endpoint:'' });
  const record = { source:'online', origin:'MyMemory 在线翻译', word:'testfixtureword', translated:'测试', online:true };
  cacheOnline('testfixtureword', record);
  assert.equal(readCachedOnline('testfixtureword').translated, '测试');
  assert.equal(lookupLocal('testfixtureword'), null);
  assert.equal((await lookupOnline('testfixtureword')).translated, '偶然发现');
  globalThis.fetch = async () => ({ ok:false, status:429, json:async () => ({ responseStatus:429 }) });
  await assert.rejects(() => lookupOnline('anotherfixtureword'), /稍后再试|额度/);
  globalThis.fetch = originalFetch; globalThis.localStorage = original;
});

test('passage translation splits long English at natural boundaries without losing words', () => {
  const long = Array.from({ length: 22 }, (_, i) => `Sentence number ${i + 1} explains why this idea matters.`).join(' ');
  const pieces = splitPassage(long, 450);
  assert.ok(pieces.length >= 2);
  assert.ok(pieces.every((p) => p.length <= 450 && p.length > 0));
  assert.equal(pieces.join(' ').replace(/\s+/g, ' '), long.replace(/\s+/g, ' ').trim());
  assert.match(pieces[0], /Sentence number \d+ explains why this idea matters\.$/);
  const noSpaces = 'A'.repeat(910);
  assert.equal(splitPassage(noSpaces, 450).join(''), noSpaces);
});

test('passage translation keeps paragraph breaks, reuses a finished paragraph and never caches failures', async () => {
  const oldStorage = globalThis.localStorage, oldFetch = globalThis.fetch;
  const store = new Map();
  globalThis.localStorage = { getItem:(k) => store.get(k) ?? null, setItem:(k,v) => store.set(k,v) };
  setSource({ online:true, endpoint:'' });
  globalThis.__CIJIAN_AZURE__ = { key:'test-azure-key', region:'eastasia' };
  const queries = [];
  const answerFor = (text) => text.startsWith('A') ? '甲段译文。' : '乙段译文。';
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('api.cognitive.microsofttranslator.com')) {
      const text = JSON.parse(options.body)[0].Text;
      queries.push(text);
      return { ok:true, status:200, json:async () => ([{ translations:[{ text:answerFor(text), to:'zh-Hans' }] }]) };
    }
    const q = decodeURIComponent(new URL(url).searchParams.get('q'));
    queries.push(q);
    return { ok:true, status:200, json:async () => ({ responseStatus:200, responseData:{ translatedText:answerFor(q) } }) };
  };
  const result = await translateArticle(['A short paragraph.', 'B short paragraph.']);
  cachePassage('A short paragraph.', { translated:'甲段译文。', origin:'Azure 在线翻译' });
  cachePassage('B short paragraph.', { translated:'乙段译文。', origin:'Azure 在线翻译' });
  assert.equal(result.translated, '甲段译文。\n\n乙段译文。');
  assert.equal(result.reused, 0);
  assert.equal(queries.length, 2, 'Azure is used first for both paragraphs');
  const again = await translateArticle(['A short paragraph.', 'B short paragraph.'], { read:readCachedPassage });
  assert.equal(again.reused, 2); assert.equal(queries.length, 2, 'both paragraphs come from local cache');
  globalThis.fetch = async () => ({ ok:false, status:429, json:async () => ({ responseStatus:429, quotaFinished:true, responseData:{ translatedText:'MYMEMORY WARNING: USED ALL AVAILABLE FREE TRANSLATIONS' } }) });
  await assert.rejects(() => translateText('An unavailable but valid sentence.'), /额度|限额|稍后/);
  assert.equal(readCachedPassage('An unavailable but valid sentence.'), null);
  globalThis.fetch = async () => ({ ok:true, status:200, json:async () => ({ responseStatus:403, responseData:{ translatedText:'QUERY LENGTH LIMIT EXCEEDED. MAX ALLOWED QUERY : 500 CHARS' } }) });
  await assert.rejects(() => translateText('A different valid sentence.'), /长度|缩短/);
  settingsOff: { setSource({ online:false }); await assert.rejects(() => translateText('Never sent offline.'), /未开启/); }
  globalThis.fetch = oldFetch; globalThis.localStorage = oldStorage; setSource({ online:true }); delete globalThis.__CIJIAN_AZURE__;
});

test('Azure Translator is the primary online line and MyMemory is the fallback', async () => {
  const oldStorage = globalThis.localStorage, oldFetch = globalThis.fetch;
  const store = new Map();
  globalThis.localStorage = { getItem:(k) => store.get(k) ?? null, setItem:(k,v) => store.set(k,v) };
  setSource({ online:true, endpoint:'' });
  globalThis.__CIJIAN_AZURE__ = { key:'test-azure-key', region:'eastasia' };
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes('api.cognitive.microsofttranslator.com')) {
      return { ok:true, status:200, json:async () => ([{ translations:[{ text:'你好，世界', to:'zh-Hans' }] }]) };
    }
    throw new Error('MyMemory should not be called when Azure succeeds');
  };
  const primary = await translateText('Hello world.');
  assert.equal(primary.translated, '你好，世界');
  assert.match(primary.origin, /Azure/);
  assert.equal(calls.length, 1);
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    if (String(url).includes('api.cognitive.microsofttranslator.com')) return { ok:false, status:403, json:async () => ({ error:{ code:403001, message:'quota exceeded' } }) };
    return { ok:true, status:200, json:async () => ({ responseStatus:200, responseData:{ translatedText:'备用译文。' } }) };
  };
  calls.length = 0;
  const fallback = await translateText('Another valid English sentence.');
  assert.equal(fallback.translated, '备用译文。');
  assert.match(fallback.origin, /MyMemory/);
  assert.equal(calls.length, 2, 'Azure is tried once and then MyMemory takes over');
  globalThis.fetch = oldFetch; globalThis.localStorage = oldStorage; delete globalThis.__CIJIAN_AZURE__;
});

test('longest role groups own the tint in a colored sentence, including determiners', () => {
  const s = one('That quiet moment of discovery is what makes the journey worthwhile.');
  const roles = roleForTokens(s);
  const roleOf = (word) => roles.get(s.tokens.find((t) => t.raw === word).id);
  assert.equal(roleOf('That'), 'subject'); assert.equal(roleOf('discovery'), 'subject');
  assert.equal(roleOf('is'), 'predicate'); assert.equal(roleOf('makes'), 'predicate');
  assert.equal(roleOf('journey'), 'object'); assert.equal(roleOf('worthwhile'), 'comp');
  const html = coloredWords(s.tokens, { roleFor:(t) => roles.get(t.id) || 'other', tabbable:false });
  assert.ok(html.includes('word-block block-subject')); assert.ok(html.includes('word-block block-predicate'));
  assert.ok(html.includes('data-action="trans-word"')); assert.ok(html.includes('data-token="9"'));
  assert.ok(html.includes('>journey</button>'));
});

test('few word-family entries are available for common words', async () => {
  const happy = JSON.parse(await (await import('node:fs/promises')).readFile('public/lexicon/relations.json','utf8')).happy;
  assert.ok(happy.derived.includes('happiness'));
  assert.ok(happy.antonym.includes('unhappy'));
});

test('clause types are named by their function in the sentence', () => {
  const cases = [
    ['When we pay attention to small things, ordinary moments can become surprising discoveries.', ['时间状语从句', '主句']],
    ['Although mistakes are a natural part of learning, they show us where our understanding can grow.', ['让步状语从句', '主句', '宾语从句']],
    ['I know that he is honest.', ['主句', '宾语从句']],
    ['I wonder whether she will agree.', ['主句', '宾语从句']],
    ['She asked me where I lived.', ['主句', '宾语从句']],
    ['She asked me if I was tired.', ['主句', '宾语从句']],
    ['The truth is that he never gave up.', ['主句', '表语从句']],
    ['The question is whether we should go.', ['主句', '表语从句']],
    ['That is why I came here.', ['主句', '表语从句']],
    ['What he said is true.', ['主语从句', '主句']],
    ['Whether he will come is uncertain.', ['主语从句', '主句']],
    ['It is important that we practice every day.', ['主句', '主语从句']],
    ['The news that he passed the exam excited us.', ['主句', '同位语从句']],
    ['The book that I bought is useful.', ['主句', '定语从句']],
    ['I remember the day when we first met.', ['主句', '定语从句']],
    ['The reason why he left is unclear.', ['主句', '定语从句']],
    ['I have a friend who lives in Beijing.', ['主句', '定语从句']],
    ['The house in which he lived was old.', ['主句', '定语从句']],
    ['She runs faster than I expected.', ['主句', '比较状语从句']],
  ];
  for (const [text, types] of cases) {
    const s = one(text);
    assert.deepEqual(s.clauses.map((c) => c.type), types, `${text}\nGot: ${s.clauses.map((c) => `${c.type}:${c.components.map((p) => p.label + '=' + p.text).join(' / ')}`).join(' | ')}`);
    assert.ok(s.clauses.every((c) => c.components.length > 0), `every clause has a breakdown: ${text}`);
  }
});

test('a sentence can be parsed independently and roles remain attached within that sentence', () => {
  const a = analyze('I know that he is honest. She asked me where I lived.').sentences;
  const a2 = analyze('She asked me where I lived.').sentences[0];
  assert.deepEqual(a2.clauses.map((c) => [c.type, c.components.map((x) => x.text)]), a[1].clauses.map((c) => [c.type, c.components.map((x) => x.text)]));
  assert.ok(a2.tokens.filter((t) => t.isWord).every((t) => t.role));
  const names = analyze('That quiet moment of discovery is what makes the journey worthwhile.').sentences[0].clauses.map((c) => c.type);
  assert.ok(names.includes('表语从句'));
});

test('the imperative guide is recognized as a verb and the sentence has no spurious clauses', () => {
  const s = one('So choose a small passage today, read it slowly, and let curiosity guide you.');
  assert.equal(s.type, '祈使句');
  assert.deepEqual(s.clauses.map((c) => c.type), ['主句']);
  assert.ok(s.tokens.filter((t) => ['let', 'choose', 'read'].includes(t.key)).every((t) => t.role === 'predicate'));
  assert.ok(['comp','predicate'].includes(s.tokens.find((t) => t.key === 'guide').role));
});
