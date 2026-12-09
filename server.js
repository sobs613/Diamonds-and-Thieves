// Diamonds & Thieves: static site + tiny relay that lets players in the same game room see each other.
// No dependencies: plain Node (18+). Start with: node server.js
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000,PUB=path.join(__dirname,'public');
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.ico':'image/x-icon','.json':'application/json'};

const server=http.createServer((req,res)=>{
  let u=decodeURIComponent((req.url||'/').split('?')[0]);
  if(u==='/healthz'){res.writeHead(200);return res.end('ok')}
  if(u.endsWith('/'))u+='index.html';
  const f=path.normalize(path.join(PUB,u));
  if(!f.startsWith(PUB)){res.writeHead(403);return res.end()}
  fs.readFile(f,(err,data)=>{
    if(err){res.writeHead(404);return res.end('Not found')}
    res.writeHead(200,{'Content-Type':TYPES[path.extname(f)]||'application/octet-stream','Cache-Control':'no-cache'});
    res.end(data);
  });
});

// ---- minimal WebSocket (RFC 6455) ----
const rooms=new Map(); // room -> Map(peer -> {sock, presence})
const MAXMSG=16*1024,MAXROOMS=2000,MAXPEERS=24;
function send(sock,obj){
  if(sock.destroyed)return;
  const data=Buffer.from(JSON.stringify(obj));const n=data.length;
  let head;
  if(n<126)head=Buffer.from([0x81,n]);
  else if(n<65536){head=Buffer.alloc(4);head[0]=0x81;head[1]=126;head.writeUInt16BE(n,2)}
  else{head=Buffer.alloc(10);head[0]=0x81;head[1]=127;head.writeBigUInt64BE(BigInt(n),2)}
  sock.write(Buffer.concat([head,data]));
}
function broadcast(room,obj,except){const r=rooms.get(room);if(!r)return;for(const [peer,v] of r)if(peer!==except)send(v.sock,obj)}
function leave(sock,room){
  const r=rooms.get(room);if(!r||!r.has(sock.peer))return;
  if(r.get(sock.peer).sock!==sock)return;
  r.delete(sock.peer);sock.rooms.delete(room);
  if(!r.size)rooms.delete(room);else broadcast(room,{t:'left',room,peer:sock.peer});
}
function onMsg(sock,txt){
  let m;try{m=JSON.parse(txt)}catch(e){return}
  if(!m||typeof m!=='object')return;
  const room=typeof m.room==='string'&&/^[a-z0-9][a-z0-9_.-]{0,47}$/.test(m.room)?m.room:null;
  if(m.t==='hello'&&typeof m.peer==='string'&&/^[a-z0-9]{6,32}$/.test(m.peer)){sock.peer=m.peer;return}
  if(!sock.peer||!room)return;
  if(m.t==='join'){
    let r=rooms.get(room);
    if(!r){if(rooms.size>=MAXROOMS)return send(sock,{t:'err',room,code:'limit_reached'});r=new Map();rooms.set(room,r)}
    if(!r.has(sock.peer)&&r.size>=MAXPEERS)return send(sock,{t:'err',room,code:'limit_reached'});
    const old=r.get(sock.peer);
    r.set(sock.peer,{sock,presence:(old&&old.presence)||{}});sock.rooms.add(room);
    send(sock,{t:'peers',room,peers:[...r].map(([peer,v])=>({peer,p:v.presence}))});
    broadcast(room,{t:'pres',room,peer:sock.peer,p:r.get(sock.peer).presence},sock.peer);
  }else if(m.t==='pres'){
    const r=rooms.get(room);if(!r||!r.has(sock.peer))return;
    const p=m.p&&typeof m.p==='object'&&!Array.isArray(m.p)?m.p:{};
    if(Buffer.byteLength(JSON.stringify(p))>4096)return send(sock,{t:'err',room,code:'invalid_argument'});
    r.get(sock.peer).presence=p;
    broadcast(room,{t:'pres',room,peer:sock.peer,p},sock.peer);
  }else if(m.t==='leave')leave(sock,room);
}
server.on('upgrade',(req,sock)=>{
  const key=req.headers['sec-websocket-key'];
  if(!key||(req.headers.upgrade||'').toLowerCase()!=='websocket'){sock.destroy();return}
  const acc=crypto.createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acc}\r\n\r\n`);
  sock.setNoDelay(true);sock.rooms=new Set();sock.alive=true;
  let buf=Buffer.alloc(0),frag=[];
  sock.on('data',d=>{
    buf=Buffer.concat([buf,d]);
    if(buf.length>MAXMSG*2){sock.destroy();return}
    while(buf.length>=2){
      const fin=buf[0]&0x80,op=buf[0]&0x0f,masked=buf[1]&0x80;let len=buf[1]&0x7f,off=2;
      if(len===126){if(buf.length<4)return;len=buf.readUInt16BE(2);off=4}
      else if(len===127){if(buf.length<10)return;const big=buf.readBigUInt64BE(2);if(big>BigInt(MAXMSG)){sock.destroy();return}len=Number(big);off=10}
      if(len>MAXMSG||!masked){sock.destroy();return}
      if(buf.length<off+4+len)return;
      const mask=buf.slice(off,off+4),pl=Buffer.from(buf.slice(off+4,off+4+len));
      for(let i=0;i<pl.length;i++)pl[i]^=mask[i&3];
      buf=buf.slice(off+4+len);
      if(op===8){try{sock.write(Buffer.from([0x88,0]))}catch(e){}sock.end();return}
      if(op===9){sock.write(Buffer.concat([Buffer.from([0x8a,pl.length]),pl]));continue}
      if(op===10){sock.alive=true;continue}
      if(op===1||op===0){frag.push(pl);if(fin){const t=Buffer.concat(frag).toString('utf8');frag=[];if(t.length<=MAXMSG)onMsg(sock,t)}}
    }
  });
  const bye=()=>{for(const r of [...sock.rooms])leave(sock,r)};
  sock.on('close',bye);sock.on('error',bye);sock.on('end',bye);
  sockets.add(sock);sock.on('close',()=>sockets.delete(sock));
});
const sockets=new Set();
setInterval(()=>{for(const s of sockets){if(!s.alive){s.destroy();continue}s.alive=false;try{s.write(Buffer.from([0x89,0]))}catch(e){}}},25000);
server.listen(PORT,()=>console.log(`Diamonds & Thieves running on http://localhost:${PORT}`));
