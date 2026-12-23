'use strict';
(() => {
  const form=$('contact-form'), submit=form.querySelector('button'), note=$('contact-state');
  $('talk-link').addEventListener('click',()=>{closeOpen()});
  form.addEventListener('input',e=>{
    e.target.setCustomValidity('');
    note.textContent='';
  });
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(submit.disabled)return;
    const fields=['name','email','message'];
    const body={};
    for(const key of fields){
      const element=form.elements.namedItem(key);
      body[key]=element.value.trim();
      if(!body[key] || (key==='email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body[key]))){
        element.setCustomValidity(key==='email'?'Укажите полный адрес электронной почты.':'Заполните поле.');
        element.reportValidity();
        return;
      }
    }
    submit.disabled=true;
    form.setAttribute('aria-busy','true');
    fields.forEach(key=>form.elements.namedItem(key).readOnly=true);
    submit.textContent='отправляем…';
    note.textContent='';
    try{
      const res=await fetch(form.action,{
        method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
        signal:AbortSignal.timeout(15000)
      });
      if(res.status!==201 || !(await res.json()).ok)throw new Error();
      form.reset();
      note.textContent='Спасибо! Команда получила ваш вопрос.';
      note.dataset.state='ok';
    }catch{
      note.textContent='Не удалось отправить вопрос. Текст сохранён в форме. Попробуйте ещё раз.';
      note.dataset.state='error';
    }finally{
      fields.forEach(key=>form.elements.namedItem(key).readOnly=false);
      form.removeAttribute('aria-busy');
      submit.disabled=false;
      submit.textContent='отправить';
    }
  });
})();
