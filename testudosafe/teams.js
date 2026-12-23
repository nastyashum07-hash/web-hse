'use strict';
(()=>{
  const money=new Intl.NumberFormat('ru-RU',{useGrouping:'always'});
  const seats=$('seats');
  function quote(){
    $('quantity').value=seats.value;
    $('team-total').value=money.format(seats.valueAsNumber*490)+' ₽';
  }
  seats.addEventListener('input',quote);
  $('estimate').onclick=()=>{quote();show('team-estimate')};
  $('discuss').onclick=()=>show('business-talk');
})();

// Keep keyboard navigation in sync with the two native swipe galleries.
(()=>{
  const compact=matchMedia('(max-width:700px)');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  function bindGallery(strip,selector){
    const cards=[...strip.querySelectorAll(selector)];
    function layout(){
      strip.tabIndex=compact.matches?0:-1;
      if(!compact.matches)strip.scrollLeft=0;
    }
    compact.addEventListener('change',layout);
    layout();
    strip.addEventListener('keydown',event=>{
      if(!compact.matches||event.target!==strip||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      const right=strip.scrollWidth-strip.clientWidth;
      const stops=cards.map(card=>Math.min(right,card.offsetLeft-cards[0].offsetLeft));
      const x=strip.scrollLeft;
      const positions={
        Home:0,End:right,
        ArrowLeft:stops.slice().reverse().find(stop=>stop<x-2)??0,
        ArrowRight:stops.find(stop=>stop>x+2)??right
      };
      event.preventDefault();
      strip.scrollTo({left:positions[event.key],behavior:reduced.matches?'instant':'smooth'});
    });
  }
  bindGallery(document.querySelector('.review-window'),'.story');
  bindGallery(document.querySelector('.plans'),'.plan');
})();
