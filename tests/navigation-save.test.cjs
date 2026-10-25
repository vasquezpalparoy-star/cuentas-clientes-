const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync('index.html','utf8');
const js=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^\s*import .*?;$/gm,'');
const event={preventDefault(){}};
const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
async function createFixture(){
 const dom=new JSDOM(html.replace(/<script[\s\S]*?<\/script>/g,''),{url:'https://example.test/',runScripts:'outside-only'});
 const w=dom.window;w.alert=()=>{};w.lucide={createIcons(){}};w.GrafiplotAndroid={};
 const user={uid:'owner',isAnonymous:false,email:'owner@example.test',providerData:[{providerId:'password'}]};
 const client={id:'cli_1',name:'Cliente 1',jobs:[],payments:[],shareToken:'a'.repeat(64)};
 const path='artifacts/grafiplot-app/public/data/clients/cli_1';
 const state={server:new Map([[path,client]]),writes:[],auth:{currentUser:user},delay:null,failAfterCommit:false,failWrites:false,count:0};
 const api={initializeApp:()=>({}),getAuth:()=>state.auth,getFirestore:()=>({}),doc:(_db,...p)=>({path:p.join('/')}),collection:(_db,...p)=>({path:p.join('/')}),getDoc:async()=>({exists:()=>true,data:()=>({enabled:true})}),
  onAuthStateChanged:(_a,cb)=>{state.authCallback=cb;cb(user);return()=>{};},signInWithEmailAndPassword:async()=>{},sendPasswordResetEmail:async()=>{},signOut:async()=>{},writeBatch:()=>{},
  onSnapshot:(ref,cb)=>{state.snapshot=cb;cb({forEach:fn=>fn({id:'cli_1',data:()=>state.server.get(path)})});return()=>{};},
  runTransaction:async(_db,fn)=>{
   state.count++;if(state.delay)await state.delay;if(state.failWrites)throw Error('offline');
   const ops=[];const result=await fn({get:async ref=>({exists:()=>state.server.has(ref.path),data:()=>state.server.get(ref.path)}),set:(ref,data)=>ops.push({ref,data})});
   for(const op of ops)state.server.set(op.ref.path,op.data);state.writes.push(ops);
   if(state.failAfterCommit){state.failAfterCommit=false;throw Error('lost acknowledgement');}return result;
  }};
 w.__firebase=api;await tick();w.eval('const {'+Object.keys(api).join(',')+'}=window.__firebase;\n'+js);w.onload();await tick();
 return {w,state,dom,path,select(){w.selectClient('cli_1');},close(){dom.window.close();}};
}
function pending(state){let resolve;state.delay=new Promise(r=>resolve=r);return()=>{resolve();state.delay=null;};}
test('Android opens only clients; entering a client exposes detail; Back returns to clients',async()=>{
 const f=await createFixture();const {w}=f;
 try{
  assert.equal(w.state.selectedClientId,null);assert.equal(w.document.getElementById('clientsSidebar').style.display,'');
  assert.equal(w.document.getElementById('clientDetailPanel').style.display,'none');assert.equal(w.document.getElementById('globalMetricsSection').style.display,'none');
  f.select();assert.equal(w.document.getElementById('clientsSidebar').style.display,'none');assert.equal(w.document.getElementById('clientDetailPanel').style.display,'');
  assert.match(w.document.getElementById('clientDetailPanel').textContent,/Trabajo/);assert.match(w.document.getElementById('clientDetailPanel').textContent,/Abono/);
  assert.equal(w.handleAppBack(),true);assert.equal(w.state.activeView,'clients');assert.equal(w.handleAppBack(),false);
  w.showClientDetail();assert.equal(w.state.activeView,'detail');w.showClients();assert.equal(w.state.activeView,'clients');
 }finally{f.close();}
});
for(const kind of ['Job','Payment'])test('repeated slow taps save exactly one '+kind,async()=>{
 const f=await createFixture();const {w,state}=f;
 try{
  f.select();w['open'+kind+'Modal']();if(kind==='Payment')w.document.getElementById('paymentFormAmount').value='10';
  const release=pending(state);const promise=w['handle'+kind+'Submit'](event);
  await Promise.all([w['handle'+kind+'Submit'](event),w['handle'+kind+'Submit'](event)]);
  const modal=w.document.getElementById('modal'+kind);
  assert.equal(state.count,1);assert.equal(modal.querySelector('[type=submit]').disabled,true);assert.equal(modal.getAttribute('aria-busy'),'true');
  assert.equal(w.handleAppBack(),true);assert.equal(modal.classList.contains('hidden'),false);
  release();await promise;
  assert.equal(state.server.get(f.path)[kind==='Job'?'jobs':'payments'].length,1);
  await w['handle'+kind+'Submit'](event);assert.equal(state.count,1);
 }finally{f.close();}
});
for(const kind of ['Job','Payment'])test('lost acknowledgement then retry uses same '+kind+' ID and preserves newer data',async()=>{
 const f=await createFixture();const {w,state}=f;
 try{
  f.select();w['open'+kind+'Modal']();if(kind==='Payment')w.document.getElementById('paymentFormAmount').value='10';
  state.failAfterCommit=true;await w['handle'+kind+'Submit'](event);
  const field=kind==='Job'?'jobs':'payments';const committed=state.server.get(f.path);assert.equal(committed[field].length,1);
  const id=committed[field][0].id;
  state.server.set(f.path,{...committed,notes:'Cambio remoto', [field]:[...committed[field],{id:'remote_1',date:'2026-10-25',price:5,amount:5,items:[]}]});
  await w['handle'+kind+'Submit'](event);
  const saved=state.server.get(f.path);assert.equal(saved[field].length,2);assert.equal(saved[field].filter(item=>item.id===id).length,1);assert.equal(saved.notes,'Cambio remoto');
  assert.equal(w.document.getElementById('modal'+kind).classList.contains('hidden'),true);
  // A deliberately opened new form remains a new operation even with identical values.
  w['open'+kind+'Modal']();if(kind==='Payment')w.document.getElementById('paymentFormAmount').value='10';
  await w['handle'+kind+'Submit'](event);assert.equal(state.server.get(f.path)[field].length,3);
 }finally{f.close();}
});
test('new client has a stable ID across slow taps and retry; edits preserve remote movements',async()=>{
 const f=await createFixture();const {w,state}=f;
 try{
  w.openClientModal();w.document.getElementById('clientFormName').value='Nuevo';
  state.failAfterCommit=true;const release=pending(state);const first=w.handleClientSubmit(event);await w.handleClientSubmit(event);assert.equal(state.count,1);release();await first;
  await w.handleClientSubmit(event);
  assert.equal([...state.server.keys()].filter(p=>p.includes('/clients/')).length,2);
  const id=w.state.selectedClientId;const clientPath='artifacts/grafiplot-app/public/data/clients/'+id;
  w.openClientModal(id);w.document.getElementById('clientFormName').value='Editado';
  state.server.set(clientPath,{...state.server.get(clientPath),jobs:[{id:'new_remote',price:50,items:[],date:'2026-10-25'}]});
  await w.handleClientSubmit(event);assert.equal(state.server.get(clientPath).jobs.length,1);assert.equal(state.server.get(clientPath).name,'Editado');
 }finally{f.close();}
});
test('connection failure preserves form and releases controls for retry',async()=>{
 const f=await createFixture();const {w,state}=f;
 try{
  f.select();w.openPaymentModal();w.document.getElementById('paymentFormAmount').value='17.50';state.failWrites=true;
  await w.handlePaymentSubmit(event);const modal=w.document.getElementById('modalPayment');
  assert.equal(modal.classList.contains('hidden'),false);assert.equal(modal.querySelector('[type=submit]').disabled,false);assert.equal(w.document.getElementById('paymentFormAmount').value,'17.50');
  state.failWrites=false;await w.handlePaymentSubmit(event);assert.equal(state.server.get(f.path).payments.length,1);
 }finally{f.close();}
});
