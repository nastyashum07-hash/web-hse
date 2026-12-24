// testudosafe. Do not load a tag without the site's own numeric ID and explicit consent.
// Only fixed event names leave the adapter. No questions, file names or document fields.
(() => {
  'use strict';
  const id = Number(document.currentScript?.dataset.counter);
  if (!Number.isSafeInteger(id) || id <= 0) return;
  const key = 'testudosafe.metrics.v1';
  const get = () => { try { return sessionStorage.getItem(key); } catch { return null; } };
  const set = value => { try { sessionStorage.setItem(key,value); } catch {} };
  const page = new URL(location.pathname,location.origin);
  const tags = new URLSearchParams(location.search);
  const values = {
    utm_source:/^(vk|dzen|telegram|hse|portfolio|research|presentation|qa|testudosafe)$/,
    utm_medium:/^(social|organic|referral|profile|presentation|portfolio|article|review|owned|test)$/,
    utm_campaign:/^module2$/,
    utm_content:/^(bio|pin|editor|landing|cover|demo|pitch|check|example|menu|article|post|table|research|[a-z]{2,12}_[0-9]{2})$/
  };
  Object.entries(values).forEach(([name,pattern]) => {
    const value = tags.get(name);
    if(value && pattern.test(value)) page.searchParams.set(name,value);
  });
  const switcher = document.createElement('button');
  switcher.type = 'button';
  switcher.textContent = 'Настройки статистики';
  switcher.style.cssText = 'background:none;border:0;color:inherit;text-decoration:underline;font:inherit;cursor:pointer;padding:0';
  document.querySelector('footer a[href^="privacy.html"]')?.parentNode.append(switcher);
  let on = false, bound = false;
  function enable(){
    if(on) return;
    on = true;
    const ym = window.ym = window.ym || function(){(ym.a=ym.a||[]).push(arguments)};
    ym.l=Date.now();
    if(!bound){
      const js=document.createElement('script');
      js.async=true;
      js.referrerPolicy='no-referrer';
      js.src='https://mc.yandex.ru/metrika/tag.js?id='+id;
      document.head.append(js);
    }
    ym(id,'init',{defer:true,clickmap:false,trackLinks:false,webvisor:false,
      accurateTrackBounce:false,trackHash:false,disableYtm:true,sendTitle:false,
      childIframe:false,ecommerce:false,params:{}});
    ym(id,'hit',page.href,{title:'testudosafe',referer:''});
    // Re-enabling statistics must not register the same event twice.
    if(bound)return;
    bound=true;
    const goal=name=>{if(on)window.ym(id,'reachGoal',name)};
    const watch=(el,fn)=>new MutationObserver(fn).observe(el,{attributes:true,attributeFilter:['open']});
    const editor=document.getElementById('input-dialog'),result=document.getElementById('result');
    if(editor.open)goal('editor_open');
    if(result.open)goal('copy_ready');
    watch(editor,()=>{if(editor.open)goal('editor_open')});
    watch(result,()=>{if(result.open)goal('copy_ready')});
    const note=document.getElementById('contact-state');
    new MutationObserver(()=>{if(note.dataset.state==='ok')goal('lead_sent')})
      .observe(note,{attributes:true,attributeFilter:['data-state']});
    const clipboard=document.getElementById('clipboard');
    new MutationObserver(()=>{if(clipboard.textContent==='скопировано')goal('copy_success')})
      .observe(clipboard,{childList:true});
    document.querySelector('#result [data-save]')?.addEventListener('click',()=>goal('download_click'));
    document.querySelector('#team-estimate a.plan-action')?.addEventListener('click',()=>goal('team_click'));
  }
  function ask(){
    if(document.getElementById('ts-metrics')) return;
    const panel=document.createElement('aside');
    panel.id='ts-metrics';
    panel.setAttribute('aria-label','Статистика посещений');
    panel.style.cssText='position:fixed;z-index:10001;left:12px;bottom:12px;box-sizing:border-box;width:min(440px,calc(100vw - 24px));padding:20px;border-radius:20px;background:#04283c;color:#fff;font:15px/1.35 Arial,sans-serif;box-shadow:0 6px 24px #00233532';
    panel.innerHTML='<p style="font:inherit;margin:0 0 14px">Разрешить Яндекс Метрике собирать статистику посещений с помощью cookies? Вебвизор выключен. Мы не добавляем в события текст документов и вопросов. <a style="color:#acfcf9;text-decoration:underline" href="privacy.html" target="_blank" rel="noopener">Подробнее</a></p>';
    // On a direct #editor visit, controls outside the open dialog are inert.
    const place=()=>{
      const dialog=document.querySelector('dialog[open]');
      const parent=dialog||document.body;
      if(panel.parentNode===parent)return;
      panel.style.position=dialog?'static':'fixed';
      panel.style.width=dialog?'100%':'min(440px,calc(100vw - 24px))';
      panel.style.margin=dialog?'0 0 16px':'0';
      panel.style.padding=dialog?'14px':'20px';
      const heading=dialog?.querySelector('h2');
      if(heading) heading.after(panel);
      else parent.append(panel);
    };
    const placement=new MutationObserver(place);
    document.querySelectorAll('dialog').forEach(d=>placement.observe(d,{attributes:true,attributeFilter:['open']}));
    for(const [label,allow] of [['Разрешить',true],['Отклонить',false]]){
      const button=document.createElement('button');
      button.type='button';button.textContent=label;
      button.style.cssText='cursor:pointer;display:inline-block;font:inherit;color:#04283c;background:#d7fbfc;border:0;border-radius:16px;margin:0 8px 0 0;padding:9px 14px';
      button.onclick=()=>{
        placement.disconnect();
        panel.remove();
        set(allow?'yes':'no');
        if(allow)enable();
        else if(on){on=false;window.ym(id,'destruct')}
      };
      panel.append(button);
    }
    place();
  }
  switcher.onclick=ask;
  if(get()==='yes')enable();
  else if(get()!=='no')ask();
})();
