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
  assert.match(get('main').innerHTML,/Ochre ridge/);
  loc.hash='#home';handlers.hashchange();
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
