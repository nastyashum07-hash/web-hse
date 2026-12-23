'use strict';
// Extract answers from document passages only. Queries and source values stay in this tab.
const documentQuestions=(()=>{
  const presets={when:'Когда платить?',howmuch:'Сколько платить?',risk:'Можно ли отправить документ в ИИ?'};
  const normalize=s=>s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
  const topics={
    pay:/опла[тч]|плат[иеаяу]|плач[уе]|заплат|уплат|расчет|перечисл|перевести|перевод|ден[еь]г|вознагражден|стоимост|стоит|цен[аыуе]|сумм|pay(?:ment)?|cost|price/,
    advance:/аванс|предоплат|предварительн\w* оплат|депозит|deposit/,
    delivery:/постав[килящ]|поставлен|достав|привез|отгруз|передач[аиуе] товар|delivery|shipment/,
    acceptance:/приемк|принят[ьи]|подписан.{0,14}акт|принимает|прием[ае] работ|acceptance/,
    penalty:/штраф|неусто|(?:^|[\s,])пен[ияиье]|просро|задержк|нарушен|санкци|пенальт|penalty|late fee/,
    guarantee:/гарант|warranty/,
    cancellation:/растор[жг]|прекра[тщ]|отка[зж]|аннулир|отмен|разорва|terminat|cancel/,
    duration:/срок действия|действ(?:ует|ителен|ия догов)|вступает в силу|заключен на|истека|действи[ея] соглашен|продлен|автопродл|пролонгац/,
    dispute:/спор[аыуо]?|претензи|подсудност|арбитраж|судебн/,
    privacy:/конфиденц|разглаш|тайн[аыуе]|персональн|секрет|nda/,
    return:/возвр[ао]|вернут|возмещ|компенсац|refund/,
    obligation:/обязан|обязательств|должен|должна|должны|обязуется/,
    notice:/уведом|предупред|извещ/,
    tax:/ндс|налог|vat/,
    discount:/скидк|дисконт|discount/,
    place:/адрес|располож|место проведен|находится|where|location/,
    work:/выполнен|выполнит|окончани[ея] работ|сдач[аи]|заверш[ие]|дедлайн|результат работ|deadline/
  };
  const privateFields={
    phone:/телефон|номер для связи|позвон|мобильн|phone/,
    mail:/почт|e-?mail|электронн.{0,8}адрес|имейл|написать|(?:направить|отправить) письмо/,
    bank:/реквизит|расчетн.{0,5}счет|инн|бик|огрн|кпп/,
    person:/кого зовут|как зовут|контактное лицо|фамил|фио|имя /,
    token:/кто (?:плат|оплат|заплат|перечисл|должен|выступ|является|постав|исполнител|подрядчик|заказчик|сторон|покупател)|кто[?]?$|какая (?:компания|организация)|называется.{0,12}(?:компани|фирм|организац)|назван.{0,10}(?:фирм|компани|организац)|наименовани.{0,10}сторон|стороны договора|who /
  };
  const stop=/^(?:как|кто|чем|что|когда|кого|кому|где|куда|если|почему|зачем|сколько|есть|такое|мож[нт]|могу|будет|надо|нужно|эт[аоие]|данн|документ|договор|соглашен|указан|сказан|написан|расска|опиш|скажи|определ|покаж|найд|объяс|хочу|узнат|вопрос|ответ|пожалуйст|подскаж|текст|услови|предусмотр|како|котор|про$|или$|для$|при$|после|через|течени|требуе|каки|мой$|мне$|наш|ваш|кратк|содерж|этот|также|the$|what$|when$|how$|much$|does$|are$)/;
  const terms=s=>[...new Set((s.match(/\p{L}{3,}|\d+/gu)||[])
    .filter(w=>!stop.test(w)).map(w=>w.length>=6?w.slice(0,5):w.replace(/(?<=[а-я]{3})[аеияуы]$/,'')))];
  const time=/когда|срок|дат[уаые]|числ[оуеа]|как (?:скоро|долго)|сколько.{0,23}(?:дн|день|сут|недел|час|минут|лет|год|месяц|времен)|до какого|через сколько|период|дедлайн|дней|отсч[еи]|от какого|момент|времен|месяц|when|deadline|how long|due date/;
  const money=/сумм|цен[уыае]|стоимост|сколько стоит|размер|почем|бюджет|денег|рубл|₽|how much|amount|price|cost/;
  const rate=/процент|ставк|%|percent/;
  const overview=/резюме|основн.{0,10}(?:услов|пункт)|кратк.{0,15}(?:содер|излож|переска|опиш|описа)|о чем|что (?:написано|сказано) в (?:этом )?(?:тексте|документе|договоре)\s*[?.!]*$|суть (?:договор|текст|документ)|самое важное/;
  function intent(value){
    const q=normalize(Object.hasOwn(presets,value)?presets[value]:value);
    const focus=Object.keys(topics).filter(k=>topics[k].test(q));
    const personal=Object.keys(privateFields).filter(k=>privateFields[k].test(q));
    if(personal.includes('mail')&&focus.includes('place'))focus.splice(focus.indexOf('place'),1);
    if(/контакт|связаться/.test(q)&&!personal.length)personal.push('mail','phone','person');
    const when=time.test(q);
    const amountWord=/сколько/.test(q)&&!rate.test(q)&&!(/сколько.{0,23}(?:дней|дня|сут|недел|час|минут|лет|год|месяц|времен|раз)|через сколько|за сколько (?:дн|час)/.test(q));
    const howMuch=money.test(q)||(amountWord&&(!focus.length||focus.some(k=>['pay','penalty','advance','discount'].includes(k))));
    const both=!when&&!howMuch&&!personal.length&&!rate.test(q);
    const general=overview.test(q)&&!focus.length;
    const wants=new Set();
    if(when || (both && !general)) wants.add('deadline');
    if(howMuch || (both && !general)) wants.add('amount');
    if(rate.test(q)||howMuch||both)wants.add('percent');
    return {q,focus,personal,when,howMuch,wants,general,words:terms(q)};
  }

  // Keep punctuation in quotes, and don't split at decimals, domains and initials.
  function passages(text,parts){
    const lines=[];
    let start=0,field=0;
    function emit(end){
      const raw=text.slice(start,end).trim();
      if(raw){
        const items=[];
        while(field<parts.length && parts[field].start<end)items.push(parts[field++]);
        lines.push({raw,plain:normalize(raw),start,end,items});
      }
      start=end;
    }
    for(const boundary of text.matchAll(/[\n;]+|[.!?]+(?=\s|$)/gu)){
      const end=boundary.index+boundary[0].length;
      if(boundary[0]==='.' && /(?:[А-ЯЁ]|\d{1,2}|ул|г|стр|им|п|пп|ст|т\.д|т\.е)\.$/u.test(text.slice(Math.max(0,end-6),end)) && text[end]!=='\n')continue;
      if(field<parts.length&&parts[field].start<end&&parts[field].end>end)continue;
      emit(end);
    }
    emit(text.length);
    return lines;
  }
  // Advice depends on detected categories, never on an assumed safety score.
  const riskQuestion=/(?:^|[^\p{L}])(?:риски?|рисков|риска|рискован\p{L}*|защитить данные|обезлич\p{L}*|конфиденциальн\p{L}*|персональные данные|что (?:лучше |стоит |нужно |следует |надо )?(?:скрыть|удалить|заменить|убрать)|(?:что |как |насколько )?(?:не)?безопасн\p{L}*|(?:какие|какую|какой|что).{0,38}(?:убрать|скрыть|удалить|заменить|обезличить|нельзя публиковать)|что увидит ии|опасн\p{L}* (?:(?:ли|это) )?(?:отправ|переда|встав|показ|загру|выкла)\p{L}*)(?=$|[^\p{L}])/u;
  const sharing=/(?:можно|могу|стоит|нельзя|разрешено|допустимо|нужно|опасно).{0,54}(?:загруз|загруж|отправ|переда|показ|встав|делиться|поделить|скину|выклады|давать|залить|присла)/u;
  function assess(text,parts,query){
    const has=(...kinds)=>parts.some(piece=>kinds.includes(piece.kind));
    const notes=[];
    if(has('token')&&has('mail')){
      notes.push('Название и адрес почты выдают компанию.');
    }else if(has('token')){
      notes.push('По названию можно узнать компанию. В копии у неё условное имя.');
    }else if(has('mail')){
      notes.push('Почта может выдать человека или его работодателя. В копии адрес скрыт.');
    }
    if(has('phone','person'))notes.push(has('phone')?'Номер телефона позволяет связаться с человеком. В копии личные контакты скрыты.':'По имени можно узнать человека. В копии оно скрыто.');
    if(has('bank'))notes.push('Реквизиты указывают на конкретного контрагента. В копии они скрыты.');
    if(has('amount','percent')&&has('deadline')){
      notes.push(notes.length?'Из оригинала ИИ также узнает условия сделки.':'В тексте есть финансовые условия и сроки.');
      if(!/оплат|перечисл|плат[иеё]|заплат|оплач/.test(text.toLowerCase()+' '+query)){
        notes.push('Передайте только те условия, без которых ИИ не справится с задачей.');
      }else if(/расчет|рассчит|посчита|раздели|бюджет|смет[ауые]/.test(query)&&has('amount')){
        notes.push('Для расчёта выберите «Сколько платить?». В копии останется сумма без контактов и срока.');
      }else if(has('amount')){
        notes.push('Для напоминания об оплате выберите «Когда платить?». В копии останется срок без суммы и контактов.');
      }else notes.push('Если важен только срок, ставку можно скрыть.');
    }else if(has('amount','percent')){
      notes.push('Финансовые условия могут быть закрытыми. Передавайте цифры только для расчёта.');
    }else if(has('deadline')){
      notes.push('Даты и сроки могут раскрыть график работ. Оставьте их, только если они важны для ответа.');
    }
    if(!notes.length)return 'Явных имён, контактов, реквизитов и условий сделки в тексте не найдено. Если в нём есть внутренние сведения, передайте ИИ только фрагмент, нужный для ответа.';
    return notes.join(' ');
  }

  function match(text,parts,value){
    const ask=intent(value);
    if(value==='risk' || riskQuestion.test(ask.q) || (sharing.test(ask.q) && !/товар|отгруз|посылк|уведомлен/.test(ask.q))){
      return {ask,chosen:[],keep:new Set(),preserved:new Set(),advice:assess(text,parts,ask.q)};
    }
    const lines=passages(text,parts);
    const ranked=[];
    const keyTopics=ask.focus.filter(k=>!['pay','notice','obligation','acceptance'].includes(k));
    const payment=ask.focus.includes('pay');
    const wantsRate=rate.test(ask.q)||keyTopics.some(k=>['tax','penalty','discount','advance'].includes(k));
    const asksActor=/^кто|кому |какая компания/.test(ask.q);
    const recipient=/(?:^| )кому |кто получ|получатель платежа/.test(ask.q);
    const genericWords=/^(?:срок|сумм|стоим|цен|дат|будет|рабоч|дней|дня|дни|день|врем|сколь|переч|плати|рубл|денег|проце|разме|час|перио|выход|числ|deadline|amoun|price)/;
    for(const [index,line] of lines.entries()){
      const {plain,items}=line;
      const has=kind=>items.some(f=>f.kind===kind);
      const prior=lines[index-1];
      const context=prior?.raw.endsWith(':') ? prior.plain+' '+plain : plain;
      const keys=ask.focus.filter(k=>topics[k].test(context));
      const priceClause=ask.when&&ask.howMuch&&payment&&has('amount')&&keys.includes('pay')&&!topics.penalty.test(plain);
      if(keyTopics.length&&!keyTopics.some(k=>keys.includes(k))&&!priceClause)continue;
      if(payment&&!keyTopics.length&&topics.penalty.test(plain)&&!ask.focus.includes('penalty'))continue;
      if(recipient&&!/получател|в пользу|в адрес|(?:на|по) (?:счет|реквизит)|поставщику|заказчику|подрядчику|исполнителю|перечисл.{1,25}(?:ооо|ао|ип)/.test(plain))continue;
      const matches=ask.words.filter(w=>plain.includes(w));
      const fields=items.filter(f=>ask.personal.includes(f.kind));
      const numbers=items.filter(f=>ask.wants.has(f.kind)&&(f.kind!=='percent'||wantsRate||!ask.howMuch));
      const exactTime=ask.when&&has('deadline');
      const exactPrice=ask.howMuch&&(has('amount')||(wantsRate&&has('percent')));
      const dimension=Number(exactTime)+Number(exactPrice)+Number(rate.test(ask.q)&&has('percent'));
      const timingWords=/после |с момента|при получении|по факту|при подписании|ежемесячно|еженедельн|по пятниц|ежегодн|сразу|авансом|не указан|отсутствует/;
      if(!ask.general){
        if(ask.focus.length&&!keys.length&&!fields.length&&!(payment&&dimension&&has('amount')))continue;
        if(ask.personal.length&&!fields.length&&!asksActor&&!matches.length)continue;
        if(ask.personal.includes('token')&&ask.focus.includes('pay')&&!keys.includes('pay'))continue;
        if(!ask.focus.length&&!matches.length&&!fields.length&&ask.words.some(w=>!genericWords.test(w)))continue;
        if(ask.when&&!ask.howMuch&&!exactTime&&!timingWords.test(plain))continue;
        if(ask.howMuch&&!ask.when&&!exactPrice&&!/бесплатно|не указан|процент|тысяч|миллион/.test(plain))continue;
      }
      let score=keys.length*7+matches.length*3+dimension*11+Number(fields.length>0)*10;
      if(ask.general)score=items.length&&items.every(p=>['phone','mail','bank'].includes(p.kind))?0:5;
      if(score>0)ranked.push({...line,score,fields,numbers,dimension});
    }
    ranked.sort((a,b)=>b.score-a.score || a.start-b.start);
    const top=ranked[0];
    const chosen=ranked.filter(l=>l.score>=top.score*.7).slice(0,ask.general?3:2);
    if(ask.when&&ask.howMuch){
      for(const kind of ['deadline','amount']){
        const extra=ranked.find(l=>l.numbers.some(f=>f.kind===kind));
        if(extra&&!chosen.some(l=>l.numbers.some(f=>f.kind===kind)))chosen.push(extra);
      }
    }
    chosen.sort((a,b)=>a.start-b.start);
    const keep=new Set(chosen.flatMap(l=>l.numbers));
    const preserved=new Set([...keep].map(part=>part.kind));
    return {ask,chosen,keep,preserved};
  }

  function answer(result,redact){
    if(result.advice)return {title:'Оценка риска',text:result.advice,passages:true};
    const {ask,chosen}=result;
    if(!chosen.length)return {title:'Ответ по документу',text:'В тексте не нашлось ответа. Уточните вопрос или добавьте нужный пункт документа.',missing:true};
    const line=chosen[0];
    const privateMatches=chosen.flatMap(l=>l.fields);
    if(ask.howMuch&&ask.when&&chosen.length===1&&line.numbers.length===2&&
        line.numbers[0].kind==='amount'&&line.numbers[1].kind==='deadline'&&!ask.personal.length&&
        !/(аванс|штраф|свыше|менее|более|кажд|частями|если |при условии)/.test(line.plain)){
      const [amount,deadline]=line.numbers;
      const between=line.raw.slice(line.raw.indexOf(amount.text)+amount.text.length,line.raw.indexOf(deadline.text)).trim();
      if(/^(в течение|не позднее|до|через|за)$/.test(between)&&line.raw.replace(/[.!?]$/,'').endsWith(deadline.text)){
        return {title:'Ответ по документу',text:amount.text+' '+between+' '+deadline.text};
      }
    }
    const unique=values=>[...new Set(values)].join(' · ');
    if(privateMatches.length&&!ask.when&&!ask.howMuch&&
       (privateMatches.length===1||!ask.personal.includes('token'))&&(!/^кто/.test(ask.q)||!ask.focus.length||ask.focus.some(k=>topics[k].test(line.plain)))){
      return {title:'Только для вас · из оригинала',text:unique(privateMatches.map(p=>p.text))};
    }
    const fields=line.numbers;
    const plainValue=chosen.length===1 && fields.length===1 &&
      !/(?:штраф|неуст|за каждый|не менее|не более|либо|ежемесяч|за исключен|не предусмотр|при услов|если |вправе|не взима|частями|только )/.test(line.plain) &&
      !ask.focus.some(k=>!['pay','advance','delivery','work','guarantee','duration'].includes(k));
    if(plainValue&&((ask.when&&!ask.howMuch&&fields[0].kind==='deadline')||
          (ask.howMuch&&!ask.when&&fields[0].kind==='amount'))&&!ask.personal.length){
      const field=fields[0];
      const prefix=line.raw.slice(0,line.raw.indexOf(field.text)).match(/(?<!\p{L})(?:в течение|не позднее|не ранее|до|через|в размере|начиная с|по|от|с|за)\s*$/iu)?.[0]||'';
      const suffix=line.raw.slice(line.raw.indexOf(field.text)+field.text.length).trim();
      if(!suffix||/^[.!?]$/.test(suffix)||field.kind==='amount'&&/^в течени/.test(suffix)){
        const short=prefix+field.text;
        return {title:'Ответ по документу',text:short[0].toUpperCase()+short.slice(1)};
      }
    }
    const local=privateMatches.length>0;
    return {title:local?'Только для вас · из оригинала':ask.general?'Из документа':'По вашему вопросу',
      text:chosen.map(l=>local?l.raw:redact(l)).join('\n'),passages:true};
  }
  return {presets,match,answer};
})();
