/* ===================== Photos des dossiers (pièce d'identité, garantie, contrat signé…) ===================== */
// Les images sont réduites (≈ 1600 px) puis gardées dans la base du navigateur (IndexedDB), chiffrées si un code PIN est actif.
// Elles sont envoyées en ligne (un document par photo) pour être visibles sur l'autre téléphone. S.photos ne garde que la fiche de chaque photo.
const PH_CLIENT=['Pièce d’identité (recto)','Pièce d’identité (verso)','Garantie','Contrat signé','Autre'];
const PH_LOAN=['Contrat signé','Garantie','Reçu signé','Autre'];
const PH_CONTRAT=['Pièce d’identité','Contrat signé','Garantie','Autre'];
const PH_BIEN=['Façade','Intérieur','Titre / acte','État des lieux','Autre'];
const PH_BAIL=['Bail signé','Pièce d’identité','État des lieux','Autre'];
const PH_MOTO=['Moto','Carte grise','Assurance','Autre'];
let phDB=null;
function phOpen(){ return phDB||(phDB=new Promise((ok,ko)=>{ const r=indexedDB.open('nnphotos',1); r.onupgradeneeded=()=>r.result.createObjectStore('p'); r.onsuccess=()=>ok(r.result); r.onerror=()=>ko(r.error); })); }
const phTx=(mode,fn)=>phOpen().then(db=>new Promise((ok,ko)=>{ const t=db.transaction('p',mode), st=t.objectStore('p'); const r=fn(st); t.oncomplete=()=>ok(r&&r.result); t.onerror=()=>ko(t.error); }));
const phGetRaw=id=>phTx('readonly',st=>st.get(id));
const phPutRaw=(id,v)=>phTx('readwrite',st=>st.put(v,id));
const phDel=id=>phTx('readwrite',st=>st.delete(id));
async function phSeal(str){ return LOCK.dek?{enc:1,v:await aesEnc(LOCK.dek,new TextEncoder().encode(str))}:{enc:0,v:str}; }
async function phOpenVal(o,key){ if(!o) return null; if(!o.enc) return o.v; const k=key||LOCK.dek; if(!k) return null; return new TextDecoder().decode(await aesDec(k,o.v)); }
async function phStore(id,full,thumb){ await phPutRaw(id,{f:await phSeal(full),t:thumb?await phSeal(thumb):null}); }
async function phGet(id,which){ const o=await phGetRaw(id); if(!o) return null; return phOpenVal(which==='t'?(o.t||o.f):o.f); }
// Réencode toutes les photos quand le code PIN est activé ou retiré
async function photoRecrypt(fromKey,toKey){
  const db=await phOpen(), keys=await new Promise(ok=>{ const r=db.transaction('p').objectStore('p').getAllKeys(); r.onsuccess=()=>ok(r.result); });
  for(const id of keys){ const o=await phGetRaw(id); if(!o) continue;
    const f=await phOpenVal(o.f,fromKey), t=o.t?await phOpenVal(o.t,fromKey):null; if(f==null) continue;
    const seal=async s=>toKey?{enc:1,v:await aesEnc(toKey,new TextEncoder().encode(s))}:{enc:0,v:s};
    await phPutRaw(id,{f:await seal(f),t:t?await seal(t):null}); }
}
function loadImg(src){ return new Promise((ok,ko)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=ko; i.src=src; }); }
function toJpeg(img,max,q){ const r=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)), c=document.createElement('canvas');
  c.width=Math.round(img.naturalWidth*r); c.height=Math.round(img.naturalHeight*r); c.getContext('2d').drawImage(img,0,0,c.width,c.height); return c.toDataURL('image/jpeg',q); }
async function makeThumb(dataUrl){ return toJpeg(await loadImg(dataUrl),260,0.6); }
async function compress(file){
  const url=URL.createObjectURL(file); try{ const img=await loadImg(url);
    let max=1600, q=0.72, out=toJpeg(img,max,q);
    while(out.length>440000&&max>600){ if(q>0.5) q-=0.08; else max-=200; out=toJpeg(img,max,q); }
    return {full:out,thumb:toJpeg(img,260,0.6),w:img.naturalWidth,h:img.naturalHeight}; } finally{ URL.revokeObjectURL(url); }
}
// Synchronisation des images
SM.pb=SM.pb||{};
function photoUpload(id){
  if(!SY.user||!SY.db||!SY.ready||SM.pb[id]) return Promise.resolve();
  return phGet(id,'f').then(full=>{ if(!full) return;
    return FB.setDoc(FB.doc(SY.db,'rec','pbin~'+id),{p:'pbin',d:full,del:false,u:FB.serverTimestamp(),by:SY.user.email}).then(()=>{ SM.pb[id]=1; smSave(); }); }).catch(()=>{});
}
function photoSyncPending(){ S.photos.forEach(p=>{ if(!SM.pb[p.id]) photoUpload(p.id); }); }
async function photoRemote(did,d){
  const id=did.slice(5);
  try{ if(d.del){ await phDel(id); return; } if(!d.d) return;
    await phStore(id,d.d,await makeThumb(d.d)); SM.pb[id]=1; smSave();
    document.querySelectorAll(`img[data-ph="${id}"]`).forEach(photoFill); }catch(e){}
}
function photoForget(id){
  phDel(id).catch(()=>{}); delete SM.pb[id]; smSave();
  if(SY.user&&SY.db) FB.setDoc(FB.doc(SY.db,'rec','pbin~'+id),{p:'pbin',d:'',del:true,u:FB.serverTimestamp(),by:SY.user.email}).catch(()=>{});
}
async function photoFetch(id){ // image pas encore reçue sur ce téléphone : la demander
  if(!SY.user||!SY.db) return null;
  try{ const s=await FB.getDoc(FB.doc(SY.db,'rec','pbin~'+id)); const d=s.exists()?s.data():null; if(!d||d.del||!d.d) return null;
    await phStore(id,d.d,await makeThumb(d.d)); SM.pb[id]=1; smSave(); return true; }catch(e){ return null; }
}
async function photoFill(img){
  const id=img.dataset.ph; let t=await phGet(id,'t').catch(()=>null);
  if(!t&&await photoFetch(id)) t=await phGet(id,'t').catch(()=>null);
  if(t){ img.src=t; img.parentElement.classList.remove('miss'); } else img.parentElement.classList.add('miss');
}
function photoHydrate(){ document.querySelectorAll('img[data-ph]:not([src])').forEach(photoFill); }
function photosHTML(owner,kinds,ownerLbl){
  const list=S.photos.filter(p=>p.owner===owner);
  setTimeout(photoHydrate,0);
  const missing=kinds.filter(k=>k!=='Autre'&&!list.some(p=>p.kind===k));
  return `<h4>Documents et photos (${list.length})</h4>
  <div class="thumbs">${list.map(p=>`<button data-act="phView" data-arg="${p.id}"><img data-ph="${p.id}" alt="${esc(p.kind)}"><span>${esc(p.kind)}</span></button>`).join('')}
    <button class="add" data-act="phAdd" data-arg="${esc(owner)}|${esc(kinds.join('§'))}|${esc(ownerLbl||'')}">${svg('plus',22)}<br>Ajouter une photo</button></div>
  ${missing.length?`<p style="font-size:12px;color:var(--muted);margin:6px 2px 0">À ajouter : ${missing.map(esc).join(', ')}</p>`:''}`;
}
async function photoAddFile(owner,kind,ownerLbl,file){
  toast('Traitement de la photo…');
  try{ const {full,thumb,w,h}=await compress(file), id=uid();
    await phStore(id,full,thumb);
    S.photos.push({id,owner,kind,ownerLbl,date:todayISO(),by:meName(),w,h,ko:Math.round(full.length*0.75/1024)});
    save(); photoUpload(id);
    closeAll(); render(); toast('Photo ajoutée'); reopenOwner(owner);
  }catch(e){ console.error(e); toast('Impossible de lire cette image'); }
}
function reopenOwner(owner){
  const [k,id]=owner.split(':');
  if(k==='client') openDetail('nsinv','clients',id); else if(k==='loan') loanFiche(id); else if(k==='cap') capFiche(id);
  else if(typeof reopenOwnerX==='function') reopenOwnerX(k,id);
}
Object.assign(ACTM,{
  phAdd:arg=>{ const [owner,ks,lbl]=arg.split('|'), kinds=ks.split('§');
    const bg=sheet(`<h3>Ajouter une photo</h3><p style="font-size:14px;color:var(--muted);margin:0 2px 12px">Choisissez le type de document, puis prenez la photo ou choisissez-la dans la galerie.</p>
      <div class="list">${kinds.map((k,i)=>`<button class="card item" data-k="${i}"><div class="ic">${svg('doc',20)}</div><div class="tx"><div class="t">${esc(k)}</div></div></button>`).join('')}</div>
      <input type="file" accept="image/*" id="phf" hidden>`);
    let kind=''; const inp=bg.querySelector('#phf');
    bg.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{ kind=kinds[+b.dataset.k]; inp.click(); });
    inp.onchange=()=>{ const f=inp.files[0]; if(f) photoAddFile(owner,kind,lbl,f); }; },
  phView:async id=>{ const p=S.photos.find(z=>z.id===id); if(!p) return;
    const bg=sheet(`<h3>${esc(p.kind)}</h3><div style="font-size:13px;color:var(--muted);margin:-8px 2px 10px">${esc(p.ownerLbl||'')} · ajoutée le ${fdate(p.date)} par ${esc(p.by||'—')}</div>
      <div class="card" style="padding:6px;text-align:center"><img id="phbig" style="max-width:100%;border-radius:10px" alt=""><div id="phmsg" class="empty" style="padding:20px">Chargement…</div></div>
      <button class="btn" id="phsh">Partager / enregistrer</button><button class="btn danger" id="phdel">Supprimer la photo</button>`);
    let full=await phGet(id,'f').catch(()=>null); if(!full&&await photoFetch(id)) full=await phGet(id,'f').catch(()=>null);
    if(full){ bg.querySelector('#phbig').src=full; bg.querySelector('#phmsg').remove(); } else bg.querySelector('#phmsg').textContent='Image pas encore reçue sur ce téléphone (connectez-vous à Internet).';
    bg.querySelector('#phsh').onclick=async()=>{ if(!full) return; const blob=await (await fetch(full)).blob(), file=new File([blob],(p.kind+' '+(p.ownerLbl||'')).replace(/[^\w\- ]+/g,'').trim()+'.jpg',{type:'image/jpeg'});
      try{ if(navigator.canShare&&navigator.canShare({files:[file]})){ await navigator.share({files:[file]}); return; } }catch(e){ if(e.name==='AbortError') return; }
      const a=document.createElement('a'); a.href=full; a.download=file.name; a.click(); };
    bg.querySelector('#phdel').onclick=()=>{ if(!confirm('Supprimer cette photo ? (elle reste 30 jours dans la corbeille)')) return;
      S.photos=S.photos.filter(z=>z.id!==id); save(); closeAll(); render(); toast('Photo supprimée'); reopenOwner(p.owner); }; },
});
