// 词间 · 浏览器内的英语精读分析
// winkNLP 负责分句、词性、原形；下面是一套可检查的语法规则：
// 先定位谓语，再找主语、宾语、补语和修饰成分。它是学习辅助，不是人工标注。
import winkNLP from 'wink-nlp';
import model from 'wink-eng-lite-web-model';
import { analyzeSyntax } from './syntax.js';

const nlp = winkNLP(model);
const its = nlp.its;

export const POS = { NOUN:'名词', PROPN:'专有名词', PRON:'代词', VERB:'动词', AUX:'助动词', ADJ:'形容词', ADV:'副词', DET:'限定词', ADP:'介词', CCONJ:'并列连词', SCONJ:'从属连词', PART:'小品词', NUM:'数词', INTJ:'感叹词', SYM:'符号', X:'其他', PUNCT:'标点' };
export const ROLES = {
  subject:{ label:'主语', color:'#176b80', soft:'#d7eff4', desc:'句子陈述的对象。常放在句首，回答“谁 / 什么”。' },
  predicate:{ label:'谓语', color:'#cb552f', soft:'#ffe1d1', desc:'说明主语做什么、是什么或怎么样。核心通常是实义动词或系动词。' },
  object:{ label:'宾语', color:'#aa6a12', soft:'#ffebc7', desc:'及物动词后面的承受者或结果，常为名词、代词、动名词。' },
  predicative:{ label:'表语', color:'#8951a0', soft:'#f1e0f5', desc:'位于系动词后，说明主语的身份、性质或状态。' },
  comp:{ label:'宾补', color:'#9b4250', soft:'#fae0e1', desc:'补充说明宾语的状态或动作，与宾语有逻辑上的主谓关系。' },
  adverbial:{ label:'状语', color:'#29785a', soft:'#d9f2e4', desc:'修饰谓语或整句，说明时间、地点、方式、原因、目的、让步等。' },
  attributive:{ label:'定语', color:'#5466aa', soft:'#e4eaff', desc:'修饰名词或代词，说明“什么样的 / 哪一个”。' },
  connector:{ label:'连接词', color:'#726a5d', soft:'#eeeae1', desc:'连接句子、分句或引出从句，提示逻辑关系。' },
  nonfinite:{ label:'非谓语', color:'#805d8f', soft:'#f2e8f5', desc:'不定式、动名词、分词等动词形式，不独立充当句子的谓语。' },
  other:{ label:'其他', color:'#776e61', soft:'#eeeae1', desc:'独立成分或需要结合语境判断的补充信息。' },
};
const SUB = new Set('although though because since unless until while whereas if whenever wherever whether once lest'.split(' '));
const SUB_EXT = new Set('although though because unless until while whereas whenever wherever whether once lest'.split(' '));
const COCONJ = new Set(['and','but','or','so','yet','nor']);
const BE = new Set('be am is are was were been being'.split(' '));
const MODAL = new Set('can could may might must shall should will would'.split(' '));
const HAVE = new Set('have has had'.split(' '));
const NOUN_FIX = new Set('school work book books home house time life world road paper water friend practice example language music tea coffee breakfast lunch dinner class holiday summer winter week morning evening night year day chance idea problem question answer plan reason result experience course job career family mother father teacher student child children city country town place room news fact truth hope love light mind matter word words people person village garden park road bus bike car train plane phone computer letter message story stories science history art english chinese physics maths math'.split(' '));
const NONFINITE_MODIFIERS = new Set('standing sitting lying hanging running walking coming waiting looking living growing shining moving flowing falling rising burning smiling crying sleeping dancing singing leading following existing remaining missing'.split(' '));
const VERB_ONLY = new Set('go goes went gone come comes came get gets got give gives gave take takes took make makes made see sees saw know knows knew think thinks thought feel feels felt become becomes became leave leaves left bring brings brought run runs ran keep keeps kept begin begins began seem seems seemed help helps helped show shows showed hear hears heard play plays played move moves moved live lives lived believe believes believed speak speaks spoke write writes wrote stay stays stayed wait waits waited study studies studied learn learns learned rain rains rained'.split(' '));
const INTRANSITIVE = new Set('go goes went gone come comes came arrive arrives arrived stay stays stayed live lives lived sleep sleeps slept happen happens happened occur occurs occurred exist exists existed die dies died sit sits sat stand stands stood wait waits waited work works worked smile smiles smiled laugh laughs laughed listen listens listened appear appears appeared rise rises rose fall falls fell belong belongs belonged travel travels travelled traveled'.split(' '));
const DO = new Set('do does did'.split(' '));
const LINK = new Set('be am is are was were been being seem seems seemed become becomes became remain remains remained appear appears appeared look looks looked sound sounds sounded feel feels felt grow grows grew turn turns turned'.split(' '));
const DET = new Set('a an the this that these those my your his her its our their some any each every no either neither another both all many much more most few several such'.split(' '));
const CAUSATIVE_LITE = new Set('let lets made make makes help helps helped see sees saw seen watch watches watched hear hears heard feel feels felt notice notices noticed'.split(' '));
const PREPOS = new Set('of in on at to for with from by about as into onto over under between among through during before after without within against toward towards across behind beyond around upon throughout despite besides unlike plus inside outside per via along up down off since until like than'.split(' '));
const WH = new Set('what who whom whose which when where why how'.split(' '));
const REL = new Set(['who','whom','whose','which']);
const REPORT = new Set('say says said tell tells told think thinks thought believe believes believed know knows knew realize realizes realized understand understands understood admit admits admitted suggest suggests suggested explain explains explained hope hopes hoped feel feels felt hear hears heard notice notices noticed find finds found'.split(' '));
const TIME = new Set('morning afternoon evening night day week month year weekend monday tuesday wednesday thursday friday saturday sunday summer winter spring autumn time moment'.split(' '));
const ADV_ATOM = new Set('today yesterday tomorrow tonight now then soon later already still just always never often sometimes usually rarely seldom again perhaps maybe almost nearly too very really quietly quickly silently carefully suddenly finally recently gradually merely simply actually probably certainly only even ever yet there here together alone abroad home instead however therefore otherwise meanwhile firstly lastly'.split(' '));
const IRREG = { ran:['run','VBD'], went:['go','VBD'], gone:['go','VBN'], saw:['see','VBD'], seen:['see','VBN'], made:['make','VBD'], gave:['give','VBD'], given:['give','VBN'], took:['take','VBD'], taken:['take','VBN'], came:['come','VBD'], found:['find','VBD'], thought:['think','VBD'], brought:['bring','VBD'], bought:['buy','VBD'], taught:['teach','VBD'], wrote:['write','VBD'], written:['write','VBN'], spoke:['speak','VBD'], spoken:['speak','VBN'], knew:['know','VBD'], known:['know','VBN'], grew:['grow','VBD'], grown:['grow','VBN'], held:['hold','VBD'], kept:['keep','VBD'], left:['leave','VBD'], felt:['feel','VBD'], told:['tell','VBD'], became:['become','VBD'], began:['begin','VBD'], begun:['begin','VBN'], drank:['drink','VBD'], driven:['drive','VBN'], drove:['drive','VBD'], fell:['fall','VBD'], fallen:['fall','VBN'], forgot:['forget','VBD'], forgotten:['forget','VBN'], chosen:['choose','VBN'], chose:['choose','VBD'], understood:['understand','VBD'], stood:['stand','VBD'], met:['meet','VBD'], sent:['send','VBD'], spent:['spend','VBD'], built:['build','VBD'], heard:['hear','VBD'], paid:['pay','VBD'], said:['say','VBD'], won:['win','VBD'], slept:['sleep','VBD'], swam:['swim','VBD'], rang:['ring','VBD'], sang:['sing','VBD'], sung:['sing','VBN'], threw:['throw','VBD'], thrown:['throw','VBN'], ate:['eat','VBD'], eaten:['eat','VBN'], rose:['rise','VBD'], risen:['rise','VBN'], done:['do','VBN'], got:['get','VBN'], gotten:['get','VBN'], shown:['show','VBN'], led:['lead','VBD'], lay:['lie','VBD'], lain:['lie','VBN'], dealt:['deal','VBD'], meant:['mean','VBD'], sat:['sit','VBD'], spoke:['speak','VBD'], struck:['strike','VBD'], stuck:['stick','VBD'], swept:['sweep','VBD'], bore:['bear','VBD'], borne:['bear','VBN'] };
const PUNCT_INFO = {
  '.':['句号','陈述句常用句号收尾，遇到它先停一下。'], ',':['逗号','较短停顿，可分开状语、并列成分或插入语。'], ';':['分号','连接关系紧密的两个独立分句。'], ':':['冒号','引出解释、列举或例证。'], '?':['问号','表示疑问，也可用于反问。'], '!':['感叹号','表达强烈的语气或情感。'], '—':['破折号','制造停顿，引出解释、补充或转折。'], '–':['短破折号','连接范围或插入说明。'], '-':['连字符','连接词素组成复合词，或连接数字、时间段。'], '(':['左括号','开始补充说明或插入语。'], ')':['右括号','结束补充说明或插入语。'], '…':['省略号','表示停顿、未尽之意或省略。'], '...':['省略号','表示停顿、未尽之意或省略。'], '“':['左双引号','开始直接引语。'], '”':['右双引号','结束直接引语。'], '‘':['左单引号','开始直接引语。'], '’':['弯撇号 / 单引号','可表示所有格、缩写或引语。'], '"':['双引号','标出引语或强调。'], "'":['撇号 / 单引号','可表示所有格、缩写或引语。'], '/':['斜杠','分隔选项或表示“每”。'], '[':['左方括号','开始补充说明。'], ']':['右方括号','结束补充说明。'], '-':['连字符','连接词素组成复合词，或连接数字。'],
};
const bad = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
const clean = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/^[^a-z0-9]+|[^a-z0-9']+$/g, '');
const has = (t, set) => set.has(t.key) || set.has(t.lemma);

function formOf(t, prev) {
  const k = t.key;
  if (IRREG[k] && t.pos === 'VERB') {
    const [lemma, form] = IRREG[k];
    if (['written','spoken','taken','given','seen','known','grown','begun','fallen','forgotten','chosen','done','been','got','gotten','eaten','driven','broken','drawn','flown','frozen','hidden','proven','risen','shown','sung','worn','torn','thrown','born','borne','done','gone'].includes(k)) return { lemma, form: prev && (HAVE.has(prev.key) || BE.has(prev.key) || MODAL.has(prev.key)) ? 'VBN' : 'VBD' };
    return { lemma, form: prev && HAVE.has(prev.key) ? 'VBN' : prev && MODAL.has(prev.key) ? 'V' : 'VBD' };
  }
  if (/ing$/.test(k) && k.length > 3 && t.pos === 'VERB') return { lemma:t.lemma, form:'ING' };
  if (/ed$/.test(k) && k.length > 3 && t.pos === 'VERB') return { lemma:t.lemma, form: prev && (HAVE.has(prev.key) || BE.has(prev.key) || MODAL.has(prev.key)) ? 'VBN' : 'VBD' };
  if (/s$/.test(k) && !/(ss|us|is)$/.test(k) && t.pos === 'VERB') return { lemma:t.lemma, form:'VBZ' };
  return { lemma:t.lemma, form: t.pos === 'VERB' ? 'V' : '' };
}

function makeSentence(raw, line, start, index) {
  const st = nlp.readDoc(raw).sentences().itemAt(0);
  const tokens = [];
  let cursor = 0, id = 0;
  const ts = st.tokens();
  for (let k = 0; k < ts.length(); k++) {
    const tk = ts.itemAt(k); if (tk.out(its.type) === 'space') continue;
    const value = tk.out(its.value);
    let rel = raw.indexOf(value, cursor); if (rel < 0) rel = cursor;
    const t = { raw:value, key:clean(value), pos:tk.out(its.pos), originalPos:tk.out(its.pos), lemma:tk.out(its.lemma) || clean(value), start:start + rel, line, sentence:index, isWord:/[A-Za-z]/.test(value), roles:[], role:'', roleLabel:'', roleDetail:'' };
    tokens.push(t); cursor = Math.max(cursor, rel + value.length);
  }
  fixTokens(tokens);
  return { index, raw, line, start, tokens };
}

function fixTokens(ts) {
  const n = ts.length;
  for (let i = 0; i < n; i++) {
    const t = ts[i], p = ts[i - 1], nx = ts[i + 1], k = t.key;
    if (!t.isWord) { t.pos = 'PUNCT'; t.form = ''; continue; }
    if (i === 0 && ['so','however','therefore','instead','meanwhile','first','firstly','finally','also','still','now','then'].includes(k) && nx && nx.pos !== 'AUX') t.pos = 'ADV';
    // Wh-adverbs introduce clauses in these syntactic frames; keep their
    // lexical key for classification, but don't let them enter a subject NP.
    if (['when','whereever','wherever','where','why','how'].includes(k)) t.pos = 'SCONJ';
    if (k === 'whether') t.pos = 'SCONJ';
    if (['my','your','his','her','its','our','their'].includes(k) && ((nx && ['NOUN','ADJ','PROPN','NUM'].includes(nx.pos)) || DET.has(nx?.key))) t.pos = 'DET';
    if (k === 'her' && p && ['VERB','ADP','AUX'].includes(p.pos) && !(nx && ['NOUN','ADJ','PROPN','NUM'].includes(nx.pos))) t.pos = 'PRON';
    if (k === 'that' && p && (REPORT.has(p.key || '') || REPORT.has(p.lemma || '') || REPORT.has(ts[i - 2]?.key || '') || ['must','can','should','would','will','is','was','are','were','clear','obvious'].includes(p.key)) && nx && nx.pos !== 'AUX' && nx.isWord && !(p.pos === 'NOUN' || p.pos === 'PROPN')) t.pos = 'SCONJ';
    if (k === 'that' && nx && (nx.pos === 'PRON' || nx.pos === 'DET' || nx.key === 'there') && p && (p.pos === 'NOUN' || REPORT.has(p.key)) ) t.pos = nx.pos === 'DET' || nx.key === 'there' ? 'SCONJ' : 'PRON';
    if (k === 'what' && nx && ['AUX','VERB'].includes(nx.pos)) t.pos = 'PRON';
    if (k === 'which' && p && ['NOUN','PROPN','PRON'].includes(p.pos)) t.pos = 'PRON';
    if (MODAL.has(k) || DO.has(k) || HAVE.has(k) || BE.has(k)) {
      if (DO.has(k) && p && (p.pos === 'PRON' || p.pos === 'NOUN' || p.pos === 'PROPN' || p.pos === 'VERB') && p.pos !== 'AUX' && !MODAL.has(p.key) && !DO.has(p.key) && ts.slice(0, i).some((x) => x.pos === 'AUX')) t.pos = 'VERB';
      else if (DO.has(k) && p && (p.key === 'to' || MODAL.has(p.key) || p.pos === 'AUX' && !DO.has(p.key))) t.pos = 'VERB';
      else if (k === 'have' && p && p.key === 'to') t.pos = 'VERB';
      else t.pos = 'AUX';
      if (p && p.pos === 'AUX' && DO.has(p.key) && t.pos === 'AUX' && DO.has(k)) t.pos = 'VERB';
    }
    if (ADV_ATOM.has(k) && ['NOUN','ADJ'].includes(t.pos) && !['last','next','more'].includes(k)) t.pos = 'ADV';
    if (k === 'to') t.pos = nx && (nx.pos === 'VERB' && !/ing$/.test(nx.key) && !!nx.originalPos && !NOUN_FIX.has(nx.key) && nx.originalPos !== 'NOUN' || ['be','have','do','go','get','take','make','read','learn','study','write','live','stay','work','improve','build','help','come','see','find','keep','give','use','create','continue','understand','open','notice','protect','share','avoid','spend'].includes(nx.key)) ? 'PART' : 'ADP';
    if (p && BE.has(p.key) && t.pos === 'NOUN' && /ing$/.test(t.key) && !t.nonfinite) { t.pos = 'VERB'; t.form = 'ING'; t.lemma = t.key === 'having' ? 'have' : t.lemma; }
    if (k === 'having') { t.pos = 'VERB'; t.form = 'ING'; t.lemma = 'have'; }
    // ADJ/NOUN + -ing is usually a reduced participle ("the woman standing there").
    if (p && ['ADJ','NOUN','ADV','ADP','PART'].includes(p.pos) && NONFINITE_MODIFIERS.has(k) && p.key !== 'to' && !BE.has(p.key)) t.pos = 'VERB';
    if (VERB_ONLY.has(k) && t.pos !== 'AUX' && (p && ['PRON','PART','AUX'].includes(p.pos) || ['rain','study'].includes(k) && i === 0 && nx && ['PRON','DET','ADV'].includes(nx.pos) || ['rain','work','walk','study','play','run','watch'].includes(k) && ['rain','book','water'].includes(p?.key))) t.pos = 'VERB';
    if (t.pos === 'AUX' && !BE.has(k) && !MODAL.has(k) && !HAVE.has(k) && !DO.has(k)) t.pos = 'AUX';
    if (['go','goes','went','gone','coming','came','get','gets','got','look','looks','looked','seem','seems','seemed','sound','sounds','sounded','taste','tastes','tasted','smell','smells','smelled','grow','grows','grew','turn','turns','turned','remain','remains','remained','stay','stays','stayed','appear','appears','appeared','become','becomes','became','feel','feels','felt'].includes(k)) t.pos = 'VERB';
    if (['excited','interested','tired','bored','worried','surprised','amazed','pleased','satisfied','frightened','disappointed','relaxed','confused','determined','encouraged','inspired','challenging','interesting','exciting','boring','surprising','relaxing','confusing','encouraging','inspiring','amazing','frightening','rewarding'].includes(k) && t.pos !== 'VERB') t.pos = 'ADJ';
    if (/ing$/.test(k) && k.length > 3) {
      // Causatives and verbs of perception take a bare infinitive: let curiosity guide you.
      if (p && CAUSATIVE_LITE.has(p.key) && ts[i - 2] && ['NOUN','PRON'].includes(ts[i - 2].pos) && !['interesting','exciting','boring','surprising'].includes(k)) { t.pos = 'VERB'; t.form = 'V'; t.lemma = k; continue; }
      const prevAux = p && (p.pos === 'AUX' || BE.has(p.key) || HAVE.has(p.key) || MODAL.has(p.key));
      const prevNoun = p && ['NOUN','PROPN','PRON'].includes(p.pos);
      const takeIng = p && (['enjoy','enjoys','enjoyed','finish','finishes','finished','stop','stops','stopped','avoid','avoids','avoided','mind','minds','minded','keep','keeps','kept','suggest','suggests','suggested','consider','considers','considered','imagine','imagines','imagined','miss','misses','missed','risk','risks','risked','practice','practices','practiced','remember','remembers','remembered','spend','spends','spent','include','includes','included','waste','wastes','wasted','need','needs','needed'].includes(p.lemma || p.key) || ['enjoy','finish','stop','avoid','mind','keep','suggest','consider','imagine','miss','risk','practice','remember','spend','include','waste','need'].includes(p.key));
      if (prevAux) { t.pos = 'VERB'; }
      else if (takeIng) { t.pos = 'VERB'; }
      else if (k === 'reading' && i === 0 && nx && (nx.pos === 'NOUN' || nx.pos === 'DET' || nx.pos === 'ADJ')) { t.pos = 'VERB'; }
      else if (p && p.pos === 'SCONJ' && nx && (BE.has(nx.key) || MODAL.has(nx.key) || ['ADJ','ADV','DET','NOUN','PROPN','PRON'].includes(nx.pos)) && !['following','including','according','considering','during'].includes(k) && !BE.has(p.key)) { t.pos = 'VERB'; }
      else if (prevNoun && p.pos !== 'AUX' && !takeIng) { t.pos = ['DET','ADJ'].includes(k) ? 'ADJ' : p.key === 'go' && k === 'shopping' ? 'VERB' : 'NOUN'; }
      else if (['NOUN','PROPN','ADJ','VERB'].includes(t.pos) && !prevAux) t.pos = ['interesting','exciting','boring','surprising','relaxing','confusing','encouraging','inspiring','amazing','frightening','challenging','rewarding'].includes(k) ? 'ADJ' : ['morning','evening','nothing','something','anything','everything','thing','ceiling','during','wedding','building','meeting','clothing','beginning','ending'].includes(k) ? 'NOUN' : 'VERB';
      // Determiner / adjective before -ing noun: "the opening", "a meeting".
      if (p && (p.pos === 'DET' || ['of','for','by','without','before','after','in','on','at'].includes(p.key)) && p.pos !== 'AUX') t.pos = 'NOUN';
      // Progressive: be + V-ing. Also valid after auxiliary chain ("has been reading").
      if (p && (BE.has(p.key) || p.pos === 'AUX' && BE.has(p.lemma) || prevAux) && t.pos !== 'ADJ' && !['interesting','exciting','boring','surprising','relaxing','confusing','encouraging','inspiring','amazing','frightening','challenging','rewarding','following','during','according'].includes(k)) { t.pos = 'VERB'; t.form = 'ING'; }
      if (['interesting','exciting','boring','surprising','relaxing','confusing','encouraging','inspiring','amazing','frightening','challenging','rewarding'].includes(k) && !prevAux) t.pos = 'ADJ';
    }
    if (t.pos === 'VERB') { const f = formOf(t, p && (p.pos === 'AUX' || p.pos === 'ADV' ? tokensSkipAdv(ts, i) : p)); t.lemma = f.lemma; t.form = f.form; }
    else if (t.pos === 'AUX') {
      t.form = BE.has(k) ? 'BE' : MODAL.has(k) ? 'MODAL' : HAVE.has(k) ? 'HAVE' : 'DO';
      if (BE.has(k)) t.lemma = 'be';
    } else if (t.pos === 'ADJ') { t.form = 'ADJ'; }
    else t.form = '';
    if (k === 'not' || k === "n't") { t.pos = 'PART'; t.form='PART'; }
    if (['there','here','home','abroad'].includes(k) && p && ['VERB','AUX','ADP'].includes(p.pos)) { if (k === 'there' && i === 1 && BE.has(p.key)) continue; t.pos = 'ADV'; }
    if (t.pos === 'PROPN' && ['english','french','chinese','spanish','japanese'].includes(k) && p && ['VERB','ADP','DET'].includes(p.pos)) t.pos = 'NOUN'; // language names in object position
    if (k === 'like' && p && (BE.has(p.key) || ['look','looks','looked','seems','seemed','feel','feels','felt'].includes(p.key))) t.pos = 'ADP';
    if (p && ['ADP','ADJ','NOUN','ADV','PRON'].includes(p.pos) && NOUN_FIX.has(k) && !VERB_ONLY.has(k) && k !== 'school' && k !== 'work' && !(p.key === 'to' && nx && ['ADP','ADV'].includes(nx.pos))) t.pos = 'NOUN';
    if (p && ['ADJ','NOUN'].includes(p.pos) && NONFINITE_MODIFIERS.has(k) && !BE.has(p.key)) t.pos = 'VERB';
    if (t.pos === 'NOUN' && /ing$/.test(k) && p && ['PRON','NOUN','PROPN'].includes(p.pos) && ts[i - 2] && ['go','goes','went','see','sees','saw','seen','watch','watches','watched','hear','hears','heard','notice','notices','noticed','find','finds','found','keep','keeps','kept','catch','catches','caught','feel','feels','felt','remember','remembers','remembered'].includes(ts[i - 2].key || ts[i - 2].lemma)) t.pos = 'VERB';
    if (i === 0 && ['so','however','therefore','instead','meanwhile','first','firstly','finally','also','still','now','then'].includes(k)) { t.pos = 'ADV'; t.form = ''; t.role = ''; t.roleLabel = ''; t.roles = []; }
    if (k === 'so' && t.pos === 'ADV' && i === 0 && nx && nx.pos === 'ADJ') t.pos = 'ADV';
    // Final contextual normalisations, applied after the form rule has run.
    if (t.pos === 'VERB' && /ing$/.test(k)) {
      // A word tagged NOUN by the statistical model after a descriptive context is actually a reduced participle.
      if (p && (['ADJ','NOUN','ADV','ADP','PART'].includes(p.pos) || ['PRON','NOUN','PROPN'].includes(p.pos) && ts[i - 2]?.pos === 'VERB' && ts[i - 2]?.key !== 'to') && !(p.key === 'to' || p.pos === 'AUX' || BE.has(p.key) || HAVE.has(p.key) || MODAL.has(p.key) || ['go','goes','went','see','sees','saw','seen','watch','watches','watched','hear','hears','heard','notice','notices','noticed','keep','keeps','kept','find','finds','found','catch','catches','caught','feel','feels','felt','remember','remembers','remembered','enjoy','finish','stop','avoid','mind','suggest','consider','imagine','risk','practice','include','spend','waste'].includes(p.key))) { t.form = 'ING'; t.lemma = k.replace(/ing$/, ''); t.lemma = t.lemma.replace(/([^aeiou])\1$/, '$1'); if (['hav'].includes(t.lemma)) t.lemma='have'; }
      else if (p && (BE.has(p.key) || p.pos === 'AUX' && BE.has(p.lemma) || HAVE.has(p.key) || MODAL.has(p.key)) && !['interesting','exciting','boring','surprising','relaxing','confusing','encouraging','inspiring','amazing','frightening','challenging','rewarding'].includes(k)) { t.form = 'ING'; t.lemma = k === 'having' ? 'have' : t.lemma || k.replace(/ing$/,''); }
    }
    if (k === 'school' && p && ADP_FOR_SCHOOL.has(p.key)) { t.pos = 'NOUN'; t.form = ''; }
    if (['college','bed','prison','church'].includes(k) && p?.key === 'to') { t.pos = 'NOUN'; t.form = ''; }
    if (t.pos === 'ADP' && k === 'like' && p && BE.has(p.lemma || p.key)) t.form = '';
    // Causative / perception verbs take a bare infinitive: let curiosity guide you.
    if (CAUSATIVE_LITE.has(p?.key) && ['NOUN','PRON'].includes(ts[i - 2]?.pos) && ['guide','work','help','stay','go','come','do','make','take','read','write','speak','run','walk','feel','think','understand','notice'].includes(k)) t.pos = 'VERB';
    if (CAUSATIVE_LITE.has(p?.key) && ['guide','work','help','stay','go','come','do','make','take','read','write','speak','run','walk','feel','think','understand','notice'].includes(k)) { if (ts[i - 2]?.pos === 'NOUN' || ts[i - 2]?.pos === 'PRON') { t.pos = 'VERB'; t.form = 'V'; t.lemma = k; } }
    if (p && BE.has(p.lemma || p.key) && t.pos === 'VERB' && !p.nonfinite && ['interesting','exciting','boring','surprising','relaxing','confusing','encouraging','inspiring','amazing','frightening','challenging','rewarding','tired','excited','worried','pleased','satisfied','relaxed','interested','bored','surprised'].includes(k)) { t.pos = 'ADJ'; t.form = 'ADJ'; t.lemma = k; }
    if (t.originalPos === 'ADJ' && /ing$/.test(k) && t.pos === 'VERB' && t.form === 'ING' && !(p && ['AUX','VERB'].includes(p.pos))) { t.pos = 'ADJ'; t.form = 'ADJ'; t.lemma = k; }
    // If an adjective was changed to VERB earlier in this pass, honour the final tag.
    if (t.pos === 'ADJ') t.form = 'ADJ';
  }
  // After a modal, lexical be/have (e.g. "will stay") is never an auxiliary.
  for (let i = 1; i < n; i++) {
    const p = ts[i - 1], t = ts[i];
    if (p.pos === 'AUX' && MODAL.has(p.key) && t.isWord && t.pos === 'AUX' && ['be','have'].includes(t.key)) { t.pos = 'VERB'; t.form = 'V'; t.lemma = t.key; }
    // A finite form tagged AUX directly followed by a lexical verb is an auxiliary;
    // a wrongly tagged auxiliary with a base verb after it is the lexical verb ("will stay").
    if (t.pos === 'AUX' && ['V','VBD','VBZ'].includes(t.form) && !BE.has(t.key) && !HAVE.has(t.key) && !DO.has(t.key) && !MODAL.has(t.key) && ts.slice(i + 1).find(visible)?.pos === 'VERB') t.pos = 'VERB';
    // After a modal, predicate verbs come back to base form if they were mis-tagged finite.
    if (t.isWord && t.pos === 'VERB' && MODAL.has(p?.key) && ['VBD','VBZ'].includes(t.form)) t.form = 'V';
    // AUX at i-1 has been repaired to lexical; update preceding auxiliary classification.
    if (t.isWord && t.pos === 'AUX' && !BE.has(t.key) && !MODAL.has(t.key) && !HAVE.has(t.key) && !DO.has(t.key)) t.pos = 'VERB';
  }
  // An -ing form before a comma without a finite helper is a fronted participial phrase: "Instead of copying..., try..."
  for (let i = 2; i < n; i++) {
    const t = ts[i], p = ts[i - 1];
    if (/ing$/.test(t.key) && t.pos === 'NOUN' && ['of','after','before','by','without','in','for','from','on'].includes(p.key) && !ts.slice(0, i).some((x) => x.pos === 'AUX' || x.pos === 'VERB' && x.pos !== 'NOUN') && ts.slice(i + 1).some((x) => x.raw === ',')) { t.pos = 'VERB'; t.form = 'ING'; t.lemma = t.lemma || t.key.replace(/ing$/, ''); }
  }
  // passive / perfect forms after auxiliaries
  for (let i = 1; i < n; i++) {
    const t = ts[i], p = ts[i - 1];
    if (p.pos === 'AUX' && t.pos === 'VERB' && (BE.has(p.key) || HAVE.has(p.key) || MODAL.has(p.key) || p.form === 'MODAL') && IRREG[t.key]) {
      // was written -> VBN, has finished -> VBN; modal + base irregular "can ran" wrong, normally "run" not ran.
      if (['written','seen','known','given','taken','spoken','chosen','grown','driven','broken','drawn','flown','frozen','hidden','proven','risen','shown','sung','worn','torn','thrown','born','borne','gone','done','been','got','gotten','eaten','fallen','forgotten','begun'].includes(t.key) || HAVE.has(p.key)) t.form = 'VBN';
    }
    if (BE.has(p.key) && t.pos === 'VERB' && t.form === 'VBN') t.passive = true;
  }
  // "-ing" after auxiliary must be VERB
  for (let i = 1; i < n; i++) {
    const t = ts[i], p = ts[i - 1];
    if (['VERB','AUX'].includes(p.pos) && /ing$/.test(t.key) && ['NOUN','PROPN','ADJ'].includes(t.pos)) {
      if (t.originalPos === 'ADJ' && BE.has(p.lemma || p.key)) continue;
      t.pos = 'VERB'; t.form = 'ING';
    }
  }
  // A modal always takes a bare infinitive.
  for (let i = 1; i < n; i++) {
    const t = ts[i], p = ts[i - 1];
    if (MODAL.has(p.key) && t.pos === 'VERB' && t.form !== 'ING') t.form = 'V';
    if (p.key === 'to' && t.pos === 'VERB') t.form = 'V';
    if (BE.has(p.key) && /ing$/.test(t.key) && t.pos === 'VERB') { t.form = 'ING'; t.lemma = t.key === 'having' ? 'have' : t.lemma || t.key.replace(/ing$/, ''); }
    if (BE.has(p.key) && /ing$/.test(t.key) && t.pos === 'NOUN' && !t.nonfinite && t.originalPos !== 'NOUN') { t.pos = 'VERB'; t.form = 'ING'; }
  }
}
const ADP_FOR_SCHOOL = new Set(['to','at','in','from','near','for','of','by']);
function tokensSkipAdv(ts, i) { for (let j = i - 1; j >= 0; j--) { if (ts[j].pos === 'ADV' || ts[j].key === 'not') continue; return ts[j]; } return undefined; }

function tagOf(t) {
  if (!t.isWord) return { code:'PUNCT', label:(PUNCT_INFO[t.raw] || ['标点'])[0], family:'other' };
  let code = t.pos, label = POS[t.pos] || '其他';
  if (t.pos === 'VERB') { code = t.form || 'V'; label = t.lemma === 'have' && t.key === 'having' ? '动词 · have 的 -ing 形式' : { VBD:'动词 · 过去式', VBN:'动词 · 过去分词', ING:'动词 · -ing 形式', VBZ:'动词 · 第三人称单数', V:'动词 · 原形' }[code] || '动词'; }
  else if (t.pos === 'AUX') { code = t.form; label = { BE:'系动词 / 助动词 be', MODAL:'情态动词', HAVE:'助动词 have', DO:'助动词 do' }[code] || '助动词'; }
  else if (t.pos === 'PROPN') label = '专有名词';
  return { code, label, family: t.pos === 'VERB' || t.pos === 'AUX' ? 'verb' : ['NOUN','PROPN','PRON','NUM'].includes(t.pos) ? 'noun' : t.pos === 'ADJ' ? 'adj' : t.pos === 'ADV' ? 'adv' : t.pos === 'DET' ? 'det' : t.pos === 'ADP' ? 'link' : 'other' };
}

function setRole(t, role, label) { t.role = role; t.roleLabel = label; if (!t.roles.includes(role)) t.roles.push(role); }
const isFinite = (t) => t && t.isWord && t.pos === 'VERB' && ['V','VBZ','VBD'].includes(t.form);
const isVerb = (t) => t && t.isWord && ['VERB','AUX'].includes(t.pos);
const visible = (t) => t && t.isWord && t.pos !== 'PUNCT';
function wordsOf(ts, a, b) { return ts.filter((t, i) => i >= a && i < b && visible(t)); }

export function analyze(text) {
  const input = String(text || '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
  if (!input.trim()) throw new Error('还没有文章。先粘贴一段英语，再开始精读。');
  if (input.length > 60000) throw new Error('文章超过 6 万字符，请分成两篇再精读。');
  if (!/[A-Za-z]{2}/.test(input)) throw new Error('没有找到英文内容。请粘贴英语文章或题目。');
  const sentences = [], tokens = [];
  let offset = 0, sid = 0, tid = 0;
  for (const [li, line] of input.split('\n').entries()) {
    if (line.trim()) {
      const ss = nlp.readDoc(line).sentences();
      let hint = 0;
      for (let si = 0; si < ss.length(); si++) {
        const st = ss.itemAt(si), raw = st.out(its.value);
        const rel = line.indexOf(raw, hint); if (rel < 0) continue; hint = rel + raw.length;
        const s = makeSentence(raw, li + 1, offset + rel, ++sid);
        for (const t of s.tokens) { t.id = tid++; t.sentence = sid; t.line = li + 1; t.tag = tagOf(t); }
        analyzeSentence(s);
        s.tokens.forEach((t) => tokens.push(t)); sentences.push(s);
      }
    }
    offset += line.length + 1;
  }
  return { text: input, sentences, tokens, wordCount: tokens.filter((t) => t.isWord).length, uniqueCount:new Set(tokens.filter((t) => t.isWord).map((t) => t.key)).size, minutes:Math.max(1, Math.ceil(tokens.filter((t) => t.isWord).length / 170)) };
}

function analyzeSentence(s) {
  const ts = s.tokens;
  const parts = clauseRanges(ts);
  s.clauses = [];
  let inherited = null;
  for (let ci = 0; ci < parts.length; ci++) {
    const [a, b] = parts[ci];
    if (!wordsOf(ts, a, b).length) continue;
    const c = analyzeClause(ts, a, b, ci, parts, inherited);
    if (!c) continue;
    s.clauses.push(c);
    const m = c.components.find((x) => x.role === 'predicative' && x.text.startsWith('what '));
    if (m) {
      c.type = '复合句（含表语从句）';
      c.note = 'is 后面由 what 引导的从句整体作表语，说明主语是什么；what 在表语从句中作 makes 的宾语。';
    }
    if (c.note && c.note.includes('形式宾语')) c.type = '复合句（含形式宾语）';
    if (c.subjectText && !['定语从句','非谓语短语','独立短语'].includes(c.type)) inherited = c.subjectText;
    else if (c.subjectIds?.length && ci === parts.length - 1) inherited = c.subjectText;
    // Components are populated once the whole sentence has its final role tags.
    c.components = [];
  }
  const raw = s.raw;
  s.type = raw.trim().endsWith('?') ? '疑问句' : s.clauses.some((c) => c.imperative) ? '祈使句' : s.clauses.some((c) => ['状语从句','定语从句','宾语从句','主语从句','表语从句','同位语从句'].includes(c.type)) ? '复合句' : s.clauses.length > 1 ? '并列句 / 多从句' : '简单句';
  s.components = [];
  for (const c of s.clauses) {
    s.components.push({ role:'clause', label:`${c.type}${c.note ? ' · ' + c.note : ''}`, text:'', clause:true, id:'clause-' + c.id });
    for (const sub of c.components) if (!(c.whSubject && sub.role === 'predicate')) s.components.push(sub);
  }
  s.notes = [];
  if (s.clauses.length > 1) s.notes.push({ label:'分句', text:`共识别 ${s.clauses.length} 个语义块。先分块理解，再用连接词把意思连起来。` });
  if (s.clauses.some((c) => c.passive)) s.notes.push({ label:'语态', text:'被动语态：be + 过去分词，主语是动作的承受者。' });
  if (s.type === '疑问句') s.notes.push({ label:'句型', text:'疑问句：留意助动词、系动词或疑问词的位置；也可用于提出请求。' });
  if (s.type === '祈使句') s.notes.push({ label:'句型', text:'祈使句：you 被省略，动词原形开头，用来提出请求、建议或指令。' });
  if (s.clauses.some((c) => c.type === '主语从句')) s.notes.push({ label:'句型', text:'What 引导的从句整体作主语，后面的谓语与整个从句搭配。' });
  s.notes.push({ label:'提示', text:'机器辅助分析：多义词、省略句和复杂修饰可能有歧义，请结合上下文和整句意思核对。' });
  for (const c of s.clauses) { c.components = buildComponents(ts, c); c.note = c.note || ''; }
  s.components = s.clauses.flatMap((c) => c.components);
  // Second-pass structural model: finite verb groups and nested clause functions.
  // It augments the base tagger, never replacing the source sentence or tokens.
  try {
    const deep = analyzeSyntax(s);
    for (const nt of deep.tokens) {
      const t = s.tokens[nt.index];
      if (!t) continue;
      t.role = nt.role || 'other'; t.roleLabel = nt.roleLabel || ''; t.roles = [t.role];
      t.roleGroup = t.role;
      if (nt.word && nt.role && ROLES[nt.role]) t.roleDetail = ROLES[nt.role].desc;
    }
    // Use the inner clause role for shared tokens (for example, a relative pronoun).
    // The per-clause component groups were built from separate role maps in analyzeSyntax.
    // Only main clauses not already part of a smaller classification (plus main clause remainder) get the following roles.
    s.clauses = deep.clauses.filter((c)=>c.end>c.start).map((c,ci)=>({...c,id:'c'+ci,components:(c.components||[]).map(x=>({...x,ids:x.ids.map(i=>s.tokens[i]?.id).filter(v=>v!=null)})),note:c.note||''}));
    s.type = deep.type || s.type;
    s.components = s.clauses.flatMap(c=>c.components);
    s.notes = deep.notes.length ? deep.notes : [{label:'提示',text:'机器辅助分析：多义词、省略句和复杂修饰可能有歧义，请结合上下文与整句意思核对。'}];
    s.syntaxNotes = deep.notes;
  } catch (err) { console.error('Deep syntax fallback:',err); }
}

function clauseRanges(ts) {
  const n = ts.length, cuts = new Set();
  const add = (i) => { if (i > 0 && i < n && ts.slice(0, i).some(visible) && ts.slice(i).some(visible)) cuts.add(i); };
  for (let i = 0; i < n; i++) {
    const t = ts[i], k = t.key, p = ts[i - 1], nx = ts[i + 1], pp = ts[i - 2];
    if (!t.isWord) {
      if (/^[;—]$/.test(t.raw) || t.raw === '…' || t.raw === '...') add(i + 1);
      if (t.raw === ',') {
        const right = wordsOf(ts, i + 1, n);
        const hasFiniteRight = right.some(isFiniteVerb);
        const hasFiniteLeft = wordsOf(ts, 0, i).some(isFiniteVerb);
        // Comma before coordinating / subordinating clause.
        if (nx && ['and','but','so','yet','or','nor'].includes(nx.key) && right.some((x, xi) => xi > 0 && isFiniteVerb(x) && !['to','not'].includes(right[xi - 1].key))) add(i + 1);
        else if (nx && ['and','but','so','yet','or','nor'].includes(nx.key) && right.length > 3 && right.some((x, xi) => xi > 0 && isFiniteVerb(x) && right.slice(0, xi).some((w) => ['PRON','NOUN','PROPN','DET','ADV'].includes(w.pos)))) add(i + 1);
        else if (nx && (SUB.has(nx.key) || ['who','which','that','whose','what'].includes(nx.key)) && hasFiniteRight) add(i + 1);
        // Leading non-finite / fronted phrase then new independent clause.
        const leftAll = wordsOf(ts, 0, i);
        const startsPhrase = ts.slice(0, i).some((x) => x.pos === 'VERB' && ['ING','VBN'].includes(x.form)) && !leftAll.some(isFiniteVerb) || (SUB.has(leftAll[0]?.key) || leftAll[0]?.key === 'if' || leftAll[0]?.key === 'that') && hasFiniteLeft;
        const rightStartsClause = nx && (nx.pos === 'PRON' || nx.pos === 'DET' || nx.pos === 'ADV' || nx.pos === 'NOUN' || nx.pos === 'PROPN') && hasFiniteRight;
        const rightFinite = right.map((x, xi) => [x, xi]).filter(([x]) => isFiniteVerb(x));
        if (leftAll[0] && (SUB.has(leftAll[0].key) || ['when','while','where','after','before','since','if'].includes(leftAll[0].key)) && hasFiniteLeft && rightStartsClause && hasFiniteRight) add(i + 1);
        else if (nx?.key === 'the' && right.some((x) => x.key === 'more') && right.some(isFiniteVerb)) add(i + 1);
        else if (nx?.key === 'the' && hasFiniteLeft && rightFinite.length >= 2 && rightFinite[1][1] > 1 && right.some((x) => x.pos === 'AUX' || x.form === 'VBD' || x.form === 'VBZ')) add(i + 1);
        const fronted = startsPhrase || (hasFiniteLeft && rightStartsClause && hasFiniteRight);
        if (fronted && nx.key !== 'the') add(i + 1);
      }
      continue;
    }
    // Split fronted adverbial clause at its first comma if not handled.
    // Explicit connective begins another clause.
    if ((SUB.has(k) || ['when','while','where','after','before','since'].includes(k)) && i > 0) {
      const right = wordsOf(ts, i, n).slice(1, 9);
      const hasVerbAfter = right.some(isFiniteVerb) || right.some((x) => x.pos === 'AUX');
      const hasVerbBefore = wordsOf(ts, 0, i).some(isFiniteVerb);
      const nominal = right.some((x) => ['PRON','NOUN','PROPN','DET'].includes(x.pos));
      if (hasVerbAfter && nominal && hasVerbBefore && (k !== 'after' || ts.slice(0, i).some((x) => x.pos === 'AUX' || x.pos === 'VERB'))) add(i);
    }
    if (['and','but','or','so','yet','nor'].includes(k) && t.pos === 'CCONJ' && i > 0) {
      const right = wordsOf(ts, i + 1, n);
      const before = wordsOf(ts, 0, i);
      if (before.some(isFiniteVerb) && right.length > 1 && right.some(isFiniteVerb)) {
        // Compound predicate: "stood up and walked away": verb immediately after conjunction is not new clause.
        const rx = right[0];
        const startsWithPredicate = (rx.pos === 'VERB' && ['V','VBZ','VBD'].includes(rx.form) || rx.pos === 'ADV' || rx.pos === 'PART' && rx.key === 'not' || (rx.pos === 'AUX' && !['PRON','NOUN','DET'].includes(right[1]?.pos)));
        const nestedCoord = wordsOf(ts, i + 1, n).findIndex((x) => x.key === 'but') >= 0 && false;
        // "not only ... but also ..." right after but is adverb, don't split unless subject found.
        if (startsWithPredicate && !['so','yet'].includes(k) && !(rx.pos === 'AUX')) continue;
        // In "and his friend went", right[0] is DET -> new subject.
        if (rx.pos === 'DET' || rx.pos === 'PRON' || rx.pos === 'NOUN' || rx.pos === 'PROPN' || rx.pos === 'ADV' && right.slice(1).some(isFiniteVerb)) add(i);
      }
    }
    // Relative clauses and content clauses. These can be interior (not at a comma).
    if (REL.has(k) || k === 'that') {
      const before = wordsOf(ts, 0, i).filter((x) => visible(x));
      if (!before.length) continue;
      const prev = before.at(-1), prev2 = before.at(-2);
      let j = i + 1; while (j < n && !isFiniteVerb(ts[j]) && !(ts[j].pos === 'AUX')) j++;
      if (j >= n) continue;
      const isNounBefore = ['NOUN','PROPN','PRON'].includes(prev.pos);
      const isReport = prev.pos === 'VERB' && REPORT.has(prev.key) || prev.pos === 'VERB' && REPORT.has(prev.lemma) || ['ADJ','NOUN'].includes(prev.pos) && ['certain','sure','glad','happy','true','idea','fact','hope','news','truth'].includes(prev.key);
      const rel = REL.has(k) ? isNounBefore || prev.pos === 'ADP' : isNounBefore && !isReport && !(prev2 && REPORT.has(prev2.key)) && !['so','such'].includes(prev.key) && !(prev.pos === 'PRON' && !['all','one'].includes(prev.key));
      const content = k === 'that' && isReport;
      if (!(rel || content)) continue;
      // A��� Ŷ�� (after as) etc. Start a new clause at relative phrase.
      if (rel) {
        add(i);
        // Find boundary where relative clause ends: next finite verb after inner VP, followed by a matrix predicate; or comma/semicolon.
        let afterInner = j + 1;
        // Include verb phrase auxiliaries after j (has been done) and skip aux-only candidate.
        while (afterInner < n && !ts[afterInner].isWord) afterInner++;
        let q = j + 1, depth = 0;
        for (; q < n; q++) {
          const x = ts[q], xp = ts[q - 1];
          if (!x.isWord) { if (x.raw === ',') { /* relative ending comma -> next matrix clause after comma, we keep comma with next */ } continue; }
          if (isFiniteVerb(x) && !['VBN','ING'].includes(x.form) && xp && !['AUX','to','not'].includes(xp.pos) && !MODAL.has(xp.key) && !['and','but','or'].includes(xp.key)) { add(q); break; }
          if (x.pos === 'AUX' && !BE.has(x.key) === false && false) break;
        }
      } else {
        add(i);
        // Content clause can run to end or be followed by matrix continuation; most reading texts end there. Mark others conservatively.
      }
    }
    // Wh-clauses: "He asked me where I lived", "That is why I came here."
    if (['where','when','why','how','whether','if'].includes(k) && i > 0) {
      const right = wordsOf(ts, i + 1, n);
      const before = wordsOf(ts, 0, i);
      if (right.length && (right.slice(0, 4).some(isFiniteVerb) || ['PRON','DET','NOUN','AUX'].includes(right[0].pos)) && before.some(isFiniteVerb) && (['VERB','PRON','NOUN','ADJ','ADP'].includes(p?.pos)) && !before.some((x) => x.key === 'than') && (p?.pos !== 'ADP' || ['by','in','on','from','with','to','of'].includes(p?.key))) {
        if (right.slice(0, 5).some(isFiniteVerb) && !['how','what','why'].includes(p?.key)) add(i);
      }
    }
  }
  // A relative ending before matrix copula may have comma in between. Cut only meaningful.
  const points = [...cuts].filter((x) => !(ts[x]?.pos === 'PUNCT' && ts.slice(x).every((t) => !t.isWord)) && !(ts[x - 1]?.pos === 'PUNCT' && ts[x]?.pos === 'PUNCT')).sort((a, b) => a - b);
  const ranges = []; let a = 0;
  for (const p of points) { if (p > a) ranges.push([a, p]); a = p; }
  if (a < n) ranges.push([a, n]);
  return ranges;
}
function isFiniteVerb(t) { if (!t || !t.isWord) return false; if (t.pos === 'AUX') return !(['PART'].includes(t.pos)); if (t.pos !== 'VERB') return false; if (t.form === 'ING') return false; if (t.form === 'VBN' && t.passive) return false; return ['V','VBZ','VBD','VBN'].includes(t.form); }

function analyzeClause(ts, a, b, ci, parts, inherited) {
  // Keep terminal punctuation out of word range.
  let end = b; while (end > a && !visible(ts[end - 1])) end--;
  const ids = wordsOf(ts, a, end).map((t) => t.id);
  if (!ids.length) return null;
  const wt = (id) => ts.find((t) => t.id === id); // fine for small inputs; optimized map below for larger
  const c = { id:'c' + ci, start:a, end:b, type:'主句', note:'', components:[], passive:false, imperative:false, subjectText:'', subjectIds:[], predicateIds:[], first:a };
  const first = wt(ids[0]);
  // A fronted non-finite phrase ("Instead of copying..., try...") is not a subordinate finite clause.
  if (['instead','despite','without','after','before','by','having','with'].includes(first.key) && ids.some((id) => wt(id).pos === 'VERB' && /ing$/.test(wt(id).key)) && ids.some((id) => wt(id).form === 'V' && wt(id).pos === 'VERB')) {
    const splitAt = ids.findIndex((id) => wt(id).pos === 'VERB' && wt(id).form === 'V' && !['making','taking','giving'].includes(wt(id).key));
    if (splitAt > 0) {
      // Find comma: use first word-index after last comma before finite verb.
      const mainIdx = ids.filter((id) => wt(id).pos === 'VERB' && ['V','VBZ','VBD'].includes(wt(id).form) && wt(id).form !== 'ING').map((id) => ids.indexOf(id));
      const boundary = mainIdx.find((j) => j > 0 && ids.slice(j).some((id) => wt(id).pos === 'VERB' && ['V','VBZ','VBD'].includes(wt(id).form) || wt(id).pos === 'AUX'));
      if (boundary != null) {
        const prefix = ids.slice(0, boundary), rest = ids.slice(boundary);
        if (prefix.some((id) => /ing$/.test(wt(id).key))) {
          prefix.forEach((id, j) => { const t = wt(id); setRole(t, j === 0 || t.pos === 'ADP' || t.pos === 'NOUN' || t.pos === 'DET' || t.pos === 'ADJ' ? 'adverbial' : t.pos === 'VERB' ? 'nonfinite' : 'adverbial', t.pos === 'VERB' ? '非谓语 · 动名词（前置状语的动词）' : t.pos === 'ADP' ? '状语 · 介词短语 / 前置修饰语' : '前置状语短语的组成部分'); if (t.pos === 'VERB') t.nonfinite = true; });
          // Analyze remaining main clause as its own unit.
          const sub = analyzeClause(ts, wt(rest[0]).id, b, ci + 100, [ [wt(rest[0]).id, b] ], null);
          if (sub) { sub.id = c.id; sub.start = Math.min(a, sub.start); c.type = '介词短语 / 状语'; c.components = []; c.note = '句首的介词短语 / 非谓语短语作状语，说明后面动作发生的方式或情境。'; c.imperative = sub.imperative; c.subjectText = sub.subjectText; return c; }
        }
      }
    }
  }
  let cursor = 0, connector = null;
  // Connector at the start.
  if (SUB_EXT.has(first.key) || ['as','before','after','since','until'].includes(first.key) && ids.slice(1, 5).some((id) => ['PRON','NOUN','PROPN','DET'].includes(wt(id).pos)) && ids.slice(1, 8).some((id) => isFiniteVerb(wt(id)))) {
    connector = first; cursor = 1; c.type = '状语从句'; setRole(first, 'connector', '从属连词 · 引导' + (['although','though','while','whereas'].includes(first.key) ? '让步 / 对比' : ['because','since','as'].includes(first.key) ? '原因' : ['if','unless'].includes(first.key) ? '条件' : '时间 / 状语') + '从句');
  } else if (['and','but','or','so','yet','nor'].includes(first.key) && ci > 0) {
    connector = first; cursor = 1; c.type = '并列分句'; setRole(first, 'connector', '并列连词 · ' + (['but','yet'].includes(first.key) ? '转折' : first.key === 'so' ? '因果' : '连接并列信息'));
  } else if ((REL.has(first.key) || first.key === 'that') && ci > 0) {
    connector = first; cursor = 1;
    const prevBefore = ts.slice(Math.max(0, a - 3), a).filter((t) => visible(t));
    const report = prevBefore.reverse().find((t) => t.pos === 'VERB' || t.pos === 'ADJ' || t.key === 'that')?.key;
    c.type = first.key === 'that' && (REPORT.has(report) || ['sure','certain','glad','happy','true','idea','fact','hope','news','think'].includes(report)) ? '宾语从句' : '定语从句';
    setRole(first, 'connector', first.key === 'that' ? '引导词 that · 在从句中不充当主要成分' : first.key === 'whose' ? '关系代词 whose · 作定语，表示所属' : first.key === 'whom' ? '关系代词 whom · 在从句中作宾语' : first.key === 'who' ? '关系代词 who · 在从句中作主语 / 宾语' : '关系代词 which · 指物，在从句中作主语 / 宾语');
    if (c.type === '宾语从句' && first.key === 'that') c.note = 'that 只起连接作用，在从句中不充当主要成分，口语中常可省略。';
  }
  const rest = ids.slice(cursor);
  if (!rest.length) return null;
  // Wh-clause at start: asked where..., That is why..., What makes... is...
  let whSubject = false;
  if (['what','who','whoever','whatever'].includes(first.key) && cursor === 0) {
    const finitePositions = rest.map((id, j) => [id, j]).filter(([id]) => isFiniteVerb(wt(id)) || wt(id).pos === 'AUX');
    if (finitePositions.length >= 2 && !ts.at(-1).raw.includes('?')) whSubject = true;
  }
  // ---------- Find predicate ----------
  var directInversion = first.pos === 'AUX' && ['MODAL','DO','HAVE','BE'].includes(first.form) && ids.length > 2 && ['PRON','NOUN','PROPN'].includes(wt(ids[1]).pos) && ids.slice(2).some((id) => wt(id).pos === 'VERB' || wt(id).pos === 'AUX' && wt(id).form === 'BE');
  let pred = [], predLex = null, inverted = false, subjectIdx = [];
  const restStart = ids[cursor];
  function findPredicate(startPos) {
    // returns { ids (token ids), lexId|null, inverted, auxOnly } — first main predicate in this region.
    let j = startPos;
    while (j < ids.length && !isVerb(wt(ids[j]))) j++;
    // A participle before a later finite verb is a reduced modifier, not the predicate.
    let chosen = false;
    while (j < ids.length) {
      const t0 = wt(ids[j]), prev0 = wt(ids[j - 1]);
      const qualifies = t0.pos === 'VERB' && ['ING','VBN'].includes(t0.form) && !(prev0 && (prev0.pos === 'AUX' || HAVE.has(prev0.key) || MODAL.has(prev0.key))) && ids.slice(j + 1).some((id) => wt(id).pos === 'AUX' || isFiniteVerb(wt(id)));
      if (!qualifies) break;
      j++; while (j < ids.length && !isVerb(wt(ids[j]))) j++;
    }
    if (j >= ids.length) return null;
    const group = [ids[j]]; let k = j + 1, lex = wt(ids[j]).pos === 'VERB' ? ids[j] : null;
    if (directInversion && startPos === cursor) {
      const sub = ids.filter((id) => id > ids[j] && !isVerb(wt(id)) && ['PRON','NOUN','PROPN','DET','ADJ'].includes(wt(id).pos));
      const firstV = ids.find((id) => id > ids[j] && isVerb(wt(id)));
      if (firstV != null) {
        group.push(firstV);
        return { group, lex: wt(firstV).pos === 'VERB' ? firstV : null, inv:true, subject:sub, end:ids.indexOf(firstV) + 1, startPos:j };
      }
    }
    // Auxiliary chain may be split by subject in questions: modal/aux + subject + lexical verb.
    let inv = false;
    if (wt(ids[j]).pos === 'AUX' && k < ids.length) {
      if ((['PRON','NOUN','PROPN'].includes(wt(ids[k]).pos) || ['this','that','these','those'].includes(wt(ids[k]).key)) && ['PRON','AUX'].includes(wt(ids[j]).pos)) {
        // Inverted if later verb exists and initial aux isn't ordinary declarative "She is happy".
        const later = ids.slice(k + 1).findIndex((id) => isVerb(wt(id)));
        if (later >= 0 && (j !== 0 || ci === 0) && wt(ids[j]).form !== 'DO' && wt(ids[j]).form !== 'BE' || later >= 0 && wt(ids[j]).form === 'DO') inv = true;
      }
    }
    if (inv) {
      let q = k;
      const sub = [];
      while (q < ids.length && !isVerb(wt(ids[q]))) { if (['PRON','NOUN','PROPN','DET','ADJ'].includes(wt(ids[q]).pos)) sub.push(ids[q]); q++; }
      if (q < ids.length && isVerb(wt(ids[q]))) {
        const v = wt(ids[q]);
        if (v.pos === 'VERB' || (v.pos === 'AUX' && DO.has(v.key))) { group.push(ids[q]); lex = v.pos === 'VERB' ? ids[q] : null; k = q + 1; }
        return { group, lex, inv, subject:sub, end:k, startPos:j };
      }
    }
    // Declarative auxiliary chain: AUX + optional ADV/PART + VERB ING/VBN/V
    let seenLex = wt(ids[j]).pos === 'VERB';
    let choseLex = false;
    while (k < ids.length) {
      const x = wt(ids[k]), prev = wt(group.at(-1));
      if (x.pos === 'PART' && ['not','never'].includes(x.key)) { group.push(x.id); k++; continue; }
      if (x.pos === 'ADV' && group.length && ['just','still','already','always','never','often','also','only','currently','now','soon','finally'].includes(x.key) && !seenLex) { group.push(x.id); k++; continue; }
        if (x.pos === 'AUX' && !seenLex) { group.push(x.id); k++; continue; }
      if (x.pos === 'VERB') {
        if (x.nonfinite) break;
        // Only chain lexical after auxiliaries, with forms allowed.
        if (x.form === 'ING' || x.form === 'VBN' || x.form === 'V' || MODAL.has(prev.key)) { group.push(x.id); lex = x.id; k++; seenLex = true; choseLex = true; break; }
        if (INTRANSITIVE.has(x.key) && ['VBZ','VBD','VBN','ING'].includes(x.form)) { group.push(x.id); lex = x.id; k++; seenLex = true; chosen = true; break; }
        if (x.form === 'VBZ' || x.form === 'VBD') { if (!group.some((id) => HAVE.has(wt(id).key) || BE.has(wt(id).key))) { group.push(x.id); lex = x.id; k++; seenLex = true; break; } }
        break;
      }
      break;
    }
    // Participles without a finite auxiliary cannot be the matrix predicate if a later finite verb exists.
    const onlyNonfinite = wt(group.at(-1)).form === 'VBN' || (wt(group.at(-1)).form === 'ING' && group.length === 1);
    if (onlyNonfinite && !chosen && !choseLex && !group.some((id) => wt(id).pos === 'AUX' && HAVE.has(wt(id).key))) {
      return findPredicate(k);
    }
    // If aux be/will is followed by a subject after first group? inv handled.
    return { group, lex, inv:false, subject:[], end:k, startPos:j };
  }
  // Gerund or infinitive serving as the outer subject: "Reading books can improve..." / "To learn a language takes time."
  if (cursor === 0 && (first.pos === 'VERB' && first.form === 'ING' || first.key === 'to' && wt(ids[1])?.pos === 'VERB')) {
    const outer = ids.map((id, j) => ({ id, j })).find(({ id, j }) => j > 1 && !(first.key === 'to' && j === 1) && ((wt(id).pos === 'VERB' && ['V','VBZ','VBD'].includes(wt(id).form) && wt(id).form !== 'ING') || (wt(id).pos === 'AUX' && !HAVE.has(wt(id).key))));
    if (outer) {
      const outerEnd = outer.j;
      const beforeOuter = ids.slice(0, outerEnd);
      // The first verb in "To learn" or "Reading" belongs to the nonfinite subject, not outer predicate.
      if (!beforeOuter.some((id, j) => j > 0 && (wt(id).pos === 'AUX' || wt(id).pos === 'VERB' && wt(id).form !== 'ING' && !['reading','writing','learning','listening','speaking','shopping','swimming','running','studying'].includes(wt(id).key) && wt(id).pos !== 'NOUN'))) {
        // "Reading books" (one verb, NP) or "To learn a language" (to + verb + NP). Ensure no lexical finite before outer.
        const innerVerbCount = beforeOuter.filter((id) => wt(id).pos === 'VERB').length;
          if ((first.key === 'to' || innerVerbCount === 1) && (first.key !== 'to' || (beforeOuter[1] && wt(beforeOuter[1]).pos === 'VERB' && beforeOuter.slice(2).every((id) => wt(id).pos !== 'VERB' && wt(id).pos !== 'AUX'))) && (first.key === 'to' || beforeOuter.slice(1).every((id) => wt(id).pos !== 'VERB' && wt(id).pos !== 'AUX'))) {
          beforeOuter.forEach((id, j) => {
            const t = wt(id);
            if (j > 0 && (t.pos === 'ADV' || t.pos === 'PART')) { setRole(t, 'adverbial', first.key === 'to' ? '状语 · 修饰不定式动词' : '状语 · 修饰动名词 / 整句'); return; }
            const lab = j === 0 ? (first.key === 'to' ? '主语 · 不定式符号 to（整个短语作主语）' : '主语 · 动名词（整个短语作主语）') : t.pos === 'AUX' || t.pos === 'VERB' && (j <= 2 || first.key === 'to') ? '主语 · ' + (first.key === 'to' ? '不定式' : '动名词') + '短语的谓语动词' : t.pos === 'NOUN' || t.pos === 'PRON' || t.pos === 'PROPN' ? '主语 · ' + (first.key === 'to' ? '不定式' : '动名词') + '的宾语 / 补足成分' : '主语 · 非谓语短语的限定词 / 定语';
            setRole(t, 'subject', lab);
          });
          c.subjectIds = beforeOuter; c.subjectText = beforeOuter.map(wt).map((t) => t.raw).join(' ');
          const outerFound = findPredicate(outerEnd);
          if (outerFound) {
            pred = outerFound.group; predLex = outerFound.lex;
            assignPredicate(ts, wt, pred, predLex ?? pred.at(-1), c);
            const last = Math.max(...pred);
            markCoordinatePredicates(ts, wt, ids.filter((id) => id > last), predLex ?? pred.at(-1));
            assignAfter(ts, wt, ids.filter((id) => id > last), c, predLex ?? pred.at(-1), false, false);
            fillLeftovers(wt, ids);
            c.components = buildComponents(ts, c);
            c.note = '句首的' + (first.key === 'to' ? '不定式短语' : '动名词短语') + '整体作主语，谓语要与这个整体搭配。';
            return c;
          }
        }
      }
    }
  }
  let found = findPredicate(cursor);
  if (!found) {
    // No predicate: nonfinite phrase, subject fragment, or title.
    const leaves = rest.map(wt);
    const startsNF = leaves[0].pos === 'PART' && (leaves[0].key === 'not' || leaves[0].key === 'to' && leaves[1]?.pos === 'VERB') || leaves[0].form === 'ING' || leaves[0].form === 'VBN' || leaves[0].key === 'having';
    if (startsNF) {
      c.type = '非谓语短语';
      assignNonfinitePhrase(leaves);
    } else if (leaves.some((t) => t.pos === 'ADP') && leaves.length > 3) {
      c.type = '介词短语 / 状语'; leaves.forEach((t) => setRole(t, t.pos === 'NOUN' || t.pos === 'PRON' ? 'adverbial' : t.pos === 'ADP' || t.pos === 'DET' || t.pos === 'ADJ' ? 'adverbial' : 'other', t.pos === 'ADP' ? '介词 · 引出修饰语' : t.pos === 'NOUN' ? '介词宾语 / 状语的一部分' : '短语的修饰成分'));
    } else {
      c.type = '主语片段';
      leaves.forEach((t) => setRole(t, 'subject', t.pos === 'PROPN' ? '主语 · 专有名词' : t.pos === 'NOUN' ? '主语 · 核心名词' : t.pos === 'DET' ? '主语 · 限定词' : t.pos === 'ADJ' ? '主语 · 定语' : t.pos === 'PRON' ? '主语 · 代词' : '主语的一部分'));
      c.subjectIds = leaves.map((t) => t.id); c.subjectText = leaves.map((t) => t.raw).join(' ');
    }
    c.components = buildComponents(ts, c);
    return c;
  }
  // Special wh-subject pseudo cleft: choose the LAST finite predicate as outer main.
  if (whSubject) {
    let cursor2 = cursor + 1; let last = found; let f;
    while ((f = findPredicate(cursor2))) { if (f.lex != null || f.group.some((id) => HAVE.has(wt(id).key) || MODAL.has(wt(id).key))) last = f; if (f.end <= cursor2) break; cursor2 = f.end; if (cursor2 > ids.length) break; }
    // robust manual: outer main predicate = last lexical finite after first clause complement, usually last VERB/AUX before final complement.
    const finites = ids.filter((id) => wt(id).pos === 'AUX' || isFiniteVerb(wt(id)));
    if (finites.length >= 2) {
      let outId = finites.find((id) => id > found.end && (wt(id).pos === 'AUX' || isFiniteVerb(wt(id))));
      if (outId != null) {
        // Build outer VP starting at outId; include following auxiliary chain to lexical.
        const outPos = ids.indexOf(outId);
        const outer = findPredicate(outPos);
        const innerIds = ids.filter((id) => id !== connector?.id && id < outId);
        // Mark wh word subject clause lead
        setRole(first, 'subject', '主语从句 · 引导词 what（在从句中作宾语）');
        for (const id of innerIds.slice(1)) {
          const t = wt(id);
          if (id === found.group[0] || id === found.lex) { setRole(t, 'predicate', '主语从句的谓语 · ' + (t.pos === 'AUX' ? '助动词' : '核心动词')); t.clauseSub = 'subject'; }
          else { setRole(t, 'subject', '主语从句的组成部分'); t.clauseSub = 'subject'; }
        }
        // inner complement roles: object / object complement
        const innerComp = ids.filter((id) => id > found.end && id < outId && id !== connector?.id && innerIds.includes(id));
        // detect inner object and adjective complement
        let firstVerbAfter = true;
        innerComp.forEach((id) => {
          const t = wt(id);
          if (t.clauseSub === 'subject' && t.pos !== 'ADJ' && t.pos !== 'VERB') { /* keep previous marking */ }
        });
        // Directly mark inner comps.
        const compIds = innerIds.filter((id) => id > found.end && id !== first.id);
        compIds.forEach((id) => {
          const t = wt(id);
          if (t.pos === 'ADJ') { setRole(t, 'comp', '宾语补足语 · 补充说明从句宾语'); t.clauseSub = 'subject'; }
          else if (t.pos === 'VERB' && t.form === 'ING') { setRole(t, 'object', '宾语 · 动名词短语'); t.clauseSub='subject'; }
          else { setRole(t, 'object', '宾语 / 其修饰语 · 属于主语从句'); t.clauseSub = 'subject'; }
        });
        c.type = '复合句（主语从句）';
        c.whSubject = true;
        c.note = 'What 引导的从句整体作主语；主句谓语与整个从句搭配。';
        // proceed with outer predicate and complements
        found = outer;
        pred = outer.group; predLex = outer.lex ?? outId;
        c.predicateIds = pred;
        assignPredicate(ts, wt, pred, predLex, c);
        // Be before an -ing lexical verb is a progressive auxiliary, not a copula.
        const mainV = wt(predLex ?? outId);
        if (mainV.pos === 'VERB' && mainV.form === 'ING') { const be = wt(pred.find((id) => wt(id).pos === 'AUX') ?? -1); if (be) { setRole(be, 'predicate', '谓语 · 助动词 be（进行）'); } }
        // after outer predicate
        const afterIds = ids.filter((id) => id > Math.max(...pred, predLex));
        const subjectText = ids.filter((id) => id !== connector?.id && id < outId).map((id) => wt(id).raw).join(' ');
        c.subjectText = 'What ' + innerIds.slice(1).map((id) => wt(id).raw).join(' ');
        assignAfter(ts, wt, afterIds, c, predLex, false, false);
        // prefix connector not present; ensure all roles not empty later
        fillLeftovers(wt, ids);
        c.components = buildComponents(ts, c);
        return c;
      }
    }
  }
  // Ordinary clauses.
  pred = found.group; predLex = found.lex;
  c.inverted = found.inv;
  const isAuxOnly = predLex == null;
  assignPredicate(ts, wt, pred, predLex ?? pred.at(-1), c);
  let predFirst = Math.min(...pred), predLast = Math.max(...pred);
  // Inverted: subject is between auxiliary and lexical.
  if (found.inv) {
    const firstLexId = found.lex ?? Math.max(...found.group);
    let subj = found.subject.filter((id) => id < firstLexId && !['ADV','PART'].includes(wt(id).pos));
    for (const id of subj) setRole(wt(id), 'subject', wt(id).pos === 'PRON' ? '主语 · 代词（疑问倒装）' : '主语 · 疑问倒装');
    c.subjectIds = subj; c.subjectText = subj.map((id) => wt(id).raw).join(' ');
    // adverbs inside predicate group? skip.
    for (const id of found.group) if (!pred.includes(id)) pred.push(id);
    pred.sort();
    // leading wh-word
    if (WH.has(first.key) && first.id < predFirst) { const isObj = ['what','who','whom','which'].includes(first.key); setRole(first, isObj ? 'object' : 'adverbial', isObj ? '宾语 · 疑问词提到句首' : '状语 · 疑问词提到句首'); }
    // Only tokens after the FINAL predicate verb are complements; subject lies before it.
    const finalPredId = pred.findLast((id) => wt(id).pos === 'VERB') ?? pred.at(-1);
    assignAfter(ts, wt, ids.filter((id) => id > Math.max(finalPredId, ...subj) && !subj.includes(id)), c, predLex ?? finalPredId, false, false);
  } else {
    // Before predicate excluding connector.
    let before = ids.filter((id) => id < predFirst && id !== connector?.id);
    // Fronted adverbials: adverbs and phrase before the first comma. Use original clause token slice to find leading comma.
    const commaIdx = ts.findIndex((t) => t.id >= a && t.id < predFirst && t.raw === ',');
    if (commaIdx >= 0) {
      const front = ids.filter((id) => id < ts[commaIdx].id && id !== connector?.id);
      if (front.length) {
        const allAdv = front.every((id) => ['ADV','ADP','DET','ADJ','NOUN','PROPN','PRON','PART','NUM'].includes(wt(id).pos)) && front.some((id) => wt(id).pos === 'ADP' || wt(id).pos === 'ADV');
        if (allAdv) { front.forEach((id) => setRole(wt(id), 'adverbial', wt(id).pos === 'ADP' ? '状语 · 前置介词短语' : wt(id).pos === 'ADV' ? '状语 · 修饰整句' : '前置状语短语的组成部分')); before = ids.filter((id) => id > ts[commaIdx].id && id < predFirst && id !== connector?.id); }
      }
    }
    // Leading adverbs "However he..." when no comma.
    while (before.length > 1 && wt(before[0]).pos === 'ADV' && wt(before[0]).key !== 'not' && !WH.has(wt(before[0]).key)) { setRole(wt(before[0]), 'adverbial', '状语 · 修饰整个句子'); before.shift(); }
    // Fronted particle VP? "Having finished..., she" handled as separate nonfinite clause by clauseRanges.
    if (before.length) {
      assignSubject(ts, wt, before, c);
      // For "A fox, which was small, ran": prefix is the lifted subject of the listed clause.
      if (c.type === '定语从句' && c.relativeGap) {
        const lifted = before.slice();
        c.subjectText = lifted.map((id) => wt(id).raw).join(' '); c.subjectIds = lifted;
        // Ensure the connector is still displayed even though the noun before it is now marked.
        lifted.forEach((id) => { wt(id).clauseSub = 'lifted'; });
      }
    }
    else if (ci === 0 || !connector || ['and','but','or','so','yet','nor'].includes(connector.key)) {
      // No subject: imperative or inherited subject.
      const v = wt(predLex ?? pred.at(-1));
      if ((ci === 0 || connector) && v.pos === 'VERB' && ['V','VBZ'].includes(v.form)) { c.imperative = true; c.type = '祈使句'; }
      else if (inherited) { c.subjectText = inherited; c.externalSubject = inherited; c.note = `与前面的主语 ${inherited} 共用主语。`; }
    } else if (connector && REL.has(connector.key)) {
      c.relativeGap = true;
    }
    // Remaining tokens after predicate.
    const after = ids.filter((id) => id > predLast && !wt(id).role);
    const lexT = wt(predLex ?? pred.at(-1));
    let copular = isCopular(ts, wt, pred, predLex);
    if (isPassiveGroup(wt, pred) || (wt(predLex ?? pred.at(-1)).form === 'ING' && wt(predLex ?? pred.at(-1)).lemma !== 'have' && pred.some((id) => BE.has(wt(id).lemma)))) copular = false;
    const passive = isPassiveGroup(wt, pred);
    c.passive = passive;
    markCoordinatePredicates(ts, wt, after, predLex ?? pred.at(-1));
    assignAfter(ts, wt, after, c, predLex ?? pred.at(-1), copular, passive);
    // Share subject with preceding coordinated predicate? handled inherited.
  }
  fillLeftovers(wt, ids);
  c.components = buildComponents(ts, c);
  return c;
}

function isCopular(ts, wt, pred, predLex) {
  if (predLex != null) {
    const v = wt(predLex);
    if (v.form === 'VBN' && pred.some((id) => BE.has(wt(id).key) || BE.has(wt(id).lemma))) return false;
    if (v.form === 'ING' && pred.some((id) => BE.has(wt(id).key))) return false;
    return (LINK.has(v.lemma) || LINK.has(v.key) || ['like','look','feel','remain','sound','appear','grow','turn','prove'].includes(v.key)) && v.lemma !== 'have';
  }
  return pred.some((id) => LINK.has(wt(id).lemma) || LINK.has(wt(id).key));
}
function isPassiveGroup(wt, pred) {
  return pred.some((id) => { const t = wt(id); return t.pos === 'VERB' && t.form === 'VBN' && t.lemma !== 'have' && pred.some((j) => BE.has(wt(j).key)); });
}
function assignPredicate(ts, wt, pred, lexId, c) {
  const passive = isPassiveGroup(wt, pred);
  pred.forEach((id, idx) => {
    const t = wt(id);
    if (t.pos === 'ADV') { setRole(t, 'adverbial', '状语 · 修饰谓语'); return; }
    if (t.pos === 'PART' && ['not','never'].includes(t.key)) { setRole(t, 'predicate', '谓语 · 否定词'); return; }
    // A modal followed by a lexical be/have takes a base verb; bare auxiliary tags are repaired below.
    if (t.pos === 'AUX') {
      const code = t.form;
      let lab = code === 'MODAL' ? '谓语 · 情态动词' : code === 'HAVE' && !HAVE.has(t.key) ? '谓语 · 核心动词' : code === 'HAVE' ? '谓语 · 助动词 have（完成）' : code === 'DO' ? '谓语 · 助动词 do（疑问 / 强调）' : idx === pred.length - 1 && pred.length === 1 ? '谓语 · 系动词（连接主语与表语）' : '谓语 · 助动词 be';
      if (t.lemma === 'have' && !HAVE.has(t.key)) lab = '谓语 · 核心动词';
      setRole(t, 'predicate', lab);
    } else {
      let lab = '谓语 · 核心动词';
      if (t === wt(lexId)) {
        if (LINK.has(t.key) || LINK.has(t.lemma)) lab = '谓语 · 系动词（连接主语与表语）';
        else if (t.form === 'VBN' && passive) lab = '谓语 · 过去分词（被动）';
        else if (t.form === 'ING' && pred.some((j) => BE.has(wt(j).key))) lab = '谓语 · 现在分词（进行）';
        else if (t.form === 'VBN' && pred.some((j) => HAVE.has(wt(j).key))) lab = '谓语 · 过去分词（完成）';
      }
      setRole(t, 'predicate', lab);
    }
    if (t.form === 'VBN' && passive) t.passive = true;
  });
  c.passive = passive;
  c.predicateIds = pred.slice();
  c.predicateIds = pred.slice();
}

function assignSubject(ts, wt, ids, c) {
  // Trailing adverbs are adverbials except noun-identifying determiners.
  let arr = ids.slice();
  while (arr.length > 1 && wt(arr.at(-1)).pos === 'ADV' && !WH.has(wt(arr.at(-1)).key) && wt(arr.at(-1)).key !== 'there') { setRole(wt(arr.at(-1)), 'adverbial', '状语 · 修饰谓语'); arr.pop(); }
  // Subject with reduced participial phrase: "the children playing in the park"
  let cut = -1;
  for (let j = 1; j < arr.length; j++) { const t = wt(arr[j]); if ((t.pos === 'VERB' && ['ING','VBN'].includes(t.form) || NONFINITE_MODIFIERS.has(t.key)) && arr.slice(0, j).some((id) => ['NOUN','PROPN','PRON'].includes(wt(id).pos))) { cut = j; break; } }
  let core = cut >= 0 ? arr.slice(0, cut) : arr;
  const tail = cut >= 0 ? arr.slice(cut) : [];
  // Gerund / infinitive subject.
  const g = wt(core[0]);
  const gerund = g.pos === 'VERB' && g.form === 'ING';
  const infinitive = g.key === 'to' && wt(core[1])?.pos === 'VERB';
  if (gerund) {
    // The gerund phrase itself is the subject; adverbs inside it still modify its verb.
    const headId = core[0]; const subjectTokens = [];
    for (const id of core) {
      const t = wt(id);
      if (t.pos === 'ADV' && id !== headId) { setRole(t, 'adverbial', '状语 · 修饰动名词'); continue; }
      const label = id === headId ? '主语 · 动名词（整个短语作主语）' : t.pos === 'DET' || t.pos === 'ADJ' ? '主语 · 动名词短语的限定词 / 定语' : t.pos === 'NOUN' || t.pos === 'PRON' || t.pos === 'PROPN' ? '主语 · 动名词的宾语 / 补足成分' : '主语 · 动名词短语的组成部分';
      setRole(t, 'subject', label); subjectTokens.push(id);
    }
    c.subjectIds = subjectTokens; c.subjectText = subjectTokens.map(wt).map((t) => t.raw).join(' ');
    return;
  }
  // NP is usually contiguous through head; if there is a PP "The number of students", include PP in subject.
  core.forEach((id, j) => {
    const t = wt(id);
    let label;
    if (infinitive) label = j === 0 ? '主语 · 不定式符号 to' : t.pos === 'VERB' ? '主语 · 不定式动词' : '主语 · 不定式短语的宾语 / 修饰语';
    else if (gerund) label = j === 0 ? '主语 · 动名词' : t.pos === 'NOUN' || t.pos === 'PRON' ? '主语 · 动名词的宾语 / 限定词' : '主语 · 动名词短语的修饰语';
    else {
      const lastNoun = [...core].reverse().find((k) => ['NOUN','PROPN','PRON','NUM'].includes(wt(k).pos));
      label = t.pos === 'PRON' ? '主语 · 代词' : t.pos === 'PROPN' ? '主语 · 专有名词' : t.pos === 'NOUN' ? (id === lastNoun ? '主语 · 核心名词' : (t.key === 'computer' ? '主语 · 名词修饰语' : '主语 · 名词修饰语')) : t.pos === 'DET' ? '主语 · 限定词' : t.pos === 'ADJ' ? '主语 · 定语' : t.pos === 'NUM' ? '主语 · 数词' : t.pos === 'ADV' ? '主语 · 程度 / 范围修饰语' : '主语 · 组成部分';
    }
    setRole(t, 'subject', label);
  });
  c.subjectIds = core.slice(); c.subjectText = core.map((id) => wt(id).raw).join(' ');
  // Tail: reduced participle modifier + internal PP + adverbs.
  if (tail.length) {
    let inMod = false;
    for (const id of tail) {
      const t = wt(id);
      if (t.pos === 'ADV') { setRole(t, 'adverbial', '状语 · 修饰谓语'); continue; }
      if (t.pos === 'ADP' && t.key === 'to') { setRole(t, 'nonfinite', '非谓语 · 不定式符号 to'); setRole(t, 'attributive', '后置定语 · 不定式短语的组成部分'); t.nonfinite = true; if (!c.subjectText) c.subjectText = ''; continue; }
      if (t.pos === 'VERB' && ['ING','VBN'].includes(t.form) || inMod && NONFINITE_MODIFIERS.has(t.key)) { setRole(t, 'attributive', '后置定语 · 分词短语（修饰前面的名词）'); t.nonfinite = true; inMod = true; continue; }
      if (inMod && ['DET','ADJ','NOUN','PROPN','PRON','ADP','PART'].includes(t.pos)) { setRole(t, 'attributive', t.pos === 'ADP' ? '后置定语短语的介词' : t.pos === 'DET' ? '后置定语短语的限定词' : '后置定语短语的宾语 / 修饰语'); }
      else { setRole(t, 'adverbial', '状语'); }
    }
    // If the reduced phrase is a whole clause fragment "The book which..." handled by relative boundary.
  }
}

// A second coordinated predicate is still part of the sentence's predicate:
// "broadens our minds but also helps us understand..." (not another modifier).
function markCoordinatePredicates(ts, wt, ids, verbId) {
  const verb = wt(verbId), lemma = verb.lemma || verb.key;
  for (let j = 0; j < ids.length - 1; j++) {
    const t = wt(ids[j]);
    if (!['and','but','or','yet'].includes(t.key) && !(t.pos === 'CCONJ' && t.key === 'but')) continue;
    const advNext = wt(ids[j + 1]);
    const next = advNext?.pos === 'ADV' && ['also','still','often','never','always','just','really','only'].includes(advNext.key) ? wt(ids[j + 2]) : advNext;
    if (!next || !(next.pos === 'VERB' && ['V','VBZ','VBD'].includes(next.form) || next.pos === 'AUX')) continue;
    const bare = ['make','makes','made','let','lets','help','helps','helps','have','has','had','see','watch','hear'].includes(lemma) && next.form === 'V' && t.key === 'and';
    if (bare) { setRole(next, 'comp', '宾语补足语 · 省略 to 的不定式（补充说明宾语）'); continue; }
    const startK = ids.indexOf(next.id);
    // Do not treat the verb inside a following relative/content clause as a coordinated matrix predicate.
    let stopK = ids.length;
    for (let s = startK + 1; s < ids.length; s++) {
      const x = wt(ids[s]);
      if ((REL.has(x.key) || x.key === 'that' || SUB.has(x.key) || ['when','where','if','whether'].includes(x.key)) && x.pos !== 'VERB') { stopK = s; break; }
    }
    for (let k = startK; k < stopK; k++) {
      const x = wt(ids[k]);
      if (x.role) continue;
      if (k > startK && x.pos === 'ADV' && ['also','always','often','never','still','just','only','really','even'].includes(x.key)) setRole(x, 'adverbial', '状语 · 修饰谓语的助动词 / 副词');
      else if (x.pos === 'VERB' && ['V','VBZ','VBD','ING'].includes(x.form) && (k === startK || (k === startK + 1 && wt(ids[k - 1]).pos === 'ADV'))) setRole(x, 'predicate', x.form === 'ING' ? '谓语 · 现在分词' : '谓语 · 并列核心动词');
      else if (x.pos === 'AUX') setRole(x, 'predicate', '谓语 · 助动词');
      else break;
    }
  }
}

function assignAfter(ts, wt, ids, c, verbId, copular, passive) {
  const verb = wt(verbId);
  if (isPassiveGroup(wt, [verbId])) copular = false;
  if (verb.pos === 'VERB' && BE.has(verb.lemma) && verb.form === 'ING') copular = false;
  let i = 0, objs = 0, lastObj = null;
  const lemma = verb.lemma || verb.key;
  const ditrans = ['give','gives','gave','given','tell','tells','told','teach','teaches','taught','show','shows','showed','shown','send','sends','sent','offer','offers','offered','lend','lends','lent','buy','buys','bought','pass','passes','passed','bring','brings','brought','ask','asks','asked','write','writes','wrote','written','pay','pays','paid','promise','promises','promised','wish','wishes','wished','save','saves','saved','cook','cooks','cooked','choose','chooses','chose','chosen','owe','owes','owed','leave','leaves','left','make','makes','made','read','reads','reads','build','builds','built','get','gets','got','find','finds','found'].includes(lemma);
  const objGerund = new Set('enjoy enjoys enjoyed finish finishes finished avoid avoids avoided mind minds minded keep keeps kept suggest suggests suggested consider considers considered imagine imagines imagined miss misses missed risk risks risked practice practices practiced include includes included spend spends spent waste wastes wasted need needs needed remember remembers remembered forget forgets forgot forgotten start starts started begin begins began continue continues continued stop stops stopped'.split(' '));
  const objInfinitive = new Set('want wants wanted hope hopes hoped wish wishes wished plan plans planned decide decides decided try tries tried need needs needed learn learns learned agree agrees agreed choose chooses chose offer offers offered promise promises promised expect expects expected would like love loves loved prefer prefers preferred manage manages managed fail fails failed refuse refuses refused begin begins began start starts started continue continues continued forget forgets forgot remember remembers remembered'.split(' '));
  const compAfterSee = new Set('see sees saw seen watch watches watched hear hears heard notice notices noticed find finds found feel feels felt keep keeps kept catch catches caught leave leaves left'.split(' '));
  // Predicative nominal clause after a linking verb: "is what makes the journey worthwhile".
  if (copular && ids.length && wt(ids[0]).pos === 'PRON' && ['what','who','which'].includes(wt(ids[0]).key) && ids.slice(1).some((id) => isVerb(wt(id)))) {
    ids.forEach((id, j) => { const x = wt(id); setRole(x, 'predicative', j === 0 ? '表语从句 · 引导词（整个从句整体作表语）' : x.pos === 'ADP' ? '表语从句中的介词' : x.pos === 'AUX' ? '表语从句中的助动词' : x.pos === 'VERB' ? '表语从句中的动词' : x.pos === 'DET' ? '表语从句中的限定词' : x.pos === 'ADV' ? '表语从句中的状语' : '表语从句的组成部分'); });
    return;
  }
  let inCoordinatedPredicate = false;
  while (i < ids.length) {
    const id = ids[i], t = wt(id), nx = ids[i + 1] != null ? wt(ids[i + 1]) : null;
    if (t.role) { if (t.role === 'predicate') inCoordinatedPredicate = true; i++; continue; }
    if ((t.key === 'but' || t.key === 'and' || t.key === 'or') && nx && (nx.role === 'predicate' || (nx.pos === 'ADV' && wt(ids[i + 2])?.role === 'predicate'))) { inCoordinatedPredicate = true; if (!t.role) setRole(t, 'connector', t.key === 'but' ? '并列连词 · 转折（连接并列谓语）' : '并列连词 · 连接并列谓语'); i++; continue; }
    if (t.role === 'predicate') { inCoordinatedPredicate = true; i++; continue; }
    if (inCoordinatedPredicate && nx && nx.role === 'predicate') { i++; continue; }
    // A verb serving as object complement ("helps us understand") belongs to the predicate chain semantically,
    // but it is non-finite. Its following NP is an object of that nonfinite verb, not of the matrix verb.
    if (t.pos === 'VERB' && ['V','VBZ','VBD'].includes(t.form) && lastObj && ['help','helps','helped','let','lets','make','makes','made','have','has','had','see','sees','saw','seen','watch','watches','watched','hear','hears','heard','feel','feels','felt','notice','notices','noticed'].includes(lemma)) {
      setRole(t, 'comp', '宾语补足语 · 省略 to 的不定式（补充说明宾语的动作）'); t.nonfinite = true;
      let j = i + 1; const inner = [];
      while (j < ids.length) {
        const x = wt(ids[j]);
        if (x.role || x.pos === 'ADP' || x.pos === 'AUX' || x.pos === 'VERB' || x.pos === 'CCONJ' || x.pos === 'SCONJ') break;
        if (['DET','ADJ','NOUN','PROPN','PRON','NUM','ADV'].includes(x.pos)) { inner.push(ids[j]); j++; if (x.pos === 'PRON' || x.pos === 'NOUN' || x.pos === 'PROPN') break; }
        else break;
      }
      inner.forEach((pid) => { const x = wt(pid); setRole(x, x.pos === 'DET' ? 'comp' : x.pos === 'ADV' ? 'adverbial' : x.pos === 'ADJ' ? 'comp' : 'comp', x.pos === 'DET' ? '不定式内部的限定词' : x.pos === 'ADV' ? '状语 · 修饰非谓语动词' : x.pos === 'PRON' ? '不定式的宾语 · 非谓语动词的承受者' : x.pos === 'ADJ' ? '不定式内部的定语 / 补足说明' : '不定式的宾语 · 非谓语动词的承受者'); x.ofNonfinite = true; });
      i = j; continue;
    }
    if (inCoordinatedPredicate) copular = false;
    if (t.ofNonfinite) { i++; continue; }
    if (t.pos === 'ADV' || t.pos === 'PART' && ['not','never','only','just'].includes(t.key)) { if (lastObj && ['ADJ','ADV'].includes(t.pos) && lastObj.id === ids[i - 1] && ['very','quite','rather','too','so'].includes(t.key)) { setRole(t, 'comp', '宾语补足语中的程度修饰语'); i++; continue; } setRole(t, 'adverbial', '状语 · 修饰谓语 / 整句'); i++; continue; }
    // Time / frequency NP
    if ((DET.has(t.key) && ['every','each','this','that','next','last','one'].includes(t.key) || ['last','next'].includes(t.key)) && nx && nx.pos === 'NOUN' && TIME.has(nx.key)) { setRole(t, 'adverbial', '状语 · 时间 / 频率'); setRole(nx, 'adverbial', '状语 · 时间 / 频率'); i += 2; continue; }
    if (t.pos === 'ADP') {
      let j = i + 1; const pp = [];
      while (j < ids.length) {
        const x = wt(ids[j]);
        if (x.role || x.pos === 'VERB' || x.pos === 'AUX' || x.pos === 'CCONJ' || x.pos === 'SCONJ' || ['to'].includes(x.key) && x.pos === 'PART') break;
        if (['DET','ADJ','ADV','NOUN','PROPN','PRON','NUM','ADP'].includes(x.pos)) { pp.push(ids[j]); j++; if (x.pos === 'PRON' || x.pos === 'NOUN' || x.pos === 'PROPN') break; }
        else break;
      }
      const prevT = i > 0 ? wt(ids[i - 1]) : (t.id > 0 ? ts[t.id - 1] : null);
      const nounMod = t.key === 'of' && prevT && ['NOUN','PROPN','PRON','DET'].includes(prevT.pos);
      const role = nounMod ? 'attributive' : copular && i === 0 ? 'predicative' : 'adverbial';
      setRole(t, role, role === 'attributive' ? '定语 · of 介词短语（修饰前面的名词）' : role === 'predicative' ? '表语 · 介词短语' : t.key === 'by' && passive ? '状语 · 动作执行者（by 短语）' : '状语 · 介词短语');
      pp.forEach((pid) => {
        const x = wt(pid);
        if (x.pos === 'ADP') setRole(x, role, role === 'predicative' ? '表语 · 介词短语中的介词' : '状语 · 介词短语中的介词');
        else if (x.pos === 'DET' || x.pos === 'ADJ' || x.pos === 'ADV') setRole(x, role, (role === 'predicative' ? '表语' : role === 'attributive' ? '定语' : '状语') + ' · 介词短语的限定词 / 修饰语');
        else setRole(x, role, role === 'predicative' ? '表语 · 介词短语中的名词性成分' : role === 'attributive' ? '介词宾语 · 后置定语的核心名词' : x.pos === 'PRON' ? '介词宾语 · 代词（整个短语作状语）' : '介词宾语 · 整个短语作状语');
      });
      i = j; continue;
    }
    // to + base verb
    if (t.pos === 'PART' && t.key === 'to' && nx && (nx.pos === 'VERB' || nx.pos === 'ADJ')) {
      let j = i + 1; const phrase = [id]; let nest = 0;
      while (j < ids.length) { const x = wt(ids[j]); if (x.role || x.pos === 'AUX' || x.pos === 'SCONJ' || x.pos === 'CCONJ' || x.nonfinite && x.pos === 'VERB') break; if (x.pos === 'VERB' && x.form !== 'V' && x.form !== 'ING' || x.pos === 'AUX') break; if (['DET','ADJ','ADV','NOUN','PROPN','PRON','NUM','ADP','VERB','PART'].includes(x.pos)) { phrase.push(ids[j]); j++; if (x.pos === 'VERB' && x.form === 'ING' && j < ids.length && wt(ids[j]).pos === 'PRON') { /* allow pronoun object */ } } else break; }
      // An adverbial / relative clause boundary must not be swallowed by an infinitive phrase.
      while (j < ids.length && wt(ids[j]).pos !== 'PUNCT') { const x = wt(ids[j]); if (x.role || x.pos === 'AUX' || x.pos === 'SCONJ' || x.pos === 'CCONJ' || x.pos === 'ADJ') break; if (!['DET','ADV','NOUN','PROPN','PRON','NUM','ADP'].includes(x.pos)) break; j++; }
      // avoid consuming matrix object after "want to read books every day": stop at time NP
      const role = copular ? 'predicative' : objInfinitive.has(lemma) || lastObj ? 'object' : 'nonfinite';
      const label = role === 'predicative' ? '表语 · 不定式短语' : lastObj && ['make','let','allow','ask','tell','want','expect','encourage'].includes(lemma) ? '宾语补足语 · 不定式短语（补充说明宾语）' : role === 'object' ? '宾语 · 不定式短语（动词后面的动作）' : '非谓语 · 不定式短语（表目的 / 补充说明）';
      phrase.forEach((pid, idx) => {
        const x = wt(pid);
        if (idx === 0) setRole(x, role, (role === 'object' ? '不定式符号 to · 引导宾语' : role === 'predicative' ? '不定式符号 to · 引导表语' : '非谓语 · 不定式符号 to'));
        else if (idx === 1) setRole(x, role, x.pos === 'ADJ' ? '表语 · 形容词' : role === 'object' && lastObj && ['make','makes','made','let','lets','allow','allows','allowed','ask','asks','asked','tell','tells','told','want','wants','wanted','encourage','encourages','encouraged','expect','expects','expected','help','helps','helped'].includes(lemma) ? '宾语补足语 · 不定式核心动词（原形）' : role === 'object' ? '宾语 · 不定式核心动词（原形）' : role === 'predicative' ? '表语 · 不定式核心动词' : '非谓语 · 不定式核心动词（原形）');
        else setRole(x, role, x.pos === 'DET' || x.pos === 'ADJ' ? '不定式短语的限定词 / 定语' : x.pos === 'ADP' ? '不定式短语中的介词' : x.pos === 'VERB' ? '不定式短语中嵌套的动词' : x.pos === 'ADV' ? '不定式短语中的状语' : '不定式短语的宾语 / 修饰语');
      });
      i = j; continue;
    }
    if (t.pos === 'VERB' && (t.form === 'ING' || t.form === 'VBN')) {
      const isGerund = t.form === 'ING' && (objGerund.has(lemma) || lastObj == null && !['be','am','is','are','was','were','been'].includes(lemma) && !/ing$/.test(lemma) || lastObj && !objGerund.has(lemma) && ['keep','keeps','kept','find','finds','found','see','sees','saw','seen','watch','watches','watched','hear','hears','heard','notice','notices','noticed','feel','feels','felt','catch','catches','caught'].includes(lemma));
      const isObjGerund = objGerund.has(lemma) && t.form === 'ING';
      const role = isObjGerund ? 'object' : lastObj ? 'comp' : 'nonfinite';
      const lab = role === 'object' ? (lastObj ? '宾语补足语 · 现在分词短语（说明宾语的动作）' : '宾语 · 动名词短语（动作作宾语）') : role === 'comp' ? '宾语补足语 · 短语（说明宾语）' : '非谓语 · 分词短语（补充说明）';
      setRole(t, role, lab); if (role === 'nonfinite') t.nonfinite = true;
      let j = i + 1, innerCount = 0;
      while (j < ids.length) { const x = wt(ids[j]); if (x.role || !['DET','ADJ','ADV','NOUN','PROPN','PRON','NUM','ADP'].includes(x.pos)) break; if (x.pos === 'ADP' && x.key === 'by') break; setRole(x, role, x.pos === 'ADP' ? '非谓语短语的介词（属于修饰语）' : role === 'comp' ? '宾语补足语的组成部分' : role === 'object' ? '动名词 / 分词短语的宾语与修饰语' : '分词短语的宾语 / 修饰语'); j++; }
      i = j; continue;
    }
    if (t.pos === 'ADJ' && lastObj && !copular) { setRole(t, 'comp', '宾语补足语 · 形容词（补充说明宾语的状态）'); i++; continue; }
    if (t.pos === 'VERB' && lastObj && !copular && t.form === 'V' && ['make','makes','made','let','lets','have','has','had','help','helps','helped','watch','watches','watched','see','sees','saw','seen','hear','hears','heard','feel','feels','felt','notice','notices','noticed'].includes(lemma)) { setRole(t, 'comp', '宾语补足语 · 省略 to 的不定式（补充说明宾语的动作）'); i++; continue; }
    if (['DET','ADJ','NOUN','PROPN','PRON','NUM'].includes(t.pos)) {
      let j = i; const np = [];
      while (j < ids.length) {
        const x = wt(ids[j]);
        if (x.role) break;
        if (['DET','ADJ','NOUN','PROPN','PRON','NUM'].includes(x.pos)) { if (x.pos === 'PRON' && np.some((k) => ['NOUN','PROPN','PRON'].includes(wt(k).pos))) break; np.push(ids[j]); j++; if (x.pos === 'PRON') break; }
        else if (x.pos === 'ADV' && ['very','too','quite','rather','so'].includes(x.key) && np.length) { np.push(ids[j]); j++; break; }
        else break;
      }
      if (!np.length) { i++; continue; }
      let role = 'object';
      if (copular && (LINK.has(lemma) || LINK.has(verb.key)) && lastObj == null) role = 'predicative';
      else if (objs === 1 && ditrans && c.firstWasIndirect) role = 'object';
      np.forEach((id2) => {
        const x = wt(id2); let lab;
        if (role === 'predicative') lab = x.pos === 'DET' ? '表语 · 限定词' : x.pos === 'ADJ' ? '表语 · 形容词（说明主语）' : x.pos === 'ADV' ? '表语 · 程度修饰语' : x.pos === 'PRON' ? '表语 · 代词' : x.pos === 'PROPN' ? '表语 · 专有名词' : x.pos === 'NOUN' ? '表语 · 名词性成分（说明主语）' : '表语 · 修饰语';
        else if (role === 'indirect') lab = x.pos === 'PRON' ? '间接宾语 · 动作的接受者（通常指人）' : x.pos === 'DET' ? '间接宾语 · 限定词' : x.pos === 'PROPN' ? '间接宾语 · 专有名词' : '间接宾语 · 通常指人';
        else if (t.ofNonfinite) lab = x.pos === 'PRON' ? '不定式的宾语 · 非谓语动词的承受者' : x.pos === 'DET' ? '不定式内部的限定词' : x.pos === 'ADJ' ? '定语 · 修饰非谓语动词的宾语' : '不定式的宾语 · 非谓语动词的承受者';
      else lab = t.ofNonfinite ? (x.pos === 'PRON' ? '不定式的宾语 · 非谓语动词的承受者' : x.pos === 'ADJ' ? '定语 · 修饰不定式的宾语' : '不定式的宾语 · 非谓语动词的承受者') : x.pos === 'DET' ? '宾语 · 限定词' : x.pos === 'ADJ' ? '宾语 · 定语（修饰宾语）' : x.pos === 'ADV' ? '宾语 · 修饰语' : x.pos === 'PROPN' ? '宾语 · 专有名词' : x.pos === 'NOUN' ? '宾语 · 动作的承受者 / 结果' : x.pos === 'PRON' ? '宾语 · 动作的承受者' : '宾语 · 数词';
        setRole(x, role, lab);
      });
      if (role === 'indirect') c.firstWasIndirect = true;
      if (role === 'predicative') lastObj = null;
      else if (role !== 'comp' && !t.ofNonfinite) lastObj = wt(np.find((k) => ['PRON','PROPN','NOUN'].includes(wt(k).pos)) ?? np.at(-1));
      objs++; i = j; continue;
    }
    setRole(t, 'other', t.pos === 'INTJ' ? '感叹词 · 独立成分' : '补充信息 · 结合上下文'); i++;
  }
}

function assignNonfinitePhrase(leaves) {
  leaves.forEach((t, i) => {
    if (t.pos === 'PART' || t.pos === 'VERB' && (i === 0 || t.form === 'V')) setRole(t, 'nonfinite', i === 0 ? '非谓语 · 引导词 / 核心动词' : '非谓语 · 不定式 / 分词动词（不作核心谓语）');
    else if (['NOUN','PRON','PROPN'].includes(t.pos)) setRole(t, 'nonfinite', '非谓语短语的宾语 / 修饰语');
    else setRole(t, 'nonfinite', t.pos === 'ADV' ? '非谓语短语的状语' : '非谓语短语的修饰成分');
  });
}
function fillLeftovers(wt, ids) {
  for (const id of ids) {
    const t = wt(id);
    if (t.role) continue;
    if (t.pos === 'ADV') setRole(t, 'adverbial', '状语');
    else if (t.pos === 'DET') setRole(t, 'attributive', '限定词 · 修饰名词');
    else if (t.pos === 'ADJ') setRole(t, 'attributive', '定语 · 修饰名词');
    else if (t.pos === 'ADP') setRole(t, 'attributive', '介词 · 构成修饰 / 补充短语');
    else if (t.pos === 'CCONJ' || t.pos === 'SCONJ') setRole(t, 'connector', t.pos === 'CCONJ' ? '并列连词 · 连接成分' : '从属连词 · 引导从句 / 短语');
    else if (t.pos === 'VERB' || t.pos === 'AUX') setRole(t, 'nonfinite', '非谓语 · 补充说明');
    else if (['NOUN','PROPN','PRON'].includes(t.pos)) setRole(t, 'attributive', '名词性修饰语 · 修饰相邻名词');
    else setRole(t, 'other', '补充信息');
  }
}
function buildComponents(ts, c) {
  const out = [];
  // Clause ranges are indexes into this sentence's token array; token ids are
  // global across the article and must not be compared with local indexes.
  const local = ts.filter((t, index) => index >= c.start && index < c.end && t.isWord);
  for (const role of ['subject','predicate','object','predicative','comp','nonfinite','adverbial','attributive','connector','other']) {
    let run = [];
    const flush = () => {
      if (!run.length) return;
      // Exclude lone punctuation, but keep words.
      const text = run.map((t) => t.raw).join(' ').trim();
      if (text) out.push({ role, label:ROLES[role].label, text, color:ROLES[role].color, soft:ROLES[role].soft, ids:run.map((t) => t.id) });
      run = [];
    };
    for (const t of local) {
      if (t.role === role) {
        run.push(t);
      } else {
        // continuation with an intervening token of a different role ends the phrase
        flush();
        if (t.role === role) run.push(t);
      }
    }
    flush();
  }
  return out;
}

export { bad as esc, PUNCT_INFO, tagOf };
