import {initializeAdConsent} from './ad-consent.mjs';
import {analyticsPolicy, type AnalyticsChoice} from './analytics-policy';
import { estimate, type Costs } from './planner';
type Camp={slug:string;name:string;description:string;region:string;county:string|null;aliases:string[];petPolicy:string|null;types:Record<string,boolean|null>;amenities:Record<string,boolean|null>;coordinates:{lat:number;lon:number}|null;officialUrl:string;operatorType:'public'|'private'};
const $=<T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s);
const $$=<T extends HTMLElement=HTMLElement>(s:string)=>Array.from(document.querySelectorAll<T>(s));
const memory=new Map<string,unknown>();
const storage={get<T>(key:string,fallback:T):T{try{const raw=localStorage.getItem('cw:'+key);return raw?JSON.parse(raw):fallback;}catch{return (memory.get(key) as T)||fallback;}},set(key:string,value:unknown){memory.set(key,value);try{localStorage.setItem('cw:'+key,JSON.stringify(value));}catch{const s=$('#storage-status');if(s)s.textContent='Browser storage is unavailable. Changes last only on this page; reading and planning still work.';}}};
let saves=storage.get<string[]>('saved',[]);if(!Array.isArray(saves))saves=[];
function updateSaves(){
 $$<HTMLButtonElement>('[data-save]').forEach(b=>{const saved=saves.includes(b.dataset.save!);b.setAttribute('aria-pressed',String(saved));b.textContent=saved?'♥ Saved':'♡ Save';});
 if($('#saved-list')){$$<HTMLElement>('#saved-list [data-camp-id]').forEach(c=>c.hidden=!saves.includes(c.dataset.campId!));$('#saved-empty')!.hidden=saves.length>0;$('#saved-count')!.textContent=`${saves.length} saved ${saves.length===1?'place':'places'}`;}
}
$$<HTMLButtonElement>('[data-save]').forEach(b=>b.addEventListener('click',()=>{const id=b.dataset.save!;saves=saves.includes(id)?saves.filter(x=>x!==id):[...saves,id];storage.set('saved',saves);updateSaves();}));
$('#saved-clear')?.addEventListener('click',()=>{saves=[];storage.set('saved',saves);updateSaves();});updateSaves();
$$('[data-print]').forEach(b=>b.addEventListener('click',()=>window.print()));
async function copy(text:string,button:HTMLElement){try{await navigator.clipboard.writeText(text);button.textContent='Link copied';}catch{const input=document.createElement('input');input.value=text;input.setAttribute('aria-label','Copy this link');button.after(input);input.select();button.textContent='Select and copy the link';}}
$$('[data-copy]').forEach(b=>b.addEventListener('click',()=>copy(location.origin+location.pathname,b)));
// Analytics: permit a regional US default only if no stored rejection or browser privacy signal applies. Else require an explicit choice.
type Gtag=(...args:unknown[])=>void;
const win=window as unknown as {dataLayer:unknown[];gtag?:Gtag;[key:string]:unknown;__tcfapi?:(command:string,version:number,callback:(data:any,success:boolean)=>void)=>void};
let storedChoice=storage.get<string>('analytics-consent','unset');
const privacySignal=(navigator as Navigator & {globalPrivacyControl?:boolean}).globalPrivacyControl===true || navigator.doNotTrack==='1';
let analyticsConsent:AnalyticsChoice=analyticsPolicy(storedChoice,false,privacySignal),gaLoaded=false,adLoaded=false;
const ga=document.body.dataset.ga4||'';
function startAnalytics(){if(analyticsConsent!=='granted'||!ga||gaLoaded)return;gaLoaded=true;win.dataLayer=win.dataLayer||[];win.gtag=function(){win.dataLayer.push(arguments);};win.gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});win.gtag('js',new Date());win.gtag('config',ga,{send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false});win.gtag('event','page_view',{page_location:location.origin+location.pathname,page_referrer:'',page_title:document.title});const s=document.createElement('script');s.src='https://www.googletagmanager.com/gtag/js?id='+encodeURIComponent(ga);s.async=true;document.head.append(s);}
function event(name:string,params:Record<string,string>={}){if(analyticsConsent!=='granted'||!gaLoaded)return;const clean:Record<string,string>={};for(const k of ['provider','content_id','placement','destination_id'])if(params[k]&&/^[a-zA-Z0-9_/-]{1,100}$/.test(params[k]))clean[k]=params[k];win.gtag?.('event',name,clean);}
const dialog=$<HTMLDialogElement>('#consent');
const notice=$('#analytics-notice'), footerStatus=$('#analytics-status'), noticeText=$('#analytics-notice-text'), preferenceText=$('#analytics-preference-status');
let regionLookupPending=false;
function renderConsent(){
 if(notice)notice.hidden=!ga||privacySignal||analyticsConsent!=='unset'||regionLookupPending;
 const status=privacySignal ? 'Analytics off: browser privacy signal.' : analyticsConsent==='granted' ? (storedChoice==='granted'?'Analytics on (your choice).':'Analytics on by default in the US.'):analyticsConsent==='denied'?'Analytics off (your choice).':'Analytics off until you allow it.';
 if(footerStatus)footerStatus.textContent=ga?status:'Analytics disabled in preview.';
 if(preferenceText)preferenceText.textContent=ga?status:'Analytics disabled in preview.';
 if(noticeText)noticeText.textContent='Optional analytics help improve these guides. You can allow or reject cookies without interrupting your visit.';
 $$<HTMLButtonElement>('[data-consent="granted"]').forEach(b=>b.disabled=privacySignal||!ga);
}
$$('[data-consent-open]').forEach(b=>b.addEventListener('click',()=>{renderConsent();dialog?.showModal();}));
$$('[data-consent-close]').forEach(b=>b.addEventListener('click',()=>dialog?.close()));
$$('[data-consent]').forEach(b=>b.addEventListener('click',()=>{
 if(!ga){dialog?.close();return;}
 const requested=b.dataset.consent;
 if(requested!=='granted'&&requested!=='denied')return;
 if(privacySignal&&requested==='granted')return;
 storedChoice=requested;storage.set('analytics-consent',storedChoice);analyticsConsent=analyticsPolicy(storedChoice,false,privacySignal);
 if(ga)win['ga-disable-'+ga]=analyticsConsent!=='granted';
 if(analyticsConsent==='granted'){if(gaLoaded)win.gtag?.('consent','update',{analytics_storage:'granted'});startAnalytics();}
 else{win.gtag?.('consent','update',{analytics_storage:'denied'});try{for(const item of document.cookie.split(';')){const name=item.split('=')[0].trim();if(/^_ga/.test(name)){document.cookie=`${name}=; Max-Age=0; Path=/`;document.cookie=`${name}=; Max-Age=0; Path=/; Domain=${location.hostname}`;}}}catch{}}
 dialog?.close();renderConsent();
}));
async function initAnalytics(){
 if(!ga){renderConsent();return;}
 if(privacySignal||storedChoice==='denied'){win['ga-disable-'+ga]=true;renderConsent();return;}
 if(storedChoice==='granted'){startAnalytics();renderConsent();return;}
 // No analytics script during lookup. Cache only a coarse policy result for this tab, for at most 30 minutes.
 regionLookupPending=true;renderConsent();let usDefault=false;
 try {
   const key='cw:analytics-region-v1';let cached:any=null;
   try{cached=JSON.parse(sessionStorage.getItem(key)||'null');}catch{}
   if(cached&&typeof cached.allowed==='boolean'&&typeof cached.checked==='number'&&Date.now()-cached.checked<1800000){usDefault=cached.allowed;}
   else{
     const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),3500);
     try{const response=await fetch('/api/analytics-region',{signal:controller.signal,credentials:'omit',cache:'no-store'});if(response.ok){const result=await response.json();usDefault=result.allowDefault===true;try{sessionStorage.setItem(key,JSON.stringify({allowed:usDefault,checked:Date.now()}));}catch{}}}finally{clearTimeout(timeout);}
   }
 } catch { /* unknown or failed region: require explicit opt-in */ }
 regionLookupPending=false;analyticsConsent=analyticsPolicy(storedChoice,usDefault,privacySignal);
 if(analyticsConsent==='granted')startAnalytics();renderConsent();
}
void initAnalytics();
$$<HTMLAnchorElement>('a[data-affiliate]').forEach(a=>a.addEventListener('click',()=>event('affiliate_click',{provider:a.dataset.affiliate||'',content_id:location.pathname,placement:a.dataset.placement||'',destination_id:a.dataset.destination||''})));
initializeAdConsent({window,document,production:document.body.dataset.production==='true',cmpUrl:document.body.dataset.cmp||'',adClient:document.body.dataset.adsClient||''});
// Directory state: fragment keys are allowlisted; arbitrary searches never enter analytics or the sitemap.
let camps:Camp[]=[];try{camps=JSON.parse($('#camp-data')?.textContent||'[]');}catch{}
const filters=$<HTMLFormElement>('#filters');
let visible=camps;
let leaflet:typeof import('leaflet')|undefined,map:import('leaflet').Map|undefined,markers:import('leaflet').LayerGroup|undefined;
function fitMap(){if(!leaflet||!map)return;const points=visible.flatMap(c=>c.coordinates?[[c.coordinates.lat,c.coordinates.lon] as [number,number]]:[]);if(points.length)map.fitBounds(leaflet.latLngBounds(points),{padding:[35,35],maxZoom:points.length===1?11:9,animate:false});}
const pinIndex=new Map<string,import('leaflet').Marker>();
function renderMarkers(){
 if(!leaflet||!map||!markers)return;markers.clearLayers();pinIndex.clear();
 const groups=new Map<string,Camp[]>();const zoom=map.getZoom();
 for(const c of visible){if(!c.coordinates)continue;const point=map.project([c.coordinates.lat,c.coordinates.lon],zoom);const key=Math.floor(point.x/48)+':'+Math.floor(point.y/48);const group=groups.get(key)||[];group.push(c);groups.set(key,group);}
 for(const group of groups.values()){
 if(group.length>1){const points=group.map(c=>[c.coordinates!.lat,c.coordinates!.lon] as [number,number]);const center=leaflet.latLngBounds(points).getCenter();const icon=leaflet.divIcon({className:'camp-map-cluster',html:'<span>'+group.length+'</span>',iconSize:[42,42],iconAnchor:[21,21]});const cluster=leaflet.marker(center,{icon,title:group.length+' campgrounds — zoom in to explore',keyboard:true});
 if(zoom<14)cluster.on('click',()=>{map!.fitBounds(leaflet!.latLngBounds(points),{padding:[45,45],maxZoom:Math.max(zoom+2,12),animate:false});});
 else{const list=document.createElement('div');for(const c of group){const a=document.createElement('a');a.href='/campgrounds/'+c.slug+'/';a.textContent=c.name;list.append(a,document.createElement('br'));}cluster.bindPopup(list);}
 cluster.addTo(markers);continue;}
 const c=group[0];const box=document.createElement('div');box.className='map-popup';const region=document.createElement('p');region.className='eyebrow';region.textContent=c.region;const link=document.createElement('a');link.href='/campgrounds/'+c.slug+'/';link.textContent=c.name;link.className='map-popup-title';const note=document.createElement('p');note.textContent=c.description;const profile=document.createElement('a');profile.href=link.href;profile.textContent='Read campground field notes →';const official=document.createElement('a');official.href=c.officialUrl;official.textContent='Operator details & directions ↗';const basis=document.createElement('small');basis.textContent='Approximate property location. Check entrance directions with the operator.';box.append(region,link,note,profile,document.createElement('br'),official,basis);
 const icon=leaflet.divIcon({className:'camp-map-pin',html:'<span aria-hidden="true"><b>△</b></span>',iconSize:[34,40],iconAnchor:[17,40],popupAnchor:[0,-34]});
 const marker=leaflet.marker([c.coordinates!.lat,c.coordinates!.lon],{icon,title:c.name,alt:c.name+' — open campground details',keyboard:true}).bindPopup(box,{maxWidth:300}).addTo(markers);pinIndex.set(c.slug,marker);
 }
 if(!mapTileFailed)$('#map-status')!.textContent=`${visible.filter(c=>c.coordinates).length} of ${visible.length} matching places mapped. ${visible.length? 'Use a numbered group, a pin or Show on map.':'Reset filters to see more places.'}`;
}
let mapTileFailed=false,mapLoading=false;
function applyFilters(){if(!filters)return;const f=new FormData(filters),q=String(f.get('q')||'').trim().toLowerCase(),type=String(f.get('type')||''),region=String(f.get('region')||''),amenity=String(f.get('amenity')||''),pets=f.get('pets'),operator=String(f.get('operator')||'');visible=camps.filter(c=>(!q||[c.name,c.description,c.region,c.county,...c.aliases,...Object.keys(c.types).filter(k=>c.types[k]===true),...Object.keys(c.amenities).filter(k=>c.amenities[k]===true)].join(' ').toLowerCase().includes(q))&&(!type||c.types[type]===true)&&(!region||c.region===region)&&(!amenity||c.amenities[amenity]===true)&&(!pets||c.petPolicy!==null)&&(!operator||c.operatorType===operator));$$<HTMLElement>('#camp-list [data-camp-id]').forEach(el=>el.hidden=!visible.some(c=>c.slug===el.dataset.campId));$('#result-count')!.textContent=`${visible.length} ${visible.length===1?'place':'places'} to explore`;$('#empty')!.hidden=visible.length>0;const p=new URLSearchParams();for(const k of ['q','type','region','amenity','pets','operator']){const v=String(f.get(k)||'');if(v)p.set(k,v.slice(0,100));}const consentDebug=new URLSearchParams();for(const key of ['fc','fctype']){const value=new URLSearchParams(location.search).get(key);if(value)consentDebug.set(key,value);}history.replaceState(null,'',location.pathname+(consentDebug.size?'?'+consentDebug.toString():'')+(p.size?'#'+p.toString():''));const full=$<HTMLAnchorElement>('#full-results');if(full)full.href='/campgrounds/'+(p.size?'#'+p.toString():'');const list=$('#camp-list');if(list)list.scrollTop=0;renderMarkers();fitMap();}
if(filters){const params=new URLSearchParams(location.hash.slice(1)||location.search.slice(1));for(const key of ['q','type','region','amenity','pets','operator']){const el=filters.elements.namedItem(key) as HTMLInputElement|HTMLSelectElement;if(params.has(key)&&el)el.value=params.get(key)!.slice(0,100);}filters.addEventListener('submit',e=>{e.preventDefault();applyFilters();});filters.addEventListener('input',applyFilters);filters.addEventListener('reset',()=>setTimeout(applyFilters,0));applyFilters();}
$('#map-fit')?.addEventListener('click',fitMap);
async function toggleMap(){
 const el=$('#map')!,b=$('#map-toggle')!;if(mapLoading)return;
 if(map){el.hidden=!el.hidden;b.setAttribute('aria-expanded',String(!el.hidden));b.textContent=el.hidden?'Explore interactive map ↗':'Hide map';const controls=$('.map-controls');if(controls)controls.hidden=el.hidden;if(!el.hidden)map.invalidateSize();return;}
 mapLoading=true;b.setAttribute('aria-expanded','true');b.textContent='Loading map…';el.hidden=false;$('#map-status')!.textContent='Loading map…';
 try{leaflet=await import('leaflet');map=leaflet.map(el,{scrollWheelZoom:false}).setView([44.4,-89.5],7);const tiles=leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'});tiles.on('tileerror',()=>{mapTileFailed=true;$('#map-status')!.textContent='Map tiles are unavailable. The campground list and operator links still work.';});tiles.addTo(map);markers=leaflet.layerGroup().addTo(map);map.on('zoomend',renderMarkers);renderMarkers();fitMap();b.textContent='Hide map';const controls=$('.map-controls');if(controls)controls.hidden=false;}
 catch{$('#map-status')!.textContent='The map could not load. Use the campground list and official directions links.';b.textContent='Try loading map again';b.setAttribute('aria-expanded','false');el.hidden=true;map?.remove();map=undefined;}
 finally{mapLoading=false;}
}
$('#map-toggle')?.addEventListener('click',toggleMap);
const autoMap=$('[data-auto-map="true"]');if(autoMap){if('IntersectionObserver' in window){const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();void toggleMap();}},{rootMargin:'150px'});observer.observe(autoMap);}else void toggleMap();}
$$<HTMLButtonElement>('[data-locate]').forEach(button=>button.addEventListener('click',async()=>{const camp=camps.find(c=>c.slug===button.dataset.locate);if(!camp?.coordinates)return;if(!map||$('#map')?.hidden)await toggleMap();if(!map)return;map.setView([camp.coordinates.lat,camp.coordinates.lon],14,{animate:false});renderMarkers();pinIndex.get(camp.slug)?.openPopup();$('#map')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});}));
// Checklist: local persistence, bounded user text, rendered using textContent.
let custom=storage.get<string[]>('check-custom',[]),checked=storage.get<Record<string,boolean>>('check-state',{});if(!Array.isArray(custom))custom=[];
function wireCheck(input:HTMLInputElement){input.checked=checked[input.dataset.check!]===true;input.addEventListener('change',()=>{checked[input.dataset.check!]=input.checked;storage.set('check-state',checked);});}
$$<HTMLInputElement>('[data-check]').forEach(wireCheck);
function renderCustom(){if(!$('#checklist'))return;$$('[data-custom]').forEach(e=>e.remove());custom.slice(0,50).forEach((t,i)=>{const l=document.createElement('label');l.dataset.custom='true';const input=document.createElement('input');input.type='checkbox';input.dataset.check='custom-'+i;const span=document.createElement('span');span.textContent=t; l.append(input,span);$('#checklist')!.append(l);wireCheck(input);});}
renderCustom();$('#check-add')?.addEventListener('submit',e=>{e.preventDefault();const input=$<HTMLInputElement>('#new-check')!;const t=input.value.trim().slice(0,120);if(t&&custom.length<50){custom.push(t);storage.set('check-custom',custom);renderCustom();input.value='';}});$('#check-reset')?.addEventListener('click',()=>{custom=[];checked={};storage.set('check-custom',custom);storage.set('check-state',checked);renderCustom();$$<HTMLInputElement>('[data-check]').forEach(i=>i.checked=false);});
const costForm=$<HTMLFormElement>('#cost-form');
const presets:Record<string,Costs>={tent:{nights:2,people:4,lodging:35,rental:0,delivery:0,transport:45,fees:20,gear:0,food:15,taxRate:0},rv:{nights:2,people:4,lodging:45,rental:160,delivery:150,transport:45,fees:65,gear:0,food:15,taxRate:0},cabin:{nights:2,people:4,lodging:150,rental:0,delivery:0,transport:45,fees:20,gear:0,food:15,taxRate:0},custom:{nights:2,people:4,lodging:0,rental:0,delivery:0,transport:0,fees:0,gear:0,food:0,taxRate:0}};
function setCosts(c:Costs){if(!costForm)return;for(const [k,v] of Object.entries(c)){const input=costForm.elements.namedItem(k) as HTMLInputElement;if(input)input.value=String(v);}}
function getCosts(){const c:Record<string,number>={};for(const [k,v] of new FormData(costForm!)){c[k]=String(v).trim()===''?NaN:Number(v);}return c as Costs;}
const money=(v:number)=>v.toLocaleString('en-US',{style:'currency',currency:'USD'});
function showCosts(){if(!costForm)return;try{const c=getCosts(),r=estimate(c);$('#cost-result')!.innerHTML=`<div class="total">${money(r.total)}</div><p>Per party · ${money(r.perPerson)} per person for the trip</p><p>Site/cabin ${money(r.lodging)} · Rental ${money(r.rental)} · Food ${money(r.food)}<br>Subtotal ${money(r.subtotal)} · Illustrative tax ${money(r.tax)}</p>`;storage.set('budget',c);}catch(e){$('#cost-result')!.textContent=(e as Error).message;}}
if(costForm){let c=storage.get<Costs>('budget',presets.custom);const hash=new URLSearchParams(location.hash.slice(1));if(hash.has('nights')){c={...presets.custom};for(const key of Object.keys(c) as (keyof Costs)[])if(hash.has(key))c[key]=Number(hash.get(key));}setCosts(c);showCosts();costForm.addEventListener('input',showCosts);$('#preset')?.addEventListener('change',e=>{setCosts(presets[(e.target as HTMLSelectElement).value]);showCosts();});$('#reset-budget')?.addEventListener('click',()=>{setCosts(presets.custom);showCosts();history.replaceState(null,'',location.pathname);});$('#share-budget')?.addEventListener('click',()=>{try{const c=getCosts();estimate(c);const p=new URLSearchParams(Object.entries(c).map(([k,v])=>[k,String(v)]));copy(location.origin+location.pathname+'#'+p.toString(),$('#share-budget')!);}catch{showCosts();}});}
$$<HTMLFormElement>('.signup').forEach(f=>f.addEventListener('submit',async e=>{e.preventDefault();if(!f.reportValidity())return;const button=f.querySelector('button')!,status=f.querySelector<HTMLElement>('.form-status')!;button.disabled=true;const d=new FormData(f),utm:Record<string,string>={};for(const k of ['utm_source','utm_medium','utm_campaign','utm_term','utm_content']){const value=new URLSearchParams(location.search).get(k);if(value)utm[k]=value.slice(0,100);}let referring='';try{referring=new URL(document.referrer).origin;}catch{}try{const response=await fetch('/api/subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:d.get('email'),intent:d.get('intent')==='on',website:d.get('website'),path:location.pathname,placement:f.dataset.placement,contentId:f.dataset.contentId,interests:d.getAll('interest'),utm,referring})});const result=await response.json();if(!response.ok)throw Error(result.message||'Signup is unavailable. Please try again later.');status.textContent=result.message;if(result.state==='active')event('newsletter_active',{placement:f.dataset.placement||'',content_id:f.dataset.contentId||''});if(result.state==='pending')event('newsletter_pending',{placement:f.dataset.placement||'',content_id:f.dataset.contentId||''});}catch(e){status.textContent=(e as Error).message;}finally{button.disabled=false;}}));
$$<HTMLFormElement>('form[data-inquiry]').forEach(f=>f.addEventListener('submit',async e=>{e.preventDefault();if(!f.reportValidity())return;const s=f.querySelector<HTMLElement>('[role=status]')!,button=f.querySelector('button')!;button.disabled=true;try{const response=await fetch('/',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(new FormData(f) as any).toString()});if(!response.ok)throw new Error();s.textContent='Your inquiry was accepted by the form endpoint. Email notification delivery is separate.';f.reset();}catch{s.textContent='We could not submit your inquiry. Please keep your message and try again later.';}finally{button.disabled=false;}}));

if(location.pathname==='/contact/'&&/^#correction-[a-z0-9-]+$/.test(location.hash)){const field=$<HTMLInputElement>('#campground');if(field)field.value=location.hash.slice('#correction-'.length);}


function setupHotels(){
  const oldOffer = document.querySelector<HTMLElement>('.cw-hotel');
  const backup = document.querySelector<HTMLElement>('[data-backup-stay]');
  const logStay = (name:string, placement:string,destination_id:string) => event(name,{provider:'stay22',content_id:location.pathname,placement,destination_id});
  const trackLink=(link:HTMLAnchorElement)=>{
    const log = () => {
      if (link.hostname!=='www.stay22.com') return;
      const campaign=new URL(link.href).searchParams.get('campaign')||'';
      if (link.pathname.startsWith('/embed/')) logStay('hotel_map_external','map',campaign);
      else if (link.pathname==='/allez/expedia') logStay('hotel_click','link',campaign);
    };
    link.addEventListener('click',log);
    link.addEventListener('auxclick',e=>{if(e.button===1)log()});
  };
  if(oldOffer){

    const note=document.createElement('p');
    note.className='fine';
    note.textContent='Opening a map or hotel search connects to Stay22, which may use cookies. Compare driving times to the campground before booking.';
    oldOffer.append(note);
    oldOffer.querySelectorAll<HTMLAnchorElement>('a[href*="/allez/expedia"]').forEach((link,i)=>{
      const address=new URL(link.href).searchParams.get('address');
      if(!address)return;
      const map=new URL('https://www.stay22.com/embed/gm');
      const slug=location.pathname.split('/').filter(Boolean).pop()||'camp';
      map.search=new URLSearchParams({aid:'northshore',campaign:'cw-map-'+slug+'-town'+(i+1),address,zoom:'11',scroll:'disabled'}).toString();
      const details=document.createElement('details');
      details.dataset.stayMap='';
      details.style.cssText='margin:1rem 0;min-width:0';
      const summary=document.createElement('summary');
      summary.style.cssText='cursor:pointer;font-weight:bold;padding:8px 0';
      summary.textContent='Hotel map · '+address.split(',')[0];
      const frame=document.createElement('iframe');
      frame.title='Stay22 hotels near '+address;
      frame.dataset.mapSrc=map.href;
      frame.style.cssText='display:block;width:100%;height:470px;border:0;border-radius:8px;margin:10px 0';
      const external=document.createElement('a');
      external.href=map.href;external.rel='sponsored noopener nofollow';external.target='_blank';
      external.textContent='Open hotel map in a new tab ↗';
      details.append(summary,frame,external);
      oldOffer.append(details);
      if(backup){
        const larger=backup.querySelector<HTMLAnchorElement>('a');
        if(larger){larger.textContent="Compare stays on a larger page →";details.append(document.createElement('br'),larger)}
        backup.hidden=true;
      }
    });
  }
  $$<HTMLAnchorElement>('.cw-hotel a, a[data-hotel]').forEach(trackLink);
  $$<HTMLDetailsElement>('details[data-stay-map]').forEach(panel=>panel.addEventListener('toggle',()=>{
    if(!panel.open)return;
    const frame=panel.querySelector<HTMLIFrameElement>('iframe[data-map-src]');
    if (!frame?.dataset.mapSrc) return;
    if (!frame.hasAttribute('src')) frame.src=frame.dataset.mapSrc;
    logStay('hotel_map_open','map',new URL(frame.dataset.mapSrc).searchParams.get('campaign')||'');
  }));
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',setupHotels,{once:true});
else setupHotels();
