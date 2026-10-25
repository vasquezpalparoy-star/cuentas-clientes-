const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const source = fs.readFileSync('index.html','utf8');
const appScript = source.match(/<script type="module">([\s\S]*?)<\/script>/)[1].replace(/^\s*import .*?;$/gm,'');
const tick = () => new Promise(r=>setTimeout(r,20));

async function fixture(query='', enabled=true) {
  const dom = new JSDOM(source.replace(/<script[\s\S]*?<\/script>/g,''), {url:'https://example.test/'+query, runScripts:'outside-only'});
  const w=dom.window; w.alert=()=>{}; w.lucide={createIcons(){}};
  const state={auth:{currentUser:null},reads:[],writes:[],role:enabled,failWrites:false,callbacks:[],listeners:0,server:new Map(),delay:null,failAfterCommit:false,transactions:0};
  const user={uid:'owner',email:'owner@example.test',isAnonymous:false,providerData:[{providerId:'password'}]};
  const fake={
    initializeApp:()=>({}),getAuth:()=>state.auth,getFirestore:()=>({}),
    doc:(_db,...parts)=>({kind:'doc',path:parts.join('/')}),collection:(_db,...parts)=>({kind:'collection',path:parts.join('/')}),
    getDoc:async ref=>{state.reads.push(ref);return {exists:()=>state.role,data:()=>({enabled:state.role})};},
    onAuthStateChanged:(_auth,cb)=>{state.authCallback=cb;cb(null);return ()=>{};},
    signInWithEmailAndPassword:async()=>{state.auth.currentUser=user;await state.authCallback(user);return {user};},
    sendPasswordResetEmail:async()=>{},signOut:async()=>{state.auth.currentUser=null;await state.authCallback(null);},
    onSnapshot:(ref,cb)=>{
      state.reads.push(ref);state.listeners++;state.callbacks.push(cb);
      if(ref.kind==='collection') cb({forEach:()=>{}});
      else cb({exists:()=>true,data:()=>({id:'a'.repeat(64),name:'Cliente público',jobs:[],payments:[]})});
      return ()=>{state.listeners--;};
    },
    writeBatch:()=>{const operations=[];return {set:(ref,data)=>operations.push({type:'set',ref,data}),delete:ref=>operations.push({type:'delete',ref}),commit:async()=>{if(state.failWrites)throw Error('offline');state.writes.push(operations);for(const o of operations){if(o.type==='delete')state.server.delete(o.ref.path);else state.server.set(o.ref.path,o.data);}}};},
    runTransaction:async(_db,update)=>{
      state.transactions++;
      if(state.delay) await state.delay;
      if(state.failWrites) throw Error('offline');
      const operations=[];
      const value=await update({
        get:async ref=>({exists:()=>state.server.has(ref.path),data:()=>state.server.get(ref.path)}),
        set:(ref,data)=>operations.push({type:'set',ref,data})
      });
      for(const op of operations)state.server.set(op.ref.path,op.data);
      state.writes.push(operations);
      if(state.failAfterCommit){state.failAfterCommit=false;throw Error('lost acknowledgement');}
      return value;
    }
  };
  w.__firebase=fake;
  await tick();
  w.eval('const {'+Object.keys(fake).join(',')+'}=window.__firebase;\n'+appScript);
  w.onload(); await tick();
  return {w,state,dom,async login(){await w.loginAdmin({preventDefault(){}});}};
}
test('administrator is gated, persists atomically, shares redacted statement and clears on logout',async()=>{
  const f=await fixture();const {w,state}=f;
  try {
    assert.equal(w.document.getElementById('appShell').style.display,'none');
    assert.equal(state.reads.length,0);
    assert.equal(await w.saveClientToFirestore({id:'cli_1',name:'No autorizado',jobs:[],payments:[]}),false);
    await f.login();assert.equal(w.state.isAdmin,true);assert.equal(state.listeners,1);
    assert.equal(state.reads.filter(r=>r.kind==='collection').length,1);
    w.openClientModal();
    w.document.getElementById('clientFormName').value='<img src=x onerror="alert(1)">';
    w.document.getElementById('clientFormPhone').value='999999999';
    w.document.getElementById('clientFormDni').value='12345678';
    w.document.getElementById('clientFormNotes').value='Privado';
    await w.handleClientSubmit({preventDefault(){}});
    const client=w.state.clients[0];assert.match(client.shareToken,/^[a-f0-9]{64}$/);
    assert.equal(state.writes[0].length,2);
    const publicData=state.writes[0][1].data;
    assert.equal(publicData.phone,undefined);assert.equal(publicData.dniRuc,undefined);assert.equal(publicData.notes,undefined);
    assert.equal(w.document.getElementById('clientDetailPanel').querySelector('img'),null);
    w.openJobModal();w.updateJobItemField(0,'quantity','3');w.updateJobItemField(0,'unitPrice','12.50');
    await w.handleJobSubmit({preventDefault(){}});
    w.openPaymentModal();w.document.getElementById('paymentFormAmount').value='10';w.document.getElementById('paymentFormCode').value='SECRET';
    await w.handlePaymentSubmit({preventDefault(){}});
    assert.equal(w.getClientTotals(w.state.clients[0]).balance,27.5);
    const statement=state.writes.at(-1)[1].data;
    assert.equal(JSON.stringify(statement).includes('SECRET'),false);
    assert.equal(statement.payments[0].amount,10);
    let copied='';w.document.execCommand=()=>{copied=w.document.querySelector('body>input').value;return true;};
    await w.copyClientLink(client.id);assert.equal(copied,'https://example.test/?c='+client.shareToken);
    state.failWrites=true;w.openJobModal();await w.handleJobSubmit({preventDefault(){}});
    assert.equal(w.document.getElementById('modalJob').classList.contains('hidden'),false);
    await w.logoutAdmin();assert.equal(state.listeners,0);assert.equal(w.state.clients.length,0);
    assert.equal(w.document.getElementById('appShell').style.display,'none');
    assert.equal(w.document.getElementById('clientDetailPanel').innerHTML,'');
  }finally{f.dom.window.close();}
});
test('email account without admin enrollment cannot list or write clients',async()=>{
  const f=await fixture('',false);
  try{await f.login();assert.equal(f.w.state.isAdmin,false);assert.equal(f.state.listeners,0);assert.equal(f.state.writes.length,0);assert.equal(f.state.reads.filter(r=>r.kind==='collection').length,0);}finally{f.dom.window.close();}
});
test('public link reads one statement without auth and cannot change data',async()=>{
  const f=await fixture('?c='+'a'.repeat(64));
  try{
    assert.equal(f.state.authCallback,undefined);assert.equal(f.state.reads.length,1);
    assert.match(f.state.reads[0].path,/clientPortals\/[a-f0-9]{64}$/);
    assert.equal(f.w.document.getElementById('authPanel').style.display,'none');
    assert.equal(f.w.document.getElementById('clientsSidebar').classList.contains('hidden'),true);
    assert.equal(await f.w.saveClientToFirestore({}),false);assert.equal(await f.w.deleteClientFromFirestore('cli_1'),false);
    assert.equal(f.state.writes.length,0);
  }finally{f.dom.window.close();}
});
test('legacy or malformed links never query private documents',async()=>{
  for(const query of ['?c=cli_123','?c=../../clients','?c=%3Cscript%3E']){
    const f=await fixture(query);
    try{assert.equal(f.state.reads.length,0);assert.equal(f.w.state.clients.length,0);assert.match(f.w.state.portalError,/actualizarse/);}finally{f.dom.window.close();}
  }
});

