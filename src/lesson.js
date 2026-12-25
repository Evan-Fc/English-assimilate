// Complete finite-verb-first clause parser used by the reading workbook.
// The existing statistical / rule layer in analyzer.js remains intact for token POS,
// dictionary hints, learner labels and the simple fallback. This module decides which
// groups are finite verb phrases, finds each clause span and assigns its grammatical role.

const BE = new Set('be am is are was were been being'.split(' '));
const MODAL = new Set('can could may might will would shall should must'.split(' '));
const HAVE = new Set('have has had'.split(' '));
const DO = new Set('do does did'.split(' '));
const AUX = new Set([...BE, ...MODAL, ...HAVE, ...DO]);
const SUB = new Set('although though because unless until while whereas if whenever wherever whether once since as lest'.split(' '));
const LINK = new Set('be am is are was were been being seem seems seemed become becomes became remain remains remained appear appears appeared look looks looked sound sounds sounded feel feels felt taste tastes tasted smell smells smelled grow grows grew turn turns turned stay stays stayed'.split(' '));
const REPORT = new Set('say says said tell tells told think thinks thought believe believes believed know knows knew realize realizes realized understand understands understood admit admits admitted suggest suggests suggested explain explains explained hope hopes hoped feel feels felt hear hears heard notice notices noticed find finds found learn learns learned discover discovers discovered remember remembers remembered forget forgets forgot guess guesses guessed imagine imagines imagined see sees saw seen ask asks asked wonder wonders wondered decide decides decided show shows showed shown prove proves proved mean means meant claim claims claimed reply replies replied answer answers answered write writes wrote written read reads insist insists insisted agree agrees agreed promise promises promised warn warns warned remind reminds reminded'.split(' '));
const PERCEPT = new Set('let lets make makes made have has had help helps helped see sees saw seen watch watches watched hear hears heard feel feels felt notice notices noticed find finds found keep keeps kept leave leaves left'.split(' '));
const ADJ_THAT = new Set('important clear true obvious certain natural good necessary possible impossible strange lucky likely unlikely sure glad sorry afraid surprised amazed pleased delighted proud ashamed worried confident'.split(' '));
const APPOS = new Set('news fact idea hope belief possibility chance truth report suggestion promise question problem thought opinion feeling proof evidence conclusion decision wish answer message information knowledge'.split(' '));
const PART_ADJ = new Set('interested excited tired bored worried surprised amazed pleased satisfied frightened disappointed relaxed confused determined encouraged inspired challenged interesting exciting boring surprising relaxing confusing encouraging inspiring amazing frightening rewarding delighted proud shocked embarrassed annoyed impressed puzzled concerned'.split(' '));
const NOUNISH = new Set('school work book books home house time life world road paper water friend practice example language music tea coffee breakfast lunch dinner class holiday summer winter week morning evening night year day chance idea problem question answer plan reason result experience course job career family mother father teacher student child children city country town place room news fact truth hope love light mind matter word words people person village garden park bus bike car train plane phone computer letter message story stories science history art english chinese physics maths math guide insight challenge effort progress success failure knowledge skill habit step goal sense way view opinion method'.split(' '));
const IRREG = { ran:['run','VBD'], went:['go','VBD'], gone:['go','VBN'], saw:['see','VBD'], seen:['see','VBN'], made:['make','VBD'], gave:['give','VBD'], given:['give','VBN'], took:['take','VBD'], taken:['take','VBN'], came:['come','VBD'], found:['find','VBD'], thought:['think','VBD'], brought:['bring','VBD'], bought:['buy','VBD'], taught:['teach','VBD'], wrote:['write','VBD'], written:['write','VBN'], spoke:['speak','VBD'], spoken:['speak','VBN'], knew:['know','VBD'], known:['know','VBN'], grew:['grow','VBD'], grown:['grow','VBN'], held:['hold','VBD'], kept:['keep','VBD'], left:['leave','VBD'], felt:['feel','VBD'], told:['tell','VBD'], became:['become','VBD'], began:['begin','VBD'], begun:['begin','VBN'], drove:['drive','VBD'], driven:['drive','VBN'], fell:['fall','VBD'], fallen:['fall','VBN'], forgot:['forget','VBD'], forgotten:['forget','VBN'], chosen:['choose','VBN'], chose:['choose','VBD'], understood:['understand','VBD'], stood:['stand','VBD'], met:['meet','VBD'], sent:['send','VBD'], spent:['spend','VBD'], built:['build','VBD'], heard:['hear','VBD'], paid:['pay','VBD'], said:['say','VBD'], won:['win','VBD'], slept:['sleep','VBD'], sang:['sing','VBD'], sung:['sing','VBN'], threw:['throw','VBD'], thrown:['throw','VBN'], ate:['eat','VBD'], eaten:['eat','VBN'], rose:['rise','VBD'], risen:['rise','VBN'], done:['do','VBN'], got:['get','VBN'], gotten:['get','VBN'], shown:['show','VBN'], led:['lead','VBD'], lay:['lie','VBD'], meant:['mean','VBD'], sat:['sit','VBD'], struck:['strike','VBD'], stuck:['stick','VBD'], dealt:['deal','VBD'], bore:['bear','VBD'], borne:['bear','VBN'], broke:['break','VBD'], broken:['break','VBN'] };
const ROLE_INFO = { subject:['主语','动作的发出者或句子谈论的对象'], predicate:['谓语','说明主语做什么、是什么或怎么样'], object:['宾语','动作的承受者或结果；介词后的名词叫介词宾语'], predicative:['表语','系动词后说明主语的身份、性质或状态'], comp:['宾补','补充说明宾语的状态或动作'], adverbial:['状语','说明时间、地点、方式、原因、目的、条件、让步等'], attributive:['定语','修饰名词或代词，说明性质、所属或哪一个'], connector:['连接词','引出分句或衔接从句与主句'], nonfinite:['非谓语','不定式、动名词或分词；不独立作谓语'], other:['其他','插入语、感叹词或需要结合语境的成分'] };
const colorText = { subject:'#176b80', predicate:'#cb552f', object:'#aa6a12', predicative:'#8951a0', comp:'#9b4250', adverbial:'#29785a', attributive:'#5466aa', connector:'#726a5d', nonfinite:'#805d8f', other:'#776e61' };
const PUNCT_LABELS = { '.':'句号 · 陈述或结束', ',':'逗号 · 短暂停顿', ';':'分号 · 连接紧密的两个分句', ':':'冒号 · 引出解释或列举', '?':'问号 · 疑问或反问', '!':'感叹号 · 强烈语气', '—':'破折号 · 停顿、解释', '–':'短破折号 · 范围或插入', '-':'连字符 · 连接复合词', '(':'左括号 · 补充说明开始', ')':'右括号 · 补充说明结束', '[':'左方括号 · 插入说明', ']':'右方括号 · 插入说明结束', '“':'左双引号 · 引语开始', '”':'右双引号 · 引语结束', '‘':'左单引号 · 引语开始', '’':'弯撇号 · 所有格 / 缩写 / 引语', '"':'双引号 · 引语或强调', "'":'撇号 · 所有格或缩写', '…':'省略号 · 停顿、未尽', '...':'省略号 · 停顿、未尽', '/':'斜杠 · 选项或“每”', '&':'符号 · 和', '$':'美元符号', '%':'百分号' };
const keyOf = (t) => String(t).toLowerCase().replace(/[’‘]/g, "'").replace(/^[^a-z0-9]+|[^a-z0-9']+$/g, '');
const trimSpace=(ts,a,b)=>{while(a<b&&!ts[a].word)a++;while(b>a&&!ts[b-1].word)b--;return[a,b];};
const trimPunct=(s)=>s.replace(/\s+([,.;:!?)\]])/g,'$1').replace(/\(\s/g,'(').replace(/\s+/g,' ').trim();
const joinRaw=(ts,a,b)=>trimPunct(ts.slice(a,b).map(t=>t.raw).join(' '));

function correct(ts) {
  for (const t of ts) {
    const k=t.key, p=ts[t.i-1], nx=ts[t.i+1];
    t.p = t.rawPos === 'AUX' ? 'AUX' : t.p;
    if (!t.word) { t.p='PUNCT'; continue; }
    if (BE.has(k)) t.p='AUX'; else if (MODAL.has(k)) t.p='AUX';
    else if ((HAVE.has(k)||DO.has(k)) && t.rawPos==='AUX') t.p='AUX';
    if (['my','your','his','her','its','our','their'].includes(k)) t.p='DET';
    if (k==='her' && t.rawPos==='PRON' && nx && nx.p!=='NOUN' && nx.p!=='ADJ') t.p='PRON';
    if (['who','whom','whose','which','what','whatever','whoever','whomever'].includes(k)) t.p='PRON';
    if (['when','whenever','where','wherever','why','how','whether','if','although','though','because','unless','until','while','whereas','once','than','as','lest'].includes(k)) t.p='SCONJ';
    if (k==='that') { if (nx && (['PRON','DET','ADV','SCONJ'].includes(nx.p)||nx.raw===',')) t.p='SCONJ'; else if (p && (['NOUN','PROPN'].includes(p.p)||p.p==='PRON')) t.p = 'SCONJ'; else if (t.rawPos==='DET') t.p='DET'; }
    if (['today','tomorrow','yesterday','tonight','now','then','soon','later','already','still','always','never','often','sometimes','usually','however','therefore','instead','otherwise','meanwhile','here','there','home','abroad','together','almost','nearly','quite','rather','very','too','even','only','just','really','finally','gradually','suddenly','immediately','perhaps','maybe'].includes(k) && t.rawPos!=='ADJ') t.p='ADV';
    if (PART_ADJ.has(k) && t.rawPos!=='VERB' && t.rawPos!=='AUX') t.p='ADJ';
    if (['simple','ordinary','unfamiliar','real','quiet','natural','better','different','worthwhile','difficult','surprising','small','good','bad','great','happy','sad','kind','important','possible','likely','unlikely','certain','sure','easy','hard','fast','slow','new','old','young','own','same','whole','warm','cold','hot'] .includes(k) && t.rawPos!=='VERB' && t.rawPos!=='AUX') t.p='ADJ';
    if (NOUNISH.has(k) && t.rawPos!=='VERB' && t.rawPos!=='AUX' && !['guide','work','benefit','answer','question','hope','dream','fear','use','practice','shape','change','show','help','study','rain','try'].includes(k)) t.p='NOUN';
    if (/ing$/.test(k) && !['during','nothing','something','anything','everything','ceiling','wedding','thing','clothing','morning','evening','building','meeting'].includes(k)) {
      if (['reading','copying','opening','noticing','thinking','playing','standing','sitting','lying','running','walking','singing','dancing','smiling','crying','sleeping','waiting','living','working','studying','learning','writing','drawing','making','taking','giving'].includes(k)) t.p = (nx && nx.p==='NOUN' && ['opening','building','meeting','wedding','reading','writing'].includes(k) && !(p&&['to','of','a','an'].includes(p.key))) ? 'NOUN' : 'VERB';
      else if (p && ['of','without','by','after','before','in','on','for','from'].includes(p.key) && t.rawPos!=='ADJ') t.p='VERB';
      else if (t.rawPos==='VERB' && p && (['AUX','ADP','ADJ','NOUN','VERB'].includes(p.p)||p.rawPos==='PART')) t.p='VERB';
    }
    if (PERCEPT.has(k) && ['guide','work','help','stay','go','come','do','make','take','read','write','speak','run','walk','feel','think','understand','notice'].includes(k) && ['DET','ADJ','ADP'].includes(p?.p) && !AUX.has(p?.key) && t.rawPos !== 'AUX') t.p='NOUN';
  }
  // Second pass: causatives, infinitives; the dependent verb is lexical base form.
  for (let i=0;i<ts.length;i++) {
    const t=ts[i], p=ts[i-1], nx=ts[i+1];
    if (!t.word) continue;
    if (AUX.has(t.key)) { const k=t.key; t.p='AUX'; t.form=MODAL.has(k)?'MODAL':BE.has(k)?'BE':HAVE.has(k)?'HAVE':k==='had'?'VBD':k==='has'?'VBZ':'V'; t.lemma=BE.has(k)?'be':k; continue; }
    if (t.p==='VERB') {
      const k=t.key;
      if (IRREG[k]) {t.lemma=IRREG[k][0]; t.form=IRREG[k][1];}
      else if (/ing$/.test(k)){t.form='ING'; t.lemma=t.rawPos==='VERB'&&t.rawLemma?t.rawLemma:k.replace(/ing$/,'');}
      else if (/ied$/.test(k)){t.form='VBD';t.lemma=t.rawLemma;}
      else if (/ed$/.test(k)){t.form=t.rawPos==='VERB'&&p&&(BE.has(p.key)||HAVE.has(p.key))?'VBN':'VBD';t.lemma=t.rawLemma;}
      else if (/s$/.test(k)&&!/ss$/.test(k)&&k!=='is'&&k!=='does') t.form='VBZ';
      else t.form='V';
      if (t.form==='VBN' && p && BE.has(p.key)) t.passive=true;
      if (p?.key==='to'&&t.form!=='ING') t.form='V';
      if (t.form==='V' && p && (p.p==='VERB'||p.p==='AUX')) {
        if (BE.has(p.key)&&!MODAL.has(p.key)) t.form = p.key==='been'?'VBN':'ING';
        if (HAVE.has(p.key)||MODAL.has(p.key)) t.form = HAVE.has(p.key)?'VBN':'V';
      }
    }
    // Modal + be + V-ing/VBN: "might be surprised", "will be studying".
    if (t.p==='AUX' && t.key==='be' && p && MODAL.has(p.key)) { t.form='BE'; }
  }
  // Repair verbs whose noun use was wrongly kept, using the local syntactic frame.
  for (let i=0;i<ts.length;i++) {
    const t=ts[i],p=ts[i-1],nx=ts[i+1];
    if (!t.word) continue;
    if (p && p.key==='to' && t.p!=='AUX' && (t.rawPos==='VERB'||['be','have','do','stay','feel','notice','understand','works','guide'].includes(t.key))) { t.p='VERB'; t.form='V'; }
    if (p && MODAL.has(p.key) && t.p!=='AUX' && !['not'].includes(t.key)) { t.p='VERB'; t.form='V'; }
    if (p && (p.p==='AUX'||p.p==='VERB') && ['guide','work','benefit','rain','help','answer','hope','dream','fear','shape','change','show','practice','use','try'].includes(t.key)) { t.p='VERB'; t.form = p.key==='to'||MODAL.has(p.key)?'V':p.p==='AUX'&&BE.has(p.key)?'ING':'V'; if (t.form==='ING') t.lemma=t.key.replace(/ing$/,''); }
    if (t.key==='guide' && p && (['PRON','NOUN'].includes(p.p)||['curiosity','people','us','you','me','him','her','them'].includes(p.key)) && nx && ['PRON','NOUN','PROPN','DET'].includes(nx.p)) { t.p='VERB';t.form='V';t.lemma='guide'; }
  }
  for (const t of ts) if (t.key==='guide' && t.p==='NOUN' && ts[t.i-1] && ['curiosity','people'].includes(ts[t.i-1].key)) { t.p='VERB';t.form='V';t.lemma='guide'; }
  return ts;
}

