// Every carousel of a list drawn again from its story, the picture from the last commit's first card. node redraw.mjs <edition> [post…]
import { execFileSync } from 'node:child_process'; import { writeFileSync, mkdirSync } from 'node:fs';
const R=new URL('../..', import.meta.url).pathname.replace(/\/$/, ''); process.chdir(R); const [id,...only]=process.argv.slice(2);
const { load, saveInPlace } = await import(R+'/automation/lib/edition.mjs'); const { serve, drawPost, renderOptions } = await import(R+'/automation/render.mjs');
const e = await load(R, id); const { server, port } = await serve(R); const opts = renderOptions(); let n=0;
const jobs=[]; for (const s of e.sections) { const u=s.stories.filter(x=>x.usable!==false); for (const p of s.posts.filter(p=>p.kind==='carousel')) { if (only.length && !only.includes(p.id)) continue; jobs.push({s,p,st:u.find(x=>(x.display||x.headline)===p.story),i:u.findIndex(x=>(x.display||x.headline)===p.story)+1}); } }
await Promise.all(Array.from({length:3},async()=>{ while(jobs.length){ const {s,p,st,i}=jobs.shift(); if(!st||p.id!==`${s.id}-${i}`) throw new Error('lost '+p.id);
  if (st.photo) { const raw=execFileSync('git',['show',`HEAD:data/editions/${id}/${s.id}/${i}/slide-1.jpg`],{maxBuffer:1<<26}); mkdirSync(`work/photos/${s.id}`,{recursive:true}); const f=`work/photos/${s.id}/re-${id}-${p.id}`; writeFileSync(f+'.raw.jpg',raw); execFileSync('ffmpeg',['-y','-loglevel','error','-i',f+'.raw.jpg','-vf','crop=1080:756:0:0','-q:v','2',f+'.jpg']); st.photo={...st.photo,path:f+'.jpg'}; }
  const log=console.log; await drawPost(e,s,st,i,{port,opts}); n++; } }));
server.close(); await saveInPlace(R,e); execFileSync(process.execPath,['automation/caption.mjs','--all','--edition',id,'--in-place'],{stdio:'ignore'}); console.log(n,'drawn again');
