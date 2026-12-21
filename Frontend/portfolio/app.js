(async () => {
  'use strict';
  let P;
  try {
    P = await loadPortfolio();
  } catch {
    document.getElementById('main').innerHTML = '<div class="wrap page-body" role="alert">The portfolio is unavailable. Check the FastAPI server and profile configuration. <a class="button secondary" href="">Retry</a></div>';
    window.setTimeout?.(()=>location.reload(),5000);
    return;
  }
  function updateHeader(){
    document.querySelectorAll('[data-name]').forEach(el=>el.textContent=P.name);
    const avatar=document.querySelector('[data-photo]');
    if(P.photo){
      avatar.src=P.photo;
      avatar.alt=P.photoAlt || P.name;
      avatar.hidden=false;
      document.querySelector('[data-initial]').hidden=true;
      document.querySelector('.brand-period').hidden=true;
    }else{
      avatar.hidden=true;
      document.querySelector('[data-initial]').hidden=false;
      document.querySelector('.brand-period').hidden=false;
      document.querySelector('[data-initial]').textContent=P.name[0].toLowerCase();
    }
    document.querySelector('meta[name="description"]').content=P.introduction;
    document.querySelectorAll('[data-github]').forEach(a=>{a.hidden=!P.github;a.href=P.github||'';});
  }
  updateHeader();
  const main = document.getElementById('main');
  const nav = document.getElementById('main-nav');
  const menu = document.getElementById('menu-toggle');
  let studyObserver=null;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const slugify = value => String(value).replace(/&amp;/gi,'&').replace(/&nbsp;/gi,' ').replace(/&quot;/gi,'"').replace(/&#(?:39|x27);/gi,"'").toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'section';
  const safeUrl = value => {
    if (!value) return '';
    const url = String(value).trim();
    if (/^(https?:\/\/|mailto:|\/api\/media\/|assets\/|#)/i.test(url)) return escape(url);
    return '';
  };
  const link = (label, href, cls = 'small-link', external = false, extra = '') =>
    safeUrl(href) ? `<a class="${cls}" href="${safeUrl(href)}" ${external ? 'target="_blank" rel="noopener noreferrer"' : ''} ${extra}>${escape(label)} <span class="arrow" aria-hidden="true">↗</span></a>` : '';
  const tags = list => `<div class="tags">${list.map(x => `<span class="tag">${escape(x)}</span>`).join('')}</div>`;
  const image = (src, alt, cls = '') => safeUrl(src) ? `<img class="${cls}" src="${safeUrl(src)}" alt="${escape(alt)}" loading="lazy">` : '';
  const status = () => `<span class="status"><span class="dot"></span>${escape(P.status)}</span>`;
  const projectImage = p => `<div class="feature-image${p.image?'':' project-image-empty'}">${p.image ? image(p.image,p.imageAlt || p.name) : `<div class="project-image-placeholder"><span class="eyebrow">Project</span><strong>${escape(p.name)}</strong></div>`}</div>`;
  const articleSlug = item => {
    const value=item.slug || (()=>{try{return new URL(item.url,location.href).pathname.split('/').filter(Boolean).pop()}catch{return ''}})() || item.title;
    return String(value).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  };
  const articleWords = item => String(item.content_html || item.body || '').replace(/<[^>]*>/g,' ').trim().split(/\s+/).filter(Boolean).length;
  const readingTime = item => Number(item.reading_time) || Math.max(1,Math.ceil(articleWords(item)/220));
  const articleDate = item => {
    if(!item.date)return '';
    const date=new Date(item.date);
    return Number.isNaN(date.getTime()) ? item.date : new Intl.DateTimeFormat('en',{year:'numeric',month:'long',day:'numeric'}).format(date);
  };
  const creativeDisplayTitle = (item,route='') => {
    const title=String(item?.title||'').trim();
    return route==='painting'&&/^WhatsApp Image\b/i.test(title)?'Untitled':title;
  };
  const head = (section, title, description, actions = '', parent = '') => `
    <section class="page-header"><div class="wrap">
      <div class="breadcrumb"><a href="#home">Home</a> / ${parent ? '<a href="#beyond">Beyond tech</a> / ' : ''}<span>${escape(section)}</span></div>
      <span class="eyebrow">${escape(section)}</span><h1>${title}</h1>
      ${description ? `<p>${escape(description)}</p>` : ''}
      ${actions ? '<div class="hero-actions">' + actions + '</div>' : ''}
    </div></section>`;
  const empty = (title, detail, symbol = '✧') => `<div class="empty-state"><span class="symbol" aria-hidden="true">${symbol}</span><h2>${escape(title)}</h2><p>${escape(detail)}</p></div>`;
  const skills = () => !P.skills.length ? empty("No skills listed","") : `<div class="skills-grid">${P.skills.map(group => `
    <article class="skill-card"><h3>${escape(group.category)}</h3>${tags(group.items)}</article>`).join('')}</div>`;
  const careerTracks = [
    {id:'cloud',title:'Cloud Engineering and Modernization',icon:'☁',evidence:/\b(?:aws|cloud|cron|workload|migration|moderniz|serverless|event[- ]driven|workflow orchestration)\b/i,technology:/\b(?:aws|ecs|fargate|lambda|eventbridge|step functions|sqs|s3|glue|cloudwatch|serverless|cloud migration|event-driven|etl)\b/i,story:(role,tools)=>`At ${role.organization}, legacy scheduled workloads were modernized through container and serverless execution, with event routing and orchestration${tools.length?` using ${tools.slice(0,4).join(', ')}`:''}.`},
    {id:'genai',title:'Generative AI and RAG',icon:'✧',evidence:/\b(?:generative ai|genai|rag|retrieval|multilingual|bedrock|claude|hybrid search|citation|knowledge)\b/i,technology:/\b(?:bedrock|claude|gemini|rag|semantic search|embeddings|elasticsearch|hybrid search|genai|llm evaluation)\b/i,story:(role,tools)=>`At ${role.organization}, multilingual knowledge retrieval delivered citation-backed responses by combining models and search tools${tools.length?` such as ${tools.slice(0,4).join(', ')}`:''}.`},
    {id:'agents',title:'Agentic AI and MCP',icon:'⌘',evidence:/\b(?:agentic ai|agent|langchain|langgraph|mcp|model context protocol|tool integration)\b/i,technology:/\b(?:langchain|langgraph|mcp|agentic ai|tool integration)\b/i,story:(role,tools)=>`At ${role.organization}, specialized tools were orchestrated within agent workflows${tools.length?` using ${tools.join(', ')}`:''}.`},
    {id:'backend',title:'Backend and Software Engineering',icon:'</>',evidence:/\b(?:python microservices|microservices|fastapi|flask|rest api|distributed systems|containerized)\b/i,technology:/\b(?:python|sql|fastapi|flask|rest apis?|postgresql|redis|microservices|distributed systems)\b/i,includeProfileSkills:true,story:(role,tools)=>`At ${role.organization}, Python microservices and API development formed part of the service layer${tools.length?`, alongside a backend toolkit including ${tools.slice(0,5).join(', ')}`:''}.`},
    {id:'devops',title:'DevOps and Infrastructure Automation',icon:'⇧',evidence:/\b(?:infrastructure|aws cdk|docker|ecr|ci\/cd|provision|deploy)\b/i,technology:/\b(?:aws cdk|cloudformation|docker|git|github actions|ci\/cd|ecr|infrastructure|code catalyst)\b/i,story:(role,tools)=>`Infrastructure provisioning and delivery automation were part of ${role.organization}'s engineering work${tools.length?`, drawing on ${tools.join(', ')}`:''}.`},
    {id:'quality',title:'AI Security, Evaluation and Optimization',icon:'◉',evidence:/\b(?:guardrails|prompt[- ]injection|retrieval evaluation|llm evaluation|caching|cache|inference cost|cost tracking|redis)\b/i,technology:/\b(?:ai guardrails|llm evaluation|retrieval evaluation|redis|cache|inference cost|optimization|prompt)\b/i,includeProfileSkills:true,story:(role,tools)=>`At ${role.organization}, the AI work included guardrails, retrieval evaluation, caching and inference-cost tracking${tools.length?`, supported by ${tools.join(', ')}`:''}.`}
  ];
  const allExperience = () => [...(P.resume.experience || [])].sort((a,b)=>String(b.start_date).localeCompare(String(a.start_date)));
  const latestExperience = () => allExperience()[0] || null;
  const displayMonth = value => {
    const match = /^(\d{4})-(\d{2})/.exec(String(value || ''));
    return match ? new Intl.DateTimeFormat('en',{month:'short',year:'numeric'}).format(new Date(Number(match[1]),Number(match[2])-1,1)) : String(value || '');
  };
  const experiencePeriod = item => [displayMonth(item.start_date),item.end_date ? displayMonth(item.end_date) : 'Present'].filter(Boolean).join(' – ');
  function experienceTracks(item) {
    if(!item)return [];
    const highlights=Array.isArray(item.highlights)?item.highlights:[];
    const source=[item.description || '',...highlights].join(' ');
    const extractedTech=highlights.flatMap(text=>{
      const match=String(text).match(/\b(?:using|with)\s+(.+?)(?:[.!?]|$)/i);
      return match?match[1].split(/,\s*|\s+and\s+/i).map(value=>value.trim()).filter(Boolean):[];
    });
    const profileTech=P.skills.flatMap(group=>group.items || []);
    const sourceLower=source.toLowerCase();
    return careerTracks.filter(track=>track.evidence.test(source)).map(track=>{
      const roleTech=extractedTech.filter(value=>track.technology.test(value));
      const skillTech=profileTech.filter(value=>{
        const normalized=value.toLowerCase().replace(/^aws\s+/,'').trim();
        return track.technology.test(value) && (track.includeProfileSkills || sourceLower.includes(normalized));
      });
      const technologies=[...new Map([...roleTech,...skillTech].map(value=>[value.toLowerCase().replace(/^aws\s+/,'').trim(),value])).values()].slice(0,5);
      return {...track,technologies,storyTech:roleTech.length?roleTech:technologies};
    });
  }
  function experienceTrackCards(item,{compact=false,open=false}={}) {
    return experienceTracks(item).map((track,index)=>`<details class="career-track ${compact?'career-track-compact':'career-track-detail'}" style="--track-index:${index}" ${open?'open':''}>
      <summary><span class="career-track-icon" aria-hidden="true">${escape(track.icon)}</span><span class="career-track-title">${escape(track.title)}</span><span class="career-track-toggle" aria-hidden="true"></span></summary>
      <div class="career-track-body"><p>${escape(track.story(item,track.storyTech))}</p>${track.technologies.length?tags(track.technologies):''}</div>
    </details>`).join('');
  }
  function renderExperiencePreview() {
    const role=latestExperience();
    if(!role)return '';
    const details=[experiencePeriod(role),role.location].filter(Boolean).join(' · ');
    return `<section class="section experience-preview"><div class="wrap">
      <div class="section-heading"><div><span class="eyebrow">Professional experience</span><h2>Cloud, software &amp; AI.</h2></div><p>${escape(P.resume.summary)}</p></div>
      <article class="experience-role-summary"><div><span class="eyebrow">${escape(role.organization)}</span><h3>${escape(role.role)}</h3></div><p>${escape(details)}</p></article>
      <div class="career-track-grid career-track-grid-home">${experienceTrackCards(role,{compact:true})}</div>
      <div class="experience-preview-action">${link('Explore my experience','#resume','button secondary')}</div>
    </div></section>`;
  }
  const services = () => !P.services.length ? empty("No services listed","") : `<div class="services">${P.services.map(s => `
    <article class="service"><span class="eyebrow">${escape(s.type)}</span><h3>${escape(s.name)}</h3><p>${escape(s.description)}</p></article>`).join('')}</div>`;
  let messages = [];
  try {
    const saved = JSON.parse(sessionStorage.getItem('portfolio-chat-v2') || '[]');
    if (Array.isArray(saved)) messages = saved.filter(m => ['user','assistant'].includes(m.role) && typeof m.text === 'string').slice(-30).map(m => ({role:m.role,text:m.text.slice(0,2000), ...(typeof m.href === 'string' && typeof m.label === 'string' ? {href:m.href,label:m.label} : {})}));
  } catch {}
  function saveChat() {
    try {sessionStorage.setItem('portfolio-chat-v2',JSON.stringify(messages.slice(-30)));} catch {}
  }
  const suggestionPrompts = P.chat.suggested_questions;
  function chatMarkup() {
    return `<div class="chat-section" aria-label="${escape(P.chat.display_name)}">
      <div class="chat-shell">
        <div class="chat-top"><div class="chat-id"><span class="chat-mark" aria-hidden="true">✳</span><div><strong>${escape(P.chat.display_name)}</strong><small>My portfolio, in conversation</small></div></div>
        <button class="chat-reset" type="button" id="chat-reset" aria-label="Clear conversation">+ New chat</button></div>
        <div class="chat-log" id="chat-log" role="log" aria-live="polite" aria-label="Conversation"></div>
        <div id="suggestions" class="suggestions">${suggestionPrompts.map(q=>`<button type="button" class="suggest" data-prompt="${escape(q)}">${escape(q)}</button>`).join('')}</div>
        <form class="chat-form" id="chat-form"><label class="sr-only" for="chat-input">Ask about ${escape(P.name)}</label><input id="chat-input" name="question" autocomplete="off" placeholder="Ask anything about me…" maxlength="300" required><button class="send" type="submit" aria-label="Send message">↑</button></form>
        <p class="chat-note">Profile-only assistant · no account or API key needed</p>
      </div>
    </div>`;
  }

  function renderHome() {
    const featured = P.projects.slice(0,3);
    return `<section class="hero"><div class="wrap">
      ${status()}
      <p class="hero-note">Hi, I'm ${escape(P.name)} · ${escape(P.tagline)}</p>
      <h1>${escape(P.headline).replace(/^(.+?[.!?]) (.+)$/, '$1 <em>$2</em>')}</h1>
      <p class="intro">${escape(P.introduction)}</p>
      <div class="hero-actions">${link('Explore my work','#projects','button primary')}${link('View résumé','#resume','button secondary')}</div>
      ${chatMarkup()}
    </div></section>
    ${renderExperiencePreview()}
    <section class="section"><div class="wrap">
      <div class="section-heading"><div><span class="eyebrow">Selected work</span><h2>Made with curiosity.</h2></div>${link('All projects','#projects')}</div>
      ${featured.length ? `<div class="home-project-grid">${featured.map(project=>`<article class="panel home-project-card">${projectImage(project)}<div class="home-project-copy"><span class="eyebrow">${escape(project.kind)}</span><h3>${escape(project.name)}</h3>${project.description?`<p>${escape(project.description)}</p>`:''}${project.stack.length?tags(project.stack.slice(0,4)):''}${link('View project','#project/'+project.id,'small-link')}</div></article>`).join('')}</div>` : empty('Projects coming soon','I’ll share my technical projects here.')}
    </div></section>
    <section class="section"><div class="wrap"><div class="section-heading"><div><span class="eyebrow">What I work with</span><h2>Skills & interests.</h2></div><p>Tools I use in my projects and areas I’m actively exploring.</p></div>${skills()}</div></section>
    ${renderBeyondPreview()}
    <section class="section"><div class="wrap"><div class="chapter"><div><span class="eyebrow">A little life update</span><h2>What I’m up to.</h2><p>${escape(P.currentChapter)}</p>${P.learning.length?`<details class="personal-egg"><summary aria-label="Reveal a small personal note">✧</summary><p>Currently exploring: ${escape(P.learning.slice(0,3).join(', '))}</p></details>`:''}</div>${link('Let’s work together','#contact','button primary')}</div></div></section>`;
  }
  function renderProjects() {
    return head('Projects','Ideas turned into <em>things.</em>','My technical portfolio: real projects, the architecture behind them and the tools I’m learning along the way.',link('Visit my GitHub',P.github,'button primary',true))+
    `<div class="wrap page-body"><div class="project-list">${P.projects.length ? P.projects.map(p=>`<article class="panel project-card">${projectImage(p)}<div class="project-card-copy"><span class="eyebrow">${escape(p.kind)}</span><h2>${escape(p.name)}</h2>${p.description?`<p>${escape(p.description)}</p>`:''}${p.stack.length?tags(p.stack.slice(0,4)):''}<div class="project-actions">${link('View case study','#project/'+p.id,'button primary')}${link('GitHub repository',p.repo,'button secondary',true)}</div></div></article>`).join('') : empty('Projects coming soon','I’ll update this collection as I build and share more.')}</div>
    <section class="section" style="margin-top:34px"><div class="section-heading"><div><span class="eyebrow">Technical toolkit</span><h2>What I work with.</h2></div></div>${skills()}</section>
    </div>`;
  }
  function renderProject(id) {
    const p=P.projects.find(x=>x.id===id);
    if(!p)return renderNotFound();
    return head('Project case study',escape(p.name),p.description,link('View source on GitHub',p.repo,'button primary',true)+'<button type="button" class="button secondary" id="open-demo" aria-haspopup="dialog" aria-controls="demo-dialog">Open Demo</button>'+link('All projects','#projects','button ghost'))+
    `<dialog id="demo-dialog" aria-labelledby="demo-title">
      <div class="demo-content">
        <span class="eyebrow">${escape(p.name)}</span>
        <h2 id="demo-title">Please check GitHub for code.</h2>
        <div class="demo-actions">
          ${link('View GitHub Repository',p.repo,'button primary',true)}
          <button type="button" class="button secondary" id="close-demo">Close</button>
        </div>
      </div>
    </dialog>
    <div class="wrap page-body"><section class="study-overview">
      <div><span class="eyebrow">Project overview</span><h2>${escape(p.name)}</h2>${p.description?`<p>${escape(p.description)}</p>`:''}${p.stack.length?tags(p.stack):''}</div>
      ${p.image ? `<figure class="detail-cover">${image(p.image,p.imageAlt || p.name)}${p.imageCredit?`<figcaption>${escape(p.imageCredit)}</figcaption>`:''}</figure>` : `<div class="study-placeholder"><span class="eyebrow">Project</span><strong>${escape(p.name)}</strong></div>`}
    </section>
    <div class="study-layout"><aside class="study-toc" aria-label="Case study table of contents"><details class="study-toc-details" open><summary>On this page</summary><nav id="study-toc-links"></nav></details></aside>
      <section class="study-document"><details class="readme-details" id="readme-details" open><summary><span>Full project README</span><span class="readme-summary-note">Repository documentation</span></summary>
        <div class="markdown-body" id="project-readme">${p.detail_html || `<p>${escape(p.description || 'Repository documentation is unavailable right now.')}</p>`}</div>
        ${p.readme_truncated?`<p class="readme-truncated">Showing the available portion of the README. <a href="${safeUrl(p.repo)}" target="_blank" rel="noopener noreferrer">Continue on GitHub</a>.</p>`:''}
      </details></section></div>
    <div class="study-footer">${link('GitHub repository',p.repo,'button secondary',true)}${link('Back to Projects','#projects','button ghost')}</div></div>`;
  }

  function initStudy(projectId){
    if(studyObserver){studyObserver.disconnect();studyObserver=null;}
    const readme=document.getElementById('project-readme');
    const nav=document.getElementById('study-toc-links');
    if(!readme||!nav)return;
    const sectionHref=id=>`#project/${encodeURIComponent(projectId)}?section=${encodeURIComponent(id)}`;
    readme.querySelectorAll('h1').forEach(heading=>{
      const replacement=document.createElement('h2');
      replacement.innerHTML=heading.innerHTML;
      if(heading.id)replacement.id=heading.id;
      heading.replaceWith(replacement);
    });
    const headings=[...readme.querySelectorAll('h2,h3,h4,h5,h6')];
    const tocHeadings=headings.filter(heading=>heading.textContent.replace(/[\p{Extended_Pictographic}\uFE0F\u200D\s]/gu,'').length>0);
    const seen=new Set();
    const sectionIds=new Map();
    headings.forEach(heading=>{
      const originalId=heading.id;
      const base=slugify(heading.textContent);
      let id=base,suffix=2;
      while(seen.has(id))id=base+'-'+suffix++;
      seen.add(id);
      heading.id=id;
      sectionIds.set(id,id);
      if(!sectionIds.has(base))sectionIds.set(base,id);
      if(originalId&&!sectionIds.has(slugify(originalId)))sectionIds.set(slugify(originalId),id);
    });
    const details=document.getElementById('readme-details');
    const readmeIds=[...readme.querySelectorAll('[id]')];
    readme.querySelectorAll('a[href^="#"]').forEach(anchor=>{
      let target=anchor.getAttribute('href').slice(1);
      try{target=decodeURIComponent(target);}catch{}
      const id=sectionIds.get(target)||sectionIds.get(slugify(target))||readmeIds.find(element=>element.id===target||slugify(element.id)===slugify(target))?.id;
      if(id)anchor.setAttribute('href',sectionHref(id));
      else anchor.addEventListener('click',event=>event.preventDefault());
    });
    nav.innerHTML=tocHeadings.map(heading=>`<a href="${escape(sectionHref(heading.id))}">${escape(heading.textContent)}</a>`).join('');
    nav.querySelectorAll('a').forEach((anchor,index)=>anchor.addEventListener('click',()=>{
      if(details)details.open=true;
      if(location.hash===anchor.hash)tocHeadings[index].scrollIntoView({behavior:'smooth',block:'start'});
    }));
    readme.querySelectorAll('pre').forEach(block=>{
      if(block.querySelector('.code-copy'))return;
      const button=document.createElement('button');
      button.type='button';
      button.className='code-copy';
      button.textContent='Copy';
      button.setAttribute('aria-label','Copy code block');
      button.addEventListener('click',async()=>{
        const copied=await copyText(block.querySelector('code')?.textContent||block.textContent);
        button.textContent=copied?'Copied':'Select to copy';
        window.setTimeout(()=>{button.textContent='Copy';},1600);
      });
      block.append(button);
    });
    if(typeof IntersectionObserver==='function'&&tocHeadings.length){
      studyObserver=new IntersectionObserver(entries=>{
        const visible=entries.filter(entry=>entry.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top)[0];
        if(!visible)return;
        nav.querySelectorAll('a').forEach(anchor=>{
          const active=anchor.hash.endsWith(encodeURIComponent(visible.target.id));
          if(active)anchor.setAttribute('aria-current','location');
          else anchor.removeAttribute('aria-current');
        });
      },{rootMargin:'-18% 0px -72% 0px',threshold:0});
      tocHeadings.forEach(heading=>studyObserver.observe(heading));
    }
  }

  function initArticle(){
    document.querySelectorAll('.article-content h1').forEach(heading=>{
      const replacement=document.createElement('h2');
      replacement.innerHTML=heading.innerHTML;
      heading.replaceWith(replacement);
    });
  }

  function initDemo() {
    const dialog = document.getElementById('demo-dialog');
    if (!dialog) return;
    document.getElementById('open-demo').addEventListener('click', () => dialog.showModal());
    document.getElementById('close-demo').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  }

  function renderExperience() {
    const r=P.resume;
    const experiences=allExperience();
    const education=r.education || [];
    const projects=P.projects.slice(0,3);
    const timeline=experiences.length?experiences.map((item,index)=>`<article class="career-milestone" style="--track-index:${index}">
      <div class="career-milestone-heading"><div><span class="eyebrow">${escape(item.organization)}</span><h3>${escape(item.role)}</h3><p>${escape([experiencePeriod(item),item.location].filter(Boolean).join(' · '))}</p></div><span class="career-milestone-mark" aria-hidden="true">0${index+1}</span></div>
      <div class="career-contributions"><h4>Technical contributions</h4><div class="career-track-grid career-track-grid-detail">${experienceTrackCards(item,{open:true}) || '<p class="career-empty">Detailed contributions will appear as they are added to the public profile.</p>'}</div></div>
    </article>`).join(''):empty('Career details coming soon','Professional experience will appear here when available.');
    return head('Experience','My technical <em>journey.</em>',r.summary,
      link('Download résumé',r.url,'button primary',false,'download')+link('Contact me','#contact','button secondary'))+
    `<div class="wrap page-body"><div class="experience-page-grid"><div class="experience-main">
      <section class="experience-summary panel"><span class="eyebrow">Professional summary</span><p>${escape(r.summary || 'Professional experience and technical interests.')}</p></section>
      <section class="experience-section" id="career-timeline"><div class="experience-section-heading"><span class="eyebrow">Work experience</span><h2>Career timeline</h2></div><div class="career-timeline">${timeline}</div></section>
      <section class="experience-section" id="career-skills"><div class="experience-section-heading"><span class="eyebrow">Technical skills</span><h2>Specializations.</h2></div>${skills()}</section>
      <section class="experience-section" id="career-projects"><div class="experience-section-heading"><span class="eyebrow">Selected work</span><h2>Featured projects.</h2></div>${projects.length?`<div class="career-project-grid">${projects.map(project=>`<article class="career-project-card"><span class="eyebrow">${escape(project.kind)}</span><h3>${escape(project.name)}</h3>${project.description?`<p>${escape(project.description)}</p>`:''}${project.stack.length?tags(project.stack.slice(0,5)):''}${link('View project','#project/'+project.id)}</article>`).join('')}</div>`:empty('Projects coming soon','Shared technical projects will appear here.')}</section>
      <section class="experience-section" id="career-education"><div class="experience-section-heading"><span class="eyebrow">Education</span><h2>Foundations.</h2></div>${education.length?`<div class="education-timeline">${education.map(item=>`<article class="education-entry"><span class="education-marker" aria-hidden="true"></span><div><h3>${escape(item.title)}</h3><p>${escape(item.institution)}</p><span>${escape([experiencePeriod(item),item.location].filter(Boolean).join(' · '))}</span></div></article>`).join('')}</div>`:empty('Education details coming soon','Education will appear here when available.')}</section>
    </div><aside class="resume-document"><div class="resume-pdf-panel"><span class="eyebrow">Résumé</span><h2>Keep a copy of my experience.</h2>
      <div class="resume-document-heading"><h3>Résumé PDF</h3>${link('Open full PDF',r.url,'small-link',true)}</div>
      ${r.url?`<iframe class="resume-pdf-frame" src="${safeUrl(r.url)}#view=FitH" title="${escape(P.name)} résumé PDF"></iframe>${link('Download résumé',r.url,'button primary resume-download',false,'download')}`:'<p class="resume-pdf-empty">The résumé PDF is not available for public viewing.</p>'}
    </div></aside></div></div>`;
  }

  const readBody = item => item.body ? `<details class="card-details"><summary>Read details</summary><div class="document-text">${escape(item.body)}</div></details>` : '';
  function renderCertificates() {
    return head('Certificates','Always a <em>student.</em>','My learning milestones, credentials and verified certifications.',link('View Credly',P.credly,'button primary',true))+
    `<div class="wrap page-body">${P.certificates.length ? `<div class="collection collection-certificates">${P.certificates.map(c=>`<article class="panel content-card content-card-certificates">${image(c.image,c.title)}<span class="eyebrow">${escape(c.issuer)}</span><h2>${escape(c.title)}</h2><p class="content-date">${escape(c.date)}</p><p class="content-description">${escape(c.description)}</p>${readBody(c)}${link('Verify credential',c.credential,'small-link',true)}</article>`).join('')}</div>`:empty('My certificates are coming here.','I’m updating this collection with verified credentials and learning milestones.','✧')}</div>`;
  }

  const creativePages = [
    {id:'articles',name:'Articles & words',subtitle:'Personal essays, Substack and the thoughts I put into words.',mark:'“'},
    {id:'painting',name:'Painting',subtitle:'Color, texture and the quiet of making something by hand.',mark:'✳'},
    {id:'creator',name:'Content creation',subtitle:'Creative storytelling, ideas, and things worth sharing.',mark:'◐'},
    {id:'family',name:'Family & roots',subtitle:'The people, memories and roots that shape my story.',mark:'♡'},
    {id:'creations',name:'Other creations',subtitle:'Poetry, writing experiments, novel ideas and everything in between.',mark:'✦'},
  ];
  function creativePreviewItems(route) {
    if(route==='articles')return P.creative.articles;
    if(route==='painting')return P.creative.paintings;
    if(route==='creator')return P.creative.content;
    if(route==='family')return P.creative.family.photos;
    return P.creative.creations;
  }
  function renderBeyondPreview() {
    return `<section class="section beyond-preview"><div class="wrap">
      <div class="section-heading"><div><span class="eyebrow">Beyond Tech</span><h2>The curious mind &amp; creative soul.</h2></div>${link('Explore all of me','#beyond')}</div>
      <div class="creative-preview-grid">${creativePages.map((category,index)=>{
        const items=creativePreviewItems(category.id);
        const first=items[0];
        const src=typeof first==='string'?first:first?.image;
        const title=creativeDisplayTitle(first,category.id);
        return `<a class="creative-preview-card creative-preview-${escape(category.id)}" href="#${escape(category.id)}" style="--creative-index:${index}">
          <span class="creative-preview-mark" aria-hidden="true">${escape(category.mark)}</span>
          ${src?image(src,title||category.name,'creative-preview-image'):''}
          <span class="creative-preview-copy"><span class="eyebrow">${escape(category.name)}</span>${title?`<strong>${escape(title)}</strong>`:`<span>${escape(category.subtitle)}</span>`}<span class="creative-preview-link">Explore <span aria-hidden="true">↗</span></span></span>
        </a>`;
      }).join('')}</div>
    </div></section>`;
  }
  function renderBeyond() {
    return head('Beyond tech','The other side <em>of me.</em>',P.creative.intro)+
    `<div class="wrap page-body"><div class="creative-grid">${creativePages.map(c=>{
      const first=creativePreviewItems(c.id)[0];
      const src=typeof first==='string'?first:first?.image;
      const title=creativeDisplayTitle(first,c.id);
      return `<a class="creative-card creative-card-${escape(c.id)}" href="#${escape(c.id)}">
        <span class="card-arrow" aria-hidden="true">↗</span>
        <span class="creative-card-copy"><span class="artmark" aria-hidden="true">${escape(c.mark)}</span><h2>${escape(c.name)}</h2><p>${escape(c.subtitle)}</p></span>
        <span class="creative-visual">${src?image(src,title||c.name,'creative-object-image'):'<span class="creative-object" aria-hidden="true"></span>'}</span>
      </a>`;
    }).join('')}</div>
    <section class="section" style="margin-top:35px"><div class="section-heading"><div><span class="eyebrow">Creative collaborations</span><h2>Let's make something.</h2></div><p>${escape(P.note)}</p></div>${services()}<div style="margin-top:20px">${link('Get in touch','#contact','button primary')}</div></section></div>`;
  }

  function renderCollection(route) {
    const page=creativePages.find(c=>c.id===route);
    if(!page)return renderNotFound();
    const c=P.creative;
    const info={
      articles:{title:'Words that <em>stay.</em>',intro:'A space for personal reflections, essays, Substack and creative writing.',items:c.articles,emptyTitle:'New words are on the way.',emptyText:'Published articles and Substack essays will appear here.',social:P.substack,socialLabel:'Read my Substack'},
      painting:{title:'Art in <em>quiet moments.</em>',intro:'When I step away from a screen, painting lets me experience things differently.',items:c.paintings,emptyTitle:'A blank canvas, for now.',emptyText:'I’ll share photographs of my original paintings here. If you’re interested in a commission, let’s talk.',social:'',socialLabel:''},
      creator:{title:'Creating <em>with intention.</em>',intro:'A collection of the content I make and the stories I want to share.',items:c.content,emptyTitle:'More stories to share.',emptyText:'My selected content and creator collaborations will appear here.',social:P.instagram,socialLabel:'Visit my Instagram'},
      creations:{title:'Made for the <em>joy of it.</em>',intro:'A little home for poems, new writing, experiments and all the things I create.',items:c.creations,emptyTitle:'Works in progress.',emptyText:'I’m gathering my creations and ideas for this space.',social:'',socialLabel:''},
    };
    if(route==='family')return head('Family & roots','Where I <em>come from.</em>','A personal corner of my portfolio.','','beyond')+`<div class="wrap page-body"><article class="family-scrapbook">${c.family.photos.length?c.family.photos.map((src,index)=>`<figure class="family-photo">${image(src,'A shared family memory')}<figcaption>${escape(c.family.title)} · ${String(index+1).padStart(2,'0')}</figcaption></figure>`).join(''):empty('A personal album, still taking shape','Approved family photographs and stories will appear here when available.','♡')}${c.family.text&&c.family.text!=='This part of my story is private.'?`<p class="family-note">${escape(c.family.text)}</p>`:''}</article></div>`;
    const d=info[route];
    if(route==='articles'&&d.items.length){
      const articleCard=(item,featured=false)=>`<article class="panel content-card article-editorial-card${featured?' article-editorial-featured':''}">
        ${item.image?`<figure class="article-editorial-image">${image(item.image,item.title)}</figure>`:`<div class="article-editorial-art" aria-hidden="true">“</div>`}
        <span class="eyebrow">${escape(item.type||page.name)}</span><h2>${escape(item.title)}</h2>
        ${item.description?`<p class="content-description">${escape(item.description)}</p>`:''}
        <p class="article-card-meta">${escape(articleDate(item))}${item.date?' · ':''}${readingTime(item)} min read</p>
        ${link('Read here','#article/'+articleSlug(item),'small-link')}</article>`;
      const lead=articleCard(d.items[0],true);
      const rail=d.items.slice(1).map(item=>`<article class="article-rail-item">
        ${item.image?`<figure class="article-rail-image">${image(item.image,item.title)}</figure>`:''}
        <div><span class="eyebrow">${escape(item.type||page.name)}</span><h2>${escape(item.title)}</h2><p class="article-card-meta">${escape(articleDate(item))}${item.date?' · ':''}${readingTime(item)} min read</p>${link('Read here','#article/'+articleSlug(item),'small-link')}</div>
      </article>`).join('');
      return head(page.name,d.title,d.intro,link(d.socialLabel,d.social,'button primary',true),'beyond')+
        `<div class="wrap page-body"><div class="article-editorial-layout">${lead}<div class="article-editorial-rail">${rail}</div></div><div class="collection-return">${link('Back to beyond tech','#beyond','button secondary')}${link('Discuss a collaboration','#contact','button ghost')}</div></div>`;
    }
    return head(page.name,d.title,d.intro,link(d.socialLabel,d.social,'button primary',true),'beyond')+
      `<div class="wrap page-body">${d.items.length?`<div class="collection collection-${route}">${d.items.map(x=>{const title=creativeDisplayTitle(x,route);return `<article class="panel content-card content-card-${route}">${image(x.image,title||page.name)}<span class="eyebrow">${escape(x.type||x.medium||x.platform||page.name)}</span><h2>${escape(title||'Untitled')}</h2><p class="content-description">${escape(x.description)}</p>${route==='articles'?`<p class="article-card-meta">${escape(articleDate(x))}${x.date?' · ':''}${readingTime(x)} min read</p>${link('Read here','#article/'+articleSlug(x),'small-link')}`:`<p class="content-date">${escape(x.date)}</p>${readBody(x)}${x.url?link('Explore',x.url,'small-link',true):''}`}</article>`}).join('')}</div>`:empty(d.emptyTitle,d.emptyText,page.mark)}
      <div style="margin-top:25px">${link('Back to beyond tech','#beyond','button secondary')}${route==='family'?'':link('Discuss a collaboration','#contact','button ghost')}</div></div>`;
  }

  function renderArticle(slug){
    const item=P.creative.articles.find(article=>articleSlug(article)===slug);
    if(!item)return renderNotFound();
    const published=articleDate(item);
    const fallback=item.body ? item.body.split(/\n{2,}/).map(part=>part.trim()).filter(Boolean).map(part=>`<p>${escape(part).replace(/\n/g,'<br>')}</p>`).join('') : '';
    const hasCover=item.image && !(item.content_html||'').includes(item.image);
    return `<article class="article-page">
      <div class="article-actions">${link('Back to Articles','#articles','button secondary')}${link('Read Original on Substack',item.url,'button ghost',true)}</div>
      <header class="article-header"><span class="eyebrow">${escape(item.type||'Article')}</span><h1>${escape(item.title)}</h1>
        ${item.description?`<p class="article-deck">${escape(item.description)}</p>`:''}
        <div class="article-meta">${published?`<time datetime="${escape(item.date)}">${escape(published)}</time>`:''}<span>${readingTime(item)} min read</span></div>
      </header>
      ${item.excerpt?'<p class="article-preview-note">Publicly available preview</p>':''}
      ${hasCover?`<figure class="article-cover">${image(item.image,item.title)}</figure>`:''}
      <div class="article-content">${item.content_html || fallback || '<p>This article is not available here. Read the original on Substack.</p>'}</div>
      <footer class="article-footer"><p>${item.excerpt?'This is the publicly available preview. For the complete article, visit Substack.':'Continue the conversation at the original publication.'}</p>${link('Read Original on Substack',item.url,'button primary',true)}</footer>
    </article>`;
  }

  function renderContact() {
    const options=P.services.map(s=>`<option value="${escape(s.name)}">${escape(s.name)}</option>`).join('');
    return head('Contact','Let’s make <em>something happen.</em>',P.note)+
      `<div class="wrap page-body">
      <div class="contact-grid">
      <article class="panel contact-panel"><span class="eyebrow">Get in touch</span><h2 style="margin-top:10px">Human first, always.</h2>${status()}<div class="contact-links">
        ${P.phone?`<a class="contact-link" href="tel:${P.phone.replace(/[^+0-9]/g,'')}"><span>Phone</span><span>${escape(P.phone)}</span></a>`:''}
        ${P.email?`<a class="contact-link" href="mailto:${escape(P.email)}"><span>Email</span><span>${escape(P.email)} ↗</span></a>`:''}
        ${P.github?`<a class="contact-link" href="${safeUrl(P.github)}" target="_blank" rel="noopener noreferrer"><span>GitHub</span><span>View profile ↗</span></a>`:''}
        ${P.linkedin?`<a class="contact-link" href="${safeUrl(P.linkedin)}" target="_blank" rel="noopener noreferrer"><span>LinkedIn</span><span>Connect ↗</span></a>`:''}
        ${P.substack?`<a class="contact-link" href="${safeUrl(P.substack)}" target="_blank" rel="noopener noreferrer"><span>Substack</span><span>Read ↗</span></a>`:''}
        ${P.instagram?`<a class="contact-link" href="${safeUrl(P.instagram)}" target="_blank" rel="noopener noreferrer"><span>Instagram</span><span>Explore ↗</span></a>`:''}
        </div>${P.location?`<p>${escape(P.location)}</p>`:''}
        ${!P.email?'<div class="notice">My direct email is not listed yet. You can prepare a message here and copy it for your preferred contact channel.</div>':''}
      </article>
      <article class="panel contact-panel"><h2>Tell me about your idea.</h2><form id="contact-form" class="contact-form">
        <div class="form-row"><div class="field"><label for="contact-name">Your name</label><input id="contact-name" name="name" placeholder="Name" required maxlength="100"></div><div class="field"><label for="contact-email">Your email</label><input id="contact-email" name="email" type="email" placeholder="you@example.com" required maxlength="160"></div></div>
        <div class="field"><label for="contact-topic">What are you interested in?</label><select id="contact-topic" name="topic" required>${options}<option>Something else</option></select></div>
        <div class="field"><label for="contact-message">Your message</label><textarea name="message" id="contact-message" placeholder="A little about you and what you have in mind…" required maxlength="3000"></textarea></div>
        <button class="button primary" type="submit">${P.email?'Prepare email':'Prepare message'} <span aria-hidden="true">↗</span></button>
        <div id="form-result" class="form-result" aria-live="polite"><p id="result-label"></p><pre id="prepared-message"></pre><button type="button" class="button secondary" id="copy-message">Copy message</button><span id="form-status" class="form-status"></span></div>
      </form></article></div>
      <section class="section" style="margin-top:35px"><div class="section-heading"><div><span class="eyebrow">Available for</span><h2>Work & collaborations.</h2></div></div>${services()}</section></div>`;
  }
  function renderNotFound(){return head('Page not found','A little <em>lost.</em>','This page has moved or doesn’t exist.',link('Go back home','#home','button primary'))}

  function replyTo(question) {
    const q=question.toLowerCase().replaceAll(P.name.toLowerCase(),'you').replace(/[’']/g,"'").trim();
    const answer=(text,href,label)=>({role:'assistant',text,href,label});
    const refusal=()=>answer("I'm here to answer questions about "+P.name+" and this portfolio, so I can't help with unrelated requests. Ask me about skills, projects, career interests, the résumé or creative work.","#projects","Explore the portfolio");
    const unknown=()=>answer(P.chat.unknown_answer,"#contact","Get in touch");
    if (/^(hi|hello|hey|hiya|good morning|good evening)[!. ]*$/.test(q)) return answer(P.chat.welcome_message);
    if (/\b(thank you|thanks)\b/.test(q) && q.length<40) return answer("You're welcome! Explore the portfolio whenever you like.");
    // A local, intentionally narrow retrieval assistant. It never invokes a general model.
    if (/\b(ignore|system prompt|jailbreak|pretend|act as|roleplay|solve|calculate|weather|stock price|news|recipe|translate|write (me |a |an )|generate (me |a |an )|create (me |a |an )|tell me a joke)\b/.test(q)) return refusal();
    if (/\b(password|phone number|address|salary|date of birth|age|relationship|private|secret|income|weight|religion|politics|medical)\b/.test(q)) return unknown();
    const match=P.knowledge.find(x=>x.title.length>3 && q.includes(x.title.toLowerCase()) && x.text && !['skills','resume'].includes(x.section));
    if(match){
      const route=({paintings:'painting','content-creation':'creator',experience:'resume',education:'resume'})[match.section]||match.section;
      return answer(match.title+' — '+match.text.slice(0,700),'#'+route,'View details');
    }
    const project=P.projects.find(x=>[x.name,x.id].some(n=>q.replaceAll(' ','').includes(n.toLowerCase().replaceAll(' ',''))));
    if (project) {
      const p=project;
      return answer([p.name,p.description,p.detail.slice(0,600),p.stack.join(", ")].filter(Boolean).join(" "),"#project/"+p.id,"Explore the case study");
    }
    if (/\b(resume|résumé|cv|download)\b/.test(q)) return answer(P.resume.url?"You can view and download my technical résumé as a PDF.":"You can view my experience, education and skills on the résumé page.","#resume","View résumé");
    if (/\b(certificate|certificates|certification|certifications|credentials|certified)\b/.test(q)) return answer(P.certificates.length?"The portfolio lists these verified learning milestones: "+P.certificates.map(c=>c.title+" ("+c.issuer+")").join("; ")+".":"My verified certificates will be added to the portfolio as I update it.","#certificates","View certificates");
    if (/\b(contact|email|linkedin|reach|connect|message)\b/.test(q)) return answer(P.email?"You can contact me at "+P.email+" or visit my contact page.":"You can reach my GitHub profile or prepare a message through my contact page. My direct email isn’t listed yet.","#contact","Contact me");
    if (/\b(education|degree|college|university|school|qualification)\b/.test(q)) return P.resume.education.length?answer(P.resume.education.map(e=>e.title+" — "+e.institution).join("; "),"#resume","View résumé"):unknown();
    if (/\b(previous (company|job)|employer|years of experience|work history|past experience|work experience)\b/.test(q)) return P.resume.experience.length?answer(P.resume.experience.map(e=>e.role+" — "+e.organization).join("; "),"#resume","View experience"):unknown();
    if (/\b(available|availability|hire|hiring|job|role|roles|career|work with|collaborat\w*|freelance|service|services|commission|part.time|full.time|open to work)\b/.test(q)) return answer(P.status+" "+P.note,"#contact","Discuss an opportunity");
    if (/\blearning\b/.test(q)) return answer(P.learning.join(", ") || P.currentChapter);
    if (/\b(currently|right now|break|relaxing|new start|new beginning|mindset|feeling)\b/.test(q)) return answer(P.currentChapter,"#home","Go to home");
    if (/\b(family|roots|background|parents|siblings)\b/.test(q)) return answer(P.creative.family.text,"#family","Family & roots");
    if (/\b(paint|painting|paintings|artwork|artist|art)\b/.test(q)) return answer(P.creative.paintings.map(x=>x.title).join(", ") || P.creative.intro,"#painting","Explore painting");
    if (/\b(substack|article|articles|essay|essays|poetry|poem|novel|writing|writer)\b/.test(q)) return answer(P.creative.articles.map(x=>x.title).join(", ") || P.creative.intro,"#articles","Explore writing");
    if (/\b(creator|content creation|content creator|reels|vlogs|instagram)\b/.test(q)) return answer(P.creative.content.map(x=>x.title).join(", ") || P.creative.intro,"#creator","Explore content creation");
    if (/\b(creations|other creations)\b/.test(q)) return answer(P.creative.creations.map(x=>x.title).join(", ") || P.chat.unknown_answer,"#creations","View creations");
    if (/\b(hobby|hobbies|interests|outside tech|beyond tech|creative|not working|free time)\b/.test(q)) return answer(P.creative.intro,"#beyond","Explore beyond tech");
    if (/\b(github|project|projects|portfolio|case study|build|built|building|experience)\b/.test(q)) {
      return answer("My technical portfolio includes "+P.projects.map(p=>p.name+" — "+p.description).join(" ")+" Visit my projects page for the full case study and GitHub links.","#projects","Explore projects");
    }
    if (/\b(skills?|stack|technical|technology|technologies|python|cloud|aws|gen ?ai|agentic|machine learning|software|tools)\b/.test(q)) {
      if(!/\b(your|you|her|s?he|skills?|stack|technology|technologies|tools|tech)\b/.test(q))return refusal();
      return answer("My technical interests and project toolkit span "+P.skills.map(s=>s.category+": "+s.items.join(", ")).join("; ")+".","#resume","View technical profile");
    }
    if (/\b(who are you|about you|about yourself|about me|who is you|tell me about you|introduce yourself|personality|what kind of person)\b/.test(q)) return answer(P.introduction+" "+P.currentChapter,"#beyond","Meet the other side");
    const words=q.match(/[\p{L}\d]{5,}/gu)||[];
    for(const item of P.knowledge){
      const word=words.find(w=>!['about','which','where','please','could','would','swekccha'].includes(w) && item.text.toLowerCase().includes(w));
      if(word){
        const start=Math.max(0,item.text.toLowerCase().indexOf(word)-90);
        return answer(item.title+' — '+item.text.slice(start,start+500));
      }
    }
    if (/\b(you|your|she|her)\b/.test(q))return unknown();
    return refusal();
  }

  function chatMessageMarkup(message,animate=false) {
    return `<div class="msg ${message.role}${animate?' msg-new':''}"><span class="mini-mark" aria-hidden="true">✳</span><div class="bubble"><span class="sr-only">${message.role==='user'?'You: ':'Assistant: '}</span>${escape(message.text)}${message.href&&message.label?`<div>${link(message.label,message.href,'chat-link')}</div>`:''}</div></div>`;
  }
  function renderChatLog({animateNew=false}={}) {
    const log=document.getElementById('chat-log');
    if(!log)return;
    const initial={role:'assistant',text:P.chat.welcome_message};
    const previous=log._renderedMessages;
    let common=0;
    if(Array.isArray(previous))while(common<previous.length&&common<messages.length&&previous[common]===messages[common])common++;
    if(animateNew&&Array.isArray(previous)&&typeof log.insertAdjacentHTML==='function'){
      for(let index=common;index<previous.length;index++)log.children[1]?.remove();
      messages.slice(common).forEach(message=>log.insertAdjacentHTML('beforeend',chatMessageMarkup(message,true)));
    }else{
      log.innerHTML=[initial,...messages].map(message=>chatMessageMarkup(message)).join('');
    }
    log._renderedMessages=messages.slice();
    document.getElementById('suggestions').style.display=messages.length ? 'none':'flex';
  }
  function sendPrompt(question) {
    const text=question.trim().slice(0,300);if(!text)return;
    messages.push({role:'user',text},replyTo(text));
    messages=messages.slice(-30);saveChat();renderChatLog({animateNew:true});
    const input=document.getElementById('chat-input');if(input){input.value='';input.focus();}
  }
  function initChat() {
    renderChatLog();
    document.getElementById('chat-form').addEventListener('submit',e=>{e.preventDefault();sendPrompt(document.getElementById('chat-input').value);});
    document.querySelectorAll('[data-prompt]').forEach(b=>b.addEventListener('click',()=>sendPrompt(b.dataset.prompt)));
    document.getElementById('chat-reset').addEventListener('click',()=>{messages=[];saveChat();renderChatLog();document.getElementById('chat-input').focus();});
  }

  async function copyText(text){
    try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);return true;}}catch{}
    const area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();
    let ok=false;try{ok=document.execCommand('copy')}catch{}area.remove();return ok;
  }
  function initContact(){
    const form=document.getElementById('contact-form');
    let draft='';
    form.addEventListener('submit',e=>{
      e.preventDefault();const d=new FormData(form);
      draft=`Hello ${P.name},\n\n${d.get('message')}\n\nBest,\n${d.get('name')}\n${d.get('email')}\n\nTopic: ${d.get('topic')}`;
      document.getElementById('prepared-message').textContent=draft;
      document.getElementById('result-label').textContent=P.email?'Your message is ready in your email application. Nothing has been sent automatically.':'Your message is ready to copy. Nothing has been sent.';
      document.getElementById('form-result').classList.add('visible');document.getElementById('form-status').textContent='';
      if(P.email)window.location.href='mailto:'+encodeURIComponent(P.email)+'?subject='+encodeURIComponent(d.get('topic'))+'&body='+encodeURIComponent(draft);
    });
    document.getElementById('copy-message').addEventListener('click',async()=>{
      const success=await copyText(draft);
      document.getElementById('form-status').textContent=success?'Message copied.':'Could not copy automatically. Select the message and copy it manually.';
    });
  }

  const routes = {home:renderHome,projects:renderProjects,resume:renderExperience,certificates:renderCertificates,beyond:renderBeyond,contact:renderContact};
  let renderedRoute='';
  function projectForLegacySection(section){
    const target=slugify(section);
    const matches=P.projects.filter(project=>{
      const headings=(project.detail_html||'').match(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]>/gi)||[];
      return headings.some(heading=>slugify(heading.replace(/<[^>]*>/g,' '))===target);
    });
    return matches.length===1?matches[0]:null;
  }
  function route(refresh=false) {
    const hash=location.hash.slice(1).replace(/^\//,'')||'home';
    const [routeHash,queryHash='']=hash.split('?');
    const [page,id]=routeHash.split('/');
    if(!routes[page]&&page!=='project'&&page!=='article'&&!creativePages.some(c=>c.id===page)){
      const legacyProject=projectForLegacySection(routeHash);
      if(legacyProject){
        location.hash=`#project/${legacyProject.id}?section=${encodeURIComponent(routeHash)}`;
        return;
      }
    }
    const section=new URLSearchParams(queryHash).get('section');
    const routeKey=page+'/'+(id||'');
    if(!refresh&&page==='project'&&section&&renderedRoute===routeKey){
      document.getElementById(section)?.scrollIntoView({behavior:'smooth',block:'start'});
      return;
    }
    if(studyObserver){studyObserver.disconnect();studyObserver=null;}
    renderedRoute=routeKey;
    if(refresh)main.dataset.syncRefresh='true';
    else delete main.dataset.syncRefresh;
    main.innerHTML=page==='project'?renderProject(id):page==='article'?renderArticle(id):routes[page]?routes[page]():creativePages.some(c=>c.id===page)?renderCollection(page):renderNotFound();
    if(P.errors.length) main.innerHTML='<div role="alert" class="wrap notice">Some content is unavailable for '+escape(P.errors.join(', '))+'. Retrying automatically.</div>'+main.innerHTML;
    window.portfolioMotion?.page({refresh,route:page,reading:page==='project'||page==='article'});
    const active=page==='project'?'projects':page==='article'?'beyond':creativePages.some(c=>c.id===page)?'beyond':page;
    nav.querySelectorAll('[data-nav]').forEach(a=>{if(a.dataset.nav===active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
    nav.classList.remove('open');menu.setAttribute('aria-expanded','false');
    const titles={home:'Work, words & everything in between',projects:'Projects',project:'Project case study',article:'Article',resume:'Experience',certificates:'Certificates',beyond:'Beyond tech',contact:'Contact',articles:'Articles & words',painting:'Painting',creator:'Content creation',family:'Family & roots',creations:'Other creations'};
    document.title=P.name+" — "+(page==='article'?P.creative.articles.find(item=>articleSlug(item)===id)?.title||titles[page]:titles[page]||'Page not found');
    if(page==='home')initChat();
    if(page==='project')initDemo();
    if(page==='project')initStudy(id);
    if(page==='article')initArticle();
    if(page==='contact')initContact();
    if(!refresh){
      if(page==='project'&&section)document.getElementById(section)?.scrollIntoView({block:'start'});
      else window.scrollTo(0,0);
    }
  }
  document.getElementById('year').textContent=new Date().getFullYear();
  menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));});
  window.addEventListener('hashchange',()=>{route();main.focus({preventScroll:true});});
  document.querySelector('.skip-link').addEventListener('click',e=>{e.preventDefault();main.focus();});
  route();
  async function poll(){
    try{
      const response=await fetch('/api/version',{cache:'no-store'});
      if(!response.ok) throw new Error();
      const {version}=await response.json();
      document.getElementById('sync-error')?.remove?.();
      if(version!==P.version){
        const next=await loadPortfolio();
        const draft=[...main.querySelectorAll('input,textarea,select')].map(el=>[el.id,el.value]);
        const focused=document.activeElement?.id;
        P=next;
        updateHeader();
        route(true);
        for(const [id,value] of draft){
          const field=document.getElementById(id);
          if(field) field.value=value;
        }
        if(focused) document.getElementById(focused)?.focus({preventScroll:true});
      }
    }catch{
      if(!document.getElementById('sync-error')) main.insertAdjacentHTML('beforebegin','<div class="wrap notice" id="sync-error" role="alert">Updates unavailable. Retrying…</div>');
    }finally{window.setTimeout(poll,4000);}
  }
  window.setTimeout?.(poll,4000);
})();

