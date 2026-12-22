const ROOT=new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const { load } = await import(ROOT+'/automation/lib/edition.mjs');
const RV = await import(ROOT+'/automation/lib/revise.mjs');
const [id,...posts]=process.argv.slice(2);
const e=await load(ROOT,id);
for(const p of posts){const {story}=RV.find(e,p);
console.log('==',p,'|',story.headline);
for(const v of story.framing?.versions||[]) console.log('  H',v.used?'*':' ',v.source,'—',v.title);
(story.details||[]).forEach((l,i)=>console.log('  d:'+i,l.slice(0,170)));
((story.more||[])[0]||[]).forEach((l,i)=>console.log('  m:'+i,l.slice(0,170)));
((story.more||[])[1]||[]).forEach((l,i)=>console.log('  n:'+i,l.slice(0,170)));
if(story.ours) console.log('  OURS',story.ours);}
