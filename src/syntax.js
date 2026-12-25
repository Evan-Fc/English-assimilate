// 词间 · 从句与句子成分
// A deterministic, explainable grammar pass over wink's token stream. It is deliberately
// conservative: names a construction only when its verb group and marker support it.
// Text is never changed, only roles and clause annotations are attached.
import { ROLES } from './analyzer.js';

const BE = new Set('be am is are was were been being'.split(' '));
const MODAL = new Set('will would can could may might must shall should'.split(' '));
const HAVE = new Set('have has had'.split(' '));
const DO = new Set('do does did'.split(' '));
const AUX = new Set([...BE, ...MODAL, ...HAVE, ...DO]);
const LINK = new Set('be am is are was were been being seem seems seemed become becomes became remain remains remained appear appears appeared look looks looked sound sounds sounded taste tastes tasted smell smells smelled grow grows grew turn turns turned stay stays stayed'.split(' '));
const REPORT = new Set('say says said tell tells told think thinks thought believe believes believed know knows knew realize realizes realized understand understands understood admit admits admitted suggest suggests suggested explain explains explained hope hopes hoped feel feels felt hear hears heard notice notices noticed find finds found learn learns learned discover discovers discovered remember remembers remembered forget forgets forgot guess guesses guessed imagine imagines imagined see sees saw seen ask asks asked wonder wonders wondered decide decides decided show shows showed shown prove proves proved mean means meant claim claims claimed reply replies replied answer answers answered write writes wrote written read reads insist insists insisted agree agrees agreed promise promises promised warn warns warned remind reminds reminded'.split(' '));
const REPORT_VERBS = new Set([...REPORT,'remember','remembered','consider','considered','notice','noticed','realize','realized','discover','discovered','believe','understood','understands']);
const CAUSATIVE = new Set('let lets make makes made have has had help helps helped see sees saw seen watch watches watched hear hears heard feel feels felt notice notices noticed find finds found keep keeps kept leave leaves left ask asks asked tell tells told want wants wanted allow allows allowed advise advises advised encourage encourages encouraged'.split(' '));
const APPOS = new Set('news fact idea hope belief possibility chance truth report suggestion promise question problem thought opinion feeling proof evidence conclusion decision wish answer message information knowledge'.split(' '));
const ADJ_CLAUSE = new Set('important clear true obvious certain natural good necessary possible impossible strange lucky likely unlikely sure glad sorry afraid surprised amazed pleased delighted proud ashamed worried confident'.split(' '));
const ADVERBS = new Set('today tomorrow yesterday tonight now then soon later already still always never often sometimes usually rarely seldom again perhaps maybe almost nearly too very really quietly quickly slowly silently carefully suddenly finally recently gradually merely simply actually probably certainly only even ever yet there here together alone abroad home instead however therefore otherwise meanwhile firstly lastly first secondly thirdly forward back'.split(' '));
const SUB = new Set('although though because unless until while whereas if whether once lest since as than when whenever where wherever why how'.split(' '));
const COORD = new Set(['and','but','or','so','yet','nor']);
const RELATIVE = new Set(['who','whom','whose','which','that']);
const INTERROG = new Set('what who whom whose which when where why how'.split(' '));
const MULTI = new Map([['even though','让步状语从句'],['even if','让步状语从句'],['so that','目的或结果状语从句'],['as if','方式状语从句'],['as though','方式状语从句'],['as long as','条件状语从句'],['so long as','条件状语从句'],['as soon as','时间状语从句'],['in order that','目的状语从句'],['now that','原因状语从句'],['provided that','条件状语从句'],['in case','条件状语从句']]);
const CAUSATIVE_WORDS = new Set('let lets make makes made have has had help helps helped see sees saw seen watch watches watched hear hears heard feel feels felt notice notices noticed ask asks asked want wants wanted allow allows allowed tell tells told advise advises advised encourage encourages encouraged'.split(' '));
const IRREG_VBN = new Set('given taken stolen broken spoken written chosen seen known grown shown flown drawn driven eaten fallen forgotten hidden proven risen shaken sung worn torn thrown born borne done gone been begun become come run put cut let hurt cost set read made found heard held kept left felt sent spent built bought brought taught caught thought understood stood met paid said won lost told'.split(' '));
const IRREG_VBD = new Set('ran went saw made gave took came found thought brought bought taught wrote spoke knew grew held kept left felt told became began drank drove fell forgot chose understood stood met sent spent built heard paid said won slept swam rang sang threw ate rose'.split(' '));
const BASE_CANDIDATES = new Set('guide work help stay go come do make take read write speak run walk feel think understand notice become rain smile learn study practice use change answer question hope dream fear shape benefit try show grow move live play watch'.split(' '));
const INTEREST_ING = new Set('surprising interesting exciting boring amazing relaxing encouraging inspiring rewarding challenging frightening worrying confusing disappointing satisfying moving touching shocking embarrassing amusing annoying surprising alarming disturbing refreshing appealing astonishing remarkable'.split(' '));
const PARTICIPLE_ADJ = new Set('surprised interested excited tired bored worried amazed pleased frightened disappointed relaxed confused determined encouraged inspired shocked puzzled concerned delighted embarrassed impressed satisfied frightened astonished alarmed annoyed amusing'.split(' '));
const time = (x) => String(x || '').replace(/\s+([,.;:!?)\]])/g, '$1').replace(/\(\s/g, '(').replace(/\s+/g, ' ').trim();
const word = (t) => t && /[A-Za-z]/.test(t.raw);

function prepare(sentence) {
  const ts = sentence.tokens.map((t, index) => ({
    ...t, index, key:(t.key || String(t.raw).toLowerCase().replace(/[’‘]/g, "'").replace(/^[^a-z0-9]+|[^a-z0-9']+$/g, '')),
    origPos:t.rawPos || t.origPos || t.originalPos || 'X', word:/[A-Za-z]/.test(t.raw),
    lexiconPos:t.lexiconPos || t.originalPos, p:'X', form:'', lemma:t.rawLemma || t.lemma || t.key, role:'', roleLabel:'', roles:[], clause:'', subRole:'', nonfinite:false,
  }));
  for (const t of ts) {
    const k=t.key, p=ts[t.index-1], next=ts[t.index+1];
    if (!t.word) { t.p='PUNCT'; continue; }
    t.p=t.origPos;
    if (BE.has(k) || MODAL.has(k) || HAVE.has(k) || DO.has(k)) t.p='AUX';
    if (['my','your','his','her','its','our','their'].includes(k)) t.p='DET';
    if (k==='her' && t.origPos==='PRON' && next && !['NOUN','ADJ','PROPN'].includes(next.p)) t.p='PRON';
    if (['when','whenever','where','wherever','why','how','whether','if','although','though','because','unless','until','while','whereas','once','lest','than','as'].includes(k)) t.p='SCONJ';
    if (['who','whom','whose','which'].includes(k)) t.p='PRON';
    if (k==='what') t.p='PRON';
    if (ADVERBS.has(k) && t.origPos!=='ADJ') t.p='ADV';
    if (['much','many','little','few'].includes(k) && p && ['how','so','too','as','very'].includes(p.key||'') && p.origPos!=='DET') t.p='ADV';
    if (['reading','writing','learning','swimming','running','drawing','singing','dancing','shopping','cooking'].includes(k) && t.origPos==='PROPN') t.p='VERB';
    if(p && p.p==='PRON' && ['who','that','which','whose'].includes(p.key) && /s$/.test(k) && !['is','was','has','does','this','us','as'].includes(k) && t.origPos!=='AUX' && ['lives','works','teaches','helps','knows','likes','wants','needs','makes','takes','gives','gets','comes','goes','says','tells','means','seems','becomes','has','uses','learns','studies','reads','writes','speaks','plays','loves','hopes','believes','thinks','feels','looks','sounds','watches','keeps','leaves','brings','shows'].includes(k)){t.p='VERB'; t.form='VBZ';}
    if (INTEREST_ING.has(k) && t.origPos!=='AUX' && next && ['NOUN','PROPN'].includes(next.origPos) && t.origPos==='ADJ') t.p='ADJ';
    if (PARTICIPLE_ADJ.has(k) && p && (BE.has(p.key)||p.origPos==='AUX') && !MODAL.has(p.key) && !(next && ['PRON','NOUN','PROPN'].includes(next.origPos))) t.p='ADJ';
    if (t.origPos==='ADJ' && /ed$/.test(k) && next && ['PRON','NOUN','PROPN','DET'].includes(next.origPos) && p && ['NOUN','PRON','PROPN','ADJ'].includes(p.origPos) && !BE.has(p.key)) { t.p='VERB'; t.form='VBD'; t.verbFromEd=true; }
    if (t.origPos==='ADJ' && /ed$/.test(k) && next && ['PRON','NOUN','PROPN','DET'].includes(next.origPos) && p && ['NOUN','PRON','PROPN','ADJ'].includes(p.origPos) && !BE.has(p.key)) { t.p='VERB'; t.form='VBD'; }
    if (/ly$/.test(k) && t.origPos==='NOUN' && p && ['VERB','AUX','ADJ','ADV'].includes(p.p) && next && next.raw!==',' && next.raw!=='.') t.p='ADV';
  }
  // Bare infinitive after a causative/perception verb + object ("let curiosity guide you").
  for (let i=2;i<ts.length;i++) {
    const t=ts[i];
    if (t.origPos==='NOUN' && BASE_CANDIDATES.has(t.key) && CAUSATIVE.has(ts[i-1]?.key) && ['NOUN','PRON'].includes(ts[i-2]?.p)) {
      const it=t.index; t.p='VERB'; t.form='V'; t.lemma=k; t.causativeBase=true; void it;
    }
    if (t.key==='guide' && t.p==='NOUN' && ts[i-1] && ['curiosity','people','us','you'].includes(ts[i-1].key) && ts[i+1] && ['PRON','NOUN','DET'].includes(ts[i+1].p)) { t.p='VERB'; t.form='V'; t.causativeBase=true; }
    if (t.key==='opening' && t.p==='NOUN' && ts[i-1]?.p==='ADP' && ts[i-2]?.p==='ADP' && t.origPos!=='NOUN') { t.p='VERB'; t.form='ING'; t.lemma='open'; }
  }
  for (const t of ts) {
    const k=t.key, p=ts[t.index-1];
    if (t.word && p && (MODAL.has(p.key)||DO.has(p.key)||p.key==='to') && ['come','go','do','be','have','become','feel','stay','seem','grow','make','take','give','get','see','read','write','learn','work','help','understand','agree','know'].includes(k)) t.p='VERB';
    if (!t.word || !['VERB','AUX'].includes(t.p)) { t.form=''; continue; }
    if (t.p==='AUX') { t.form=MODAL.has(k)?'MODAL':BE.has(k)?'BE':HAVE.has(k)?'HAVE':k==='had'?'VBD':k==='has'?'VBZ':'V'; t.lemma=BE.has(k)?'be':k; continue; }
    if (t.causativeBase) {t.form='V';continue;}
    if (p && (MODAL.has(p.key)||DO.has(p.key)||p.key==='to')) { t.form='V'; t.passive=false; continue; }
    if (/ing$/.test(k)) {t.form='ING'; t.lemma= t.rawLemma && t.rawLemma!==k ? t.rawLemma : k.replace(/ing$/,'');}
    else if (IRREG_VBD.has(k) && !(HAVE.has(p?.key)||BE.has(p?.key)||p?.form==='MODAL')) {t.form='VBD';}
    else if (IRREG_VBN.has(k) && p && (HAVE.has(p.key)||BE.has(p.key)||p.form==='MODAL')) {t.form='VBN';}
    else if (/ied$/.test(k)) {t.form='VBD';}
    else if (/ed$/.test(k)) {t.form=p && (HAVE.has(p?.key)||p?.form==='MODAL') ? 'VBN' : ((p && BE.has(p.key))||t.origPos==='ADJ' ? 'VBN':'VBD');}
    else if (/s$/.test(k) && !/ss$/.test(k) && t.origPos==='VERB' && !['is','was','as'].includes(k)) t.form='VBZ';
    else t.form='V';
    if (p && (BE.has(p.key)||p.form==='MODAL'||HAVE.has(p.key)) && t.form==='V' && k!=='become' && k!=='feel' && k!=='seem' && k!=='grow' && k!=='remain' && k!=='stay' && k!=='appear' && k!=='look' && k!=='sound') t.form = HAVE.has(p.key)||p.key==='been' ? 'VBN' : (p.form==='MODAL' ? 'V' : 'ING');
    if (p && BE.has(p.key) && k==='surprised') t.form='VBN';
    if (p && BE.has(p.key) && t.form==='VBN') t.passive=true;
  }
  const verbGroupStart = (i) => {
    let j=i, seenLex=false;
    while (j>0) {
      const prev=ts[j-1];
      if (prev.p==='AUX' && !prev.nonfinite) { j--; continue; }
      if (prev.key==='not' || prev.key==="n't" || (prev.p==='ADV' && ['just','still','already','always','never','often','also','only','currently','now','soon','finally'].includes(prev.key))) { j--; continue; }
      break;
    }
    return j;
  };
  for (const t of ts) {
    if (!t.word || t.p!=='VERB') continue;
    const p=ts[t.index-1], start=verbGroupStart(t.index), hasAux=ts.slice(start,t.index).some(x=>x.p==='AUX');
    t.chain = hasAux && (t.key==='be'||t.key==='have'||t.key==='do'||t.key==='been'||t.key==='being') ? false : hasAux;
    t.nonfinite = Boolean(t.causativeBase || (p && p.key==='to') || ((t.form==='ING' || t.form==='VBN') && !hasAux) || (p && (p.p==='AUX' && (MODAL.has(p.key)||DO.has(p.key)) && false)));
    if(t.verbFromEd && !t.passive && !hasAux){t.nonfinite=false;t.form='VBD';}
    if (t.causativeBase) { t.nonfinite=true; t.form='V'; }
    if (p && p.key==='to' && t.p==='VERB') { t.nonfinite=true; if(t.form!=='ING')t.form='V'; t.lemma=t.rawLemma||t.key; }
    // lexical be/have after a modal stays inside the chain, not an independent event.
    if (hasAux && ts.slice(start,t.index).some(x=>x.key==='be'||x.key==='been') && (t.key==='become'||t.key==='feel'||t.key==='seem'||t.key==='grow'||t.key==='remain'||t.key==='stay'||t.key==='appear'||t.key==='look'||t.key==='sound')) { t.chain=true; t.p='VERB'; }
  }
  // Verbs like let/help + object + bare infinitive: the second verb is nonfinite.
  for (let i=2;i<ts.length;i++) {
    const p=ts[i-1], prev2=ts[i-2], t=ts[i];
    if (t.p==='VERB' && t.form==='V' && CAUSATIVE_WORDS.has(prev2?.lemma||prev2?.key||'') && ['NOUN','PRON'].includes(p?.p) && !['to','not'].includes(prev2?.key||'')) {t.nonfinite=true;t.extraInfinitive=true;}
  }
  // Interpret a verb after object as object complement: "helps us understand".
  for (let i=1;i<ts.length;i++) { const t=ts[i],p=ts[i-1]; if(t.p!=='VERB'||t.form!=='V'||t.nonfinite)continue; if(!['help','helps','helped','let','lets','make','makes','made','have','has','had','see','sees','saw','seen','watch','watches','watched','hear','hears','heard','feel','feels','felt','notice','notices','noticed','ask','asks','asked','want','wants','wanted','allow','allows','allowed'].includes(p?.lemma||p?.key||''))continue; if(ts[i-2]&&['PRON','NOUN','PROPN'].includes(ts[i-2].p)&&t.origPos==='VERB') t.nonfinite=true; }
  return ts;
}


function eventList(ts) {
  const events=[]; const n=ts.length; let i=0;
  const skipAdv=(j)=>{while(j<n && ((ts[j].p==='ADV' && !['not','never'].includes(ts[j].key)) || ts[j].key==='not'))j++;return j;};
  while(i<n) {
    const t=ts[i];
    // A bare lexical verb may be finite; none of V/VBZ/VBD forms get dropped here.
    if (t.p==='VERB' && !t.chain && !t.nonfinite && !t.extraInfinitive && (t.causativeBase || t.form==='V' || t.form==='VBZ' || t.form==='VBD')) { events.push({start:i,end:i+1,tokens:[i],aux:[],lex:i}); i++; continue; }
    if (t.p==='AUX' && !t.nonfinite && !(i>0 && ts[i-1].key==='to')) {
      const group=[i]; let j=i+1, lex=null;
      while(j<n) {
        const x=ts[j];
        if (x.raw===',' || x.raw===';' || x.raw==='?' || x.raw==='.') break;
        if (x.key==='not' || x.key==="n't") {group.push(j); j++;continue;}
        if (x.p==='ADV' && ['just','still','already','always','never','often','also','only','currently','now','soon','finally','really','usually','sometimes'].includes(x.key)) { group.push(j); j++;continue; }
        if (x.p==='AUX') { group.push(j); j++;continue; }
        if (x.p==='VERB' && !x.nonfinite) {
          // A modal or auxiliary chains with the lexical verb; save lexical and skip.
          group.push(j); lex=j; j++; break;
        }
        break;
      }
      const hasLex=lex!=null;
      const isDo = ts[group.find(g=>ts[g].p==='AUX')]?.key;
      const ev={start:i,end:j,tokens:group,aux:group.filter(g=>ts[g].p==='AUX'),lex};
      // Omitted auxiliaries can already have lexical verbs; only drop genuinely empty fragments.
      const firstKey=ts[i].key;
      if (!hasLex && !(BE.has(firstKey)||MODAL.has(firstKey)||DO.has(firstKey)||HAVE.has(firstKey))) {i++;continue;}
      events.push(ev); i=j; continue;
    }

    i++;
  }
  // Questions: "Can you help me?", "Do you agree?" aux is separated from its lexical verb.
  events.splice(0, events.length, ...events.filter(e => !(e.tokens.length===1 && ts[e.start].nonfinite)));
  for(let k=0;k<events.length;k++) {
    const e=events[k];
    if(e.lex!=null || k===events.length-1 && !e.questionMerge) {}
    if(e.lex==null && e.tokens.length===1 && (e.end>=n || [',',';',':','.','?','!'].includes(ts[e.end].raw) || ts[e.start].p==='AUX' && (ts[e.start].key==='do'||ts[e.start].key==='does'||ts[e.start].key==='did'||MODAL.has(ts[e.start].key)||ts[e.start].key==='have'||ts[e.start].key==='has'||ts[e.start].key==='had') && e.end<n && ['PRON','NOUN'].includes(ts[e.end].p))) {
      const a=ts[e.start], nx=ts[e.end];
      if(nx && ['PRON','NOUN','PROPN','DET'].includes(nx.p)) {
        let q=e.end+1; while(q<n && !['PUNCT','AUX','VERB'].includes(ts[q].p) && q<e.end+6) q++;
        // Find next event start; if it is immediately following the candidate span in this sentence and not punctuated, merge.
        const nextEv=events[k+1];
        if(nextEv && q<=nextEv.start && nextEv.start-q<=0 && nextEv.aux.length===0) {
          const span=[];for(let j=e.start;j<nextEv.end;j++){if(j>=e.start&&j<=e.end+4)span.push(j);}
          const qend=nextEv.end;
          if(qend-nextEv.start===1) { e.subject=ts.slice(e.end,nextEv.start).map(t=>t.index); e.tokens=[e.start,...ts.slice(e.start+1,nextEv.start).map(t=>t.index),nextEv.start]; e.end=qend; e.lex=nextEv.start; e.inverted=true; e.aux=e.tokens.filter(g=>ts[g].p==='AUX'); events.splice(k+1,1); }
        }
      }
    }
  }
  // After modal/inverted question, ensure only finite auxiliaries form an event.
  return events;
}

export { prepare, eventList };

const PAST_VBN = IRREG_VBN;
function clauseText(ts,a,b) { return time(ts.slice(a,b).filter(t=>t.word).map(t=>t.raw).join(' ')); }
function tokenSpan(ts,a,b) { return ts.slice(Math.max(0,a),Math.max(0,b)).filter(t=>t.word); }

// Group markers for clauses. Markers are indexes, clauses are [start,end) local ranges.
function discover(ts, events) {
  const n=ts.length, clauses=[]; const add=(marker,start,end,type,role,opts={})=>{
    if(end<=start) return null;
    const c={marker,start,end,type,role,guide:opts.guide||'',note:opts.note||'',zero:!!opts.zero};
    clauses.push(c); return c;
  };
  const evAt=i=>events.find(e=>e.start>=i)||null;
  const evBefore=i=>events.filter(e=>e.end<=i).at(-1)||null;
  const nextWord=(i)=>ts.slice(i+1).find(t=>t.word)||null;
  const prevIdx=(i)=>{for(let j=i-1;j>=0;j--)if(ts[j].word)return j;return -1;};
  const prevEvent=(e)=>events.filter(x=>x.end<=e.start).at(-1)||null;
  const isCoord=(k)=>COORD.has(k);
  for(let i=0;i<n;i++) {
    const t=ts[i], k=t.key, prev=ts[prevIdx(i)], pIdx=prevIdx(i);
    // Multiwords: so that / even though / as if / as soon as / so long as.
    let multi=null; for(const m of MULTI.keys()) { const parts=m.split(' '); if(ts.slice(i,i+parts.length).every((x,j)=>x.key===parts[j]||x.raw.toLowerCase()===parts[j])) multi=m; }
    if (multi && k!=='so') {
      const parts=multi.split(' '), mk=i+parts.length-1, ev=evAt(mk); if(!ev)continue;
      let end=endAdverbial(ts,events,mk,ev); add(mk,i,end, MULTI.get(multi),'adverbial',{guide:multi,note:`${multi} 引导${MULTI.get(multi)}，说明主句动作的时间、条件、目的或方式。`}); i=mk; continue;
    }
    if (k==='so' && ts[i+1]?.key==='that') {
      const ev=evAt(i+1); if(!ev)continue;
      const end=endAdverbial(ts,events,i,ev); add(i+1,i,end,'结果／目的状语从句','adverbial',{guide:'so that',note:'so that 引导目的或结果状语从句；从句中常含 can / could / may / might 等情态动词。'}); i++; continue;
    }
    if (k==='in' && ts[i+1]?.key==='order' && ts[i+2]?.key==='that') {
      const ev=evAt(i+2); if(!ev)continue; const end=endAdverbial(ts,events,i,ev); add(i+2,i,end,'目的状语从句','adverbial',{guide:'in order that',note:'in order that 引导目的状语从句。'}); i+=2; continue;
    }
    if (k==='as' && ['if','though','soon','long'].includes(ts[i+1]?.key)) continue; // handled as multiword at "as"
    const wh=INTERROG.has(k) || ['whatever','whoever','whomever','whichever'].includes(k);
    const parentClauseBefore=(ts,idx)=>ts.slice(0,idx).filter(x=>x.word).length;
    const isSub=SUB.has(k) || ['though','although','because','unless','until','while','whereas','once','lest'].includes(k);
    if (k==='and'||k==='or'||k==='but'||k==='yet'||k==='nor') continue;
    // Wh-subject / wh-object clause at sentence start: "What he said is true."
    if (i===0 && wh && ['what','who','whoever','whatever','whichever','whomever'].includes(k)) {
      const nodes=events.filter(e=>e.start>i); if(nodes.length<2) continue;
      const firstEv=nodes[0], matrixEv=nodes[1];
      const matrixPos=matrixEv.start;
      // Subject clause ends where the matrix finite verb starts; trim punctuation before it.
      let end=matrixPos; while(end>i+1 && !ts[end-1].word) end--;
      add(i,i,end,'主语从句','subject',{guide:`连接代词 ${k}（在从句中作主语／宾语／定语）`,note:`${k} 引导的从句整体作主语，主句谓语是 ${ts[matrixEv.lex??matrixEv.start].raw}。`});
      continue;
    }

    if (k==='that') {
      if (!evAt(i+1) && !evAt(i+2)) continue;
      const a=evAt(i+1)||evAt(i+2); const ev=a;
      const pm=ts[prevIdx(i)]; const prev2=ts[prevIdx(pIdx)]; const pEv=evBefore(i)||prevEvent(ev);
      if (!pm) continue;
      const parentClauseBefore = ts.slice(0,i).filter(t=>t.word).length;
      const reportWord=ts.slice(Math.max(0,i-3),i).find(x=>x.word&&x.p==='VERB'&&(REPORT.has(x.lemma||'')||REPORT_VERBS.has(x.key||'')));
      const afterVerb=Boolean(reportWord) && parentClauseBefore>0;

      const afterAdj=pm.p==='ADJ' || ADJ_CLAUSE.has(pm.key);

      const afterBe=pm.p==='AUX' && BE.has(pm.key) || pm.p==='VERB' && BE.has(pm.key);
      const raising=pm.p==='VERB'&&['seem','seems','seemed','appear','appears','appeared','happen','happens','happened','turn','turns','turned'].includes(pm.key||'');
      if(raising && ts.slice(0,i).some(x=>x.key==='it') && !ts.slice(0,i).some(x=>x.key==='i')){
        const end=endObject(ts,events,i,ev); add(i,i,end,'主语从句','subject',{guide:`${pm.raw} + that（it 为形式主语）`,note:`it 作形式主语，真正的主语是后面的 that 从句；${pm.raw} 后接形容词或名词作表语。`});continue;
      }
      if (afterVerb && parentClauseBefore>0 && !(prevPunctBefore(ts,i)==='.')) {

        // A report verb's object clause can include internal adverbial/relative clauses.
        const end=endObject(ts,events,i,ev);
        // "I think what you said is right": an object clause beginning with what (no that).
        add(i,i,end,'宾语从句','object',{guide:'that（引导宾语从句，不充当从句成分）',note:`${reportWord.raw} 及其他及物动词后面的 that 从句整体作宾语；that 只起连接作用，口语中常省略。`});

        continue;
      }
      if (afterAdj && parentClauseBefore>0) {
        const e=ev; const subj=ts.slice(e.end,Math.min(n, (events.find(x=>x.start>e.end)||{start:n}).start));
        const role=afterAdj && pEv && ts.slice(0,pEv.start).some(x=>x.key==='it') && !ts.slice(0,pEv.start).some(x=>['i','we','you','they','she','he'].includes(x.key)) ? 'subject':'object';
        const end=endObject(ts,events,i,ev);
        if(role==='subject') add(i,i,end,'主语从句','subject',{guide:'that（引导主语从句；it 是形式主语）',note:'it 作形式主语，后面的 that 从句才是真正的主语。'});
        else add(i,i,end,'宾语从句','object',{guide:'that（形容词后的宾语从句）',note:`形容词 ${pm.raw} 后面的 that 从句说明人的看法、感受或判断。`});
        continue;
      }
      if (afterBe && parentClauseBefore>0) {
        const end=endObject(ts,events,i,ev);
        add(i,i,end,'表语从句','predicative',{guide:'that（位于系动词后，引领整个表语从句）',note:'系动词后的 that 从句整体作表语，说明主语的具体内容。'});
        continue;
      }
      const beforePM=ts[prevIdx(prevIdx(i))];
      const predicativeNoun=pm.p==='NOUN'&&beforePM&&BE.has(beforePM.key);
      if (predicativeNoun && ['pity','fact','shame','surprise','pleasure','honor','honour','truth','blessing','wonder'].includes(pm.key||'')) {
        add(i,i,endObject(ts,events,i,ev),'主语从句','subject',{guide:'that（it 作形式主语，that 从句是真正的主语）',note:`it + ${beforePM.raw} + ${pm.raw} 后接 that 从句，that 从句是真正的主语。`});continue;
      }
      if ((pm.p==='NOUN' || pm.p==='PROPN') && !predicativeNoun) {

        const isApp=APPOS.has(pm.key);
        const nextEv=events.find(e=>e.start>=ev.end); const end=isApp ? (nextEv&&nextEv.start>ev.start ? nextEv.start : n) : endRelative(ts,events,i,ev);
        add(i,i,end,isApp?'同位语从句':'定语从句',isApp?'appositive':'attributive',{guide:isApp?'that（只起连接作用，不充当从句成分）':'关系代词 that（代替先行词，在从句中充当主语或宾语）',note:isApp?`that 从句解释 ${pm.raw} 的具体内容，与先行词是同位关系。`:`that 引导定语从句，修饰先行词 ${pm.raw}。`});
        continue;
      }
      // It was true that... or bare "That he came surprised us."
      if (i===0 || ts.slice(0,i).every(x=>!x.word)) {
        const end=endSubject(ts,events,i,ev);
        add(i,i,end,'主语从句','subject',{guide:'that（引导主语从句，从句中不充当主要成分）',note:'that 从句作为一个整体作主语，从句内部仍有自己的主谓结构。'});
        continue;
      }
    }
    if ((k==='which'||k==='whom') && prev?.p==='ADP' && ['in','on','at','of','for','with','to','by','from','about','under'].includes(prev.key||'')) {
      const pe=prev, pre=ts[prevIdx(prev.index)]; const ev=evAt(i+1); if(pre&&ev&&['NOUN','PROPN'].includes(pre.p)){
        const end=endRelative(ts,events,i,ev);
        add(pe.index,i-1,end,'定语从句','attributive',{guide:`${pe.raw} + ${k}（“介词 + 关系代词”引导定语从句）`,note:`${pe.raw} ${k} 引导定语从句，修饰先行词 ${pre.raw}；关系代词代替先行词，作介词 ${pe.raw} 的宾语。`});continue;
      }
    }
    if (RELATIVE.has(k) && k!=='that') {
      // relative pronouns after nouns; who/what after report verbs are clauses rather than relatives.
      const pm=ts[prevIdx(i)];
      if(!pm || !['NOUN','PROPN','PRON'].includes(pm.p)) continue;
      if(k==='who' && pm.p==='VERB') continue;
      const ev=evAt(i+1); if(!ev)continue;
      const end=endRelative(ts,events,i,ev);
      add(i,i,end,'定语从句','attributive',{guide:k==='whose'?'关系代词 whose（作定语，表示“……的”）':k==='whom'?'关系代词 whom（在从句中作宾语）':k==='who'?'关系代词 who（在从句中作主语或宾语）':'关系代词 which（指物，在从句中作主语或宾语）',note:`${k} 引导定语从句，修饰先行词 ${pm.raw}；关系词代替先行词在从句中充当成分。`});
      continue;
    }
    if (wh && !(i===0) ) {
      const pm=ts[prevIdx(i)]; const e=evAt(i+1)||evAt(i+2); if(!e)continue;
      // Decide the clause's function from the words before its own first verb (not only the word directly before the marker).
      const headBefore = ts.slice(0,i).filter(x=>!x.word||x.word).at(-1); const pW=ts[prevIdx(i)];
      const afterNoun=(pW?.p==='NOUN'||pW?.p==='PROPN') && ['when','where','why','which','whose'].includes(k) && ts.slice(0,i).some(x=>x.p==='VERB'||x.p==='AUX'||BE.has(x.key)||HAVE.has(x.key));
      if (afterNoun && ['when','where','why'].includes(k) && k!=='what') {
        const end=endRelative(ts,events,i,e);
        add(i,i,end,'定语从句','attributive',{guide:`关系副词 ${k}（在从句中作${k==='where'?'地点':k==='when'?'时间':'原因'}状语）`,note:`${k} 引导定语从句，修饰先行词 ${pW.raw}，在从句中作${k==='where'?'地点':k==='when'?'时间':'原因'}状语。`});continue;
      }
      if (pW?.p==='ADP') {
        if(['what','who','whom','which','whether','how'].includes(k)) {
          const end=endObject(ts,events,i,e);
          add(i,i,end,'宾语从句','object',{guide:`${pW.raw} + ${k}（介词后的宾语从句）`,note:`介词 ${pW.raw} 后接 ${k} 引导的宾语从句，整个从句作介词的宾语。`});continue;
        }
      }
      const isBe = pW && (pW.origPos==='AUX' && BE.has(pW.key) || ['seem','become','remain','appear','look','sound','feel'].includes(pW.lemma||''));
      // "That is why...", "The question is whether..." — a be verb immediately before the clause is a clear predicative.
      if (isBe && ts.slice(0,i).some(x=>x.p==='AUX'||x.p==='VERB')) {
        const end=endPredicative(ts,events,i,e);
        add(i,i,end,'表语从句','predicative',{guide:`连接${['what','who','whom','which','whose'].includes(k)?'代词':'副词'} ${k}（从句位于系动词后）`,note:`${k} 引导表语从句，整个从句在 ${pW.raw} 后作表语。`});continue;
      }
      const prevWords=ts.slice(0,i).filter(x=>x.word);
      if (k==='whether' && pW && BE.has(pW.key) && ts.slice(0,i).some(x=>x.role==='predicate'||x.p==='AUX')) {
        add(i,i,endPredicative(ts,events,i,e),'表语从句','predicative',{guide:'whether（是否，位于系动词后）',note:'whether 引导表语从句，整个从句位于系动词后，说明主语的具体问题。'});continue;
      }
      const nonSpace=prevWords;
      const afterVerb=prevWords.some(x=>REPORT.has(x.lemma||x.key||'')||REPORT_VERBS.has(x.key||'')) && !prevWords.some(x=>x.key==='that') && prevWords.at(-1)?.p!=='AUX' && !pW?.p?.match(/ADJ/);

      // reporting verb + object + wh-clause: ask me where..., tell me what...
      if ((k!=='whether'||!pW||pW.p!=='AUX'||!BE.has(pW.key)) && (afterVerb || pW?.p==='ADJ' && k!=='when')) {
        const end=endObject(ts,events,i,e);
        const v=[...prevWords].reverse().find(x=>x.p==='VERB');
        add(i,i,end,'宾语从句','object',{guide:`连接${['what','who','whom','which','whose'].includes(k)?'代词':'副词'} ${k}（引导宾语从句）`,note:`${k} 引导宾语从句，作 ${v?.raw||pW.raw} 的宾语；从句内部保留自己的主语和谓语。`});continue;
      }
    }
    if (k==='when'||k==='where'||k==='while'||k==='after'||k==='before'||k==='until'||k==='since'||k==='as'||k==='if'||k==='unless'||k==='although'||k==='though'||k==='because'||k==='whether'||k==='whenever'||k==='wherever'||k==='than'||SUB.has(k)) {
      const ev=evAt(i+1); if(!ev)continue;
      const pm=ts[prevIdx(i)]; const prevEv=evBefore(i)||evBefore(i+1);
      if (k==='whether' && pm && BE.has(pm.key)) { add(i,i,endPredicative(ts,events,i,ev),'表语从句','predicative',{guide:'whether（是否，位于系动词后）',note:'whether 引导表语从句，整个从句位于系动词后，说明主语的具体问题。'});continue; }
      const lead=i===0 || ts.slice(0,i).every(x=>!x.word||x.raw===','||x.raw==='“'||x.raw==='"'||x.raw==='So'||x.key==='however');
      const isFirst=!prevEv;
      if (k==='when'||k==='where'||k==='why'||k==='how') {
        // wh relative after noun already skipped above. "remember the day when" caught here if afterNoun returned already.
        if (pm?.p==='VERB'||pm?.p==='ADJ'||pm?.key==='by'||pm?.key==='in'||pm?.key==='to') {
          const end=endObject(ts,events,i,ev); add(i,i,end,'宾语从句','object',{guide:`连接副词 ${k}（引导宾语从句）`,note:`${k} 引导宾语从句，在从句中作状语。`});continue;
        }
      }
      if (!isFirst && k==='when' && pm?.p==='NOUN') continue;
      // Bare "that is why I..." predicate clause: be directly before why (not handled above because pm is AUX)
      if ((k==='why'||k==='how') && pm && BE.has(pm.key)) { const end=endPredicative(ts,events,i,ev); add(i,i,end,'表语从句','predicative',{guide:`连接副词 ${k}（位于系动词后）`,note:`${k} 引导表语从句，在从句中作原因或方式状语。`});continue; }
      if ((k==='if'||k==='whether')&&ts[prevIdx(i)]?.p==='ADJ' && !ts.slice(Math.max(0,i-4),i).some(x=>x.raw===',')){add(i,i,endObject(ts,events,i,ev),'宾语从句','object',{guide:`${k}（形容词后的宾语从句）`,note:`形容词 ${ts[prevIdx(i)].raw} 后面的 ${k} 从句说明语气或判断，整个从句作宾语。`});continue;}
      if (k==='if' && !isFirst) {
        const rv=ts.slice(Math.max(0,i-3),i).find(x=>x.word&&x.p==='VERB'&&(REPORT.has(x.lemma||'')||REPORT_VERBS.has(x.key||'')));
        if(rv){add(i,i,endObject(ts,events,i,ev),'宾语从句','object',{guide:'if（是否，引导宾语从句）',note:`${rv.raw} 后面的 if 从句表示“是否”，整个从句作宾语，不是条件状语从句。`});continue;}
        if(pm&&BE.has(pm.key)){add(i,i,endPredicative(ts,events,i,ev),'表语从句','predicative',{guide:'if（是否，位于系动词后；此处不是“如果”）',note:'系动词后的 if 从句说明“是否”，作表语；不要误判为条件状语。'});continue;}
      }
      if (!isSub && !isFirst) continue;

      if (!isSub && !isFirst) continue; // "when I was young" after main is still adverbial: handle below
      if (isSub || isFirst) {
        if (k==='whether') {
          if (pm && BE.has(pm.key)) { const end=endPredicative(ts,events,i,ev); add(i,i,end,'表语从句','predicative',{guide:'whether（是否，位于系动词后）',note:'whether 引导表语从句，整个从句位于系动词后，说明主语的内容。'});continue; }
          // A whether clause at the front can be a subject: Whether he will come | is uncertain.
          const csv=ts.slice(ev.end).findIndex(x=>x.word);
          const afterClause = ts.slice(ev.end).filter(x=>x.word);
          if (ts.slice(0,ev.start).some(x=>x.p==='AUX'||x.p==='VERB'||x.raw===',') || (ts.slice(0,i).some(x=>REPORT.has(x.lemma||x.key||'')))) {
            const en=endObject(ts,events,i,ev); add(i,i,en,'宾语从句','object',{guide:'whether（是否，引导宾语从句）',note:'whether 引导宾语从句，表示不确定的选择。'});continue;
          }
          if (afterClause.length) {
            // The first event after this one is the matrix predicate, unless a comma introduces a fronted if/whether adverbial. No comma + a finite verb = subject clause.
            const nextE=events.find(x=>x.start>=ev.end); const commaBetween=ts.slice(ev.end,nextE?.start??n).some(x=>x.raw===',');
            if(nextE && !commaBetween){ add(i,i,nextE.start,'主语从句','subject',{guide:'whether（是否；整个从句在句首作主语）',note:`whether 引导的从句整体作主语，主句谓语是 ${ts[nextE.lex??nextE.start].raw}。`});continue; }
          }
          add(i,i,endAdverbial(ts,events,i,ev),'让步状语从句','adverbial',{guide:'whether',note:'whether 在此引导让步／条件状语从句，表示“无论是否……”。'});continue;
        }
        const type = adverbialKind(k);
        const end=endAdverbial(ts,events,i,ev);
        add(i,i,end,type,'adverbial',{guide:k,note:`${k} 引导${type}，说明主句动作发生的时间、地点、原因、条件或让步。`});
      }
    }
  }
  return clauses.filter(c=>c.end-c.start>1).sort((a,b)=>a.start-b.start);
}
function prevPunctBefore(ts,i){for(let j=i-1;j>=0;j--){if(!ts[j].word&&ts[j].raw===',')return ',';if(ts[j].raw==='.'||ts[j].raw===';')return ts[j].raw;}return 'none';}
function adverbialKind(k){
  return {than:'比较状语从句',although:'让步状语从句',though:'让步状语从句',while:'时间／让步状语从句',whereas:'对比状语从句',because:'原因状语从句',since:'时间／原因状语从句',as:'时间／原因／方式状语从句',if:'条件状语从句',unless:'条件状语从句',until:'时间状语从句',when:'时间状语从句',whenever:'时间状语从句',where:'地点状语从句',wherever:'地点状语从句',after:'时间状语从句',before:'时间状语从句','as soon as':'时间状语从句','so that':'目的／结果状语从句'}[k]||'状语从句';
}


function lastEventBeforeEnd(events, end) { return events.filter(e=>e.end<=end).at(-1)||null; }
function nextEvent(events,start){return events.find(e=>e.start>=start)||null;}
function topLevelNext(events, e, end) { return events.find(x=>x.start>=e.end && x.start<end)||null; }
function endAdverbial(ts,events,marker,ev) {
  const n=ts.length;
  // Adverbial clause finishes before a comma followed by a matrix finite verb;
  // otherwise at a coordinating matrix clause or end of sentence.
  let j=ev.end;
  while(j<n) {
    if(ts[j].raw===';'||ts[j].raw==='.'||ts[j].raw==='?'||ts[j].raw==='!') break;
    if(ts[j].raw===',') {
      const ne=nextEvent(events,j+1);
      if(ne && ts.slice(j+1,ne.start).some(t=>t.word) && ne.start< n) return j;
    }
    const coord=events.find(x=>x.start>=j && x.start>ev.end && ts.slice(ev.end,x.start).some(t=>t.key==='and'||t.key==='but'));
    if(coord) {
      // coordinate only if after comma or before a new subject, otherwise compound predicate belongs to this clause
      const between=ts.slice(ev.end,coord.start);
      const comma=between.some(t=>t.raw===',');
      if(comma) return coord.start;
    }
    j++;
  }
  return n;
}
function endObject(ts,events,marker,ev){
  const n=ts.length;
  // An object clause may include its own adverbial or relative clauses, but ends at
  // a comma/semicolon followed by the next main predicate or at sentence end.
  let j=ev.end, depth=0;
  while(j<n){
    const x=ts[j];
    if(x.raw==='.'||x.raw==='?'||x.raw==='!'||x.raw===';') break;
    if(x.raw===','){
      const after=ts.slice(j+1).find(t=>t.word);
      if(after && (after.p==='AUX'||(after.p==='VERB'&&!REPORT.has(after.lemma||''))||(after.p==='PRON'&&nextEvent(events,j+1)))) {
        // Only trim when a fresh matrix-like predicate follows the comma; don't trim participial modifiers.
        const ne=nextEvent(events,j+1);
        if(ne && ts.slice(j+1,ne.start).some(t=>t.word)) {
          // likely matrix here if a subject before predicate or a finite verb starts it
          if(ts[ne.start].p==='VERB' && ne.start===j+1) return j;
          const gap=ts.slice(j+1,ne.start).filter(t=>t.word);
          if(gap.some(t=>['PRON','NOUN','PROPN','DET'].includes(t.p))) return j;
        }
      }
    }
    j++;
  }
  return n;
}
function endPredicative(ts,events,marker,ev){
  // Predicative clauses can contain a relative clause; stop before a comma + matrix verb.
  return endObject(ts,events,marker,ev);
}
function endRelative(ts,events,marker,ev){
  const n=ts.length;
  // Stop at the next predicate not part of this relative clause. Relative clauses have
  // a gap (no overt subject) and cannot absorb the matrix clause.
  const next=events.find(x=>x.start>=ev.end);
  if(!next) return n;
  // Include coordinated predicates inside the relative clause: "which I bought and read".
  let end=next.start;
  while(end<n){
    const e=events.find(x=>x.start===end)||events.find(x=>x.start>=end);
    if(!e)break;
    const before=ts.slice(ev.end,e.start);
    if(before.some(x=>x.key==='and'||x.key==='but'||x.key==='or') && !before.some(x=>x.raw===',')) { end=e.end; continue; }
    break;
  }
  return end;
}
function endSubject(ts,events,marker,ev){
  const n=ts.length;
  // ends before next finite predicate, unless that verb belongs to an internal phrasal clause.
  const next=events.find(e=>e.start>=ev.end);
  if(!next) return n;
  // what you said is / That he came surprised: next finite is matrix except after relative/clausal conjunctions inside.
  return next.start;
}


// Attach sentence roles (this code only marks tokens, never rewrites text).
function markRoles(ts, clauses) {
  const n=ts.length;
  const mark=(a,b,role,label,sub='')=>{for(let i=a;i<b;i++){const t=ts[i];if(!t.word||t.role)continue;t.role=role;t.roleLabel=label;t.subRole=sub;}};
  const force=(a,b,role,label,sub='')=>{for(let i=a;i<b;i++){const t=ts[i];if(!t.word)continue;t.role=role;t.roleLabel=label;t.clauseSub=sub;}};
  const words=(a,b)=>ts.slice(a,b).filter(t=>t.word);
  // Main verb groups first from events; mark every verb in a finite group.
  for(const c of clauses.sort((a,b)=>a.start-b.start)) {
    const evs=eventList(ts).filter(e=>e.start>=c.start&&e.start<c.end);
    if(!evs.length) continue;
    // use first finite event per clause, plus coordinated finite events.
    for(const e of evs) {
      const group=e.tokens;
      for(const id of group) { const t=ts[id]; if(['VERB','AUX'].includes(t.p)){ t.mainVerb=true; t.clause=c; } }
      // Subject choice.
      let subj=[];
      if(e.inverted && e.subject && e.subject.length) subj=e.subject;
      else if(c.role==='attributive'||c.role==='appositive') {
        const before=words(c.start,e.start);
        // relative pronoun is not the clause subject unless followed by a verb with no noun subject.
        const afterRep=before.slice(1);
        if(afterRep.length && (afterRep.some(t=>['NOUN','PROPN','PRON','DET'].includes(t.p)) || afterRep[0]?.p==='ADJ')) subj=afterRep.map(t=>t.index); else subj=[]; // relative pronoun itself is subject
      } else if(c.zero) { subj=[]; }
      else {
        subj=words(c.start,e.start).map(t=>t.index);
      }
      // Eliminate clause markers and leading conjunction/adverbs from subject.
      if(!e.inverted) subj=subj.filter(i=>{const t=ts[i];return !['connector','nonfinite'].includes(t.forcedRole) && t.index!==c.marker || t.pos==='PRON' && ['what','who','whatever','whoever','which'].includes(t.key);});
      // for trailing clauses in matrix: subject immediately before predicate, after last comma or connector.
      if(c.role==='object' || c.role==='predicative' || c.role==='adverbial' || c.role==='attributive' || c.role==='appositive' || c.role==='subject') {
        let src=words(c.start,e.start).map(t=>t.index);
        if(e.inverted) src=e.subject||[];
        // if subject was found after an object pronoun in relative, trim preceding marker only.
        if(c.marker===c.start) src=src.filter(i=>i!==c.start || (['subject','object','predicative'].includes(c.role)&&['what','who','whatever','whoever','which'].includes(ts[i].key)));
        // For relative clauses with explicit subject, don't include marker.
        if(c.role==='attributive' && c.marker!=null) src=src.filter(i=>i!==c.marker || ts[e.start]?.key==='whose' || ts[e.start]?.key==='which');
        // when the clause has no explicit operand subject, allow relative gap.
        const a=src.length?src[0]:e.start, b=e.start;
        if(!e.inverted) subj=src;
      }
      // Mark verb group.
      const le=group.filter(i=>ts[i].p==='AUX'||ts[i].p==='VERB');
      for(const id of le) { const t=ts[id]; t.mainVerb=true; t.role='predicate'; t.roleLabel=t.p==='AUX' ? (MODAL.has(t.key)?'谓语 · 情态动词':t.key==='be'||BE.has(t.key)?'谓语 · be（构成进行、被动或系表）':t.key==='have'||HAVE.has(t.key)?'谓语 · have（构成完成时）':'谓语 · 助动词') : (LINK.has(t.lemma||'') && (!ts[group.at(-1)]?.linkAux===true) ? '谓语 · 系动词／核心动词' : (t.form==='ING'?'谓语 · 现在分词':t.form==='VBN'?'谓语 · 过去分词':'谓语 · 核心动词')); }
      // Subject: words before event not already marked, excluding leading connector and nonfinite material.
      for(const id of subj) { const t=ts[id]; if(t.role||!t.word)continue; if(t.role!=='predicate'){ t.role='subject'; t.roleLabel='主语 · '+(t.pos==='PRON'?'代词':t.pos==='NOUN'?'名词':'名词性成分'); } }
      // For relative gap (no overt subject), mark the relative pronoun as connector.
      if(c.role==='attributive' && c.marker!=null && !subj.includes(c.marker)) { const t=ts[c.marker]; t.role='connector'; t.roleLabel='关系词 · '+t.raw; }
      if(e.inverted && e.subject) for(const id of e.subject){const t=ts[id];if(t.word&&!t.role){t.role='subject';t.roleLabel='主语 · '+t.raw;}}
    }
  }
  // Second pass: scan each clause by its head verb.
  for(const c of clauses) {
    const ev=eventList(ts).filter(e=>e.start>=c.start&&e.start<c.end)[0];
    if(!ev) continue;
    const marker=c.marker;
    // Connectors: conjunctions and wh/relative/subordinating words.
    if(marker!=null && marker<c.end && ts[marker].word && (ts[marker].key===c.guide.split(' ')[0] || c.guide.includes(ts[marker].raw) || c.guide.includes(ts[marker].key))) {
      const m=ts[marker];
      if(!m.mainVerb) { m.role='connector'; m.roleLabel=`${c.type} · ${c.guide}`; }
    }
    // coordinator with a finite clause is a connector of that clause.
    if(c.role==='coordinated'){ const m=ts[c.start];m.role='connector';m.roleLabel='并列连词 · 引出并列分句'; }
    // For every word after first verb, mark relevant phrase roles.
    const lastVerb=Math.max(...ev.tokens);
    const head=ts[ev.end-1]?.p==='VERB'&&!ts[ev.end-1]?.nonfinite ? ts[ev.end-1] : ts[ev.lex]||ts[lastVerb];
    const willCop=ev.tokens.filter(i=>ts[i].p==='AUX'&&(BE.has(ts[i].key))).length>0;
    let expectingPred=true;
    const isCop = ev.tokens.some(i=>ts[i].p==='AUX'&&BE.has(ts[i].key)) && !ev.tokens.some(i=>ts[i].lemma==='have') && !ts.slice(ev.end,c.end).some(t=>/ing$/.test(t.key)&&t.form==='ING'&&t.mainVerb) && !(head?.form==='VBN' && ts.slice(c.start,head.index).some(t=>t.key==='be'||t.key==='been'));
    let copular = isCop || LINK.has(head?.lemma||'');
    for(let i=ev.end;i<c.end;i++) {
      const t=ts[i]; if(!t.word||t.role||t.mainVerb)continue;
      if(t.key==='not'||t.key==="n't"){t.role='predicate';t.roleLabel='谓语 · 否定词';continue;}
      if(copular){
        // object clause that is subject? predicative only until an actual object structure.
        if(t.pos==='ADJ'||t.pos==='NOUN'||t.pos==='DET'||t.pos==='NUM'||t.pos==='PROPN'||t.pos==='ADV'||t.pos==='PRON'){t.role='predicative';t.roleLabel='表语 · '+(t.pos==='ADJ'?'形容词':t.pos==='NOUN'?'名词性成分':t.pos==='ADV'?'程度／副词':'说明主语');}
        else if(t.pos==='ADP'||t.key==='like'){t.role='predicative';t.roleLabel='表语 · 介词短语';}
        else t.role='predicative',t.roleLabel='表语';
        // Only the first nominal phrase is predicative; stop copular after a PP or complete NP and allow later adverbial.
        if(t.pos==='NOUN' && !['like'].includes(t.key)) copular=false;
        continue;
      }
      // complement / object / adverbial heuristic.
      if(t.pos==='ADV'){t.role='adverbial';t.roleLabel='状语 · 修饰谓语／整句';continue;}
      if(t.pos==='ADP'){
        // if previous noun and key of/with/in before object complement... mark PP as adverbial, but of phrase after noun = attributive.
        const prev=ts[prevWordIdx(ts,i)]; const prevRole=prev?.role;
        const kind=prev && ['object','predicative','subject'].includes(prevRole) && ['of','in','on','at','for','with','from','by','to','about','into','through','during','without','before','after','against','between','among','over','under'].includes(t.key) ? (['of','with','in','on','at','to','for','from','by','about','into','over','under','between','among','through'].includes(t.key)&&prevRole==='object'?'attributive':'adverbial') : 'adverbial';
        t.role=kind;t.roleLabel=(kind==='attributive'?'定语／介词宾语 · ':'状语 · ')+'介词短语 '+(t.raw);
        // mark following noun phrase as part of PP until comma/conjunction/verb.
        let j=i+1; while(j<c.end && !ts[j].mainVerb && ts[j].word && ts[j].raw!==',' && !COORD.has(ts[j].key)) { if(!ts[j].role){ts[j].role=kind;ts[j].roleLabel=kind==='attributive'?'介词短语中的名词（后置定语）':'介词短语的组成部分';} j++; }
        i=j-1; continue;
      }
      if(t.pos==='VERB'&&t.nonfinite){t.role='nonfinite';t.roleLabel='非谓语 · '+(t.form==='ING'?'现在分词／动名词':t.form==='VBN'?'过去分词':'不定式');continue;}
      if(t.pos==='PART' && t.key==='to'){t.role='nonfinite';t.roleLabel='非谓语 · 不定式符号 to';continue;}
      if(['NOUN','PROPN','PRON','DET','ADJ','NUM'].includes(t.pos)){
        // use first object NP per clause; bare infinitive complements etc.
        t.role='object';t.roleLabel='宾语 · '+(t.pos==='NOUN'||t.pos==='PROPN'?'动作的承受者或结果':t.pos==='PRON'?'代词':'宾语短语的修饰成分');
        continue;
      }
      t.role='other';t.roleLabel='补充成分';
    }
    // Pre-verb words other than subject: auxiliaries in inverted questions handled; fronted adverb/complements.
    for(let i=c.start;i<ev.start;i++) {
      const t=ts[i]; if(!t.word||t.mainVerb||t.role&&['subject','connector','adverbial'].includes(t.role))continue;
      if(t.key==='to'&&t.pos==='PART'){t.role='nonfinite';t.roleLabel='非谓语 · 不定式符号 to';continue;}
      if((t.form==='ING'||t.form==='VBN'||t.p==='VERB'&&/ing$/.test(t.key)) && !t.mainVerb){t.role='nonfinite';t.roleLabel='非谓语 · '+(t.form==='ING'?'分词／动名词':'过去分词');continue;}
      if(t.pos==='ADV'||t.key==='instead'||t.key==='so'||t.key==='only'){t.role='adverbial';t.roleLabel='状语 · 句首修饰语';continue;}
      if(t.pos==='ADP'||t.pos==='NOUN'||t.pos==='ADJ'||t.pos==='DET'||t.pos==='PRON'){ t.role='subject';t.roleLabel='主语 · 名词性短语';continue; }
    }
  }
  return ts;
}
function prevWordIdx(ts,i){for(let j=i-1;j>=0;j--)if(ts[j].word)return j;return -1;}



function polishRoles(ts,clauses) {
  // Finite verb labels: "grow" after a modal is a lexical verb, not a copula unless adjective follows.
  for(let i=0;i<ts.length;i++){const t=ts[i];if(!t.word||t.role!=='predicate'||t.p!=='VERB')continue;const nx=ts[i+1];
    if(['grow','turn','get'].includes(t.key)&&t.roleLabel.includes('系动词') && !(nx && ['ADJ','NOUN','DET','PRON'].includes(nx.p))) t.roleLabel='谓语 · 核心动词';
    if(t.key==='be'&&t.origPos==='AUX'&&t.roleLabel.includes('动词原形')) t.roleLabel=t.roleLabel.replace('动词原形','系动词 be / 助动词 be');
    if(t.key==='become'&&ts.slice(0,i).some(x=>x.key==='can'||x.key==='could'||x.key==='may')) t.roleLabel='谓语 · 系动词（连接主语与表语）';
  }
  // Imperative; and can begin coordinated clause but is not a role of the previous subject.
  for(let i=1;i<ts.length;i++){const t=ts[i];if(!t.word)continue;
    if(t.key==='and'&&t.pos==='CCONJ'&&(t.role==='adverbial'||t.role==='subject')) { // if followed by a verb, it is a connector, else preserve
      const nx=ts.slice(i+1, i+5).find(x=>x.word); if(nx&&(nx.p==='VERB'||nx.p==='AUX'||nx.key==='let')){t.role='connector';t.roleLabel='并列连词 · 连接并列谓语或并列分句';}
    }
    if(['not','only','also','just','never','even','still'].includes(t.key) && t.p==='ADV' && t.role==='other'){t.role='adverbial';t.roleLabel='状语 · 强调或限定';}
  }
  // Whole finite chain gets predicate; auxiliaries and words between auxiliaries count as predicate.
  for(const c of clauses){
    const evs=c.events||[];for(const e of evs)for(const id of e.tokens){const t=ts[id];if(t.word&&['AUX','VERB'].includes(t.p)){t.role='predicate';}}
  }
  // Object and predicative disambiguation: after a lexical verb object takes precedence; after be/link verb the complement is predicative. For modal + be surprised, surprised = predicative.
  for(let i=1;i<ts.length;i++){const t=ts[i],p=ts[i-1];if(!t.word||t.role!=='object'||!p)continue;
    // no broad rewriting here yet
  }
  return ts;
}


function finalizeWordRoles(ts, clauses) {
  const set=(i,r,l)=>{const t=ts[i];if(t?.word){t.role=r;t.roleLabel=l;}};
  // "like + -ing": mark the gerund phrase inside predication accurately.
  for(let i=0;i<ts.length-1;i++){if(ts[i].key==='like'&&ts[i+1]?.key==='opening'){const n=ts[i+1];set(i,'predicative',ts[i].origPos==='ADP'?'表语 · 介词短语 like opening…':undefined);if(!n.roleLabel?.includes('动名词'))set(i+1,'nonfinite','非谓语 · 动名词（介词 like 的宾语，整体作表语）');for(let j=i+2;j<ts.length&&ts[j].word&&!ts[j].mainVerb;j++){if(ts[j].role==='predicative'||ts[j].role==='object'||ts[j].role==='attributive')set(j,'attributive','动名词短语的宾语／修饰语');}}}
  // Any content words inside an object noun phrase ending at of + gerund: assign object consistently.
  for(let i=0;i<ts.length;i++){
    const t=ts[i];if(!t.word)continue;
    if(t.key==='of'&&t.p==='ADP'){const prev=ts[i-1];if(prev?.role==='object'||prev?.role==='predicative'||prev?.role==='subject'){t.role='attributive';t.roleLabel='定语 · 介词短语后置修饰前面的名词';if(ts[i+1]?.form==='ING'){set(i+1,'nonfinite','非谓语 · 动名词（介词 of 的宾语）');for(let j=i+2;j<ts.length&&ts[j].word&&!ts[j].mainVerb&&ts[j].role!=='connector';j++){if(['comp','attributive','predicative','adverbial'].includes(ts[j].role))set(j,'attributive','动名词／后置定语短语的宾语或修饰语');}}}}
    if(t.role==='adverbial'&&t.key==='by'&&ts[i-1]?.role==='predicative'||t.role==='attributive'&&t.key==='by'&&ts[i-1]?.role==='predicative'){t.role='adverbial';t.roleLabel='状语 · 介词 by 引出评价的方面／方式';if(ts[i+1]?.word&&ts[i+1].role!=='connector'&&ts[i+1].role!=='subject')set(i+1,'adverbial','介词 by 后的宾语／修饰语（引导宾语从句）');}
  }
  // A predicate adjective after a direct object = object complement, unless an adverb separates or copula.
  for(let i=1;i<ts.length-1;i++){const t=ts[i],p=ts[i-1];if(t.p==='ADJ'&&t.role==='object'&&p?.role==='object'){set(i,'comp','宾语补足语 · 形容词（补充说明宾语的性质或状态）');}}
  // "where our understanding can grow": our is DET inside subject NP, grow is lexical core verb.
  for(const c of clauses){if(['宾语从句'].includes(c.type)&&(c.guide||'').includes('where')){const e=c.events?.[0];if(e){for(let j=c.start;j<e.start;j++){const t=ts[j];if(t.word&&t.p!=='ADV'&&t.p!=='SCONJ'&&t.key!=='where'&&t.role!=='connector'&&t.role!=='predicate')set(j,'subject',t.p==='DET'?'主语 · 限定词':t.p==='NOUN'?'主语 · 名词性成分':'主语的一部分');}}}}
  // Embedded wh-subject: "how much you notice": you is subject, much adverb; earlier "a word" in "how a word works" fix determiner.
  for(const c of clauses){if((c.guide||'').startsWith('连接副词')||['宾语从句','主语从句'].includes(c.type)){const e=(c.events||[])[0];if(!e)continue;for(let j=c.start+1;j<e.start;j++){const t=ts[j];if(t.word&&t.p==='PRON'&&t.role!=='connector'&&t.role!=='subject')set(j,'subject','主语 · 代词（从句的主语）');if(t.word&&t.p==='DET'&&t.key==='a'&&ts[j+1]?.p==='NOUN'){set(j,'subject','主语 · 限定词');if(ts[j+1].role!=='subject')set(j+1,'subject','主语 · 名词性成分');}}}}
  // Core verb 'grow' is lexical; no copula unless directly followed by an adjective complement.
  for(let i=0;i<ts.length;i++){const t=ts[i];if(t.word&&t.key==='grow'&&t.role==='predicate'){const nextV=ts.slice(i+1).find(x=>x.word);if(nextV&&!['ADJ'].includes(nextV.p)){t.roleLabel='谓语 · 核心动词（变化／成长）';}}}
  // Prepositional "by how much..." is adverbial in the matrix and object-clause; "much" adverb.
  for(let i=0;i<ts.length;i++){if(ts[i].key==='by'&&ts[i+1]?.key==='how'){set(i,'adverbial','状语 · 介词短语（后接疑问词引出的宾语从句）');set(i+1,'connector','宾语从句 · 连接副词 how');set(i+2,'adverbial','状语 · how much 表示程度');}}
  // A subject after a relative noun is a relative clause: flatten only for display, mark the clause separately on the sentence.
  for(const c of clauses){
    if(c.role!=='main')continue;
    const evs=c.events||[];if(evs.length<2)continue;const e=evs.find(x=>x.tokens?.length);
    for(let i=c.start+1;i<(e?.start??c.end);i++){const a=ts[i],b=ts[i-1];if(a.p==='PRON'&&b.p==='NOUN'&&['you','they','we','he','she','i'].includes(a.key)&&ts.slice(i+1,e?.start).some(x=>x.p==='VERB')){
      const pe=eventsBetween(ts,i,e?.start); if(!pe||pe.start>=e.start)continue;
      // patch marks only
    }}
  }
  for(const c of clauses){
    if(c.role!=='attributive'&&c.role!=='appositive')continue;
    const parent=ts;
    for(let i=Math.max(0,c.start-6);i<c.start;i++){const t=parent[i];if(!t.word)continue;if(t.role==='other'||!t.role){const prev=parent[i+1];if(prev?.key==='that'||prev?.key==='which'||prev?.key==='who'||prev?.key==='whose'||prev?.key==='when'||prev?.key==='where'){t.role=(t.p==='DET'||t.p==='ADJ'||t.p==='NOUN'||t.p==='PROPN')?'subject':'other';t.roleLabel=t.role==='subject'?'主语 · 先行词（被定语从句修饰的名词短语）':'补充成分';}}}
  }
  for(const c of clauses){
    if((c.role==='attributive'||c.role==='object')&&c.marker!=null){
      const ev=(c.events||[])[0]; if(!ev)continue;
      for(let i=c.start+1;i<ev.start;i++){const t=ts[i];if(t.word&&['attributive','other','object'].includes(t.role)&&t.p!=='SCONJ'&&t.key!=='not'){t.role='subject';t.roleLabel=t.p==='PRON'?'主语 · 代词（这个从句的主语）':t.p==='NOUN'?'主语 · 名词性成分':'主语 · 修饰成分';}}
    }
    if((c.role==='attributive')&&c.marker!=null){const m=ts[c.marker];if(m&&m.role==='other'){m.role='connector';m.roleLabel='关系词 · 引导定语从句';}}
  }
  // A relative pronoun followed by a subject before the verb is an object (or adverb); otherwise it is the subject.
  for(const c of clauses){if(c.role!=='attributive'&&c.role!=='appositive'||c.marker==null)continue;const m=ts[c.marker],ev=(c.events||[])[0];if(!m||!ev)continue;if(['that','which','who','whom'].includes(m.key)){
    const between=ts.slice(c.start+1,ev.start).filter(t=>t.word);if(between.some(t=>t.p==='PRON'||t.p==='NOUN')){m.role='object';m.roleLabel='关系代词 · 在从句中作宾语（已提到从句前）';}else{m.role='subject';m.roleLabel='关系代词 · 在从句中作主语';}}
    if(m.key==='that'&&c.type.includes('同位语')){m.role='connector';m.roleLabel='引导词 that · 不充当从句成分';}
  }
  return ts;
}
function eventsBetween(ts,a,b){return null;}

export function analyzeSyntax(sentence, options={}) {
  const ts=prepare(sentence);
  const events=eventList(ts);
  let discovered=discover(ts,events);
  const needsRelative=!discovered.some(c=>c.type.includes('定语从句'));
  const clauses=buildClauses(ts,events,discovered);
  // Label each clause on an isolated copy. Nested clauses then win over their host.
  const nestedClauses=clauses.filter(c=>c.marker!=null&&c.role!=='main');
  const localByClause=new Map();
  for(const c of clauses){
    const copy=ts.map(t=>({...t,roles:[],role:'',roleLabel:'',mainVerb:false,clause:''}));
    markClauseRoles(copy,[c],events,clauses); polishRoles(copy,[c]); if(nestedClauses.includes(c)){refine(copy,[c]);finalizeWordRoles(copy,[c]);}
    if(c.role==='attributive'&&c.guide?.includes('介词 + 关系代词')){
      const pe=copy[c.marker],wh=copy.find(t=>t.index===c.marker+1&&t.key==='which'||t.key==='whom'&&t.index===c.marker+1); const ev=(c.events||[]).find(e=>e.start>c.marker);
      if(pe&&wh&&ev){if(pe.word){pe.role='attributive';pe.roleLabel='从句引导结构 · 介词提前（整个定语从句修饰先行词）';}wh.role='attributive';wh.roleLabel='关系代词 '+wh.raw+' · 作介词宾语（与介词一起引导定语从句）';for(let i=c.marker+1;i<ev.start;i++){const t=copy[i];if(t.word&&t!==wh&&!ev.tokens.includes(i)){t.role='subject';t.roleLabel='主语 · 代词（这个从句的主语）';}}}
    }
    const firstHead=(c.events||[]).find(e=>e.start>=c.start);
    if(firstHead){const localStart=c.start,evStart=firstHead.start;let inPost=false;for(let i=localStart;i<evStart;i++){const t=copy[i];if(!t.word)continue;if(t.role==='nonfinite'||(t.p==='VERB'&&t.nonfinite&&i>localStart)){inPost=true;t.role='attributive';t.roleLabel='后置定语 · 分词短语（修饰前面的名词）';continue;}if(inPost&&t.role==='subject'&&t.key!=='who'&&t.key!=='whose'){t.role='attributive';t.roleLabel='后置定语 · 修饰前面名词的短语成分';}else if(inPost&&t.role==='adverbial'&&t.p==='ADV'){}else if(inPost&&t.role==='adverbial'){t.role='attributive';t.roleLabel='后置定语 · 介词短语（修饰前面的名词）';}}}
    // Time/frequency noun phrase "every morning" is adverbial, not an object of read.
    for(let i=c.start;i<c.end-1;i++){const t=copy[i],nx=copy[i+1];if(['every','each','this','that','last','next'].includes(t.key)&&['morning','afternoon','evening','night','day','week','month','year','time'].includes(nx.key)){t.role='adverbial';t.roleLabel='状语 · 时间 / 频率';nx.role='adverbial';nx.roleLabel='状语 · 时间 / 频率';}}
    if(c.marker!=null&&['even though','as if','as though','as soon as','so long as','as long as','so that'].includes(c.guide)){const ev=(c.events||[])[0];if(ev){for(let i=c.marker+1;i<ev.start;i++){const t=copy[i];if(t.word&&!['not','never'].includes(t.key)){t.role='subject';t.roleLabel=t.p==='PRON'?'主语 · 代词':'主语 · 名词性短语';}}for(let i=c.start;i<=c.marker;i++){const t=copy[i];if(t.word){t.role='connector';t.roleLabel=`${c.type} · ${c.guide}`;}}}}
    // Keep a preposition and its gerund object in one semantic chip: "of learning" is a postmodifier, not a main verb.
    for(let i=c.start;i+1<c.end;i++){const t=copy[i],nx=copy[i+1];if(t.p==='ADP'&&nx.p==='VERB'&&['ING','VBN'].includes(nx.form)&&!nx.mainVerb&&t.key!=='by'&&t.key!=='without'&&t.key!=='before'&&t.key!=='after'){t.role='attributive';t.roleLabel='定语 · 介词短语（修饰前面的名词）';nx.role='attributive';nx.roleLabel='定语 · 动名词／非谓语短语的组成部分';for(let j=i+2;j<c.end&&copy[j].word&&copy[j].p!=='ADP'&&!copy[j].mainVerb;j++){copy[j].role='attributive';copy[j].roleLabel='定语 · 动名词短语的宾语／修饰语';}}}
    // Frequency "every morning" belongs to adverbials, not the object of an intransitive verb.
    for(let i=c.start;i+1<c.end;i++){const t=copy[i],nx=copy[i+1];if(['every','each','this','that','last','next'].includes(t.key)&&['morning','afternoon','evening','night','day','week','month','year','time'].includes(nx.key)&&(t.role==='object'||!t.role)&&(nx.role==='object'||!nx.role)){t.role='adverbial';t.roleLabel='状语 · 时间／频率';nx.role='adverbial';nx.roleLabel='状语 · 时间／频率';}}
    localByClause.set(c,copy);
  }
  // Render-map priority: outer clauses first, embedded clauses last. Card summaries
  // below intentionally come from localByClause, not this merged display map.
  const mapOrder=[...clauses].sort((a,b)=>(Number(a.role==='main'||a.role==='coordinated')-Number(b.role==='main'||b.role==='coordinated'))||((b.end-b.start)-(a.end-a.start)));
  for(const c of mapOrder){const copy=localByClause.get(c);for(let i=c.start;i<c.end;i++){const t=copy[i];if(!t.word||!(t.role||t.mainVerb))continue;const deeper=clauses.some(x=>x!==c&&x.role!=='main'&&x.start<=i&&i<x.end&&(x.end-x.start)<(c.end-c.start));if(deeper)continue;ts[i].role=t.role;ts[i].roleLabel=t.roleLabel;if(t.mainVerb)ts[i].mainVerb=true;}}
  for(const c of clauses){c.subordinateEmbedded=clauses.filter(x=>x!==c&&x.role!=='main'&&x.role!=='coordinated'&&x.marker!=null&&x.start>=c.start&&x.end<=c.end);}
  const phrase=clauses.map(c=>({ ...c, components:componentsOf(localByClause.get(c)||ts,c) }));
  if(needsRelative){
    const embedded=detectOmittedRelatives(ts, [{role:'main',start:0,end:ts.length}]);
    for(const m of embedded){
      m.events=events.filter(e=>e.start>=m.start&&e.start<m.end); m.role='attributive';
      const host=phrase.find(c=>c.role==='main'&&c.start<=m.start&&c.end<=m.end)||phrase.find(c=>c.role==='main');
      if(host){host.start=0;host.end=ts.length;host.events=events.filter(e=>!(e.start>=m.start&&e.start<m.end));}
      // local roles for the relative clause
      const rel={...m,marker:null,zero:true,role:'attributive'};
      const rcopy=ts.map(t=>({...t,roles:[],role:'',roleLabel:'',mainVerb:false,clause:''}));
      markClauseRoles(rcopy,[rel],events,[rel]); polishRoles(rcopy,[rel]); refine(rcopy,[rel]);
      for(let i=m.start;i<m.end;i++){if(ts[i].word){ts[i].role=rcopy[i].role;ts[i].roleLabel=rcopy[i].roleLabel;}}
      phrase.push({...m,marker:null,zero:true,components:componentsOf(rcopy,m)});
    }
  }
  phrase.sort((a,b)=>a.start-b.start);
  const effective=extendRelativeClauses(ts,phrase);
  for(const c of effective){
    if(c.note?.includes('说明主句动作发生的时间、地点、原因、条件或让步'))c.note={
      '让步状语从句':'although 引导让步状语从句：_____ although 从句，“尽管……，主句仍然……”。',
      '条件状语从句':'if 引导条件状语从句：说明主句动作在什么条件下发生。',
      '原因状语从句':'because 引导原因状语从句：回答 Why，用来说明主句动作的原因。',
      '时间状语从句':`when 等引导时间状语从句：说明主句动作发生的时间；注意时间从句中不用 will。`,
      '目的状语从句':'so that 引导目的状语从句：表示“为了……”，从句常含 can / could / may 等。',
      '结果状语从句':'so … that 引导结果状语从句：表达“如此……以至于……”。',
      '比较状语从句':'than 引导比较状语从句：与主句中的比较对象形成对照。',
      '地点状语从句':'where 引导地点状语从句：说明动作发生的地点。'
    }[c.type]||c.note;
    if(c.type==='让步状语从句'&&c.note?.startsWith('although 引导'))c.note='Although 引导让步状语从句：表示“虽然 / 尽管……”，后面接主句。';
    if(c.guide==='even though')c.note='even though 引导让步状语从句，表示“即使 / 尽管”；even though 比 although 语气更强。';
    if(c.guide==='as if'||c.guide==='as though')c.note='as if / as though 引导方式状语从句，表示“好像……一样”；常用虚拟语气表示与事实不符。';
    if(c.guide==='as soon as')c.note='as soon as 引导时间状语从句，表示“一……就……”。';
  }
  for(const c of effective) c.components=componentsOf(ts,c);
  const type=sentenceType(ts,effective);
  return {type, clauses:effective, tokens:ts, notes:notesFor(ts,effective,type)};
}
function extendRelativeClauses(ts,phrase){
  const more=[];
  // A wh-adverb that follows a noun is a relative adverb, even if a main verb lies before it.
  for(const c of phrase){
    if(c.role==='adverbial'&&c.marker!=null&&['where','when','why'].includes(ts[c.marker]?.key)){
      const pre=ts[prevWordIdx(ts,c.marker)]; if(!pre||!['NOUN','PROPN'].includes(pre.p))continue;
      if(pre.key!=='reason'&&c.marker===0)continue;
      const evs=eventList(ts),e=evs.find(x=>x.start>c.marker),next=evs.find(x=>x.start>=e.end); if(!e||!next)continue;
      const key=ts[c.marker].key, label=key==='where'?'地点状语':key==='when'?'时间状语':'原因状语';
      c.role='attributive'; c.type='定语从句'; c.guide=`关系副词 ${key}（在从句中作${label}）`; c.note=`${key} 引导定语从句，修饰先行词 ${pre.raw}；整个从句在句中作定语。`;c.start=c.marker;c.end=next.start;c.events=[e];
      // These usually occur in a main clause with the verb 'be'; mark roles using structural positions.
      const relEv= e; const group=new Set(e.tokens);
      for(let i=c.start;i<c.end;i++){const t=ts[i];if(!t.word)continue;if(i===c.marker){t.role='connector';t.roleLabel='定语从句 · '+c.guide;}else if(group.has(i)){t.role='predicate';t.roleLabel='谓语 · 从句谓语';}else if(i<e.start){t.role='subject';t.roleLabel='主语 · 从句主语／修饰语';}else{t.role='adverbial';t.roleLabel='状语 · 从句中的'+label;} }
    }
  }
  // Noun + in/on/at ... + which + Subject + Verb: relative clause with a fronted preposition.
  if(!phrase.some(c=>c.role==='attributive'&&c.guide?.includes('+ which')))for(let i=1;i<ts.length-1;i++){
    if(ts[i].key==='which'&&ts[i-1].p==='ADP'&&['in','on','at','of','for','with','to','by','from','about','under'].includes(ts[i-1].key)){
      const pre=ts[prevWordIdx(ts,i-2)];if(!pre||!['NOUN','PROPN'].includes(pre.p))continue;
      const evs=eventList(ts);const e=evs.find(x=>x.start>i),nx=evs.find(x=>x.start>=e.end);if(!e||!nx)continue;
      more.push({marker:i,start:i-1,end:nx.start,type:'定语从句',role:'attributive',guide:`${ts[i-1].raw} + which（“介词 + 关系代词”引导）`,note:`${ts[i-1].raw} which 引导定语从句，修饰先行词 ${pre.raw}；关系代词 which 指代 ${pre.raw}，介词短语在从句中作状语。`,events:[e]});
      // main keeps only its own event
      for(const m of phrase)if(m.role==='main')m.events=(m.events||[]).filter(x=>!(x.start>=e.start&&x.start<e.end));
      break;
    }
  }
  const all=[...phrase,...more].sort((a,b)=>a.start-b.start);
  // For main clause, components must exclude the relative span (the relative has its own breakdown).
  for(const c of all){if(c.role!=='main')continue;c.subordinateEmbedded=all.filter(x=>x!==c&&x.role!=='main'&&x.role!=='coordinated'&&x.start>=c.start&&x.end<=c.end);}
  // If an adjectival clause swallowed the span before the matrix verb, restore the independent main clause using only events outside relative/adverbial spans.
  if(!all.some(c=>c.role==='main')){
    const foreign=eventList(ts).filter(ev=>!all.some(c=>c.role!=='main'&&ev.start>=c.start&&ev.start<c.end));
    if(foreign.length){const main={marker:null,start:0,end:ts.length,type:'主句',role:'main',guide:'',note:'',events:foreign,components:[]};all.unshift(main);
      for(let i=0;i<ts.length;i++){const t=ts[i];if(!t.word)continue;const inRel=all.some(c=>c!==main&&c.role!=='main'&&i>=c.start&&i<c.end);if(inRel)continue;if(foreign.some(ev=>ev.tokens.includes(i))){t.role='predicate';t.roleLabel='谓语 · '+(BE.has(t.key)?'系动词 be（连接主语与表语）':'核心动词');}else if(i<foreign[0].start){t.role='subject';t.roleLabel='主语 · 名词性短语';}else{t.role='predicative';t.roleLabel='表语 · 说明主语';}}
      main.subordinateEmbedded=all.filter(x=>x!==main&&x.role!=='main'&&x.role!=='coordinated'&&x.start>=main.start&&x.end<=main.end); main.components=componentsOf(ts,main);
    }
  }
  // For these relative spans, read roles from the structural split rather than overwriting global colors.
  for(const c of all){if(c.role==='attributive'&&c.guide?.includes('+ which')&&c.end>c.start){const ev=(c.events||[])[0];c.components=[];for(const [role,a,b] of [['connector',c.start,c.marker+1],['subject',c.marker+1,ev.start],['predicate',ev.start,ev.end]]){const ids=[];for(let i=a;i<b;i++)if(ts[i].word&&ts[i].p!=='ADV')ids.push(ts[i].index);if(ids.length)c.components.push({role,label:ROLES[role].label,text:ids.map(i=>ts[i].raw).join(' '),color:ROLES[role].color,soft:ROLES[role].soft,ids});}}}
  return all;
}

function buildClauses(ts,events,found) {
  // Found subordinate clauses carve matching intervals out of the finite-verb stream.
  const n=ts.length, list=[], used=new Set();
  const sorted=found.filter(c=>c.end>c.start).sort((a,b)=>a.end-a.start||a.start-b.start);
  function sub(event){
    // the narrowest subordinate span containing this event (an event can be in outer main or inner clause).
    return sorted.find(c=>event.start>=c.start && event.start<c.end)||null;
  }
  const covered=(s,e)=>found.some(c=>s>=c.start&&e<=c.end&&c!==sorted.find(z=>z.start===s&&z.end===e));
  // Split top-level interval into clause leaves and main segments based on the most outer clauses.
  let cursor=0;
  for(const c of found.filter(c=>c.role!=='attributive'||c.marker===c.start).sort((a,b)=>a.start-b.start)) {
    if(c.start<cursor) continue;
    // Main segment before this subordinate.
    if(c.start>cursor){ const span=addMain(cursor,c.start); cursor=c.start; }
    list.push(c); cursor=Math.max(cursor,c.end);
  }
  if(cursor<n)addMain(cursor,n);
  function addMain(a,b){
    let ev=events.filter(e=>e.start>=a&&e.start<b&&!found.some(c=>e.start>=c.start&&e.start<c.end));
    if(!ev.length)return;
    // Group matrix events joined by a coordinating conjunction into separate clauses.
    let groups=[[ev[0]]];
    for(const e of ev.slice(1)) { const prev=groups.at(-1).at(-1); const between=ts.slice(prev.end,e.start); if(between.some(t=>['and','but','or','so','yet','nor'].includes(t.key)&&t.p==='CCONJ')) groups.push([e]); else groups.at(-1).push(e); }
    for(let gi=0;gi<groups.length;gi++){
      const g=groups[gi]; const start=g[0].start; let end=g.at(-1).end;
      // Include following modifiers up to next comma + verb, other clause, or coord.
      if(gi+1<groups.length) end=groups[gi+1][0].start;
      const ce=ts.findIndex((t,i)=>i>=g.at(-1).end && i<b && t.raw===',');
      let cleanEnd=Math.max(end, ts.findIndex((t,i)=>i>=start && t.raw===',' )>=0?Math.min(b,ts.findIndex((t,i)=>i>g.at(-1).end && t.raw===',')+1):end);
      if(gi===groups.length-1 && !found.some(c=>c.start<end&&c.end>start)) cleanEnd=b;
      if(g.length===1&&groups.length>1){cleanEnd=gi===groups.length-1?b:(groups[gi+1][0].start);}
      g.forEach(e=>used.add(e.start));
    }
  }
  // Assign top-level main chunks manually using an interval sweep (keeps embedded clauses inside).
  list.length=0;
  let pos=0;
  const top=found.filter(c=>c.role!=='attributive'||c.marker===c.start).sort((a,b)=>a.start-b.start);
  const mains=[]; let mark=0;
  for(const c of top){ if(c.start<mark)continue; if(c.start>mark)mains.push([mark,c.start]); mark=c.end; }
  if(mark<n)mains.push([mark,n]);
  // For each main interval, pull its finite events that aren't inside any subordinate clause.
  let mainIdx=0; let lastSub=null;
  const all=mainIntervals(ts,events,found,n);
  const out=all.slice();
  for(const c of found){ if(!out.some(x=>x.start===c.start&&x.end===c.end)) out.push(c); }
  return out.sort((a,b)=>a.start-b.start||a.end-b.end);
}
function mainIntervals(ts,events,found,n){
  // Build by removing subordinate spans from the linear sentence. Events at clause
  // head may include auxiliaries before the marker; those belong to main.
  const exclusions=found.filter(c=>!['attributive','appositive'].includes(c.role)).sort((a,b)=>a.start-b.start);
  const outputs=[]; let i=0;
  while(i<n){
    const ex=exclusions.find(c=>c.start===i);
    if(ex){i=ex.end;continue;}
    const next=exclusions.find(c=>c.start>i); const end=next?next.start:n;
    const evs=events.filter(e=>e.start>=i&&e.start<end);
    if(!evs.length){i=end;continue;}
    // Split on coordinating clauses (not compound finite predicates).
    let lastStart=i;
    for(let j=0;j<evs.length;j++){
      const e=evs[j];
      const gap=ts.slice(i,e.start);
      const cc=gap.find(t=>['and','but','or','so','yet','nor'].includes(t.key)&&t.p==='CCONJ');
      // Clause coordinator only when a new overt subject sits before the event.
      const newSubject=gap.some(t=>t.p==='PRON'||t.p==='NOUN'||t.p==='PROPN'||t.p==='DET') && !gap.slice(-1)[0]?.p==='VERB';
      let start=i;
      if(j>0){ const prev=evs[j-1]; const before=ts.slice(prev.end,e.start); const cc2=before.find(t=>['and','but','or','so','yet','nor'].includes(t.key)&&t.p==='CCONJ'); const hasPron=before.slice(before.indexOf(cc2)+1).some(t=>t.p==='PRON'||t.p==='DET'||t.p==='NOUN'||t.p==='PROPN'); if(cc2&&hasPron) { outputs.push(mainClause(ts,events,i,cc2.index,evs.filter(x=>x.start<i+0))); } }
    }
    // Simpler reliable splitting: use conjunction index with following subject and finite event.
    let currentStart=i;
    for(const e of evs.slice(1)){
      const before=ts.slice(i,e.start);
      const cc=before.filter(t=>['and','but','or','so','yet','nor'].includes(t.key)&&t.p==='CCONJ').at(-1);
      if(cc&&ts.slice(cc.index+1,e.start).some(t=>['PRON','NOUN','DET','PROPN'].includes(t.p))){ outputs.push(mainClause(ts,events,currentStart,cc.index,evs.filter(x=>x.start<cc.index))); currentStart=cc.index; }
    }
    outputs.push(mainClause(ts,events,currentStart,end,evs.filter(x=>x.start>=currentStart)));
    i=end;
  }
  return outputs.filter(Boolean).map(c=>({...c,role:c.role==='main'?'main':c.role}));
}
function mainClause(ts,events,start,end,evs){
  if(!evs.length)return null; const es=evs.filter(e=>e.start>=start&&e.start<end);
  if(!es.length)return null;
  return {marker:null,start,end,type:'主句',role:'main',guide:'',note:'',events:es,zero:false};
}
function componentsOf(ts,c){
  const out=[]; const omitted=(c.subordinateEmbedded||[]);
  for(const role of ['subject','predicate','object','predicative','comp','nonfinite','adverbial','attributive','connector','other']){
    let run=[];
    const flush=()=>{if(!run.length)return;const text=time(run.map(t=>t.raw).join(' '));if(text)out.push({role,label:ROLES[role].label,text,color:ROLES[role].color,soft:ROLES[role].soft,ids:run.map(t=>t.index)});run=[];};
    for(let i=c.start;i<c.end;i++){const t=ts[i];if(!t.word||omitted.some(r=>i>=r.start&&i<r.end))continue;if(t.role===role)run.push(t);else flush();}flush();
  }
  return out;
}
function sentenceType(ts,clauses){
  const raw=ts.map(t=>t.raw).join(' ').trim();
  if(raw.endsWith('?'))return '疑问句';
  const main=clauses.filter(c=>c.role==='main');
  const nested=clauses.filter(c=>c.role!=='main'&&c.role!=='coordinated'&&c.marker!=null);
  // Only main-clause positions outside nested clauses indicate an overt subject.
  const own=[...new Set(main.flatMap(c=>(c.events||[]).map(e=>e.start)))];
  if(own.length && main.every(c=>!Array.from({length:c.end-c.start},(_,k)=>c.start+k).some(i=>ts[i].word&&ts[i].role==='subject'&&!nested.some(n=>i>=n.start&&i<n.end))) && !nested.some(n=>n.role==='subject'||n.role==='predicative') && main.every(c=>(c.events||[]).some(e=>ts[e.start]?.form==='V' && !['is','am','are','was','were','be'].includes(ts[e.start]?.key)&&e.start<=1)))return '祈使句';
  if(nested.length)return '复合句';
  if(clauses.filter(c=>c.role==='main'||c.role==='coordinated').length>1)return '并列句';
  return '简单句';
}

function notesFor(ts,clauses,type){
  const notes=[];
  if(type==='祈使句')notes.push({label:'句型',text:'祈使句：主语 you 被省略，动词用原形，用来提出建议、请求或指令。'});
  if(type==='疑问句')notes.push({label:'句型',text:'疑问句：注意助动词、be 动词或情态动词是否提到了主语前；疑问词提到句首时也看清后面的正常语序。'});
  if(clauses.some(c=>c.role==='main'&&c.passive))notes.push({label:'语态',text:'被动语态：be + 过去分词；主语是动作承受者。'});
  const names=[...new Set(clauses.filter(c=>c.role!=='main'&&c.role!=='coordinated').map(c=>c.type))];
  if(names.length)notes.push({label:'从句',text:`本句含 ${names.join('、')}。先找每个从句自己的引导词与谓语，再看整个从句在主句中充当什么成分。`});
  return notes;
}


function markClauseRoles(ts, clauses, events, allClauses=clauses) {
  // First mark each finite verb group and then its immediate nominal phrase. This
  // deliberately separates the marker, subject, predicate, complement and modifiers.
  for(const c of clauses){
    const nested=allClauses.filter(x=>x!==c&&x.start>=c.start&&x.end<=c.end&&x.role!=='main'&&(x.marker!=null||x.type.includes('定语从句')));
    const evs=(c.role==='main'||c.role==='coordinated' ? events.filter(e=>e.start>=c.start&&e.start<c.end&&!nested.some(x=>e.start>=x.start&&e.start<x.end)) : events.filter(e=>e.start>=c.start&&e.start<c.end&&!clauses.some(x=>x!==c&&x.marker!=null&&e.start>=x.start&&e.start<x.end)));
    if(c.end>ts.length)c.end=ts.length;
    c.events=(evs||[]).filter(e=>e.tokens?.length);
    if(!c.events.length)continue;
    for(let ei=0;ei<c.events.length;ei++){
      const e=c.events[ei]; const group=e.tokens;
      // Keep only verb/aux members in the main chain. Nonfinite complements are not part of it.
      const timeHead=group.filter((id,k)=>ts[id].p==='VERB'||ts[id].p==='AUX');
      for(const id of timeHead){ts[id].mainVerb=true;ts[id].clause=c;ts[id].role='predicate';}
      if(!Number.isFinite(timeHead.at(-1)))continue;
      const headId=e.lex??timeHead.at(-1);
      const head=ts[headId];
      if(!head){continue;}
      if(!Number.isFinite(timeHead.at(-1)))continue;
      for(const id of timeHead){
        const t=ts[id];
        if(t.p==='VERB')t.roleLabel='谓语 · '+(['become','seem','feel','look','stay','remain','appear','sound','grow','turn'].includes(t.lemma||'') && e.start===id? '系动词（连接主语与表语）':t.form==='ING'?'现在分词（进行／主动）':t.form==='VBN'?'过去分词（完成／被动）':MODAL.has(ts[id-1]?.key||'')?'动词原形（情态动词后）':'核心动词');
        else t.roleLabel='谓语 · '+(MODAL.has(t.key)?'情态动词':t.key==='be'||BE.has(t.key)?(timeHead.length===1?'系动词 be（连接主语与表语）':MODAL.has(ts[id-1]?.key||'')&&progressive===false&&ts[timeHead.at(-1)]?.lemma==='be'?'系动词 be（构成系表）':'助动词 be（进行／被动／系表）'):t.key==='have'||HAVE.has(t.key)?'助动词 have（完成时）':t.key==='do'||DO.has(t.key)?'助动词 do（否定／疑问）':'助动词');
        t.role='predicate';
      }
      // Determine the subject of the clause head verb. Later finite events in
      // the same clause are coordinated predicates sharing this subject (or omitted
      // imperative subjects); they do not collect the previous object as a subject.
      let subject=[];
      if(e.inverted) subject=(e.subject||[]).slice();
      else if(ei===0 && (c.role==='attributive'||c.role==='appositive') && c.marker!=null && ts[c.marker]?.p==='PRON' && ['who','which','that','whose'].includes(ts[c.marker].key)){
        const gap=ts.slice(c.marker+1,e.start).filter(t=>t.word);
        const overt=gap.filter(t=>t.p!=='ADV'&&t.key!=='not'&&t.key!=="n't"&&t.p!=='PART');
        subject=overt.length?overt.map(t=>t.index):[];
      } else if (ei===0 || (e.inverted && e.subject?.length)) {
        const nestedBefore=clauses.filter(x=>x!==c&&x.role!=='main'&&x.end<=e.start&&x.start>=c.start).sort((a,b)=>b.end-a.end)[0];
        const subjectStart=Math.max(c.start,nestedBefore?.end??0);
        subject=ts.slice(subjectStart,e.start).filter(t=>t.word).map(t=>t.index);
      }
      const markerEnd=c.marker!=null? c.marker + Math.max(1,c.guide.split(' ').length): -1;
      if(c.marker!=null&&['even though','as if','as though','so that','as soon as','as long as','so long as'].includes(c.guide)){for(let k=Math.max(c.start,c.marker-2);k<=c.marker;k++){const t=ts[k];if(t.word){t.role='connector';t.roleLabel=c.type+' · '+c.guide;}}subject=subject.filter(id=>id>c.marker||!(id>=c.start&&id<=c.marker));}
      const beforeSub=[];
      subject=subject.filter(id=>{
        const t=ts[id];
        if(c.role==='main' && clauses.some(x=>x!==c&&x.marker!=null&&id>=x.start&&id<x.end))return false;
        if(id===c.marker && !(c.role==='attributive'&&['whose','which'].includes(t.key)) && !(['subject','object','predicative'].includes(c.role)&&['what','whoever','whatever','who','which'].includes(t.key)))return false;
        if(id>c.marker && id<markerEnd)return false;
        if(t.key==='not'||t.key==="n't")return false;
        if(t.p==='ADV'||t.p==='PART'||t.key==='only'||t.key==='also'||t.key==='but'||t.key==='yet') { beforeSub.push(id); return false; }
        if(t.p==='VERB' && t.nonfinite && !(t.index===c.start && /ing$/.test(t.key) && ts.slice(t.index+1,e.start).some(x=>x.word))) { beforeSub.push(id); return false; }
        return true;
      });
      for(const id of beforeSub){const t=ts[id]; if(t.role&&t.role!=='other')continue; t.role=t.p==='VERB'&&t.nonfinite?'nonfinite':'adverbial'; t.roleLabel=t.p==='VERB'?'非谓语 · 动名词／分词':'状语 · 修饰谓语或全句'; if(t.p==='VERB')t.form=t.form||'ING';} if(/ing$/.test(ts[c.start]?.key||'')&&c.role==='main'&&ei===0){ts[c.start].role='subject';ts[c.start].roleLabel='主语 · 动名词短语（整个短语作主语）';for(let k=c.start+1;k<e.start;k++){const t=ts[k];if(t.word&&!t.role){t.role='subject';t.roleLabel='主语 · 动名词短语的组成部分';}}}
      while(subject.length && ts[subject[0]].p==='ADV') {const t=ts[subject[0]];t.role='adverbial';t.roleLabel='状语 · 句首修饰语';subject.shift();}
      // A fronted prepositional phrase ("At first, ...") isn't the grammatical subject.
      if(ei===0 && subject.length && ts[subject[0]].p==='ADP'){
        const comma=ts.findIndex((t,k)=>k>=c.start&&k<e.start&&t.raw===',');
        if(comma>=0){for(const id of subject.filter(i=>i<comma)){const t=ts[id];t.role='adverbial';t.roleLabel='状语 · 前置介词短语或修饰语';}subject=subject.filter(i=>i>comma);}
      }
      if(subject.length){
        for(const id of subject){const t=ts[id];if(t.mainVerb||t.role||t.nonfinite)continue;t.role='subject';t.roleLabel=t.pos==='PRON'?'主语 · 代词':['NOUN','PROPN'].includes(t.pos)?'主语 · 名词性成分':t.pos==='DET'?'主语 · 限定词':t.pos==='ADJ'?'主语 · 定语':t.pos==='NUM'?'主语 · 数词':'主语 · 短语成分';}
      }
      // Relative pronoun without an overt subject: the pronoun itself is the subject.
      if((c.role==='attributive'||c.role==='appositive') && c.marker!=null && !subject.length && ['who','which','that'].includes(ts[c.marker].key)){
        const t=ts[c.marker]; t.role='subject'; t.roleLabel='关系代词 · 在从句中作主语'; t.clauseSub='relative';
      }
      // Predicative / objects / adverbials.
      const bareBe = ts.slice(e.start,e.end).some(t=>t.p==='AUX' && BE.has(t.key)) && !(head?.p==='VERB' && head.form==='ING') && !(head?.p==='VERB'&&head.form==='VBN'&&head.passive);
      const before=(timeHead.length?ts.slice(e.start,Math.max(e.start,timeHead.at(-1))+1):[]); const endSafe=Number.isFinite(timeHead.at(-1)) ? timeHead.at(-1)+1 : e.end;
      const lexHead=head?.p==='VERB'?head:null;
      const passive=Boolean(lexHead && lexHead.form==='VBN' && before.some(tok=>tok&&tok.p==='AUX'&&BE.has(tok.key)));
      const progressive=timeHead.some(id=>ts[id]&&ts[id].p==='AUX'&&BE.has(ts[id].key)) && Boolean(lexHead&&(lexHead.form==='ING'||/ing$/.test(lexHead.key))&&!['become','seem','feel','look','stay','remain','appear','sound','grow','turn'].includes(lexHead.lemma||''));
      const copular=(bareBe || (lexHead && ['seem','become','remain','appear','look','sound','feel','taste','smell','stay'].includes(lexHead.lemma||lexHead.key||'') && !['how','what'].includes(ts[e.end]?.key||'') && ts[e.end] && ts[e.end].p!=='ADV' && ts[e.end].p!=='ADP' && ts[e.end].raw!=='.' && ts[e.end].p!=='PUNCT') || (bareBe&&timeHead.length>0)) && !passive && !progressive;
      if(passive)c.passive=true;
      // We only parse until clause end; nested clauses were already carved out.
      let predEnd=e.end; while(predEnd<c.end && ts[predEnd].word && ['not','never'].includes(ts[predEnd].key)){ts[predEnd].role='predicate';ts[predEnd].roleLabel='谓语 · 否定词';predEnd++;}
      // Predicative and object parsing. Treat a whole nominal group as a unit so
      // determiners/adjectives don't inherit the role of a following preposition.
      let seenPredicative=false, seenObject=false, compOn=false, indirectPending=false;
      const verbHead=ts[e.lex ?? timeHead.at(-1)], verbLemma=verbHead?.lemma || verbHead?.key || '';
      const nextEvStart=c.events[ei+1]?.start ?? c.end;
      const embeddedAfter=clauses.filter(x=>x!==c&&x.marker!=null&&x.start>e.start&&x.start<c.end).sort((a,b)=>a.start-b.start)[0];
      const eventBound=Math.min(nextEvStart, embeddedAfter?.start ?? c.end);
      // Coordinating conjunction introducing the next predicate is a connector, not part of this VP.
      for(let k=predEnd;k<eventBound;k++)if(['and','but','or','yet','so'].includes(ts[k].key)&&ts[k].p==='CCONJ'){ts[k].role='connector';ts[k].roleLabel='并列连词 · 连接并列谓语';}
      let i=predEnd;
      while(i<eventBound){
        const t=ts[i]; if(!t.word||t.mainVerb||(t.role&&t.role!=='predicate')){i++;continue;}
        if(t.p==='ADV'||t.p==='PART'&&['not','never'].includes(t.key)){t.role='adverbial';t.roleLabel='状语 · 修饰谓语或整句';i++;continue;}
        if(t.p==='ADP'){
          const pWord=ts[prevWordIdx(ts,i)];
          const attach=pWord && ['object','subject','predicative'].includes(pWord.role) && ['NOUN','PROPN'].includes(pWord.p) && ['of','for','with','from','about','by'].includes(t.key) && pWord.role!=='predicate';
          const predPP=copular && !seenPredicative && ['like','as','of','from','in','into','about'].includes(t.key);
          let role=attach?'attributive':predPP?'predicative':'adverbial';
          t.role=role;t.roleLabel=role==='predicative'?'表语 · 介词短语':role==='attributive'?'定语 · 介词短语（后置修饰名词）':'状语 · 介词短语';
          let j=i+1;while(j<eventBound&&ts[j].word&&!ts[j].mainVerb&&!(ts[j].role&&ts[j].role!=='predicate')&&ts[j].raw!==','){const x=ts[j];if(COORD.has(x.key)||x.p==='ADP'||x.p==='VERB')break;x.role=role;x.roleLabel=role==='predicative'?'表语 · 介词短语构成部分':role==='attributive'?'介词宾语 · 后置定语中的名词性成分':'介词宾语 · 整个介词短语作状语';if(x.p==='ADV'){x.role='adverbial';x.roleLabel='状语 · 修饰介词短语';}j++;}
          if(predPP)seenPredicative=true;i=j;continue;
        }
        if(t.p==='PART'&&t.key==='to'){t.role='nonfinite';t.roleLabel='非谓语 · 不定式符号 to';i++;continue;}
        if(t.p==='VERB' && (t.nonfinite||['ING','VBN'].includes(t.form))){t.role= compOn?'comp':'nonfinite';t.roleLabel=compOn?'宾语补足语 · 说明宾语的动作或状态':'非谓语 · '+({ING:'现在分词／动名词',VBN:'过去分词',V:'不定式（省略 to）'}[t.form]||'非谓语');i++;continue;}
        if(t.p==='PRON' && /self$/.test(t.key) && seenObject===false){t.role='object';t.roleLabel='宾语 · 反身代词';seenObject=true;i++;continue;}
        if(['NOUN','PROPN','PRON','DET','ADJ','NUM'].includes(t.p)){
          if(copular && !seenPredicative && !seenObject){
            // complement NP: all words in it are predicative until PP/adj/verb/comma.
            let j=i; while(j<eventBound){const x=ts[j];if(!x.word){j++;if(ts[j-1]?.raw===',')break;continue;}if(x.mainVerb||x.p==='VERB'||x.p==='ADP'||x.p==='ADV'||x.role&&x.role!=='predicate'&&!['subject','connector','nonfinite'].includes(x.role))break;x.role='predicative';x.roleLabel=x.p==='ADJ'?'表语 · 形容词（说明主语）':x.p==='NOUN'||x.p==='PROPN'?'表语 · 名词性成分（说明主语）':x.p==='DET'?'表语 · 限定词':'表语 · 补语成分';j++;if(x.p==='NOUN'||x.p==='PROPN'||x.p==='PRON') {seenPredicative=true;break;}}
            i=j;continue;
          }
          if(copular && seenPredicative && !t.role){t.role='adverbial';t.roleLabel='状语／后置补充成分';i++;continue;}
          if(compOn){t.role='comp';t.roleLabel=t.p==='ADJ'?'宾语补足语 · 形容词（说明宾语的性质或状态）':t.p==='DET'?'宾语补足语的限定词':'宾语补足语的组成部分';i++;continue;}
          if(!seenObject){
            // object NP; mark all words belonging to it. If it has an adverb after noun, leave for next loop.
            let j=i;
            while(j<eventBound){const x=ts[j];if(!x.word)break;if(x.mainVerb||x.role&&x.role!=='predicate'||x.raw===','||x.p==='ADP'||x.p==='VERB')break;
              if(x.p==='ADV'){x.role='adverbial';x.roleLabel='状语 · 修饰谓语或整句';j++;break;}
              x.role='object';x.roleLabel=x.p==='NOUN'||x.p==='PROPN'?'宾语 · 动作的承受者或结果':x.p==='ADJ'?'宾语 · 定语（修饰后面的名词）':x.p==='DET'?'宾语 · 限定词':x.p==='PRON'?'宾语 · 代词':'宾语 · 数词／其他';j++;
              if(x.p==='NOUN'||x.p==='PROPN'||x.p==='PRON') { if(ts[j]&&ts[j].p==='ADJ'){continue;} seenObject=true;break; }
            }
            i=j;continue;
          }
          // A second NP after the direct object: adverbial for time/place etc or object complement adjective.
          if(t.p==='ADJ'&&t.origPos==='ADJ'){t.role='comp';t.roleLabel='宾语补足语 · 形容词';compOn=true;i++;continue;}
          t.role='adverbial';t.roleLabel=t.p==='ADV'?'状语':'状语 · 名词性时间／修饰语';i++;continue;
        }
        t.role='adverbial';t.roleLabel='状语／补充成分';i++;
      }
      // Causative/perception verbs take a bare infinitive complement directly or after an object.
      const lastEv=c.events.at(-1); const cverb=ts[lastEv?.lex??timeHead.at(-1)];
      if(cverb && CAUSATIVE.has(cverb.lemma||cverb.key||'')) {
        for(let k=(lastEv?.end??0);k<c.end;k++){const x=ts[k];if(x.p==='VERB'&&x.nonfinite){x.role='comp';x.roleLabel='宾语补足语 · 省略 to 的动词不定式';for(let j=k+1;j<c.end;j++){const y=ts[j];if(y.word&&y.raw!==','&&y.role!=='comp'&&y.p!=='ADV'){y.role='comp';y.roleLabel='宾语补足语中的宾语／补足成分';}}break;}}
      }
      // "find yourself thinking": object + present participle object complement.
      // A subject with a reduced participial modifier: "each word you meet..." is a relative
      // clause with omitted relative pronoun: recognize it after a noun/pronoun subject.
      if(c.role==='main' && c.start<e.start){
        const subjWords=ts.slice(c.start,e.start).filter(t=>t.word);
        for(let k=1;k<e.start-c.start;k++){
          const a=ts[c.start+k], b=ts[c.start+k-1];
          if(a.p==='PRON' && (b.p==='NOUN'||b.p==='PROPN') && ts.slice(c.start+k+1,e.start).some(x=>x.p==='VERB'||x.p==='AUX')){
            // words before the relative pronoun are the main-clause subject; remainder is embedded relative clause.
            const relStart=a.index; let relEnd=e.start; while(relEnd>relStart&&!ts[relEnd-1].word)relEnd--;
            const mainEv=eventList(ts).filter(x=>x.start>=relEnd&&x.start<c.end);
            c.type='主句'; c.role='main'; c.subordinateEmbedded=c.subordinateEmbedded||[];
            c.subordinateEmbedded.push({marker:relStart,start:relStart,end:relEnd,type:'定语从句（省略关系词）',role:'attributive',guide:'省略了作宾语的关系代词 that / which / whom',note:`先行词是 ${b.raw}；${a.raw} 之后省去了关系代词，整个从句修饰 ${b.raw}。`,zero:true});
            break;
          }
        }
      }
      // Mark subject again for relative pronoun if not already.
    }
    // Subordinate marker itself as connector (except that/relative pronoun which can be subject or object later).
    if(c.marker!=null && c.marker<c.end){
      const m=ts[c.marker];
      if(m && m.word && !m.mainVerb && !(m.role==='subject'||m.role==='object'||m.role==='predicative') && c.role!=='main'){m.role='connector';m.roleLabel=`${c.type} · ${c.guide}`;}
    }
    // Mark any not-yet-assigned words within the clause.
    for(let i=c.start;i<c.end;i++){const t=ts[i];if(!t.word||t.role)continue;t.role=t.p==='ADV'?'adverbial':t.p==='ADJ'?'attributive':t.p==='NOUN'||t.p==='PRON'||t.p==='PROPN'?'attributive':t.p==='VERB'&&t.nonfinite?'nonfinite':'other';t.roleLabel=t.role==='adverbial'?'状语':t.role==='attributive'?'定语／修饰语':t.role==='nonfinite'?'非谓语':t.role==='connector'?'连接词':'其他成分';}
  }
  // Ensure all words in words belonging to main segments get at least a role.
  for(const t of ts){if(t.word&&!t.role){t.role=t.p==='ADV'?'adverbial':t.p==='VERB'&&t.nonfinite?'nonfinite':'other';t.roleLabel='修饰或补充成分';}}
  return ts;
}


// Additional deterministic repairs for frequent open-class words whose dictionary POS
// is ambiguous in running text. Run before subordinator detection.
export function detectOmittedRelatives(ts, clauses) {
  const extra=[];
  for(const c of clauses){
    if(c.role!=='main')continue;
    const evs=eventList(ts).filter(e=>e.start>=c.start&&e.start<c.end);
    if(evs.length<2)continue; // another predicate inside subject NP: The word [you meet] has...
    // Pattern: DET? ADJ* NOUN  PRON/V0 ... VERB ... | then main finite verb
    for(let k=c.start+1;k<evs[1].start;k++){
      const a=ts[k], b=ts[k-1];
      if(['PRON'].includes(a.p) && ['who','which','that'].includes(a.key) && ['NOUN','PROPN'].includes(b.p)) {
        // A relative pronoun embedded in subject NP; not an omitted relative.
        break;
      }
      if(['PRON','NOUN','PROPN'].includes(a.p) && ['NOUN','PROPN'].includes(b.p) && (a.p==='PRON' || ['people','word','words','person'].includes(b.key)) && ts.slice(k+1,evs[1].start).some(x=>x.p==='VERB')) {
        // e.g. each word you meet ... has: a=you, b=word. Exclude determiners, quantifiers, modifiers.
        if(['all','both','each','one','some','any','no','every','most'].includes(a.key) && k+1===evs[1].start)continue;
        if(a.p==='PRON'&&!['i','you','he','she','we','they','it','who'].includes(a.key))continue;
        // This looks like reduced relative clause. Keep the matrix verb after it.
        extra.push({marker:k,start:k,end:evs[1].start,type:'定语从句（省略关系代词）',role:'attributive',guide:'省略了作宾语的关系代词 that / which / whom',note:`${a.raw} 后面省略了关系代词，从句修饰前面的名词 ${b.raw}。`,zero:true,embedded:true});
        break;
      }
    }
  }
  return extra;
}

// Narrow, verifiable fallback repairs for high-frequency English patterns. These only
// touch roles, never token text, and run after the general constituent scan.
function refine(ts, clauses) {
  const set=(i,role,label)=>{const t=ts[i];if(t&&t.word){t.role=role;t.roleLabel=label;}};
  const words=ts.filter(t=>t.word);
  const verbs=ts.filter(t=>t.role==='predicate'&&t.p==='VERB');
  // Non-finite verb after a finite lexical verb with no auxiliary in its own group is
  // part of the predicate complement/modifier, not a second independent predicate.
  for(let i=1;i<ts.length;i++){
    const t=ts[i],p=ts[i-1];
    if(t.p==='AUX' && p && p.role==='predicate' && (p.p==='VERB'||p.p==='AUX')) { t.role='predicate'; }
    if(t.word && t.origPos==='PART' && t.key==='not' && p && p.p!=='AUX' && p.p!=='VERB') { t.role='adverbial';t.roleLabel='状语 · 否定句中的 not'; }
  }
  // Coordinating adjectives after a copula share the predicative role.
  for(let i=0;i<ts.length;i++){
    const t=ts[i],p=ts[i-1], nx=ts[i+1];
    if(!t.word)continue;
    if(t.key==='not' && p && p.p==='AUX') {set(i,'adverbial','状语 · 否定词 not');}
    if(t.key==='to' && p && p.role==='predicative' && nx && nx.p==='VERB') {t.role='nonfinite';t.roleLabel='不定式补充说明（非谓语）';if(nx&&nx.p==='VERB'){nx.role='nonfinite';nx.roleLabel='不定式动词（补充说明，不作主句谓语）';}}
    if((t.p==='ADJ'||t.p==='NOUN') && p && (p.key==='feel'||p.key==='seem'||p.key==='seemed'||p.key==='feels') && t.role!=='predicative'){set(i,'predicative','表语 · 说明主语的状态／性质');}
    if(t.key==='like' && p && p.role==='predicate' && nx && (nx.form==='ING'||nx.p==='VERB'||/ing$/.test(nx.key))) {t.role='predicative';t.roleLabel='表语 · 介词 like 构成的比较短语';if(nx.p==='VERB'){nx.role='nonfinite';nx.roleLabel='动名词（介词 like 的宾语）';for(let j=i+2;j<ts.length&&ts[j].word;j++){ts[j].role='attributive';ts[j].roleLabel='动名词短语的宾语／修饰语';}}}
    // Two adjacent predicates (modal + lexical verb) are both part of predicate. Good.
  }
  // In a noun phrase after a verb, the head noun and preceding determiner/adjective are object unless a copula predicate.
  // We repair sequences that were prematurely classified due to an earlier event in the same clause.
  for(const c of clauses){
    const es=(c.events||[]).filter(e=>e.tokens?.length);
    for(const e of es){
      const head=ts[e.lex ?? e.tokens.at(-1)];
      if(!head||head.role!=='predicate')continue;
      const isBe = ts.slice(e.start,e.end).some(x=>x.p==='AUX'&&BE.has(x.key));
      const cop = isBe || ['become','seem','feel','look','stay','remain','appear','sound','taste','smell'].includes(head.lemma||'');
      // Direct object repair when attachment mistakenly started at determiner one before.
      // Only scan between predicate end and next finite/coord/subclause.
      let i=e.end;
      if(cop && ts.slice(e.start,e.end).some(x=>x.key==='become'||x.key==='seem'||x.key==='feel')) {
        // copula complement sequence: DET/ADJ/NOUN/PRON up to PP, adverb, verb or punctuation.
        let j=i;
        while(j<c.end && ts[j].word && !ts[j].mainVerb && ts[j].p!=='ADP' && ts[j].p!=='ADV' && ts[j].p!=='VERB' && !(ts[j].role==='connector')){
          if(ts[j].role!=='subject')set(j,'predicative',ts[j].p==='ADJ'?'表语 · 形容词（说明主语）':ts[j].p==='NOUN'||ts[j].p==='PROPN'?'表语 · 名词性成分（说明主语）':'表语 · 限定词／修饰成分');
          j++;
        }
      }
      // Preposition-to-infinitive ("try to notice", "difficult to remember"): to + verb as nonfinite.
      for(let j=e.end;j<Math.min(c.end,ts.length-1);j++){
        if(ts[j].key==='to' && ts[j].p==='PART' && ts[j+1]?.p==='VERB' && ts[j+1].form==='V' && ts[j].role!=='connector'){
          ts[j].role='nonfinite';ts[j].roleLabel='非谓语 · 不定式符号 to'; ts[j+1].role='nonfinite';ts[j+1].roleLabel='非谓语 · 不定式动词（补充说明或作宾语，不是主句谓语）';
        }
      }
    }
  }
  // "helps us understand people": us is direct object, understand is object complement.
  for(let i=1;i<ts.length;i++){
    const t=ts[i],p=ts[i-1];
    if(t.role==='nonfinite' && t.p==='VERB' && p?.role==='object' && ['us','me','him','her','them','you','people'].includes(p.key) && t.lemma!=='stay' && t.origPos==='VERB'){t.role='comp';t.roleLabel='宾语补足语 · 省略 to 的动词不定式';}
    if((t.key==='herself'||t.key==='himself'||t.key==='myself'||t.key==='yourself'||t.key==='themselves'||t.key==='ourselves') && (p?.role==='predicate')) {t.role='object';t.roleLabel='宾语 · 反身代词';}
  }
  // Bare "let curiosity guide you": curiosity object then guide comp then you comp-object.
  for(let i=1;i<ts.length;i++){
    const t=ts[i], p=ts[i-1];
    if(t.p==='VERB'&&t.nonfinite&&p?.role==='object'&&ts[i-2]?.role==='predicate'&&['let','lets','make','makes','made','have','has','had','help','helps','helped'].includes(ts[i-2].key||'')){
      t.role='comp';t.roleLabel='宾语补足语 · 省略 to 的动词不定式';
      for(let j=i+1;j<ts.length;j++){const x=ts[j];if(!x.word||x.raw===','||x.mainVerb||x.role==='predicate')break;if(x.role!=='comp'){x.role='comp';x.roleLabel='宾语补足语内的宾语';}}
    }
  }
  // "might be surprised": be + -ed/-ing participle used as predicative adjective.
  for(let i=2;i<ts.length;i++){
    const t=ts[i],p=ts[i-1],pp=ts[i-2];
    if(['surprised','interested','excited','tired','bored','worried','amazed','pleased','frightened','disappointed','relaxed','confused','determined','encouraged','inspired','shocked','puzzled','concerned','delighted','embarrassed','impressed','satisfied'].includes(t.key)&&p.key==='be'&&pp?.role==='predicate'&&t.role==='object'){t.role='predicative';t.roleLabel='表语 · 分词形容词（说明主语的状态）';}
  }
  // "much" in "how much you notice": adverb modifying the embedded verb, not attribute.
  for(let i=0;i<ts.length;i++){const t=ts[i];if(!t.word)continue;if(['much','many','long','far','late'].includes(t.key)&&t.p==='ADV'){t.role='adverbial';t.roleLabel='状语 · 修饰动词或程度';}}
  // Relative clause "whose lives are different from our own": whose lives = subject NP.
  for(const c of clauses){
    if(c.role!=='attributive')continue;
    const m=ts[c.marker];if(!m||m.key!=='whose')continue;
    const inner=(c.events||[])[0]; const lim=inner?inner.start:c.end;
    for(let i=c.start;i<lim;i++){const t=ts[i];if(!t.word)continue;if(t.p==='NOUN'||t.p==='PRON'){t.role='subject';t.roleLabel=t===m?'关系代词 whose · 与后面的名词一起作主语':'主语 · whose 所属的名词短语';}}
  }
  // "from our own" in a relative predicate is an adverbial PP of comparison, not an attributive to "lives".
  for(let i=0;i<ts.length;i++){const t=ts[i];if(t.key==='from'&&['different','similar','far','away','apart'].includes(ts[i-1]?.key||'')){t.role='adverbial';t.roleLabel='状语 · 介词短语（说明比较对象）';for(let j=i+1;j<ts.length&&ts[j].word&&['attributive','predicative'].includes(ts[j].role);j++){ts[j].role='adverbial';ts[j].roleLabel='介词短语的组成部分';}}}
  // Re-assert finite predicate groups after local complements were labelled.
  for(const c of clauses)for(const e of c.events||[])for(const id of e.tokens){const t=ts[id];if(t.word&&['AUX','VERB'].includes(t.p)){t.role='predicate';}}
  // Complement tail of "find yourself thinking in it without even noticing".
  for(let i=1;i<ts.length;i++){const t=ts[i];if(t.role==='comp'&&t.key==='in'&&ts[i+1]?.role==='comp'){t.role='adverbial';t.roleLabel='状语 · 介词短语（修饰 thinking）';ts[i+1].role='adverbial';ts[i+1].roleLabel='介词宾语';}if(t.role==='comp'&&t.key==='without'){t.role='adverbial';t.roleLabel='状语 · 介词 without 引出伴随情况';if(/ing$/.test(ts[i+2]?.key||'')&&ts[i+1]?.key==='even'){ts[i+1].role='adverbial';ts[i+1].roleLabel='状语 · 修饰动名词';ts[i+2].role='nonfinite';ts[i+2].roleLabel='动名词 · 介词 without 的宾语';}}}
  // Nonfinite verbs after `to`, in `without + -ing`, and participle objects are never matrix predicates.
  for(let i=1;i<ts.length;i++){const t=ts[i],p=ts[i-1];if(!t.word)continue;if(t.origPos==='AUX'||t.origPos==='VERB'&&t.p==='AUX')continue;if(t.role!=='predicate')continue;
    if(p?.key==='to'&&t.form==='V'){t.role='nonfinite';t.roleLabel='非谓语 · 不定式动词（补充说明或作宾语）';}
    if((t.key==='feel'||t.key==='become'||t.key==='seem')&&ts.slice(Math.max(0,i-3),i).some(x=>x.key==='to')&&t.origPos==='VERB'){t.role='nonfinite';t.roleLabel='非谓语 · 不定式系动词（补充说明主语感受）';}
  }
  return ts;
}
const oldAnalyzeSyntax=analyzeSyntax;

// Noun + relative-adverb / preposition + which patterns: these are adjectival clauses,
// regardless of whether the matrix verb uses BE or HAVE. Kept here to run before generic adverbs.
function refineRareClauses(sentence, result, ts, events) {
  const set=(i,r,l)=>{if(ts[i]?.word){ts[i].role=r;ts[i].roleLabel=l;}};
  // relative "the reason why he left is unclear"
  for(let i=1;i<ts.length-1;i++){
    const t=ts[i];
    if(['where','when','why'].includes(t.key)&&['NOUN','PROPN'].includes(ts[prevWordIdx(ts,i)]?.p)){
      const ev=eventList(ts).find(e=>e.start>i); if(!ev)continue;
      const pre=ts[prevWordIdx(ts,i)]; if(!pre)continue;
      const before=result.clauses.find(c=>c.marker===i); if(before){before.type=['where'].includes(t.key)?'地点定语从句':t.key==='when'?'时间定语从句':'原因定语从句';before.role='attributive';before.note=`${t.key} 引导定语从句，修饰先行词 ${pre.raw}。`;before.guide=`关系副词 ${t.key}（在从句中作${t.key==='where'?'地点':t.key==='when'?'时间':'原因'}状语）`;}
      // end at next finite event after relative verb
      const next=eventList(ts).find(e=>e.start>=ev.end);
      if(next){const end=next.start;result.clauses=result.clauses.filter(c=>!(c.role==='adverbial'&&c.marker===i));const rel={marker:i,start:i,end,type:t.key==='where'?'地点定语从句':t.key==='when'?'时间定语从句':'原因定语从句',role:'attributive',guide:`关系副词 ${t.key}（作${t.key==='where'?'地点':t.key==='when'?'时间':'原因'}状语）`,note:`${t.key} 引导定语从句，修饰先行词 ${pre.raw}。`};if(!result.clauses.some(c=>c.marker===i&&c.role==='attributive'))result.clauses.push(rel);if(before){before.end=end;before.type=rel.type;before.role='attributive';before.guide=rel.guide;} }
    }
    // preposition + which/whom in a noun-modifying clause
    if(t.key==='which'&&ts[i-1]?.p==='ADP'&&['in','on','at','of','for','with','to','by','from','about','under'].includes(ts[i-1].key)){
      const pe=ts[i-1], pre=ts[prevWordIdx(ts,pe.index)]; const e=eventList(ts).find(e=>e.start>i); if(!pre||!e)continue;
      const next=eventList(ts).find(e=>e.start>=e.start+1); // first event after? Need matrix.
      const evs=eventList(ts); const idx=evs.indexOf(e); const matrix=evs[idx+1]; const end=matrix?matrix.start:ts.length;
      const type='介词短语引导的定语从句';
      result.clauses=result.clauses.filter(c=>!(c.marker===i));
      result.clauses.push({marker:i,start:pe.index,end:ts[pe.index-1]?e.end:end,type:'定语从句',role:'attributive',guide:`${pe.raw} + which（介词提前的关系代词结构）`,note:`${pe.raw} which 引导定语从句，修饰先行词 ${pre.raw}；which 指代 ${pre.raw}。`});
      // overwrite roles in nested range after canonical projection later? We'll recompute in analyzeSyntax pass when function returns. Better in analyzer export wrapper? called at end before return roles.

    }
  }
}
