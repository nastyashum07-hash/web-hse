'use strict';
// Processing stays in this tab. The editor uses neither network nor storage APIs.
const $ = id => document.getElementById(id);
const page = $('page');
const by = (selector, root=document) => [...root.querySelectorAll(selector)];
const pins = by('[data-pin]');
const groups = by('[data-k]');
const hub = document.querySelector('.hub');
const captions = pins.map(p => p.querySelector('.desc').textContent);
const reduce = matchMedia('(prefers-reduced-motion:reduce)');
const sampleText = 'ООО «Север» перечислит 480 000 ₽ в течение 10 рабочих дней после приёмки.\nПочта — info@sever.example';
const activeDialog = () => document.querySelector('dialog[open]');
const closeOpen = () => activeDialog()?.close();
const isWorking = () => page.dataset.mode === 'processing';
let active = 3, pinned = 3, own = false, session = null, timer = null, uploadId = 0;
let task = 'when';

function highlight(i, remember=false, announce=false) {
  if (remember) pinned = i;
  active = i;
  pins.forEach((pin,n)=>{
    const selected = n === i;
    pin.setAttribute('aria-pressed',String(selected));
    groups[n].classList.toggle('lit',selected);
  });
  const label = pins[i].querySelector('strong').textContent;
  const detail = pins[i].querySelector('.desc').textContent;
  $('mobile-tag').textContent = label;
  $('mobile-caption').textContent = detail;
  if (announce) $('announce').textContent = label+' — '+detail;
}

function setCaption(i,text) {
  pins[i].querySelector('.desc').textContent = text;
}
for (const [i,pin] of pins.entries()) {
  for (const zone of [groups[i],pin]) {
    zone.addEventListener('pointerenter', e => {
      if (!isWorking() && e.pointerType !== 'touch') highlight(i);
    });
    zone.addEventListener('pointerleave', () => {if (!isWorking()) highlight(pinned)});
    zone.addEventListener('click', () => {
      if (isWorking()) return;
      highlight(i,true,true);
      if (session && i === 5) showResult();
    });
  }
  pin.addEventListener('focus',()=>{
    if(!isWorking()) highlight(i);
    groups[i].classList.add('focused');
  });
  pin.addEventListener('blur',()=>{
    if(!isWorking()) highlight(pinned);
    groups[i].classList.remove('focused');
  });
}

function mode(next, focus) {
  page.dataset.mode = next;
  for (const [name,id] of Object.entries({intro:'intro',processing:'processing',finished:'finished'})) {
    $(id).hidden = name !== next;
  }
  pins.forEach(pin=>pin.disabled=isWorking());
  $('about').disabled = hub.disabled = isWorking();
  hub.setAttribute('aria-label',session?'Открыть копию':'Посмотреть пример договора');
  hub.title = hub.getAttribute('aria-label');
  if (focus) $(focus).focus({preventScroll:true});
  document.dispatchEvent(new Event('editorchange'));
}

function show(panel) {
  closeOpen();
  $(panel).showModal();
  $(panel).scrollTop = 0;
}

by('[data-close]').forEach(btn=>btn.addEventListener('click',closeOpen));
by('dialog').forEach(panel=>panel.addEventListener('click',evt=>{
  if(evt.target!==panel) return;
  const b=panel.getBoundingClientRect();
  if (evt.clientX<b.left || evt.clientX>b.right || evt.clientY<b.top || evt.clientY>b.bottom) panel.close();
}));
$('about').onclick=()=>{
  $('example').textContent=session?'вернуться к копии':'попробовать на примере';
  show('help');
};
$('example').onclick=()=>{
  if(session) return showResult();
  chooseSource(false);
  show('input-dialog');
};
$('start').onclick=()=>show('input-dialog');
hub.onclick=()=>{
  if(session) return showResult();
  chooseSource(false);
  show('input-dialog');
};

function chooseSource(useOwn) {
  uploadId++;
  own=useOwn;
  $('sample').setAttribute('aria-pressed',String(!own));
  $('own').setAttribute('aria-pressed',String(own));
  $('sample-body').hidden=own;
  $('own-body').hidden=!own;
  $('error').textContent='';
  if (useOwn) $('draft').focus();
}
$('sample-body').textContent=sampleText;
$('sample').onclick=()=>chooseSource(false);
$('own').onclick=()=>chooseSource(true);
$('browse').onclick=()=>$('upload').click();
$('draft').oninput=()=>{uploadId++;$('error').textContent=''};
$('upload').onchange=async e=>{
  const file = e.target.files[0];
  e.target.value='';
  if(!file) return;
  const uid=++uploadId;
  $('error').textContent='';
  if(!/\.txt$/i.test(file.name) || file.size>64000) {
    $('error').textContent='Выберите файл .txt в кодировке UTF-8 размером до 64 КБ.';
    return;
  }
  try {
    const text=await file.text();
    if(uid!==uploadId) return;
    if(text.includes('\u0000') || text.includes('\ufffd') || !text.trim() || text.length>16000) {
      $('error').textContent='Нужен непустой текст UTF-8 до 16 000 знаков.';
      return;
    }
    $('draft').value=text;
    $('draft').focus();
  } catch {
    if(uid===uploadId) $('error').textContent='Не удалось открыть файл. Вставьте текст вручную.';
  }
};

const patterns = {
  token: /(?<![\p{L}\d])(?:ООО|АО|ОАО|ПАО|ЗАО|ИП)\s*[«"“„][^»"“”\n]{1,140}[»"”]/giu,
  person: /(?:(?<=(?:[Нн]апишите|[Пп]озвоните|[Кк]онтактное лицо|[Пп]олучатель|ФИО)[: \t—–-]{1,6})[А-ЯЁ][а-яё]{1,34}(?:-[А-ЯЁ][а-яё]{1,34})?(?:[ \t]+[А-ЯЁ][а-яё]{1,34}){0,2}|(?<!\p{L})[А-ЯЁ][а-яё]{1,34}\s+[А-ЯЁ][а-яё]{1,34}\s+[А-ЯЁ][а-яё]{1,34}(?:ович|евич|овна|евна|ична)(?!\p{L}))/gu,
  mail: /[\w.+%-]{1,90}@[\w.-]{1,100}\.[a-z]{2,30}/gi,
  phone: /(?<!\d)(?:\+7|8)[\s(-]*\d{3}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}(?!\d)/g,
  bank: /(?:ИНН|КПП|ОГРН|БИК|р\/с|к\/с)\s*[:№]?\s*[\d][\d \u00a0-]{7,26}\d/giu,
  amount: /(?<![\d.,])(?:\d{1,3}(?:[ \u00a0\u202f]\d{3}){1,5}|\d{1,15})(?:[,.]\d{1,2})?\s*(?:₽|руб(?:лей|ля|ль)?|RUB|USD|EUR|\$|€)(?!\p{L})/giu,
  percent: /(?<![\d.,])\d{1,4}(?:[,.]\d{1,5})?\s*(?:%|процент(?:а|ов)?(?!\p{L}))/giu,
  deadline: /(?<!\d)(?:\d{4}-\d{2}-\d{2}|\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}\s+(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)(?:\s+\d{4}(?:\s+года)?)?|\d{1,4}\s+(?:(?:рабочи[хей]|календарны[хей]|банковски[хей])\s+)?(?:дней|день|дня|суток|сутки|месяц(?:а|ев)?|недел[ьиую]|час(?:ов|а)?|минут(?:у|ы)?|год(?:а)?|лет)(?:\s+после\s+при[её]мки)?)(?![\d\p{L}])/giu
};
function extract(text) {
  const finds=[];
  for(const [kind,re] of Object.entries(patterns)) {
    for(const match of text.matchAll(re)) {
      finds.push({kind,text:match[0],start:match.index,end:match.index+match[0].length});
    }
  }
  finds.sort((a,b)=>a.start-b.start||b.end-a.end);
  let edge=0;
  return finds.filter(f=>{
    if(f.start<edge) return false;
    edge=f.end;
    return true;
  });
}
function prepare(text,question) {
  const parts=extract(text);
  const names=new Map();
  const labels={person:'[имя скрыто]',phone:'[телефон скрыт]',mail:'[почта скрыта]',bank:'[реквизиты скрыты]',amount:'[сумма скрыта]',deadline:'[срок скрыт]'};
  const result=documentQuestions.match(text,parts,question);
  labels.percent='[процент скрыт]';
  let cursor=0;
  const after=[];
  const changes = parts.filter(p=>!result.keep.has(p));
  for (const piece of changes) {
    let alias=labels[piece.kind];
    if(piece.kind==='token'){
      const id=piece.text.toLowerCase().replace(/[\s«»"“”„]/g,'');
      if(!names.has(id)) names.set(id,'Компания '+('АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ'[names.size] || (names.size+1)));
      alias=names.get(id);
    }
    piece.alias=alias;
    const prefix=text.slice(cursor,piece.start);
    after.push(prefix,alias);
    cursor=piece.end;
  }
  after.push(text.slice(cursor));
  function redact(line){
    let start=line.start,passage='';
    for(const item of line.items){
      passage+=text.slice(start,item.start)+(item.alias||item.text);
      start=item.end;
    }
    return (passage+text.slice(start,line.end)).trim();
  }
  return {text,question,copy:after.join(''),count:changes.length,
    answer:documentQuestions.answer(result,redact),preserved:result.preserved, names:names.size,
    pii:parts.filter(p=>['person','phone','mail','bank'].includes(p.kind)).length};
}

const {presets}=documentQuestions;
const custom=$('ask-text'),follow=$('follow-up');
const readable=key=>Object.hasOwn(presets,key)?presets[key]:key;
function selectPreset(form,value){
  by('[data-q]',form).forEach(b=>b.setAttribute('aria-pressed',String(presets[b.dataset.q]===value)));
}
function question(next){
  task=next;
  custom.value=Object.hasOwn(presets,next)?'':next;
  custom.style.height='';
  selectPreset($('form'),readable(next));
  $('error').textContent='';
}
function fitField(field){
  field.style.height='auto';
  field.style.height=Math.min(128,field.scrollHeight+2)+'px';
}
function dirty(pending){
  const panel=$('result');
  if(pending && !$('response').hidden){
    panel.style.minHeight='min('+panel.offsetHeight+'px,94dvh)';
  }else if(!pending)panel.style.minHeight='';
  $('response').hidden=pending;
  $('ask-hint').hidden=!pending;
  $('ask-hint').textContent=/[\p{L}\d]/u.test(follow.value)?'Нажмите стрелку или Enter, чтобы получить новый ответ.':'Введите вопрос или выберите один из готовых.';
  $('send-question').disabled=!/[\p{L}\d]/u.test(follow.value);
}
function askAgain(value){
  if(!session || !/[\p{L}\d]/u.test(value))return;
  question(value.trim());
  session=prepare(session.text,task);
  populate();
  highlight(5,true);
}
custom.addEventListener('input',()=>{
  task=custom.value.trim();
  selectPreset($('form'),task);
  $('error').textContent='';
  fitField(custom);
});
follow.addEventListener('input',()=>{
  fitField(follow);
  selectPreset($('follow-form'),follow.value.trim());
  dirty(follow.value.trim()!==readable(session.question));
});
for(const field of [custom,follow]){
  field.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){
      e.preventDefault();
      field.form.requestSubmit();
    }
  });
}
$('follow-form').onsubmit=e=>{
  e.preventDefault();
  askAgain(follow.value);
  follow.blur();
};
by('[data-q]').forEach(button=>button.addEventListener('click',()=>{
  if(button.form===$('follow-form'))askAgain(button.dataset.q);
  else question(button.dataset.q);
}));
$('form').addEventListener('submit',e=>{
  e.preventDefault();
  const data=own?$('draft').value:sampleText;
  if(!data.trim()) {
    $('error').textContent='Добавьте текст или выберите пример договора.';
    $('draft').focus();return;
  }
  if(!task || !/[\p{L}\d]/u.test(task)){
    $('error').textContent='Введите свой вопрос или выберите один из готовых.';
    custom.focus();return;
  }
  if(!own)$('draft').value='';
  uploadId++;
  session=prepare(data,task);
  closeOpen();populate();progress();
});

function populate(){
  $('after').textContent=session.copy;
  $('after').scrollTop=0;
  $('copy-status').textContent='';
  $('clipboard').textContent='скопировать текст';
  const {answer,preserved}=session;
  follow.value=readable(session.question);
  selectPreset($('follow-form'),follow.value);
  dirty(false);
  if($('result').open)fitField(follow);
  $('answer-title').textContent=answer.title;
  $('answer-text').textContent=answer.text;
  $('answer-text').scrollTop=0;
  $('answer').classList.toggle('extract',!!(answer.passages||answer.missing||answer.text.length>82));
  const keepText=preserved.size>1?'Условия сохранены':preserved.has('amount')?'Сумма сохранена':preserved.has('deadline')?'Срок сохранён':preserved.has('percent')?'Ставка сохранена':'Копия готова';
  $('summary').textContent='Замен — '+session.count;
  $('done-msg').textContent=keepText+'. Замен в копии — '+session.count+'.';
  ['Файл на устройстве','Без свойств файла','Скрыто полей — '+session.pii,'Компаний — '+session.names,keepText,'Оригинал без изменений'].forEach((text,i)=>setCaption(i,text));
}
const stages=['Читаем документ на устройстве','Убираем метаданные','Скрываем личные данные','Заменяем названия компаний','Сохраняем условия для ответа','Создаём отдельную копию'];
function complete(i,yes) {
  groups[i].classList.toggle('done',yes);
  pins[i].querySelector('.flag').textContent=yes?'✓':'';
}
function progress() {
  closeOpen();
  clearTimeout(timer);
  groups.forEach((g,i)=>{g.classList.remove('awake');complete(i,false)});
  function done() {
    groups.forEach((g,i)=>{g.classList.remove('awake');complete(i,true)});
    mode('finished','ready');
    highlight(5,true);
    showResult();
  }
  window.scrollTo({top:0, behavior:'instant'});
  if(reduce.matches) {done();return}
  mode('processing','step-title');
  if($('stop').getBoundingClientRect().bottom>innerHeight) $('stop').scrollIntoView({block:'end'});
  function pass(i) {
    if(i>0) {
      groups[i-1].classList.remove('awake');
      complete(i-1,true);
    }
    if(i===stages.length) {done();return}
    groups[i].classList.add('awake');
    highlight(i,true);
    $('step-title').textContent=stages[i];
    $('step-text').textContent='Уровень защиты '+(i+1)+' из '+stages.length;
    timer=setTimeout(()=>pass(i+1),390);
  }
  pass(0);
}
function showResult() {
  if(session && !isWorking()){
    populate();
    show('result');
    fitField(follow);
  }
}
function abandon(clear) {
  clearTimeout(timer);
  closeOpen();
  session=null;
  $('announce').textContent='';
  for(const k of ['summary','copy-status','step-text','error','done-msg']) $(k).textContent='';
  uploadId++;
  groups.forEach((group,i)=>{
    group.classList.remove('awake');complete(i,false);setCaption(i,captions[i]);
  });
  $('after').replaceChildren();
  follow.value='';
  $('result').style.minHeight='';
  $('answer-text').textContent='';
  $('answer-title').textContent='';
  if(!clear)question(task);
  if(clear) {
    $('draft').value='';$('upload').value='';question('when');chooseSource(false);
  }
  mode('intro');
  highlight(3,true);
  $('start').focus({preventScroll:true});
}
$('stop').onclick=()=>{abandon(false);show('input-dialog')};
$('again').onclick=()=>abandon(true);
$('open-copy').onclick=showResult;
$('back').onclick=()=>{abandon(false);show('input-dialog')};
$('clipboard').onclick=async()=>{
  const saved=session;
  if(!saved) return;
  try {
    await navigator.clipboard.writeText(saved.copy);
    if(session!==saved) return;
    $('clipboard').textContent='скопировано';
    $('copy-status').textContent='Текст копии в буфере обмена.';
  } catch {
    if(session!==saved || !$('result').open) return;
    const selection=window.getSelection();
    const range=document.createRange();
    range.selectNodeContents($('after'));
    $('after').focus();
    selection.removeAllRanges();
    selection.addRange(range);
    $('copy-status').textContent='Текст выделен. Выберите «Скопировать» в меню браузера.';
  }
};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && isWorking()) {e.preventDefault();abandon(false);show('input-dialog')}
});


// Allow a direct link to the editor without putting the question in the URL.
function openEditorLink(){
  if(location.hash!=='#editor'||isWorking())return;
  if(session)showResult();
  else if(!$('input-dialog').open)show('input-dialog');
}
window.addEventListener('hashchange',openEditorLink);
openEditorLink();
