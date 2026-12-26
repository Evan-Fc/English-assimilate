// Rendering helpers for the bilingual reader. Tokens remain buttons so every
// colored word can be inspected without leaving the current sentence or panel.
import { ROLES, esc } from './analyzer.js';
import { lookupLocal } from './lexicon.js';

const WORD = /[A-Za-z]+(?:[’'][A-Za-z]+)*(?:-[A-Za-z]+)*|\d+(?:[.,]\d+)*/g;
export function paragraphsOf(analysis) {
  const groups = [];
  let last = null;
  for (const s of analysis?.sentences || []) {
    if (!last || s.line !== last.line) { last = { line: s.line, sentences: [], raw: '' }; groups.push(last); }
    last.sentences.push(s);
    last.raw += (last.raw ? ' ' : '') + s.raw;
  }
  return groups;
}

// Color the largest complete role group first, then fill small uncovered words
// (articles, determiners) with the same tint as their surrounding group. That
// turns a whole sentence into readable colored phrase blocks instead of isolated
// underlined words. Token ids always refer to the original sentence analysis.
export function roleForTokens(sentence) {
  const roles = new Map();
  const parts = [];
  for (const c of sentence.clauses || []) for (const p of c.components || []) {
    if (!p.ids?.length || p.clause) continue;
    parts.push({ role: p.role, text: p.text || '', ids: p.ids.slice(), weight: p.ids.length * 10 + (p.text?.length || 0) });
  }
  parts.sort((a, b) => b.weight - a.weight || a.ids[0] - b.ids[0]);
  for (const p of parts) for (const id of p.ids) if (!roles.has(id)) roles.set(id, p.role);
  // Uncovered function words adjacent to a colored phrase belong visually to
  // that phrase: this is why "The book" is one blocks, not "The" floating apart.
  for (const t of sentence.tokens) {
    if (!t.isWord || roles.has(t.id)) continue;
    let prev, next;
    for (let i = t.index - 1; i >= 0 && sentence.tokens[i]?.isWord; i--) { const r = roles.get(sentence.tokens[i].id); if (r) { prev = r; break; } }
    for (let i = t.index + 1; i < sentence.tokens.length; i++) { const q = sentence.tokens[i]; if (!q.isWord) { if (q.raw === '.' || q.raw === ';' || q.raw === ':') break; continue; } const r = roles.get(q.id); if (r) { next = r; break; } }
    const fallback = t.role && t.role !== 'other' ? t.role : next || prev;
    roles.set(t.id, fallback || 'other');
  }
  return roles;
}

// Render a contiguous or partial token range as clickable colored words.
// options: { ids?: Set<number>, pulseIds?: Set<number>, kind: 'sentence'|'clause'|'paragraph'|'article', roleFor(token): role }
// A token never loses its identity: each word is its own button, so lookup and
// in-panel highlighting can address the exact occurrence.
export function coloredWords(tokens, { ids = null, relationIds = null, roleFor = null, kind = 'sentence', tabbable = true } = {}) {
  let last = null, out = '', prevRole = null;
  const colored = new Set();
  for (const t of tokens) {
    if (!t.isWord) {
      out += `<span class="trans-punct">${esc(t.raw)}</span>`;
      last = t;
      continue;
    }
    const role = typeof roleFor === 'function' ? roleFor(t) : (t.role || 'other');
    const shown = ROLES[role] ? role : 'other';
    if (last && t.start > last.start + last.raw.length) out += prevRole === shown ? ' ' : '</span> <span class="word-block-gap"></span>';
    if (prevRole !== shown) out += `<span class="word-block block-${shown}" style="--rc:${ROLES[shown]?.color || '#777'}">`;
    const classes = ['grammar-word', 'role-' + shown];
    // A word can belong to two overlapping groups (e.g. a pronoun at the start
    // of an embedded clause); keep the primary role color for stable visuals.
    if (ids?.has(t.id)) classes.push('is-focus');
    if (relationIds?.has(t.id)) classes.push('is-linked');
    const label = t.roleLabel || (ROLES[shown]?.label || '句子成分');
    out += `<button type="button" class="${classes.join(' ')}" style="--rc:${ROLES[shown]?.color || '#777'}" data-action="trans-word" data-token="${t.id}" data-sentence-id="${t.sentence ?? t.sentenceIndex ?? ""}" data-kind="${kind}" aria-label="${esc(t.raw)} · ${esc(label)}" title="${esc(label)}"${tabbable ? '' : ' tabindex="-1"'}>${esc(t.raw)}</button>`;
    colored.add(t.id);
    last = t; prevRole = shown;
  }
  if (prevRole) out += '</span>';
  return out;
}

export function roleLegendHtml(active = null) {
  const list = ['subject', 'predicate', 'object', 'predicative', 'comp', 'adverbial', 'attributive', 'nonfinite', 'connector'];
  return list.map((r) => `<button type="button" class="legend-chip trans-legend-chip ${active === r ? 'active' : ''}" data-action="trans-filter" data-role="${r}" aria-pressed="${active === r}" style="--rc:${ROLES[r].color}"><i></i>${ROLES[r].label}</button>`).join('');
}

function localLookupWord(word) { const entry = lookupLocal(word.toLowerCase()); return entry && entry.groups?.length ? entry : null; }

// Short meaning + part of speech only; full dictionary, pronunciation and word
// family stay in the normal dock. This lookup stays entirely in the browser.
export function quickGloss(word) {
  const entry = localLookupWord(word);
  if (!entry) return '';
  const g = (entry.groups || []).find((x) => x.defs?.length);
  if (!g) return '';
  return `${g.pos} · ${g.defs.slice(0, 2).join('；')}`;
}
