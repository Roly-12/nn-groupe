/* ===================== Code PIN : chiffrement des données et verrouillage ===================== */
// Avec un code PIN, les données du téléphone sont chiffrées (AES-256). La clé de chiffrement est elle-même
// protégée par une clé dérivée du PIN (PBKDF2, 200 000 tours) : sans le bon code, les données sont illisibles.
const b64=buf=>{ const u=new Uint8Array(buf); let s=''; for(let i=0;i<u.length;i+=0x8000) s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000)); return btoa(s); };
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const VAULT='nn.vault', ENCK=KEY+'.enc', PIN_ITER=200000;
const vaultInfo=()=>{ try{ return JSON.parse(localStorage.getItem(VAULT)||'null'); }catch(e){ return null; } };
async function kekFrom(pin,salt,iter){
  const base=await crypto.subtle.importKey('raw',new TextEncoder().encode('nn:'+pin),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function aesEnc(key,data){ const iv=crypto.getRandomValues(new Uint8Array(12)); const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,data); return {iv:b64(iv),ct:b64(ct)}; }
async function aesDec(key,o){ return crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(o.iv)},key,unb64(o.ct)); }
async function wrapDek(pin,rawDek){ const salt=crypto.getRandomValues(new Uint8Array(16)), kek=await kekFrom(pin,salt,PIN_ITER);
  return {v:1,salt:b64(salt),iter:PIN_ITER,len:pin.length,wk:await aesEnc(kek,rawDek)}; }
async function vaultUnwrap(pin){ const V=vaultInfo(); if(!V) throw new Error('novault');
  const kek=await kekFrom(pin,unb64(V.salt),V.iter); const raw=await aesDec(kek,V.wk); // échoue si le code est faux
  return {raw,key:await crypto.subtle.importKey('raw',raw,'AES-GCM',true,['encrypt','decrypt'])}; }
let vaultSeq=0;
function vaultWrite(){ const n=++vaultSeq, j=new TextEncoder().encode(JSON.stringify(S));
  aesEnc(LOCK.dek,j).then(o=>{ if(n===vaultSeq) try{ localStorage.setItem(ENCK,JSON.stringify(o)); }catch(e){ toast('Mémoire pleine : exportez une sauvegarde'); } }); }
async function vaultCreate(pin){
  const raw=crypto.getRandomValues(new Uint8Array(32));
  localStorage.setItem(VAULT,JSON.stringify(await wrapDek(pin,raw)));
  LOCK.dek=await crypto.subtle.importKey('raw',raw,'AES-GCM',true,['encrypt','decrypt']);
  const o=await aesEnc(LOCK.dek,new TextEncoder().encode(JSON.stringify(S)));
  localStorage.setItem(ENCK,JSON.stringify(o)); localStorage.removeItem(KEY);
  try{ await photoRecrypt(null,LOCK.dek); }catch(e){}
}
async function vaultRemove(){
  const k=LOCK.dek; LOCK.dek=null; localStorage.setItem(KEY,JSON.stringify(S)); localStorage.removeItem(ENCK); localStorage.removeItem(VAULT);
  try{ await photoRecrypt(k,null); }catch(e){}
}
async function vaultRepin(oldPin,newPin){ const {raw}=await vaultUnwrap(oldPin); localStorage.setItem(VAULT,JSON.stringify(await wrapDek(newPin,new Uint8Array(raw)))); }
const pinFail=()=>{ try{ return JSON.parse(localStorage.getItem('nn.pinfail')||'{"n":0,"until":0}'); }catch(e){ return {n:0,until:0}; } };
const setPinFail=o=>localStorage.setItem('nn.pinfail',JSON.stringify(o));
const autoLockMin=()=>{ const v=localStorage.getItem('nn.autolock'); return v==null?1:+v; };
function hasPin(){ return !!vaultInfo()||!!LOCK.legacy; }

// Écran de verrouillage
function showLock(){
  if(document.getElementById('lock')) return;
  const V=vaultInfo(), len=V?V.len:4;
  LOCK.screen=true; document.getElementById('cover')?.remove();
  const el=document.createElement('div'); el.id='lock'; let v='', busy=false, timer=null;
  const draw=(err)=>{ const f=pinFail(), wait=Math.max(0,Math.ceil((f.until-Date.now())/1000));
    el.innerHTML=`<img src="${LOGO}" alt=""><b style="font-size:18px">N&amp;N Groupe</b><div>${busy?'Ouverture…':'Entrez votre code PIN'}</div>
    <div class="dots">${[...Array(len)].map((_,i)=>`<i class="${i<v.length?'f':''}"></i>`).join('')}</div>
    <div class="err">${wait?`Trop d’essais. Réessayez dans ${wait} s.`:err||''}</div>
    <div class="pad">${[1,2,3,4,5,6,7,8,9,'',0,'⌫'].map(k=>k===''?'<span></span>':`<button data-k="${k}" ${wait||busy?'disabled':''}>${k}</button>`).join('')}</div>
    <button data-forgot style="margin-top:14px;color:#fff;opacity:.8;font-size:14px;text-decoration:underline">Code oublié ?</button>`;
    clearTimeout(timer); if(wait) timer=setTimeout(()=>draw(),1000); };
  const ok=()=>{ setPinFail({n:0,until:0}); el.remove(); LOCK.screen=false; };
  const tryPin=async pin=>{
    busy=true; draw();
    try{
      if(LOCK.legacy){ if(hashPin(pin)!==LOCK.legacy.settings.pin) throw new Error('bad');
        S=LOCK.legacy; LOCK.legacy=null; S.settings.pin=''; LOCK.locked=false; await vaultCreate(pin); ok(); boot(); auditNote('verrou','Code PIN renforcé : données chiffrées sur ce téléphone'); save(); return; }
      const {key}=await vaultUnwrap(pin); LOCK.dek=key;
      if(LOCK.locked){ const enc=JSON.parse(localStorage.getItem(ENCK)||'null');
        const o=enc?JSON.parse(new TextDecoder().decode(await aesDec(key,enc))):blank(false);
        S=migrate(o); LOCK.locked=false; ok(); boot(); }
      else ok();
    }catch(e){ busy=false; v=''; const f=pinFail(); f.n++; if(f.n>=5) f.until=Date.now()+Math.min(900,30*2**(f.n-5))*1000; setPinFail(f);
      draw(f.n>=3&&f.n<5?`Code incorrect (${5-f.n} essai(s) avant blocage temporaire)`:'Code incorrect'); }
  };
  draw(); document.body.appendChild(el);
  el.addEventListener('click',e=>{
    if(e.target.closest('[data-forgot]')){ pinForgot(); return; }
    const b=e.target.closest('[data-k]'); if(!b||busy) return; const k=b.dataset.k;
    if(k==='⌫') v=v.slice(0,-1); else if(v.length<len) v+=k;
    if(v.length===len){ tryPin(v); return; } draw(); });
}
function pinForgot(){
  const synced=!!SM.email;
  const msg=synced
    ?'Sans le code, les données de ce téléphone ne peuvent pas être lues.\n\nVous pouvez les effacer de ce téléphone puis les récupérer depuis Internet en vous reconnectant avec votre e-mail et votre mot de passe (Réglages → Synchronisation).\n\nLes modifications faites sur ce téléphone et pas encore envoyées seront perdues.\n\nEffacer les données de ce téléphone ?'
    :'Sans le code, les données de ce téléphone ne peuvent pas être lues, et elles ne sont pas synchronisées en ligne.\n\nVous pouvez seulement tout effacer et repartir de zéro (ou importer une sauvegarde).\n\nEffacer les données de ce téléphone ?';
  if(!confirm(msg)) return; if(!confirm('Confirmez : effacer les données de ce téléphone ?')) return;
  [VAULT,ENCK,KEY,'nn.pinfail','nngroup.sync'].forEach(k=>localStorage.removeItem(k));
  localStorage.setItem('nn.noseed','1'); if(synced) localStorage.setItem(SK,JSON.stringify({email:SM.email}));
  try{ indexedDB.deleteDatabase('firebaseLocalStorageDb'); indexedDB.deleteDatabase('nnphotos'); }catch(e){}
  location.reload();
}
// Verrouillage automatique quand l'application passe en arrière-plan
let hiddenAt=0;
document.addEventListener('visibilitychange',()=>{
  if(!hasPin()||LOCK.locked) return;
  if(document.hidden){ hiddenAt=Date.now(); if(!document.getElementById('cover')){ const c=document.createElement('div'); c.id='cover'; c.innerHTML=`<img src="${LOGO}" alt="">`; document.body.appendChild(c); } }
  else { const m=autoLockMin(); document.getElementById('cover')?.remove(); if(hiddenAt&&Date.now()-hiddenAt>=m*60000) showLock(); }
});
function pinSettingsHTML(){
  const on=hasPin();
  return `<div class="card" style="font-size:14px;line-height:1.5">${on
    ?'🔒 <b>Code PIN actif.</b> Les données de ce téléphone sont <b>chiffrées</b> : sans le code, elles sont illisibles, même en fouillant le téléphone. Trop d’erreurs bloquent les essais quelques minutes.'
    :'Aucun code PIN : toute personne qui a ce téléphone peut ouvrir l’application et voir les données.'}</div>
  ${on?`<div class="card" style="margin-top:10px"><div class="field" style="margin:0"><label for="al">Verrouiller automatiquement</label><select id="al" onchange="NN.setAutoLock(this.value)">
    ${[[0,'Dès que je quitte l’application'],[1,'Après 1 minute hors de l’application'],[5,'Après 5 minutes'],[15,'Après 15 minutes'],[60,'Après 1 heure']].map(([v,l])=>`<option value="${v}" ${v===autoLockMin()?'selected':''}>${l}</option>`).join('')}</select></div></div>
    <button class="btn ghost" data-act="lockNow">Verrouiller maintenant</button>
    <div class="btn2"><button class="btn ghost" data-act="pinChange">Changer le code</button><button class="btn danger" data-act="pinRemove">Retirer le code</button></div>`
    :`<button class="btn" data-act="pinSet">Définir un code PIN</button>`}`;
}
function pinFields(withOld){ return `${withOld?`<div class="field"><label for="pin0">Code actuel</label><input id="pin0" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></div>`:''}
  <div class="field"><label for="pin1">Nouveau code (4 à 6 chiffres)</label><input id="pin1" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></div>
  <div class="field"><label for="pin2">Confirmer le nouveau code</label><input id="pin2" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></div>`; }
function pinCheckNew(bg){ const a=bg.querySelector('#pin1').value, b=bg.querySelector('#pin2').value;
  if(!/^\d{4,6}$/.test(a)){ toast('Le code doit contenir 4 à 6 chiffres'); return null; }
  if(/^(\d)\1+$/.test(a)||'0123456789'.includes(a)||'9876543210'.includes(a)){ toast('Code trop simple (1111, 1234…) : choisissez-en un autre'); return null; }
  if(a!==b){ toast('Les deux codes sont différents'); return null; } return a; }
Object.assign(ACTM,{
  pinSet:()=>{ const bg=sheet(`<h3>Définir un code PIN</h3><div class="preview">Le code chiffre les données de ce téléphone. <b>Ne l’oubliez pas</b> : sans lui, il faudra effacer le téléphone et récupérer les données en ligne.</div>${pinFields(false)}
      <button class="btn" id="ok">Activer le code</button><button class="btn ghost" data-act="close">Annuler</button>`);
    bg.querySelector('#ok').onclick=async()=>{ const p=pinCheckNew(bg); if(!p) return; bg.querySelector('#ok').textContent='Chiffrement…';
      await vaultCreate(p); auditNote('verrou','Code PIN activé'); save(); closeSheet(); render(); toast('Code PIN activé : données chiffrées'); }; },
  pinChange:()=>{ const bg=sheet(`<h3>Changer le code PIN</h3>${pinFields(true)}<button class="btn" id="ok">Enregistrer</button><button class="btn ghost" data-act="close">Annuler</button>`);
    bg.querySelector('#ok').onclick=async()=>{ const p=pinCheckNew(bg); if(!p) return;
      try{ await vaultRepin(bg.querySelector('#pin0').value,p); }catch(e){ toast('Code actuel incorrect'); return; }
      auditNote('verrou','Code PIN changé'); save(); closeSheet(); toast('Code PIN changé'); }; },
  pinRemove:()=>{ const bg=sheet(`<h3>Retirer le code PIN</h3><div class="preview">Les données ne seront plus chiffrées sur ce téléphone.</div>
      <div class="field"><label for="pin0">Code actuel</label><input id="pin0" type="password" inputmode="numeric" maxlength="6" autocomplete="off"></div>
      <button class="btn danger" id="ok">Retirer le code</button><button class="btn ghost" data-act="close">Annuler</button>`);
    bg.querySelector('#ok').onclick=async()=>{ try{ await vaultUnwrap(bg.querySelector('#pin0').value); }catch(e){ toast('Code incorrect'); return; }
      await vaultRemove(); auditNote('verrou','Code PIN retiré'); save(); closeSheet(); render(); toast('Code PIN retiré'); }; },
  lockNow:()=>{ closeAll(); showLock(); },
});
