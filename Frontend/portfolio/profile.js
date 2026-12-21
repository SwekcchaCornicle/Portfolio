async function loadPortfolio() {
  const sections = ['personal-info','contact','experience','education','skills','resume',
    'projects','articles','paintings','certificates','content-creation','creations','family'];
  const response = await fetch('/api/snapshot', {cache:'no-store'});
  if (!response.ok) throw new Error('Unavailable');
  const {sections:data, errors, version, knowledge} = await response.json();
  const [info,contact,experience,education,skills,resume,projects,articles,paintings,
    certificates,content,creations,family] = sections.map(key=>data[key]);
  if (!info) throw new Error('Profile unavailable');
  const id = info.identity;
  const period = e => [e.start_date,e.end_date || 'Present'].join(' – ');
  return {
    version, knowledge, errors, name:id.display_name, tagline:id.professional_title, headline:id.headline,
    introduction:id.introduction, currentChapter:id.current_chapter, location:id.location,
    photo:info.photo, photoAlt:info.photo_alt, status:info.availability, chat:info.chat,
    learning:info.personal.currently_learning,
    services:info.services.map(s=>({...s,name:s.title})),
    github:contact?.github_url, email:contact?.public_email, phone:contact?.public_phone,
    linkedin:contact?.linkedin_url, substack:contact?.substack_url, instagram:contact?.instagram_url,
    credly:contact?.credly_certifications_url, note:contact?.contact_note || '',
    resume:{...resume,
      experience:(experience || []).map(e=>({...e,organization:e.company,period:period(e)})),
      education:(education || []).map(e=>({...e,title:e.degree,period:period(e)}))},
    skills:Object.entries(skills || {}).filter(([key])=>key.trim().toLowerCase()!=='resume').map(([key,items])=>({
      category:({ai_genai:'AI & GenAI',devops:'DevOps'})[key] || key.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase()),items})),
    projects:projects || [], certificates:certificates || [],
    creative:{intro:info.personal.about_me, articles:articles || [], paintings:paintings || [],
      content:content || [], creations:creations || [],
      family:{photos:family?.photos || [],title:'Family & roots',text:family?.text || 'This part of my story is private.'}}
  };
}
