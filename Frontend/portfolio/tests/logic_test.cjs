// Zero-dependency logic / route smoke tests. No real browser required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname,'..');
class El {
  constructor(){this.innerHTML='';this.textContent='';this.value='';this.handlers={};this.style={};this.attrs={};this.dataset={};this.scrollCount=0;this.classList={add(){},remove(){},toggle(){return true;}};}
  addEventListener(k,v){this.handlers[k]=v;}
  setAttribute(k,v){this.attrs[k]=v;}
  removeAttribute(k){delete this.attrs[k];}
  querySelectorAll(){return [];}
  scrollIntoView(){this.scrollCount++;}
  focus(){}
}
const els = new Map();
const get = id => {if(!els.has(id))els.set(id,new El());return els.get(id);};
const prompts=['What do you build?','Are you open to work?','What are your skills?','What about life beyond tech?'].map(prompt=>{let e=new El();e.dataset.prompt=prompt;return e;});
const navLinks = ['home','projects','resume','certificates','beyond','contact'].map(n=>{let e=new El();e.dataset.nav=n;return e;});
get('main-nav').querySelectorAll=()=>navLinks;
const doc={getElementById:get,querySelector:()=>get('skip'),querySelectorAll:s=>s==='[data-prompt]'?prompts:s==='[data-github]'?[get('github')]:[],title:''};
const storage={};
const loc={hash:'#home'};
const handlers={};
const win={location:loc,scrollTo(){},setTimeout(fn){handlers.poll=fn;},addEventListener(k,v){handlers[k]=v}};
const ctx = vm.createContext({window:win,document:doc,location:loc,URLSearchParams,
 sessionStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},
 navigator:{},FormData:class{get(k){return {name:'Visitor',email:'test@example.com',topic:'Technical roles',message:'Hello'}[k];}},
 console});

(async()=>{
  const base=process.env.PORTFOLIO_URL || 'http://127.0.0.1:8000';
  ctx.fetch=path=>fetch(base+path);
  vm.runInContext(fs.readFileSync(path.join(root,'profile.js'),'utf8'),ctx);
  const data=await ctx.loadPortfolio();
  assert.equal(data.errors.length,0);
  assert.ok(data.skills.every(skill=>skill.category.trim().toLowerCase()!=='resume'));
  assert.match(fs.readFileSync(path.join(root,'index.html'),'utf8'),/<a href="#resume" data-nav="resume">Experience<\/a>/);
  assert.match(fs.readFileSync(path.join(root,'index.html'),'utf8'),/href="motion\.css\?v=/);
  assert.match(fs.readFileSync(path.join(root,'index.html'),'utf8'),/src="motion\.js\?v=/);
  await vm.runInContext(fs.readFileSync(path.join(root,'app.js'),'utf8'),ctx);
  const send=q=>{get('chat-input').value=q;get('chat-form').handlers.submit({preventDefault(){}});return get('chat-log').innerHTML;};
  assert.match(send('What do you build?'),/Explore projects/);
  assert.match(send('Are you open to work?'),/Discuss an opportunity/);
  assert.match(send('Tell me the weather'),/unrelated requests/);
  assert.match(send('What is your private address?'),/Get in touch/);
  assert.match(send('What do you do beyond tech?'),/Explore beyond tech/);
  assert.match(send('Show your resume'),/View résumé/);
  get('chat-reset').handlers.click();
  assert.equal(JSON.parse(storage['portfolio-chat-v2']).length,0);
  const articleSlugs=data.creative.articles.map(article=>{
    const source=article.slug || (article.url ? new URL(article.url).pathname.split('/').filter(Boolean).pop() : article.title);
    return String(source).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  });
  for(const route of ['home','projects','resume','certificates','beyond','articles','painting','creator','family','creations','contact',...data.projects.map(p=>'project/'+p.id),...articleSlugs.map(slug=>'article/'+slug)]){
    loc.hash='#'+route;handlers.hashchange();
    const html=get('main').innerHTML;
    assert.equal((html.match(/<h1>/g)||[]).length,1,route);
    assert.doesNotMatch(html,/Page not found|undefined/);
    if(route==='resume'){
      assert.equal((html.match(/class="resume-pdf-frame"/g)||[]).length,Number(Boolean(data.resume.url)));
      if(data.resume.url)assert.ok(html.includes(data.resume.url));
    }
    if(route.startsWith('project/'))assert.match(html,/View GitHub Repository/);
    if(route.startsWith('article/')){
      assert.match(html,/class="article-page"/);
      assert.match(html,/Read Original on Substack/);
      assert.doesNotMatch(html,/<summary>Read here<\/summary>/);
    }
  }
  loc.hash='#home';handlers.hashchange();
  const homeMarkup=get('main').innerHTML;
  const preview=homeMarkup.match(/<section class="section experience-preview">[\s\S]*?<\/section>/);
  assert.ok(preview,'homepage experience preview should be present when experience data exists');
  assert.doesNotMatch(preview[0],/\b300\+/);
  assert.match(preview[0],/Explore my experience/);
  if(data.resume.experience.length)assert.ok(preview[0].includes(data.resume.experience[0].organization));
  if(data.projects.length){
    assert.match(homeMarkup,/class="home-project-grid"/);
    assert.equal((homeMarkup.match(/class="panel home-project-card"/g)||[]).length,Math.min(3,data.projects.length));
  }
  assert.match(homeMarkup,/class="creative-preview-grid"/);
  assert.ok(homeMarkup.indexOf('experience-preview')<homeMarkup.indexOf('home-project-grid'));
  assert.ok(homeMarkup.indexOf('home-project-grid')<homeMarkup.indexOf('skills-grid'));
  assert.ok(homeMarkup.indexOf('skills-grid')<homeMarkup.indexOf('beyond-preview'));
  loc.hash='#beyond';handlers.hashchange();
  assert.match(get('main').innerHTML,/creative-card-articles/);
  assert.match(get('main').innerHTML,/creative-card-painting/);
  loc.hash='#painting';handlers.hashchange();
  if(data.creative.paintings.some(item=>/^WhatsApp Image\b/i.test(item.title||''))){
    assert.match(get('main').innerHTML,/<h2>Untitled<\/h2>/);
    assert.doesNotMatch(get('main').innerHTML,/<h2>WhatsApp Image\b/);
  }
  loc.hash='#resume';handlers.hashchange();
  const experienceMarkup=get('main').innerHTML;
  assert.match(experienceMarkup,/My technical <em>journey\.<\/em>/);
  assert.match(experienceMarkup,/Career timeline/);
  assert.match(experienceMarkup,/Featured projects\./);
  assert.match(experienceMarkup,/Download résumé/);
  assert.doesNotMatch(experienceMarkup,/\b300\+/);
  assert.ok((experienceMarkup.match(/class="career-track career-track-detail"/g)||[]).length>0);
  for(const category of ['Cloud Engineering and Modernization','Generative AI and RAG','Agentic AI and MCP','Backend and Software Engineering','DevOps and Infrastructure Automation','AI Security, Evaluation and Optimization']){
    assert.ok(experienceMarkup.includes(category),`missing experience category: ${category}`);
  }
  const careerCards=experienceMarkup.match(/<details class="career-track career-track-detail"[\s\S]*?<\/details>/g)||[];
  const backendCard=careerCards.find(card=>card.includes('Backend and Software Engineering'));
  const cloudCard=careerCards.find(card=>card.includes('Cloud Engineering and Modernization'));
  assert.match(backendCard,/career-track-icon[^>]*>&lt;\/&gt;/);
  const cloudTags=[...cloudCard.matchAll(/<span class="tag">([^<]*)<\/span>/g)].map(match=>match[1]);
  assert.equal(cloudTags.filter(tag=>/Fargate/i.test(tag)).length,1);
  if(data.resume.experience.length){
    assert.match(experienceMarkup,new RegExp(data.resume.experience[0].organization));
    assert.ok(experienceMarkup.includes(`At ${data.resume.experience[0].organization},`));
  }
  assert.equal((experienceMarkup.match(/class="resume-pdf-frame"/g)||[]).length,Number(Boolean(data.resume.url)));
  const projectRoute='project/'+data.projects[0].id;
  loc.hash='#'+projectRoute;handlers.hashchange();
  const projectMarkup=get('main').innerHTML;
  loc.hash='#'+projectRoute+'?section=the-apnasathi-look-feel';handlers.hashchange();
  assert.equal(get('main').innerHTML,projectMarkup);
  assert.equal(get('the-apnasathi-look-feel').scrollCount,1);
  const legacyProject=data.projects.find(project=>/The ApnaSathi look &(?:amp;)? feel/i.test(project.detail_html||''));
  if(legacyProject){
    loc.hash='#the-apnasathi-look-feel';handlers.hashchange();
    handlers.hashchange();
    assert.match(get('main').innerHTML,/id="project-readme"/);
    assert.equal(loc.hash,'#project/'+legacyProject.id+'?section=the-apnasathi-look-feel');
  }
  loc.hash='#articles';handlers.hashchange();
  assert.match(get('main').innerHTML,/href="#article\//);
  assert.doesNotMatch(get('main').innerHTML,/<summary>Read here<\/summary>/);
  assert.match(get('main').innerHTML,/article-editorial-layout/);
  assert.equal((get('main').innerHTML.match(/class="article-rail-item"/g)||[]).length,Math.max(0,data.creative.articles.length-1));
  loc.hash='#contact';handlers.hashchange();
  get('contact-form').handlers.submit({preventDefault(){}});
  assert.match(get('prepared-message').textContent,/Hello/);
  assert.match(get('result-label').textContent,/Nothing has been sent/);
  loc.hash='#unavailable';handlers.hashchange();assert.match(get('main').innerHTML,/Page not found/);
  const snapshot=await (await ctx.fetch('/api/snapshot')).json();
  ctx.fetch=async path=>({ok:true,json:async()=>path==='/api/version'?{version:snapshot.version}:snapshot});
  loc.hash='#painting';handlers.hashchange();
  snapshot.version='added';
  snapshot.sections.paintings.push({title:'Ochre ridge'});
  snapshot.knowledge.push({section:'paintings',title:'Ochre ridge',text:'A test caption'});
  await handlers.poll();
  assert.equal(get('main').dataset.syncRefresh,'true');
  assert.match(get('main').innerHTML,/Ochre ridge/);
  loc.hash='#home';handlers.hashchange();
  assert.equal(get('main').dataset.syncRefresh,undefined);
  assert.match(send('Tell me about Ochre ridge'),/A test caption/);
  snapshot.version='removed';
  snapshot.sections.paintings.pop();
  snapshot.knowledge.pop();
  await handlers.poll();
  get('chat-reset').handlers.click();
  assert.doesNotMatch(send('Tell me about Ochre ridge'),/A test caption/);
  loc.hash='#painting';handlers.hashchange();
  assert.doesNotMatch(get('main').innerHTML,/Ochre ridge/);
  console.log('PASS: API data, routes, chat, project dialogs and contact draft.');
})().catch(error=>{console.error(error);process.exitCode=1;});
