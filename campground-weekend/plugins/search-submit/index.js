// Netlify local build plugin. Only stage public pages from the published sitemap.
// Cache the accepted snapshot separately from this build's in-memory candidate.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const {origin, key} = require('./site.json');
const state = '.netlify/search/'+key+'.json';
const pending = '.netlify/search/candidate-'+key+'.json';
const production = () => process.env.CONTEXT === 'production' && process.env.PUBLIC_LAUNCH_ENABLED === 'true' &&
  new URL(process.env.URL || origin).hostname === new URL(origin).hostname;
const read = file => fs.readFileSync(file,'utf8');
const save = (file,value) => {
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,JSON.stringify(value));
};
exports.onPostBuild = async ({constants,utils}) => {
  if(!production()) return;
  try {
    fs.rmSync(pending,{force:true});
    const dir = constants.PUBLISH_DIR;
    const xml = read(path.join(dir,'sitemap.xml'));
    const current = {};
    for(const match of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)){
      const u = new URL(match[1].replaceAll('&amp;','&'));
      if(u.origin!==origin || u.search || u.hash || u.username || u.password) continue;
      const base=path.join(dir,u.pathname);
      const file=[base,base+'.html',path.join(base,'index.html')].find(f=>fs.statSync(f,{throwIfNoEntry:false})?.isFile());
      if(!file || !file.endsWith('.html')) continue;
      const html=read(file);
      const head=html.split(/<\/head>/i)[0];
      if(/<meta\b[^>]*(?:noindex|http-equiv=["']refresh)/i.test(head)) continue;
      const tag=head.match(/<link\b[^>]*rel=["']canonical["'][^>]*>/i)?.[0];
      const canonical=tag?.match(/href=["']([^"']+)["']/i)?.[1];
      if(canonical && new URL(canonical,origin).href!==u.href) continue;
      const main=html.match(/<main\b[\s\S]*?<\/main>/i)?.[0]||html;
      const content=[head.match(/<title>.*?<\/title>/i)?.[0], head.match(/<meta\b[^>]*name=["']description["'][^>]*>/i)?.[0],
         ...Array.from(head.matchAll(/<script[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi),m=>m[0]),
        main.replace(/<script\b[\s\S]*?<\/script>/gi,'')].join('\n');
      current[u.href]=createHash('sha256').update(content).digest('hex');
    }
    if(!Object.keys(current).length) throw Error('No eligible sitemap pages');
    fs.writeFileSync(path.join(dir,key+'.txt'),key);
    const prior=await utils.cache.restore(state)&&fs.existsSync(state)?JSON.parse(read(state)):{};
    const urls=Object.keys(current).filter(url=>current[url]!==prior[url]);
    save(pending,{current,urls});
    console.log('IndexNow: eligible',Object.keys(current).length,'changed',urls.length);
  }catch(error){console.warn('IndexNow staging skipped:',error.message)}
};
exports.onSuccess=async ({utils})=>{
  if(!production()||!fs.existsSync(pending)) return;
  try{
    const {current,urls}=JSON.parse(read(pending));
    const keyLocation=origin+'/'+key+'.txt';
    if(urls.length){
      const check=await fetch(keyLocation,{redirect:'error',signal:AbortSignal.timeout(12000)});
      if(!check.ok||(await check.text()).trim()!==key)throw Error('Live key not ready');
    }
    for(let start=0;start<urls.length;start+=10000){
      const urlList=urls.slice(start,start+10000);
      const res=await fetch('https://api.indexnow.org/indexnow',{method:'POST',signal:AbortSignal.timeout(20000),
        headers:{'Content-Type':'application/json; charset=utf-8'},
        body:JSON.stringify({host:new URL(origin).hostname,key,keyLocation,urlList})});
      console.log('IndexNow:',urlList.length,'URLs, HTTP',res.status);
      if(![200,202].includes(res.status))throw Error('Submission rejected');
    }
    save(state,current);
    await utils.cache.save(state);
    fs.rmSync(pending,{force:true});
  }catch(error){console.warn('IndexNow: retry on next production deploy:',error.message)}
};
