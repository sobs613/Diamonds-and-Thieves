// Online rooms for the standalone website: a stand-in for the Claude page "room" feature, talking to server.js.
(function(){
  if(window.claude&&typeof window.claude.use==='function')return;
  window.DT_STANDALONE=true;
  const me=Math.random().toString(36).slice(2,14).padEnd(8,'0');
  const rooms=new Map();let ws=null,open=false,retry=0;const outbox=[];
  function raw(o){const s=JSON.stringify(o);if(open&&ws.readyState===1)ws.send(s);else outbox.push(s)}
  function connect(){
    ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');
    ws.onopen=()=>{open=true;retry=0;ws.send(JSON.stringify({t:'hello',peer:me}));
      for(const r of rooms.values()){ws.send(JSON.stringify({t:'join',room:r.name}));ws.send(JSON.stringify({t:'pres',room:r.name,p:r.mine}))}
      outbox.length=0;for(const r of rooms.values())r.conn(true)};
    ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(x){return}const r=rooms.get(m.room);if(!r)return;r.msg(m)};
    ws.onclose=()=>{open=false;for(const r of rooms.values())r.conn(false);setTimeout(connect,Math.min(8000,500*2**retry++))};
    ws.onerror=()=>{try{ws.close()}catch(x){}};
  }
  function mkRoom(name){
    const peers=new Map([[me,{}]]),ls=new Set(),cls=new Set();let snap=Object.freeze([]),pend=false,isConn=open;
    const P=(peer,p)=>Object.freeze({peer,by:null,isMe:peer===me,sameTab:peer===me,kind:'viewer',guest:false,presence:Object.freeze(p||{}),updatedAt:Date.now()});
    const fire=()=>{if(pend)return;pend=true;setTimeout(()=>{pend=false;snap=Object.freeze([...peers].map(([k,v])=>P(k,v)));const ch={peers:snap,joined:snap,left:[],updated:[]};ls.forEach(f=>{try{f(ch)}catch(e){console.error(e)}})},10)};
    const r={name,mine:{},
      msg(m){
        if(m.t==='peers'){peers.clear();for(const x of m.peers)peers.set(x.peer,x.p||{});peers.set(me,r.mine);fire()}
        else if(m.t==='pres'){peers.set(m.peer,m.p||{});fire()}
        else if(m.t==='left'){peers.delete(m.peer);fire()}
      },
      conn(v){isConn=v;cls.forEach(f=>f(v))},
      api:{name,
        presence(patch){const n={...r.mine};for(const k in patch){if(patch[k]===null)delete n[k];else n[k]=patch[k]}
          if(new TextEncoder().encode(JSON.stringify(n)).length>4096)return Promise.reject({code:'invalid_argument',message:'presence over 4 KiB'});
          r.mine=JSON.parse(JSON.stringify(n));peers.set(me,r.mine);raw({t:'pres',room:name,p:r.mine});fire();return Promise.resolve()},
        onPeers(f){ls.add(f);fire();return()=>ls.delete(f)},
        peers:()=>snap,connected:()=>isConn,
        onConnection(f){cls.add(f);setTimeout(()=>f(isConn));return()=>cls.delete(f)},
        emit:()=>Promise.resolve(),on:()=>()=>{},
        leave(){rooms.delete(name);raw({t:'leave',room:name});ls.clear();cls.clear();return Promise.resolve()}}
    };
    return r;
  }
  const room={join(name){let r=rooms.get(name);if(!r){r=mkRoom(name);rooms.set(name,r);raw({t:'join',room:name})}return Promise.resolve(r.api)}};
  window.claude={use:n=>Promise.resolve(n==='room'?(ws||connect(),room):null)};
})();
