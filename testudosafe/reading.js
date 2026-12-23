'use strict';
(()=>{
  const stage=document.querySelector('.cutaway');
  reduce.addEventListener('change',scrollPaint);
  $('credits').onclick=()=>show('about-project');
  // The document menu opens above the toggle at all widths
  // so the footer stays put. Without scripts the links remain accessible.
  const legalToggle=$('legal-toggle'), legalGroup=legalToggle.parentElement;
  const setLegal=open=>legalToggle.setAttribute('aria-expanded',String(open));
  setLegal(false);
  legalToggle.addEventListener('click',()=>setLegal(legalToggle.getAttribute('aria-expanded')!=='true'));
  document.addEventListener('click',e=>{
    if(legalToggle.getAttribute('aria-expanded')==='true' && !legalToggle.contains(e.target))setLegal(false);
  });
  legalGroup.addEventListener('focusout',e=>{
    if(!legalGroup.contains(e.relatedTarget))setLegal(false);
  });
  legalGroup.addEventListener('keydown',e=>{
    if(e.key==='Escape' && legalToggle.getAttribute('aria-expanded')==='true'){
      setLegal(false);
      legalToggle.focus({preventScroll:true});
    }
  });
  by('#help a').forEach(a=>a.onclick=closeOpen);
  by('.decline').forEach(b=>b.onclick=()=>{
    const hadCopy=!!session;
    abandon(true);
    if(hadCopy || $('page').getBoundingClientRect().bottom>innerHeight*.85) $('start').focus();
    else {
      const returnTo=by('[data-open]').find(b=>{
        const r=b.getBoundingClientRect();
        return r.height && r.top>=0 && r.bottom<=innerHeight;
      });
      returnTo?.focus({preventScroll:true});
    }
  });
  // Only an unsubmitted draft is discarded when closing the input dialog.
  $('input-dialog').addEventListener('close',()=>{
    if(!session && !$('input-dialog').open){
      question('when');
      $('draft').value='';
      $('upload').value='';
      chooseSource(false);
      $('error').textContent='';
    }
  });
  function downloadText(text,filename){
    const blob=new Blob([text],{type:'text/plain;charset=utf-8'});
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download=filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),20000);
  }
  by('[data-save]').forEach(button=>button.onclick=()=>{
    if(!session || page.dataset.mode!=='finished')return;
    downloadText(session.copy,'testudosafe-copy.txt');
    const status=$('result').open?'copy-status':'done-msg';
    $(status).textContent='Началось скачивание testudosafe-copy.txt.';
  });
  by('[data-open],[data-example]').forEach(b=>b.onclick=event=>{
    event.preventDefault();
    if(session){
      window.scrollTo({top:0,behavior:'instant'});
      if(isWorking())$('stop').focus();
      else showResult();
      return;
    }
    question(b.dataset.task||'when');
    chooseSource(false);
    show('input-dialog');
  });
  const bars=['27,12 73,12 79,18 71,26 29,26 21,18','80,20 86,26 86,68 80,75 72,68 72,28','80,78 86,85 86,126 80,132 72,124 72,85','27,140 73,140 79,134 71,126 29,126 21,134','20,78 14,85 14,126 20,132 28,124 28,85','20,20 14,26 14,68 20,75 28,68 28,28','20,76 28,70 72,70 80,76 72,82 28,82'];
  const glyphs=['012345','12','01643','01623','5612','05623','056423','012','0123456','012356'];
  const face='<svg viewBox="0 0 100 152" aria-hidden="true">'+bars.map((points,i)=>
    '<polygon points="'+points+'" class="'+(i===6?'dash':'')+'"/>').join('')+'</svg>';
  // The caption provides one accessible, stable source for every reading.
  function makeCounter(meter){
    const dials=meter.querySelector('.dials');
    const target=Number(meter.querySelector('.counter-value').textContent.match(/\d+/)[0]);
    const digits=Array.from(String(target),()=>{
      const digit=document.createElement('div');
      digit.className='digit';
      digit.innerHTML=face;
      return digit;
    });
    dials.prepend(...digits);
    let reading=-1,started=null,frame=0;
    function display(n){
      if(reading===n)return;
      reading=n;
      const value=String(n).padStart(digits.length,'0');
      digits.forEach((digit,i)=>{
        if(digit.dataset.n===value[i])return;
        digit.dataset.n=value[i];
        const glyph=glyphs[value[i]];
        by('polygon',digit).forEach((part,j)=>part.classList.toggle('led',glyph.includes(j)));
      });
    }
    function count(now){
      const t=Math.min(1,Math.max(0,(now-started)/1800));
      display(t===1?target:Math.floor(target*(1-(1-t)**1.65)));
      frame=t<1?requestAnimationFrame(count):0;
    }
    return function update(vh,still){
      const dial=dials.getBoundingClientRect();
      if(still || dial.bottom<=0 || dial.top>=vh){
        const waiting=!still && dial.top>=vh;
        meter.classList.toggle('waiting',waiting);
        cancelAnimationFrame(frame);
        frame=0;
        started=null;
        display(waiting?0:target);
      }else if(started===null && (reading!==target || meter.classList.contains('waiting'))){
        if(dial.top+Math.min(.76*dial.height,.54*vh)>vh){
          meter.classList.add('waiting');
          return;
        }
        meter.classList.remove('waiting');
        display(0);
        if(target===0)return;
        started=performance.now();
        frame=requestAnimationFrame(count);
      }
    };
  }
  const counters=by('.meter.reading').map(makeCounter);
  $('proof-more').onclick=()=>show('proof-detail');
  // The document scroll is the timeline. No wheel or touch gestures are
  // intercepted, and a stage button simply navigates to its own keyframe.
  const phases=by('[data-phase]',stage);
  const stepNumber=stage.querySelector('.phase-progress span');
  const stops=[.055,.50,.936];
  const clamp=value=>Math.min(1,Math.max(0,value));
  function selectPhase(i){
    if(shallows.dataset.layer===String(i))return;
    shallows.dataset.layer=String(i);
    stepNumber.textContent=String(i+1).padStart(2,'0');
    phases.forEach((button,n)=>{
      button.setAttribute('aria-pressed',String(n===i));
      $(button.getAttribute('aria-controls')).hidden=n!==i;
    });
  }
  function drawShell(bounds,screen,nav,still){
    const visible=bounds.top<screen && bounds.bottom>nav;
    shallows.classList.toggle('inactive',!visible);
    if(!visible){
      selectPhase(bounds.top>=screen?0:2);
      return;
    }
    const span=Math.max(1,bounds.height-stage.offsetHeight);
    const p=clamp((nav-bounds.top)/span);
    const active=p<.29?0:p<.71?1:2;
    selectPhase(active);
    const first=still?0:ramp(.115,.46,p);
    const second=still?0:ramp(.545,.88,p);
    const split=still?1:ramp(screen*.78,nav+screen*.025,bounds.top);
    const angle=-25+first*11-second*15;
    const offset=still?0:1-split;
    const vars=stage.style;
    vars.setProperty('--leaders',ramp(.36,.72,split).toFixed(3));
    vars.setProperty('--tilt',(58+first*2-second*4-offset*17).toFixed(2)+'deg');
    vars.setProperty('--yaw',(angle+offset*13).toFixed(2)+'deg');
    vars.setProperty('--travel',(still?(active+1)/3:.12+.88*p).toFixed(3));
    vars.setProperty('--lift-base',((22+first*1.45-second*2.7)*split).toFixed(2)+'%');
    vars.setProperty('--lift-board',((-1.3+first*1.3+second*1.45)*split).toFixed(2)+'%');
    vars.setProperty('--lift-shield',((-21.4-first*1.35+second*.5)*split).toFixed(2)+'%');
  }
  phases.forEach((button,i)=>{
    button.onclick=()=>{
      const rect=shallows.getBoundingClientRect();
      const span=Math.max(0,rect.height-stage.offsetHeight);
      const top=window.scrollY+rect.top-dock.offsetHeight+stops[i]*span;
      window.scrollTo({top,behavior:reduce.matches?'instant':'smooth'});
    };
    button.onkeydown=e=>{
      const next={ArrowRight:i+1,ArrowUp:i+1,ArrowLeft:i-1,ArrowDown:i-1,Home:0,End:phases.length-1}[e.key];
      if(next===undefined)return;
      e.preventDefault();
      const target=phases[Math.max(0,Math.min(phases.length-1,next))];
      target.focus({preventScroll:true});
      target.click();
    };
  });
  const end=$('try');
  const chapterLinks=by('#dock nav a');
  const chapters=chapterLinks.map(link=>$(link.hash.slice(1)));
  let currentChapter=-1;
  // Sample the light in the same frame as the counters. All offsets
  // follow actual layout so resizing or opening the editor needs no reset.
  const ocean=$('ocean'),dock=$('dock');
  const water=ocean.querySelector('.surface'),sun=ocean.querySelector('.sun');
  const ripples=ocean.querySelector('.ripples'),shafts=ocean.querySelector('.shafts');
  const shell=page.querySelector('.shell'),drawing=shell.querySelector('.drawing');
  // Two fields of motes start below the hero. Their slightly different
  // scroll rates provide depth without intercepting native scroll.
  const current=ocean.querySelector('.current');
  const motes=[0,1].map(layer=>{
    const field=document.createElement('div');
    field.className='plankton';
    for(let i=0;i<(layer?15:39);i++){
      const dot=document.createElement('i');
      const size=layer?4+(i*23%6):1+(i*31%3);
      dot.style.cssText='left:'+((i*63.21+4+layer*15)%100)+'%;top:'+((i*27.17+5)%75)+'%;width:'+size+'px;opacity:'+(.22+.06*(i%6))+';animation-delay:-'+((i*3.11)%18)+'s';
      field.append(dot);
    }
    current.append(field);
    return field;
  });
  function ramp(from,to,t){
    const x=Math.min(1,Math.max(0,(t-from)/(to-from)));
    return x*x*(3-2*x);
  }
  function drawNavigation(chapter,ascentBox,vh,still){
    const height=dock.offsetHeight;
    const distance=height-chapter.top;
    const reveal=Math.min(54,Math.max(26,vh*.05));
    const shown=still ? Number(distance>=0) : ramp(-reveal,0,distance);
    dock.classList.toggle('waiting',shown===0);
    dock.style.setProperty('--glass',shown.toFixed(3));
    // Follow the returning daylight. Fade the veil away over the open water.
    const rise=(height*.5-ascentBox.top)/ascentBox.height;
    const day=rise>=.47;
    dock.classList.toggle('daylight',day);
    // Fade the navigation backdrop in as the diagram leaves its sticky position.
    const cover=day ? ramp(vh,vh-height*1.5,$('pricing').getBoundingClientRect().top)
                    : 1-ramp(.12,.38,rise);
    const overlap=ramp(reveal*.6,reveal+height*.53,distance);
    dock.style.setProperty('--veil',(overlap*cover).toFixed(3));
  }
  function light(hero,chapter,vh,still){
    const offscreen=chapter.bottom < -vh || hero.bottom > vh*1.33;
    ocean.classList.toggle('shallow',hero.bottom>=vh*.99);
    ocean.classList.toggle('asleep',offscreen);
    if(chapter.bottom < -vh)return;
    const scroll=still ? 0 : -hero.top/Math.min(vh,hero.height);
    const depth=still ? .6 : 1-hero.bottom/vh;
    const down=ramp(0,.59,scroll);
    const surface=ramp(-.18,.66,depth);
    const deep=ramp(.38,1.97,depth);
    const dive=ramp(0,1.7,depth);
    water.style.opacity=1-.43*down;
    shell.style.setProperty('--light-x',34+down*50+'%');
    shell.style.setProperty('--light-y',15-down*28+'%');
    drawing.style.filter=down ? 'brightness('+(1-.31*down)+') saturate('+(1+.25*down)+')' : '';
    if(hero.bottom > vh*1.33)return;
    const descent=still ? .8 : ramp(.1,1.47,depth);
    current.style.setProperty('--absorption',(.04+.86*descent).toFixed(3));
    motes.forEach((field,i)=>{
      field.style.transform='translate3d(0,'+(-dive*(i?15:6))+'%,0)';
      field.style.opacity=(1-.68*deep).toFixed(3);
    });
    sun.style.transform='translate3d('+(surface*4-deep*9-3)+'%,'+(surface*2-deep*8)+'%,0)';
    sun.style.opacity=(.58+surface*.32+.07*descent)*(1-.97*deep);
    ripples.style.transform='translate3d('+(surface*4-2)+'%,'+(12*dive-6)+'%,0) scale('+(1+dive*.28)+')';
    ripples.style.opacity=(.45+.52*surface)*(1-deep);
    shafts.style.transform='translate3d(0,'+(dive*13)+'%,0) skewX('+(6-18*dive)+'deg) scaleX('+(1+.26*dive)+')';
    shafts.style.opacity=(.56+surface*.42)*(1-.92*deep);
  }
  const shallows=$('inside'),ascent=shallows.querySelector('.ascent');
  // Measure the transition itself, so its light always follows the scroll
  // position, including after a resize, an anchor jump or a direction change.
  function surfaceLight(rect,vh,still){
    const visible=rect.top<vh && rect.bottom>0;
    ascent.classList.toggle('asleep',still||!visible);
    if(still){
      ascent.style.removeProperty('--rise');
      shallows.style.removeProperty('--day');
      return;
    }
    const rise=ramp(vh,-rect.height,rect.top);
    const day=ramp(vh*.92,-vh*.35,rect.bottom);
    ascent.style.setProperty('--rise',rise.toFixed(4));
    shallows.style.setProperty('--day',day.toFixed(4));
  }
  let pending=false;
  function scrollPaint(){
    pending=false;
    const vh=window.innerHeight;
    const hero=page.getBoundingClientRect();
    const first=hero.bottom;
    const finalRect=end.getBoundingClientRect();
    const proof=$('proof').getBoundingClientRect();
    const surfaceBounds=ascent.getBoundingClientRect();
    drawShell(shallows.getBoundingClientRect(),vh,dock.offsetHeight,reduce.matches);
    drawNavigation($('benefits').getBoundingClientRect(),surfaceBounds,vh,reduce.matches);
    light(hero,proof,vh,reduce.matches);
    surfaceLight(surfaceBounds,vh,reduce.matches);
    counters.forEach(update=>update(vh,reduce.matches));
    page.classList.toggle('away',first<-32);
    const current=chapters.reduce((n,el,i)=>el.getBoundingClientRect().top<vh*.34?i:n,-1);
    if(current!==currentChapter){
      currentChapter=current;
      chapterLinks.forEach((link,i)=>{
        if(i===current) link.setAttribute('aria-current','location');
        else link.removeAttribute('aria-current');
      });
    }
    const progress=(rect,a,b)=>Math.max(0,Math.min(1,(vh*a-rect.top)/(rect.height+vh*(a-b))));
    if(!reduce.matches){
      end.style.setProperty('--swell',progress(finalRect,1,1).toFixed(3));
    }else{
      end.style.removeProperty('--swell');
    }
  }
  function queue(){
    if(!pending){requestAnimationFrame(scrollPaint);pending=true}
  }
  addEventListener('scroll',queue,{passive:true});
  addEventListener('resize',queue);
  addEventListener('pageshow',queue);
  if('ResizeObserver' in window)new ResizeObserver(queue).observe(page);
  by('details').forEach(el=>el.ontoggle=queue);
  document.addEventListener('editorchange',()=>{
    const state=page.dataset.mode;
    by('[data-open]').forEach(b=>{
      const copy=state==='processing'?'ход проверки':state==='finished'?'открыть копию':'проверить документ';
      b.firstChild.textContent=copy;
    });
    queue();
  });
  scrollPaint();
})();
