import http from 'http';import fs from 'fs';import {WebSocketServer} from 'ws';
const PORT=process.env.PORT||3000,L=10000,DUR=300000,SP=[[-38,-38],[38,-38],[-38,38],[38,38],[0,-38],[0,38],[-38,0],[38,0]];
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/html'});r.end(fs.readFileSync(new URL('./public/index.html',import.meta.url)))});
const wss=new WebSocketServer({server:srv}),rooms={};
const out=(p,m)=>p.ws.readyState==1&&p.ws.send(JSON.stringify(m));
const all=(R,m)=>{const s=JSON.stringify(m);for(const p of Object.values(R.pl))p.ws.readyState==1&&p.ws.send(s)};
const lobby=R=>all(R,{t:'l',host:R.host,go:R.go,t0:R.t0,pl:Object.values(R.pl).map(p=>({id:p.id,name:p.name,col:p.col,k:p.k,d:p.dd,sc:p.sc}))});
const gp=(a,ph)=>{const f=ph/100,i=Math.min(f|0,99),j=Math.min(i+1,99),k=f-i;return[0,1,2,3].map(n=>a[i*4+n]+(a[j*4+n]-a[i*4+n])*k)};
const flat=p=>{const o=[];let last=null;for(let i=0;i<100;i++)if(p.rec[i]){last=p.rec[i];break}if(!last)return null;
 for(let i=0;i<100;i++){last=p.rec[i]||last;o.push(+last[0].toFixed(1),+last[1].toFixed(1),+last[2].toFixed(1),+last[3].toFixed(2))}return o};
function spawn(R,p){let best=SP[0],bd=-1;for(const s of SP){let m=1e9;for(const o of Object.values(R.pl))if(o!==p&&o.hp>0)m=Math.min(m,Math.hypot(o.p[0]-s[0],o.p[2]-s[1]));if(m>bd){bd=m;best=s}}
 p.hp=100;p.inv=Date.now()+2500;p.p=[best[0],0,best[1],0];out(p,{t:'sp',x:best[0],z:best[1],yaw:Math.atan2(best[0],best[1])})}
function hurt(R,p,a){if(p.hp<=0||p.inv>Date.now())return 0;p.hp=Math.max(0,p.hp-a);if(p.hp>0)return 0;p.dd++;p.rs=Date.now()+3000;return 1}
function overlap(R,ps,ph,now){const gs=ps.filter(p=>R.gh[p.id]).map(p=>({p,a:gp(R.gh[p.id],ph),b:gp(R.gh[p.id],Math.min(ph+100,L-1))}));
 for(let i=0;i<gs.length;i++)for(let j=i+1;j<gs.length;j++){const A=gs[i],B=gs[j];if(A.a[1]<-20||B.a[1]<-20)continue;
  if(Math.hypot(A.a[0]-B.a[0],A.a[2]-B.a[2])>1.1||Math.abs(A.a[1]-B.a[1])>1.8)continue;
  if(Math.hypot(A.b[0]-A.a[0],A.b[2]-A.a[2])<.15||Math.hypot(B.b[0]-B.a[0],B.b[2]-B.a[2])<.15)continue;
  const k=A.p.id+'-'+B.p.id;if((R.ov[k]||0)>now)continue;R.ov[k]=now+1500;
  const da=hurt(R,A.p,15),db=hurt(R,B.p,15);
  all(R,{t:'ov',x:A.a[0],y:A.a[1],z:A.a[2],m:`${A.p.name} ✕ ${B.p.name} loop clash`});
  if(da&&!db)B.p.sc+=50;if(db&&!da)A.p.sc+=50;if(da||db)lobby(R)}}
wss.on('connection',ws=>{let P,R;
 ws.on('message',m=>{let d;try{d=JSON.parse(m)}catch{return}
  if(d.t==='join'&&!P){const c=String(d.room||Math.random().toString(36).slice(2,6)).slice(0,8).toUpperCase();
   R=rooms[c]??={c,pl:{},go:false,t0:0,cy:0,gh:{},ov:{},tk:0,n:0,host:0};
   if(Object.keys(R.pl).length>=10){out({ws},{t:'full'});return}
   P=R.pl[++R.n]={id:R.n,ws,name:String(d.name||'Player').slice(0,12),col:(d.col|0)%8,hp:100,k:0,dd:0,sc:0,p:[0,0,38,0],rec:[],lh:{},inv:0,rs:0};
   if(!R.pl[R.host])R.host=P.id;
   out(P,{t:'w',id:P.id,room:c});if(R.go)spawn(R,P);out(P,{t:'g',g:R.gh});lobby(R);return}
  if(!P)return;
  if(d.t==='ping')out(P,{t:'pong',c:d.c,T:Date.now()});
  else if(d.t==='p'&&P.hp>0&&Array.isArray(d.p)){const a=d.p.slice(0,4).map(Number);if(a.every(Number.isFinite))P.p=a}
  else if(d.t==='start'&&P.id===R.host&&!R.go){R.go=true;R.t0=Date.now()+5000;R.cy=0;R.gh={};R.ov={};R.tk=0;
   for(const p of Object.values(R.pl)){p.k=p.dd=p.sc=0;p.rec=[];p.lh={};spawn(R,p)}lobby(R);all(R,{t:'g',g:{}})}
  else if(d.t==='hit'&&R.go&&P.hp>0&&d.w>=0&&d.w<3){const v=R.pl[d.tg],g=R.gh[d.tg],now=Date.now(),W=[18,11,7],iv=[250,80,800];
   if(!v||!g||v===P||v.hp<=0||now-(P.lh[d.tg]||0)<iv[d.w]*.7)return;
   const ph=(now-R.t0)%L;let df=Math.abs(ph-d.ph);df=Math.min(df,L-df);if(df>800)return;
   const a=gp(g,((+d.ph%L)+L)%L);if(a[1]<-20||Math.hypot(a[0]-P.p[0],a[2]-P.p[2])>90)return;
   P.lh[d.tg]=now;const n=Math.min(d.n|0,8),h=Math.min(d.hs|0,n);
   if(hurt(R,v,W[d.w]*(n+h*.5))){P.k++;P.sc+=100;all(R,{t:'kf',m:`${P.name} ▸ ${v.name} (ghost shot)`});lobby(R)}}
 });
 ws.on('close',()=>{if(!P)return;delete R.pl[P.id];const ids=Object.keys(R.pl);if(!ids.length)delete rooms[R.c];else{if(R.host===P.id)R.host=+ids[0];lobby(R)}});
});
setInterval(()=>{const now=Date.now();for(const c in rooms){const R=rooms[c],ps=Object.values(R.pl);
 if(R.go){for(const p of ps)if(p.hp<=0&&now>p.rs)spawn(R,p);const e=now-R.t0;
  if(e>=DUR){R.go=false;lobby(R);all(R,{t:'end'})}
  else if(e>=0){const ph=e%L,cy=e/L|0;
   if(cy>R.cy){R.cy=cy;const g={};for(const p of ps){const f=flat(p);if(f)g[p.id]=R.gh[p.id]=f;p.rec=[]}all(R,{t:'g',g})}
   if(++R.tk%2==0){const i=ph/100|0;for(const p of ps)p.rec[i]=p.hp>0?p.p:[0,-99,0,0];overlap(R,ps,ph,now)}}}
 all(R,{t:'s',s:ps.map(p=>[p.id,...p.p,p.hp])})}},50);
srv.listen(PORT,()=>console.log('LOOP HUNT on :'+PORT));