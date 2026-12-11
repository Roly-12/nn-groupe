/* ===================== Synchronisation en ligne (Firebase) ===================== */
const FB_CFG={apiKey:'AIzaSyBGILhT5W9_lfQPx6JF8Uo-pGYp72gw2n4',authDomain:'nn-groupe.firebaseapp.com',projectId:'nn-groupe',
  storageBucket:'nn-groupe.firebasestorage.app',messagingSenderId:'1011587436616',appId:'1:1011587436616:web:cd25c171327137a03fc87d'};
const SK='nngroup.sync';
const SY={user:null,ready:false,online:navigator.onLine,inflight:new Set(),timer:null,unsub:null,db:null,auth:null,err:'',busy:false,loading:null};
let SM={}; try{ SM=JSON.parse(localStorage.getItem(SK)||'{}')||{}; }catch(e){ SM={}; }
SM.h=SM.h||{}; SM.u=SM.u||0;
const H=str=>{ if(str==null) return null; let h1=0xdeadbeef,h2=0x41c6ce57; for(let i=0;i<str.length;i++){ const c=str.charCodeAt(i); h1=Math.imul(h1^c,2654435761); h2=Math.imul(h2^c,1597334677); }
  h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909); h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909); return (h2>>>0).toString(36)+(h1>>>0).toString(36); };
const smSave=()=>{ try{ localStorage.setItem(SK,JSON.stringify(SM)); }catch(e){} };
const getP=p=>p.split('.').reduce((o,k)=>o&&o[k],S);
const syncAvail=()=>location.protocol.startsWith('http');
function syncArrays(){
  const a=['inv.loans','inv.pays','inv.convs','inv.imv','inv.transfers','cap.contrats','cap.ops'];
  FILIALES.forEach(f=>f.menus.filter(m=>m.type==='collection').forEach(m=>a.push('data.'+f.id+'.'+m.id)));
  return a;
}
const metaJ=id=>id==='meta~contacts'?JSON.stringify(S.contacts):id==='meta~company'?JSON.stringify({company:S.settings.company,currency:S.settings.currency}):JSON.stringify(S.seq);
function localDocs(){
  const M=new Map();
  syncArrays().forEach(p=>(getP(p)||[]).forEach(x=>{ if(x&&x.id) M.set(p+'~'+x.id,{p,j:JSON.stringify(x)}); }));
  ['meta~contacts','meta~company','meta~seq'].forEach(id=>M.set(id,{p:'meta',j:metaJ(id)}));
  return M;
}
function syncPendingCount(){ const L=localDocs(); let n=0; L.forEach((v,id)=>{ if(SM.h[id]!==H(v.j)) n++; }); Object.keys(SM.h).forEach(id=>{ if(!L.has(id)) n++; }); return n; }
// Applique une modification reçue. Renvoie true si les données locales ont changé.
function applyRemote(id,data){
  const j=data.d, del=!!data.del;
  if(id.startsWith('meta~')){
    if(del||!j) return false; const o=JSON.parse(j), cur=metaJ(id);
    if(id==='meta~seq'){ let ch=false; for(const k in o){ if((S.seq[k]||0)<o[k]){ S.seq[k]=o[k]; ch=true; } } SM.h[id]=H(j); return ch; }
    if(SM.h[id]!=null&&H(cur)!==SM.h[id]&&cur!==j) return false; // modification locale en attente : elle gagne
    SM.h[id]=H(j); if(cur===j) return false;
    if(id==='meta~contacts') S.contacts=o; else { S.settings.company=o.company||S.settings.company; S.settings.currency=o.currency||S.settings.currency; }
    return true;
  }
  const k=id.indexOf('~'), p=id.slice(0,k), rid=id.slice(k+1), arr=getP(p);
  if(!Array.isArray(arr)) return false;
  const i=arr.findIndex(x=>x.id===rid), cur=i>=0?JSON.stringify(arr[i]):null;
  const pending=SM.h[id]!=null&&H(cur)!==SM.h[id];
  if(del){ if(pending&&cur!==null) return false; delete SM.h[id]; if(i>=0){ arr.splice(i,1); return true; } return false; }
  if(pending&&cur!==j) return false;
  SM.h[id]=H(j); if(cur===j) return false;
  const o=JSON.parse(j); if(i>=0) arr[i]=o; else arr.push(o); return true;
}
function syncSchedule(){ if(!SY.user||!SY.ready) return; clearTimeout(SY.timer); SY.timer=setTimeout(syncPush,700); }
function syncPush(){
  if(!SY.ready||!SY.db||!SY.user) return;
  const L=localDocs(), ops=[];
  L.forEach((v,id)=>{ if(SM.h[id]!==H(v.j)&&!SY.inflight.has(id+'|'+v.j)) ops.push({id,p:v.p,j:v.j}); });
  Object.keys(SM.h).forEach(id=>{ if(!L.has(id)&&!SY.inflight.has(id+'|del')) ops.push({id,del:true}); });
  if(!ops.length){ syncUI(); return; }
  for(let s=0;s<ops.length;s+=400){
    const part=ops.slice(s,s+400), b=FB.writeBatch(SY.db);
    part.forEach(o=>{ SY.inflight.add(o.id+'|'+(o.del?'del':o.j));
      b.set(FB.doc(SY.db,'rec',o.id),o.del?{p:o.id.split('~')[0],d:'',del:true,u:FB.serverTimestamp(),by:SY.user.email}:{p:o.p,d:o.j,del:false,u:FB.serverTimestamp(),by:SY.user.email}); });
    b.commit().then(()=>{ part.forEach(o=>{ if(o.del) delete SM.h[o.id]; else SM.h[o.id]=H(o.j); }); SM.last=new Date().toISOString(); SY.err=''; smSave(); })
      .catch(e=>{ SY.err=e.code||e.message; })
      .finally(()=>{ part.forEach(o=>SY.inflight.delete(o.id+'|'+(o.del?'del':o.j))); syncUI(); if(!SY.err) syncSchedule(); });
  }
  syncUI();
}
function purgeExamples(){
  const ex=x=>/-EX-/.test(x.numero||'');
  const L=S.inv.loans.filter(ex).map(x=>x.id), C=S.inv.convs.filter(ex).map(x=>x.id), K=S.cap.contrats.filter(ex).map(x=>x.id);
  S.inv.loans=S.inv.loans.filter(x=>!L.includes(x.id)); S.inv.pays=S.inv.pays.filter(p=>!L.includes(p.loanId));
  S.inv.convs=S.inv.convs.filter(x=>!C.includes(x.id)); S.inv.imv=S.inv.imv.filter(m=>!C.includes(m.convId));
  S.cap.contrats=S.cap.contrats.filter(x=>!K.includes(x.id)); S.cap.ops=S.cap.ops.filter(o=>!K.includes(o.contratId));
  const used=new Set(S.inv.loans.map(l=>l.clientId)), usedA=new Set(S.cap.contrats.map(c=>c.agentId));
  S.data.nsinv.clients=S.data.nsinv.clients.filter(c=>!(c.nom==='Client exemple'&&!used.has(c.id)));
  S.data.nncap.agents=S.data.nncap.agents.filter(a=>!(a.nom==='Agent exemple'&&!usedA.has(a.id)));
  S.data.groupe.actus=S.data.groupe.actus.filter(a=>a.titre!=='Lancement de l’application du groupe');
}
function syncStart(){
  if(SY.unsub) return;
  if(!Object.keys(SM.h).length&&!SM.u){ purgeExamples(); localStorage.setItem(KEY,JSON.stringify(S)); }
  SY.ready=false; SY.err='';
  const q=FB.query(FB.collection(SY.db,'rec'),FB.where('u','>',FB.Timestamp.fromMillis(SM.u)),FB.orderBy('u'));
  SY.unsub=FB.onSnapshot(q,{includeMetadataChanges:true},snap=>{
    let ch=false;
    snap.docChanges().forEach(c=>{ if(c.type==='removed'||c.doc.metadata.hasPendingWrites) return;
      const d=c.doc.data({serverTimestamps:'none'}); if(!d.u) return;
      if(applyRemote(c.doc.id,d)) ch=true; SM.u=Math.max(SM.u,d.u.toMillis()); });
    smSave();
    if(ch){ localStorage.setItem(KEY,JSON.stringify(S)); syncRender(); }
    if(!snap.metadata.fromCache){ SY.online=true; if(!SY.ready){ SY.ready=true; SM.last=new Date().toISOString(); smSave(); syncPush(); } }
    syncUI();
  },e=>{ SY.err=e.code||e.message; SY.unsub=null; syncUI(); });
}
function syncStop(){ if(SY.unsub){ SY.unsub(); SY.unsub=null; } SY.ready=false; syncUI(); }
function syncRender(){
  const a=document.activeElement;
  if(a&&$('#main')?.contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)){ SY.later=true; return; }
  SY.later=false; render();
}
function syncLoad(){
  if(SY.loading) return SY.loading;
  if(!syncAvail()) return Promise.reject(new Error('local'));
  SY.loading=new Promise((ok,ko)=>{ const s=document.createElement('script'); s.src='fb.js'; s.onload=ok; s.onerror=()=>{ SY.loading=null; ko(new Error('load')); }; document.head.appendChild(s); })
    .then(()=>{ const app=FB.initializeApp(FB_CFG); SY.auth=FB.getAuth(app); SY.db=FB.initializeFirestore(app,{localCache:FB.memoryLocalCache()});
      if(localStorage.getItem('nn.emu')){ FB.connectAuthEmulator(SY.auth,'http://127.0.0.1:9099',{disableWarnings:true}); FB.connectFirestoreEmulator(SY.db,'127.0.0.1',8080); }
      FB.onAuthStateChanged(SY.auth,u=>{ SY.user=u; if(u){ SM.email=u.email; smSave(); syncStart(); } else syncStop(); syncUI(); }); });
  return SY.loading;
}
const AUTH_ERR={'auth/invalid-credential':'E-mail ou mot de passe incorrect.','auth/wrong-password':'E-mail ou mot de passe incorrect.','auth/user-not-found':'Ce compte n’existe pas.',
  'auth/invalid-email':'Adresse e-mail invalide.','auth/network-request-failed':'Pas de connexion Internet.','auth/too-many-requests':'Trop d’essais. Réessayez dans quelques minutes.',
  'auth/user-disabled':'Ce compte est désactivé.','permission-denied':'Accès refusé : ce compte n’est pas autorisé dans les règles Firestore.'};
const errTxt=e=>AUTH_ERR[e]||e;
function syncState(){
  if(!syncAvail()) return {c:'#9CA3AF',t:'Non disponible (fichier ouvert hors du lien Internet)'};
  if(!SY.user) return {c:'#9CA3AF',t:SM.email&&!SY.auth?'Connexion…':'Non connecté'};
  if(SY.err) return {c:'#DC2626',t:'Erreur : '+errTxt(SY.err)};
  if(!navigator.onLine||!SY.ready) return {c:'#F59E0B',t:navigator.onLine?'Synchronisation…':'Hors ligne — les modifications partiront au retour d’Internet'};
  const n=syncPendingCount();
  return n?{c:'#F59E0B',t:n+' modification(s) en cours d’envoi…'}:{c:'#16A34A',t:'À jour'};
}
function syncUI(){
  const st=syncState();
  const d=$('#syncdot'); if(d){ d.style.background=st.c; d.title=st.t; }
  const el=$('#syncbox'); if(el) el.innerHTML=syncBoxHTML(st);
  if(SY.later&&!$('#main')?.contains(document.activeElement)) syncRender();
}
function syncBoxHTML(st){
  st=st||syncState();
  if(!syncAvail()) return `<div class="card" style="font-size:14px;line-height:1.5">La synchronisation fonctionne quand l’application est ouverte depuis son lien Internet (https://roly-12.github.io/nn-groupe/), pas depuis un fichier.</div>`;
  if(!SY.user) return `<div class="card" style="font-size:14px;line-height:1.5;margin-bottom:10px">Connectez-vous pour partager les mêmes données entre tous les téléphones (Pointe-Noire et Brazzaville). Tout continue de fonctionner sans Internet : les modifications partent dès que la connexion revient.</div>
    <div class="card"><div class="field"><label for="sy_mail">E-mail</label><input id="sy_mail" type="email" autocomplete="username" value="${esc(SM.email||'')}"></div>
    <div class="field"><label for="sy_pw">Mot de passe</label><input id="sy_pw" type="password" autocomplete="current-password"></div>
    <div id="sy_msg" style="font-size:13px;color:var(--red);min-height:18px">${SY.err?esc(errTxt(SY.err)):''}</div>
    <button class="btn" data-act="syncLogin" style="margin-bottom:0">${SY.busy?'Connexion…':'Se connecter'}</button>
    <button class="btn ghost" data-act="syncReset" style="margin-bottom:0">Mot de passe oublié</button></div>`;
  return `<div class="card"><div class="row"><span>Compte</span><b>${esc(SY.user.email)}</b></div>
    <div class="row"><span>État</span><b><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${st.c};margin-right:6px"></span>${esc(st.t)}</b></div>
    <div class="row"><span>Dernière synchronisation</span><b>${SM.last?new Date(SM.last).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'}):'—'}</b></div></div>
    <button class="btn ghost" data-act="syncNow">Synchroniser maintenant</button>
    <button class="btn ghost" data-act="syncLogout">Se déconnecter</button>`;
}
function syncResetLocal(){ // après import ou effacement : tout renvoyer/recevoir sans rien supprimer en ligne
  SM.h={}; SM.u=0; smSave(); if(SY.user){ syncStop(); syncStart(); }
}
const ACT4={
  syncLogin:()=>{ const mail=$('#sy_mail').value.trim(), pw=$('#sy_pw').value; if(!mail||!pw){ $('#sy_msg').textContent='Saisissez l’e-mail et le mot de passe.'; return; }
    SY.busy=true; SY.err=''; syncUI();
    syncLoad().then(()=>FB.signInWithEmailAndPassword(SY.auth,mail,pw)).then(()=>{ SY.busy=false; toast('Connecté : synchronisation en cours'); render(); })
      .catch(e=>{ SY.busy=false; SY.err=e.code||(e.message==='load'?'Impossible de charger le module (pas de connexion ?)':e.message); syncUI(); }); },
  syncReset:()=>{ const mail=$('#sy_mail').value.trim(); if(!mail){ $('#sy_msg').textContent='Saisissez d’abord votre e-mail.'; return; }
    syncLoad().then(()=>FB.sendPasswordResetEmail(SY.auth,mail)).then(()=>toast('E-mail de réinitialisation envoyé')).catch(e=>{ SY.err=e.code||e.message; syncUI(); }); },
  syncLogout:()=>{ if(!confirm('Se déconnecter ? Les données restent sur ce téléphone, mais ne seront plus synchronisées.')) return;
    FB.signOut(SY.auth).then(()=>{ render(); toast('Déconnecté'); }); },
  syncNow:()=>{ SY.err=''; if(!SY.unsub) syncStart(); else syncPush(); toast('Synchronisation…'); },
};
window.addEventListener('online',()=>{ SY.err=''; if(SY.user&&!SY.unsub) syncStart(); syncSchedule(); syncUI(); });
window.addEventListener('offline',syncUI);
if(SM.email&&syncAvail()) syncLoad().catch(()=>{});
