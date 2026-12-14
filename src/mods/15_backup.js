/* ===================== Sauvegardes automatiques ===================== */
// 1) Un point de restauration par jour, gardé sur le téléphone (14 derniers jours + 1 par mois sur 12 mois), chiffré si un code PIN existe.
// 2) Fichier de sauvegarde protégé par mot de passe, à envoyer hors du téléphone (WhatsApp, e-mail, Drive, iCloud…), proposé chaque semaine.
const BK={db:null,last:localStorage.getItem('nn.bklast')||''};
function bkDB(){ return BK.db||(BK.db=new Promise((ok,ko)=>{ const r=indexedDB.open('nnbackup',1); r.onupgradeneeded=()=>r.result.createObjectStore('b'); r.onsuccess=()=>ok(r.result); r.onerror=()=>ko(r.error); })); }
const bkTx=(mode,fn)=>bkDB().then(db=>new Promise((ok,ko)=>{ const t=db.transaction('b',mode), st=t.objectStore('b'), r=fn(st); t.oncomplete=()=>ok(r&&r.result); t.onerror=()=>ko(t.error); }));
async function bkSeal(txt){ const raw=new TextEncoder().encode(txt); return LOCK.dek?{enc:1,...await aesEnc(LOCK.dek,raw)}:{enc:0,txt}; }
async function bkOpen(v){ if(!v.enc) return v.txt; if(!LOCK.dek) throw new Error('Ce point de restauration est chiffré : déverrouillez avec le code PIN'); return new TextDecoder().decode(await aesDec(LOCK.dek,v)); }
function bkStats(){ return {prets:S.inv.loans.length,paiements:S.inv.pays.length,capital:S.cap.contrats.length,motos:S.tm.contrats.length,baux:S.im.baux.length,charges:S.charges.length}; }
async function bkSnapshot(force){
  const d=todayISO(); if(!force&&BK.last===d) return;
  try{ const txt=JSON.stringify(S), v={d,t:new Date().toISOString(),by:meName(),ko:Math.round(txt.length/1024),st:bkStats(),...await bkSeal(txt)};
    await bkTx('readwrite',st=>st.put(v,d)); BK.last=d; localStorage.setItem('nn.bklast',d); await bkPrune(); }catch(e){ console.error('backup',e); }
}
async function bkList(){ const all=await bkTx('readonly',st=>st.getAll()); return (all||[]).sort((a,b)=>b.d.localeCompare(a.d)); }
async function bkPrune(){
  const L=await bkList(), keep=new Set(L.slice(0,14).map(x=>x.d)), months=new Set();
  L.forEach(x=>{ const m=x.d.slice(0,7); if(!months.has(m)&&months.size<12){ months.add(m); keep.add(x.d); } });
  const del=L.filter(x=>!keep.has(x.d)); if(del.length) await bkTx('readwrite',st=>{ del.forEach(x=>st.delete(x.d)); });
}
// Fichier protégé par mot de passe
async function bkFileEncrypt(pw){
  const salt=crypto.getRandomValues(new Uint8Array(16)), key=await kekFrom(pw,salt,PIN_ITER);
  return JSON.stringify({nnbackup:1,v:1,date:new Date().toISOString(),salt:b64(salt),iter:PIN_ITER,...await aesEnc(key,new TextEncoder().encode(JSON.stringify(S)))});
}
async function bkFileDecrypt(o,pw){ const key=await kekFrom(pw,unb64(o.salt),o.iter); return JSON.parse(new TextDecoder().decode(await aesDec(key,o))); }
function bkRestore(o,lbl){
  S=migrate(o); auditRebase(); auditNote('import','Restauration : '+lbl); syncResetLocal(); save(); closeAll(); render();
  toast(SY.user?'Données restaurées. Les données en ligne plus récentes seront fusionnées.':'Données restaurées');
}
function backupSettingsHTML(){
  const old=!S.settings.lastBackup||daysBetween(S.settings.lastBackup,todayISO())>7;
  return `<div class="card" style="font-size:14px;line-height:1.55">
    ✅ <b>Points de restauration automatiques</b> : une copie de toutes les données est faite chaque jour sur ce téléphone (14 jours + 1 par mois pendant un an)${hasPin()?', chiffrée avec le code PIN':''}.<br>
    ${SY.user?'✅ <b>Copie en ligne</b> : les données sont aussi gardées sur le serveur sécurisé (Firebase).<br>':''}
    ${old?'⚠️':'✅'} <b>Fichier de sauvegarde hors du téléphone</b> : dernier envoi ${S.settings.lastBackup?'le '+fdate(S.settings.lastBackup):'jamais'}. À faire chaque semaine (WhatsApp, e-mail, Google Drive, iCloud).</div>
  <button class="btn" data-act="bkSend">Envoyer une sauvegarde protégée</button>
  <div class="btn2"><button class="btn ghost" data-act="bkPoints">Points de restauration</button><button class="btn ghost" data-act="importData">Importer un fichier</button></div>
  ${isAdmin()?`<button class="btn ghost" data-act="exportData">Exporter sans mot de passe (.json)</button>`:''}`;
}
function bkWeekly(){ // rappel hebdomadaire d'envoi du fichier
  if(!isAdmin()) return;
  const has=S.inv.loans.length+S.inv.pays.length+S.cap.ops.length+S.tm.vers.length+S.im.loyers.length>10;
  const old=!S.settings.lastBackup||daysBetween(S.settings.lastBackup,todayISO())>7, asked=localStorage.getItem('nn.bkask')===todayISO();
  if(!has||!old||asked||document.querySelector('.sheet-bg')) return;
  localStorage.setItem('nn.bkask',todayISO());
  sheet(`<h3>Sauvegarde de la semaine</h3><div class="preview">Votre dernière sauvegarde hors du téléphone date ${S.settings.lastBackup?'du '+fdate(S.settings.lastBackup):'de jamais'}. En cas de perte ou de vol du téléphone, ce fichier permet de tout récupérer.</div>
    <button class="btn" data-act="bkSend">Envoyer maintenant</button><button class="btn ghost" data-act="close">Plus tard</button>`);
}
bootHooks.push(()=>{ bkSnapshot(); setTimeout(bkWeekly,2500); });
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='hidden'&&!LOCK.locked&&S) bkSnapshot(); });
Object.assign(ACTM,{
  bkSend:()=>{ closeAll();
    const bg=sheet(`<h3>Sauvegarde protégée</h3><div class="preview">Choisissez un mot de passe (au moins 6 caractères). Il sera demandé pour restaurer le fichier : notez-le en lieu sûr, il ne peut pas être récupéré.</div>
      <div class="field"><label for="bk_1">Mot de passe</label><input id="bk_1" type="password" autocomplete="new-password"></div>
      <div class="field"><label for="bk_2">Confirmer</label><input id="bk_2" type="password" autocomplete="new-password"></div>
      <button class="btn" id="ok">Créer et envoyer le fichier</button><button class="btn ghost" data-act="close">Annuler</button>`);
    bg.querySelector('#ok').onclick=async()=>{ const a=bg.querySelector('#bk_1').value, b=bg.querySelector('#bk_2').value;
      if(a.length<6){ toast('Au moins 6 caractères'); return; } if(a!==b){ toast('Les deux mots de passe sont différents'); return; }
      bg.querySelector('#ok').textContent='Chiffrement…';
      const name=`nn-groupe-sauvegarde-${todayISO()}.nnbak`, file=new File([await bkFileEncrypt(a)],name,{type:'application/octet-stream'});
      S.settings.lastBackup=todayISO(); save(); closeSheet(); render();
      try{ if(navigator.canShare&&navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:'Sauvegarde N&N Groupe'}); toast('Sauvegarde envoyée'); return; } }catch(e){ if(e.name==='AbortError') return; }
      const l=document.createElement('a'); l.href=URL.createObjectURL(file); l.download=name; document.body.appendChild(l); l.click(); l.remove(); toast('Sauvegarde téléchargée'); }; },
  bkPoints:async()=>{ const L=await bkList();
    sheet(`<h3>Points de restauration</h3><div class="preview">Copies automatiques faites sur ce téléphone. Restaurer remplace les données actuelles par celles du jour choisi (l’état actuel est d’abord gardé comme point de restauration).</div>
      <div class="list">${L.map(x=>`<button class="card item" data-act="bkRestore" data-arg="${x.d}"><div class="ic">${svg('cal',20)}</div><div class="tx"><div class="t">${fdate(x.d)}</div>
        <div class="s">${x.st?`${x.st.prets} prêts · ${x.st.paiements} paiements · ${x.st.motos} contrats motos · ${x.st.baux} baux`:''} · ${x.ko} Ko${x.enc?' · 🔒':''}</div></div></button>`).join('')||'<div class="card empty">Aucun point pour l’instant</div>'}</div>
      <button class="btn ghost" data-act="close">Fermer</button>`); },
  bkRestore:async d=>{ if(!isAdmin()){ toast('Réservé aux fondateurs'); return; }
    if(!confirm('Revenir aux données du '+fdate(d)+' ? Les données actuelles seront remplacées.')) return;
    try{ const v=await bkTx('readonly',st=>st.get(d)), o=JSON.parse(await bkOpen(v)); BK.last=''; await bkSnapshot(true); bkRestore(o,'point du '+fdate(d)); }catch(e){ toast(e.message||'Restauration impossible'); } },
});
// Import d'un fichier .nnbak (protégé) ou .json
function bkImportText(txt,name){
  let o; try{ o=JSON.parse(txt); }catch(e){ toast('Fichier de sauvegarde invalide'); return; }
  if(o&&o.nnbackup){
    const bg=sheet(`<h3>Fichier protégé</h3><div class="field"><label for="bk_p">Mot de passe de la sauvegarde</label><input id="bk_p" type="password"></div>
      <button class="btn" id="ok">Restaurer</button><button class="btn ghost" data-act="close">Annuler</button>`);
    bg.querySelector('#ok').onclick=async()=>{ try{ const d=await bkFileDecrypt(o,bg.querySelector('#bk_p').value);
        if(!confirm('Remplacer les données de ce téléphone par celles de la sauvegarde ?')) return; await bkSnapshot(true); bkRestore(d,'fichier '+name); }
      catch(e){ toast('Mot de passe incorrect'); } };
    return;
  }
  if(!o||!o.data||!o.settings){ toast('Fichier de sauvegarde invalide'); return; }
  if(!confirm('Remplacer les données de ce téléphone par celles de la sauvegarde ?')) return;
  bkSnapshot(true).then(()=>bkRestore(o,'fichier '+name));
}
