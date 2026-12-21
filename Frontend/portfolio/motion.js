(() => {
  'use strict';
  const main=document.getElementById('main');
  const progress=document.querySelector('.reading-progress');
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const pointer=window.matchMedia('(hover: hover) and (pointer: fine)');
  const revealSelector=[
    '.hero .status','.hero-note','.hero h1','.hero .intro','.hero-actions','.chat-shell',
    '.section-heading','.experience-role-summary','.home-project-card','.project-card',
    '.career-project-card','.skill-card','.creative-preview-card','.chapter','.creative-card',
    '.content-card','.article-rail-item','.family-photo','.contact-panel','.service',
    '.study-overview','.study-toc','.markdown-body > h1','.markdown-body > h2',
    '.markdown-body > h3','.markdown-body > figure'
  ].join(',');
  let observer=null;
  let frame=0;
  let routeToken=0;
  let readingEnabled=false;

  function updateProgress(){
    frame=0;
    if(!readingEnabled||!progress)return;
    const height=document.documentElement.scrollHeight-window.innerHeight;
    const value=height>0?Math.min(1,Math.max(0,window.scrollY/height)):0;
    progress.style.setProperty('--reading-progress',String(value));
  }
  function scheduleProgress(){
    if(!frame)frame=window.requestAnimationFrame(updateProgress);
  }
  function page({refresh=false,route='',reading=false}={}){
    if(observer){observer.disconnect();observer=null;}
    if(refresh&&main){
      routeToken++;
      main.classList.remove('route-enter');
    }
    readingEnabled=reading;
    if(progress){
      progress.hidden=!reading;
      progress.setAttribute('aria-hidden',String(!reading));
      scheduleProgress();
    }
    if(!main||refresh||reduced.matches)return;
    document.body.classList.add('motion-ready');
    const token=++routeToken;
    const reveal=[...main.querySelectorAll(revealSelector)];
    reveal.forEach((element,index)=>{
      element.classList.add('motion-reveal');
      element.style.setProperty('--reveal-index',String(index%7));
    });
    main.classList.remove('route-enter');
    window.requestAnimationFrame(()=>{
      if(token!==routeToken)return;
      main.classList.add('route-enter');
      window.setTimeout(()=>{if(token===routeToken)main.classList.remove('route-enter');},520);
    });
    if(typeof IntersectionObserver!=='function'){
      reveal.forEach(element=>element.classList.add('is-visible'));
      return;
    }
    observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if(entry.isIntersecting){
          entry.target.classList.add('is-visible');
          observer?.unobserve(entry.target);
        }
      });
    },{threshold:.12,rootMargin:'0px 0px -36px 0px'});
    reveal.forEach(element=>observer.observe(element));
    if(route==='article'||route==='project')scheduleProgress();
  }
  function pointerMove(event){
    if(!pointer.matches||reduced.matches)return;
    document.documentElement.style.setProperty('--pointer-x',event.clientX+'px');
    document.documentElement.style.setProperty('--pointer-y',event.clientY+'px');
    const hero=main?.querySelector('.hero');
    if(hero){
      hero.style.setProperty('--hero-shift-x',((event.clientX/window.innerWidth-.5)*8).toFixed(2)+'px');
      hero.style.setProperty('--hero-shift-y',((event.clientY/window.innerHeight-.5)*6).toFixed(2)+'px');
    }
    const card=event.target.closest?.('.project-card,.home-project-card');
    if(!card)return;
    const rect=card.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const x=(event.clientX-rect.left)/rect.width;
    const y=(event.clientY-rect.top)/rect.height;
    card.style.setProperty('--card-x',(x*100).toFixed(1)+'%');
    card.style.setProperty('--card-y',(y*100).toFixed(1)+'%');
    card.style.setProperty('--tilt-x',((.5-y)*6).toFixed(2)+'deg');
    card.style.setProperty('--tilt-y',((x-.5)*6).toFixed(2)+'deg');
  }
  function pointerOut(event){
    const card=event.target.closest?.('.project-card,.home-project-card');
    if(card&&!card.contains(event.relatedTarget)){
      card.style.setProperty('--tilt-x','0deg');
      card.style.setProperty('--tilt-y','0deg');
    }
  }
  window.addEventListener('scroll',scheduleProgress,{passive:true});
  window.addEventListener('resize',scheduleProgress,{passive:true});
  document.addEventListener('pointermove',pointerMove,{passive:true});
  document.addEventListener('pointerout',pointerOut,{passive:true});
  window.portfolioMotion={page};
})();
