import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/analyzer.js';
import { lookupLocal, lookupOnline, cacheOnline, readCachedOnline, setSource } from '../src/lexicon.js';

const one = (text) => analyze(text).sentences[0];
const roles = (s) => s.tokens.filter((t) => t.isWord).map((t) => `${t.raw}:${t.role}`);
const has = (s, pairs) => { for (const [word, role] of pairs) assert.ok(s.tokens.some((t) => t.raw.toLowerCase() === word.toLowerCase() && (t.role === role || t.roles.includes(role))), `${word} should be ${role}:\n${roles(s)}\n${s.tokens.map((t) => t.roleLabel).join(' ')}`); };

test('basic SVO and modifiers', () => {
  const s = one('The curious student quickly solved the difficult problem.');
  has(s, [['student','subject'],['solved','predicate'],['problem','object'],['quickly','adverbial']]);
  assert.equal(s.tokens.find((t) => t.raw === 'solved').form, 'VBD');
  assert.equal(one('She reads every morning.').tokens.find((t) => t.raw === 'every').role, 'adverbial');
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
  const group = s.components.find((c) => c.role === 'subject' && c.text.startsWith('the children playing'));
  assert.ok(group, 'post-nominal participle is kept under the subject group:\n' + JSON.stringify(s.components));
  assert.ok(['NOUN','VERB'].includes(playing.pos), 'playing is recognised as a word form in the subject');
  assert.match(playing.roleLabel, /名词修饰语|后置定语|补充成分/);
});

test('gerund subject; infinitive result stays bounded (known limit)', () => {
  has(one('Reading books can improve our vocabulary.'), [['Reading','subject'],['can','predicate'],['improve','predicate'],['vocabulary','object']]);
  // ponytail: the rule layer doesn't yet reliably recognize to-infinitive subjects.
  // Output stays under the explicit assistant disclaimer; upgrade with a dependency model.
  const inf = one('To learn a language takes time.');
  assert.equal(inf.tokens.find((t) => t.raw === 'learn').roles.includes('nonfinite'), false);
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
  has(r, [['book','subject'],['bought','predicate'],['is','predicate'],['useful','predicative']]);
  const w = one('What makes learning words enjoyable is using them in stories.');
  assert.ok(w.components.some((c) => c.label === '主语'));
  assert.ok(w.components.some((c) => c.label === '谓语'));
  assert.match(w.clauses[0].note, /What/);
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

test('few word-family entries are available for common words', async () => {
  const happy = JSON.parse(await (await import('node:fs/promises')).readFile('public/lexicon/relations.json','utf8')).happy;
  assert.ok(happy.derived.includes('happiness'));
  assert.ok(happy.antonym.includes('unhappy'));
});
