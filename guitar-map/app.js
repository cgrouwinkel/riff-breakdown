'use strict';
{
const $=i=>document.getElementById(i);
const N=['C','C♯','D','E♭','E','F','F♯','G','G♯','A','B♭','B'];
/* strings are numbered 0 (thinnest) to 5 (thickest) */
const S=['high E','B','G','D','A','low E'],L=['e','B','G','D','A','E'],OPEN=[64,59,55,50,45,40];
const SHAPE=[[0,3],[0,3],[0,2],[0,2],[0,2],[0,3]];
const SONGS=[
 {id:'sultans',t:'Sultans of Swing',k:2,ch:['Dm','C','B♭','A','F'],parts:[['Verse','Dm C B♭ A'],['Verse, second half','F C B♭ Dm'],['End of the chorus','B♭ C Dm']],tip:'Pickup switch: middle. Clean tone.'},
 {id:'hotel',t:'Hotel California',k:11,capo:7,ch:['Em','B7','D','A','C','G','Am'],parts:[['Intro and verse, capo on fret 7','Em B7 D A C G Am B7']],tip:'Pickup switch: middle for the intro, toward the cable for the solo. Take the capo off for the solo. "Find notes" shows the solo.'},
 {id:'layla',t:'Layla',k:2,ch:['Dm','B♭','C'],parts:[['Riff and chorus','Dm B♭ C Dm']],tip:'Pickup switch: toward the cable. The verse moves to a different key, so use the neck for the riff and chorus.'},
 {id:'wayward',t:'Carry On Wayward Son',k:9,ch:['Am','G','F','C'],parts:[['Verse','Am G F G'],['Chorus','Am C G F']],tip:'Pickup switch: toward the cable.'}];
const EIGHT=['E','Em','A','Am','D','Dm','G','C'];
/* frets and fingers, thickest string first; x is not played */
const CH={E:['022100','023100'],Em:['022000','023000'],A:['x02220','001230'],Am:['x02210','002310'],D:['xx0232','000132'],Dm:['xx0231','000231'],G:['320003','210003'],C:['x32010','032010'],F:['133211','134211'],'B♭':['x13331','012341'],B7:['x21202','021304']};
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const sf=p=>p.split(':').map(Number),midi=p=>{const[s,f]=sf(p);return OPEN[s]+f},note=m=>N[m%12];
const label=p=>{const[s,f]=sf(p);return S[s]+' string, fret '+f},short=p=>{const[s,f]=sf(p);return S[s]+' string '+f};
const valid=p=>/^[0-5]:([0-9]|1[0-9]|2[0-2])$/.test(p);
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
let st={song:'sultans',key:9,happy:false,trail:[],name:'',edit:null,mode:'find',flip:false,tab:'lick',pad:'',tone:50},spots=[],gone=null,msg='';

/* ---------- sound: a plucked string per note, one voice per guitar string ---------- */
let ac=null,out=null,knob=null;const bright=()=>700*2**(st.tone/100*3.3);const cache={},V={};
const audio=()=>{
 if(!ac){const A=window.AudioContext||window.webkitAudioContext;if(!A)return null;
  try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
  ac=new A({latencyHint:'interactive'});
  out=ac.createGain();out.gain.value=.5;
  const lp=ac.createBiquadFilter(),cmp=ac.createDynamicsCompressor(),wet=ac.createGain(),room=ac.createConvolver();
  lp.type='lowpass';lp.frequency.value=bright();lp.Q.value=.5;knob=lp;wet.gain.value=.12;
  const n=Math.round(ac.sampleRate*1.1),ir=ac.createBuffer(2,n,ac.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)**3}
  room.buffer=ir;out.connect(lp);lp.connect(cmp);lp.connect(room).connect(wet).connect(cmp);cmp.connect(ac.destination)}
 if(ac.state!=='running')ac.resume().catch(()=>{});
 return ac};
for(const e of['touchend','click','keydown'])addEventListener(e,()=>{if(ac&&ac.state!=='running')audio()},{passive:true});
/* a soft finger pluck: mostly a bent-string shape with a little noise, and highs that fade sooner than lows */
const tone=m=>{if(cache[m])return cache[m];const sr=ac.sampleRate,f=440*2**((m-69)/12),n=Math.round(sr/f),b=ac.createBuffer(1,Math.round(sr*3),sr),d=b.getChannelData(0);
 const ring=10**(-3/(f*Math.max(2.8,6.5-(m-40)*.09))),w=m<52?2:1,pos=.16;let q=0,top=0;
 for(let i=0;i<n;i++){const x=i/n;q=.7*q+.3*(Math.random()*2-1);d[i]=.8*(x<pos?x/pos:(1-x)/(1-pos))-.4+q*.55}
 const e=d.slice(0,n);for(let i=0;i<n;i++)d[i]=(e[(i+n-1)%n]+2*e[i]+e[(i+1)%n])/4;
 const c=d.slice(0,n);let mean=0;for(const v of c)mean+=v/n;for(let i=0;i<n;i++)d[i]=c[i]-mean;
 for(let i=n;i<d.length;i++){const k=i-n-w;d[i]=ring*(.25*(k<0?d[k+n]:d[k])+.5*d[i-n]+.25*d[i-n+w])}
 for(let i=0;i<n*2;i++)top=Math.max(top,Math.abs(d[i]));for(let i=0;i<d.length;i++)d[i]*=.85/top;
 return cache[m]={b,r:f*n/sr}};
const hush=(v,t,len=.03)=>{try{v.g.gain.cancelScheduledValues(t);v.g.gain.setTargetAtTime(0,t,len/3);v.src.stop(t+len*2)}catch{}};
/* m: note, s: which string (so a new pluck stops the old one), up: bend in half steps */
const pluck=(m,{at=0,up=0,s=null,g=.8}={})=>{if(!audio())return;const{b,r}=tone(m),src=ac.createBufferSource(),gn=ac.createGain(),lf=ac.createBiquadFilter(),t=ac.currentTime+at;
 lf.type='lowpass';lf.Q.value=.4;lf.frequency.value=1100+3600*g;
 src.buffer=b;src.playbackRate.setValueAtTime(r,t);
 if(up){src.playbackRate.setValueAtTime(r,t+.3);src.playbackRate.linearRampToValueAtTime(r*2**(up/12),t+.7)}
 gn.gain.setValueAtTime(0,t);gn.gain.linearRampToValueAtTime(g,t+.005);gn.gain.setTargetAtTime(0,t+1.9,.3);src.connect(lf).connect(gn).connect(out);src.start(t);src.stop(t+2.75);
 const v={src,g:gn,m,r,t};if(s!=null){if(V[s])hush(V[s],t);V[s]=v}return v};
const play=t=>t.forEach((p,i)=>pluck(midi(p),{at:i*.36})),strum=t=>[...t].sort((a,b)=>midi(a)-midi(b)).forEach((p,i)=>pluck(midi(p),{at:i*.035,g:.6}));
const oneEach=t=>t.length>1&&new Set(t.map(p=>p[0])).size===t.length;

/* ---------- where the shape sits ---------- */
const spot=()=>{const g=SONGS.find(x=>x.id===st.song),k=g?g.k:st.key,h=!g&&st.happy;let f=(k+8)%12;if(h){f-=3;if(f<1)f+=12}else if(!f)f=12;return{g,k,h,box:f,home:h?f+3:f}};
const order=()=>st.flip?[5,4,3,2,1,0]:[0,1,2,3,4,5];

/* ---------- find-notes neck ---------- */
let cells=[];
const marked=(i,f)=>f===12?(i===1||i===3):([3,5,7,9,15,17,19,21].includes(f)&&i===2);
function neck(){const o=order(),R=Array.from({length:23},(_,f)=>f);
 $('grid').innerHTML=o.map((s,i)=>`<b>${L[s]}</b>`+R.map(f=>`<button class="f${f?'':' nut'}${marked(i,f)?' dot':''}" style="--w:${1+s*.7}px" data-p="${s}:${f}" aria-label="${S[s]} string, fret ${f}, ${note(OPEN[s]+f)}"><span></span></button>`).join('')).join('')+'<b style="height:auto"></b>'+R.map(f=>`<i data-f="${f}">${f||'open'}</i>`).join('');
 cells=[...document.querySelectorAll('.f')]}
const go=(f,smooth)=>{const c=cells.find(c=>c.dataset.p==='0:'+Math.max(0,f));if(c)$('neck').scrollTo({left:c.offsetLeft-42,behavior:smooth&&!calm()?'smooth':'auto'})};

/* ---------- chord pictures ---------- */
const pic=n=>{const[fr,fi]=CH[n],x=i=>16+i*14,y=f=>30+f*20;let o='';
 for(let i=0;i<6;i++)o+=`<path d="M${x(i)} 30V110" stroke="#06324f" stroke-width="${2.4-i*.3}"/>`;
 for(let f=0;f<5;f++)o+=`<path d="M16 ${y(f)}H86" stroke="#06324f" stroke-width="${f?1:4}"/>`;
 const one=[...fi].map((c,i)=>c==='1'?i:-1).filter(i=>i>=0);if(one.length>1)o+=`<path d="M${x(one[0])} 40H${x(one[one.length-1])}" stroke="#0a7fcb" stroke-width="15" stroke-linecap="round"/>`;
 [...fr].forEach((c,i)=>{if(c==='x'||c==='0')o+=`<text x="${x(i)}" y="24" text-anchor="middle" font-size="13" fill="#06324f">${c==='x'?'×':'○'}</text>`;
  else o+=`<circle cx="${x(i)}" cy="${y(+c)-10}" r="7.5" fill="#0a7fcb"/><text x="${x(i)}" y="${y(+c)-6}" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">${fi[i]}</text>`});
 return`<button data-c="${n}" aria-label="Hear ${n}"><span>${n}</span><svg viewBox="4 8 94 106" aria-hidden="true">${o}</svg></button>`};

/* ---------- strum mode: every finger is tracked on its own ---------- */
const stage=$('stage'),P=new Map();let wires=[],sc=[],last={t:0,n:[]};
const chord=()=>CH[st.pad]||null,solo=()=>st.pad==='solo';
const capo=()=>chord()&&spot().g?.capo&&spot().g.ch.includes(st.pad)?spot().g.capo:0;
const from=()=>solo()?spot().box:1;
const held=s=>{let f=-1,b=0;for(const p of P.values())if(p.z==='fret'&&p.s===s&&p.f>f){f=p.f;b=p.b}return f<0?null:{f,b}};
/* the fret a string sounds at now: a finger on it wins, then the chord, then open */
const at=s=>{const h=held(s);if(h)return h;const c=chord();if(c){const x=c[0][5-s];return x==='x'?null:{f:+x,b:0}}return{f:0,b:0}};
function build(){const o=order(),a=from(),k=spot().k;
 stage.innerHTML=o.map((s,i)=>`<b style="grid-area:${i+1}/1">${L[s]}</b>`+[0,1,2,3].map(j=>`<div class="c" data-p="${s}:${a+j}" style="grid-area:${i+1}/${j+2}"><span></span></div>`).join('')).join('')
  +'<div class="body"></div><b style="grid-area:7/1"></b>'+[0,1,2,3].map(j=>`<i style="grid-area:7/${j+2}">${a+j}</i>`).join('')+`<i style="grid-area:7/6">${capo()?'capo 7':'strum here'}</i>`
  +o.map((s,i)=>`<div class="wire" data-s="${s}" style="height:${2+s*.9}px;top:calc(var(--sh)*${i+.5} - ${1+s*.45}px)"></div>`).join('');
 sc=[...stage.querySelectorAll('.c')];wires=[];for(const w of stage.querySelectorAll('.wire'))wires[+w.dataset.s]=w;
 const c=chord();
 for(const e of sc){const[s,f]=sf(e.dataset.p),n=note(OPEN[s]+f),on=c?c[0][5-s]===String(f):solo()&&SHAPE[s].includes(f-a);
  e.classList.toggle('on',on);e.classList.toggle('root',on&&!c&&n===N[k]);e.firstChild.textContent=on?(c?c[1][5-s]:n):''}
 for(let s=0;s<6;s++)wires[s].classList.toggle('mute',!!c&&c[0][5-s]==='x');
 $('how').textContent=c?'Swipe across the strings with one finger or several, or pluck strings one at a time. The numbers show which finger goes where.':'Hold frets with one hand and pluck with the other. Slide a held finger up or down to bend.'}
const press=()=>{for(const e of sc){const[s,f]=sf(e.dataset.p);let h=false;for(const p of P.values())if(p.z==='fret'&&p.s===s&&p.f===f)h=true;e.classList.toggle('held',h)}};
function hit(s,g){const x=at(s);if(!x)return;const f=x.f+capo(),v=pluck(OPEN[s]+f,{s,g:g*.75});if(!v)return;if(x.b)tune(s);
 const t=performance.now();if(t-last.t>400)last={t,n:[]};last.t=t;last.n=last.n.filter(p=>+p[0]!==s);if(f<=22)last.n.push(s+':'+f);$('keepit').disabled=!last.n.length;
 if(!calm())wires[s].animate([{transform:'translateY(0)'},{transform:`translateY(${3*g+1}px)`},{transform:`translateY(${-2.5*g-1}px)`},{transform:`translateY(${1.5*g}px)`},{transform:'translateY(0)'}],{duration:90,iterations:4})}
/* slides, hammer-ons and bends change the note that is already ringing */
function tune(s){const v=V[s],x=at(s);if(!v||!x||ac.currentTime-v.t>2.6)return;v.src.playbackRate.setTargetAtTime(v.r*2**((OPEN[s]+x.f+capo()+x.b-v.m)/12),ac.currentTime,.012)}
const geo=e=>{const r=stage.getBoundingClientRect(),h=sc[0].getBoundingClientRect(),b=stage.querySelector('.body').getBoundingClientRect();return{x:e.clientX,y:e.clientY-r.top,h:h.height,fx:h.left,fw:(b.left-h.left)/4,bx:b.left}};
const row=(y,h)=>Math.min(5,Math.max(0,Math.floor(y/h)));
stage.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button)return;audio();try{stage.setPointerCapture(e.pointerId)}catch{}
 const q=geo(e),o=order();if(q.x<q.fx||q.y>q.h*6.4)return;
 if(q.x>=q.bx){P.set(e.pointerId,{z:'strum',y:q.y,t:e.timeStamp});const i=row(q.y,q.h);if(Math.abs(q.y-(i+.5)*q.h)<q.h*.36)hit(o[i],.8)}
 else{const s=o[row(q.y,q.h)],f=from()+Math.min(3,Math.floor((q.x-q.fx)/q.fw));P.set(e.pointerId,{z:'fret',s,f,y:q.y,b:0});press();hit(s,.6)}});
stage.addEventListener('pointermove',e=>{const p=P.get(e.pointerId);if(!p)return;const q=geo(e),o=order();
 if(p.z==='strum'){const d=q.y-p.y;if(!d)return;const v=Math.min(1,.45+Math.abs(d)/Math.max(4,e.timeStamp-p.t)*.35);
  for(let n=0;n<6;n++){const i=d>0?n:5-n,c=(i+.5)*q.h;if(d>0?(p.y<c&&q.y>=c):(p.y>c&&q.y<=c))hit(o[i],v)}
  p.y=q.y;p.t=e.timeStamp}
 else{const f=from()+Math.max(0,Math.min(3,Math.floor((q.x-q.fx)/q.fw))),dy=Math.abs(q.y-p.y)/q.h,b=Math.min(2,Math.max(0,dy-.18)*2.4);if(f!==p.f||b!==p.b){p.f=f;p.b=b;press();tune(p.s)}}});
for(const n of['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(n,e=>{if(P.delete(e.pointerId))press()});
for(const n of['contextmenu','selectstart','gesturestart','dragstart'])stage.addEventListener(n,e=>e.preventDefault());
stage.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});
stage.addEventListener('keydown',e=>{if(e.key>='1'&&e.key<='6'){hit(+e.key-1,.8)}else if(e.key===' '){e.preventDefault();for(let i=5;i>=0;i--)setTimeout(()=>hit(i,.7),(5-i)*28)}});
addEventListener('blur',()=>{P.clear();press()});

/* ---------- draw everything that depends on the song ---------- */
const keep=()=>write('guitar-map',st);
function map(){
 const{g,k,h,box,home}=spot();
 const pads=[...(g?g.ch:EIGHT),'solo','open'];if(!pads.includes(st.pad))st.pad=pads[0];
 for(const b of $('songs').children)b.setAttribute('aria-pressed',b.dataset.s===st.song);
 for(const b of $('keys').children)b.setAttribute('aria-pressed',+b.dataset.k===st.key);
 $('sad').setAttribute('aria-pressed',!st.happy);$('happy').setAttribute('aria-pressed',st.happy);$('other').hidden=!!g;
 const S1=st.mode==='strum';$('mFind').setAttribute('aria-pressed',!S1);$('mStrum').setAttribute('aria-pressed',S1);$('find').hidden=S1;$('jam').hidden=!S1;$('flip').setAttribute('aria-pressed',st.flip);
 $('where').textContent=S1?(capo()?'Chords are played with the capo on fret 7.':solo()?`Solo shape, starting at fret ${box}.`:''):`Home is ${N[k]}: thickest string, fret ${home}.`;
 const up=['2:'+(box+2),'1:'+(box+3)],goal=['1:'+box,'0:'+box];
 for(const c of cells){const p=c.dataset.p,[s,f]=sf(p),on=SHAPE[s].includes(f-box),b=up.includes(p),n=note(midi(p));
  c.classList.toggle('box',on);c.classList.toggle('home',on&&n===N[k]);c.classList.toggle('bend',b);c.classList.toggle('goal',goal.includes(p));c.firstChild.dataset.n=on?n+(b?'↑':''):''}
 for(const i of document.querySelectorAll('.grid>i'))i.classList.toggle('on',+i.dataset.f>=box&&+i.dataset.f<=box+3);
 $('bends').innerHTML=up.map((p,i)=>`<button class="small" data-b="${p}" data-g="${goal[i]}">Hear bend: ${short(p)} up to ${note(midi(goal[i]))}</button>`).join('');
 $('pads').innerHTML=pads.map(p=>`<button data-c="${p}" aria-pressed="${p===st.pad}">${p==='solo'?'Solo shape':p==='open'?'Open strings':p}</button>`).join('');
 $('prog').innerHTML=g?g.parts.map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''):'';
 $('tip').textContent=g?g.tip:'Start with these eight. Most songs use a handful of them.';
 $('cg').innerHTML=g?g.ch.map(pic).join(''):'';if(!g)$('det').open=true;
 const q=g?g.parts[0][1].split(' '):['E','Em'];
 $('p1').textContent=`Go back and forth between ${q[0]} and ${q[1]} on a steady beat. Count it like a drummer.`;
 $('p3').textContent=g?`Repeat ${q.slice(0,4).join(', ')} until it feels automatic, then hum over it.`:'Repeat any two chords from the song until they feel automatic, then hum over them.';
 build();marks()}
function marks(same){
 for(const c of cells){const p=c.dataset.p,pk=st.trail.includes(p),sm=same!=null&&!pk&&midi(p)===same;c.classList.toggle('pick',pk);c.classList.toggle('same',sm);c.firstChild.textContent=c.firstChild.dataset.n||(pk||sm?note(midi(p)):'')}
 const t=st.trail;$('trail').textContent=t.length?t.map(short).join(' → '):'Tap the neck to build a lick, or save a strum.';
 $('play').disabled=$('undo').disabled=$('clear').disabled=$('save').disabled=!t.length;$('strum').disabled=!oneEach(t);
 $('save').textContent=st.edit?'Save changes':'Save';$('say').textContent=msg;keep()}
function tab(id){st.tab=id;for(const b of document.querySelectorAll('[role=tab]')){const on=b.id==='t-'+id;b.setAttribute('aria-selected',on);b.tabIndex=on?0:-1;$(b.id.slice(2)).hidden=!on}keep()}
const mode=m=>{st.mode=m;map();if(m==='find')go(spot().box)};

$('mFind').onclick=()=>mode('find');$('mStrum').onclick=()=>{audio();mode('strum')};
$('flip').onclick=()=>{st.flip=!st.flip;const x=$('neck').scrollLeft;neck();map();$('neck').scrollLeft=x;msg=st.flip?'Thickest string on top, like looking down at your guitar.':'Thinnest string on top, like tab.';marks()};
$('pads').onclick=e=>{const b=e.target.closest('button');if(!b)return;audio();const x=$('pads').scrollLeft;st.pad=b.dataset.c;map();$('pads').scrollLeft=x;
 for(let s=0;s<6;s++){const v=V[s],a=at(s);if(v&&(!a||OPEN[s]+a.f+capo()!==v.m))hush(v,ac.currentTime,.09)}};
$('keepit').onclick=()=>{st.trail=last.n.slice().sort((a,b)=>midi(a)-midi(b));st.edit=null;msg='Got it. Name it and save it.';tab('lick');marks();$('name').scrollIntoView({block:'center',behavior:calm()?'auto':'smooth'})};
$('keepit').disabled=true;
$('tone').oninput=e=>{st.tone=+e.target.value;if(knob)knob.frequency.setTargetAtTime(bright(),ac.currentTime,.02);keep()};
$('tone').onchange=()=>strum(chord()?[0,1,2,3,4,5].filter(at).map(s=>s+':'+(at(s).f+capo())):['4:'+spot().box,'2:'+spot().box,'1:'+spot().box]);
$('grid').onclick=e=>{const c=e.target.closest('.f');if(!c)return;const p=c.dataset.p,m=midi(p);pluck(m);
 if(st.trail.length<32)st.trail.push(p);
 const twin=cells.filter(x=>x.dataset.p!==p&&midi(x.dataset.p)===m).map(x=>short(x.dataset.p));
 msg=`${note(m)}: ${label(p)}.`+(twin.length?` The same note is also at ${twin.join(', ')}.`:'');marks(m)};
$('songs').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.song=b.dataset.s;st.pad='';map();go(spot().box,1);b.scrollIntoView({block:'nearest',inline:'center'})};
$('keys').onclick=e=>{const b=e.target.closest('button');if(!b)return;st.key=+b.dataset.k;map();go(spot().box,1)};
$('sad').onclick=()=>{st.happy=false;map();go(spot().box,1)};$('happy').onclick=()=>{st.happy=true;map();go(spot().box,1)};
$('bends').onclick=e=>{const b=e.target.closest('button');if(!b)return;go(spot().box,1);pluck(midi(b.dataset.b),{up:2});pluck(midi(b.dataset.g),{at:1.7});msg=`Bend the ${label(b.dataset.b)} until it matches the ${label(b.dataset.g)}. You hear the bend, then the note to match.`;marks()};
$('play').onclick=()=>play(st.trail);$('strum').onclick=()=>strum(st.trail);
$('undo').onclick=()=>{st.trail.pop();msg='';marks()};
$('clear').onclick=()=>{st.trail=[];st.edit=null;st.name=$('name').value='';msg='';marks()};
$('name').oninput=e=>{st.name=e.target.value;keep()};
for(const id of['cg','eight'])$(id).onclick=e=>{const b=e.target.closest('button');if(!b)return;const up=id==='cg'&&spot().g?.capo||0;[...CH[b.dataset.c][0]].forEach((c,i)=>{if(c!=='x')pluck(OPEN[5-i]+ +c+up,{at:i*.035,g:.6})})};
document.querySelector('.tabs').onclick=e=>{const b=e.target.closest('button');if(b)tab(b.id.slice(2))};
document.querySelector('.tabs').onkeydown=e=>{const T=[...document.querySelectorAll('[role=tab]')],i=T.indexOf(document.activeElement),d={ArrowRight:1,ArrowLeft:-1}[e.key];if(d&&i>=0){const b=T[(i+d+4)%4];tab(b.id.slice(2));b.focus()}};

/* ---------- saved spots, kept in this browser ---------- */
const songName=id=>(SONGS.find(s=>s.id===id)||{t:'Another song'}).t;
const clean=a=>(Array.isArray(a)?a:[]).filter(s=>s&&Array.isArray(s.notes)&&s.notes.length&&s.notes.length<=32&&s.notes.every(p=>typeof p==='string'&&valid(p))).map(s=>({id:String(s.id||Math.random().toString(36).slice(2)),name:String(s.name||'Untitled').slice(0,60),song:String(s.song||'other'),key:Number.isInteger(s.key)&&s.key>=0&&s.key<12?s.key:9,happy:!!s.happy,notes:s.notes,at:+s.at||0}));
const store=()=>{const ok=write('guitar-map-spots',spots);list();return ok};
function list(){$('none').hidden=!!spots.length||!!gone;$('send').disabled=!spots.length;$('t-saved').textContent=spots.length?`Saved (${spots.length})`:'Saved';
 $('list').innerHTML=spots.map(s=>`<li><strong>${esc(s.name)}</strong><span>${esc(songName(s.song))}: ${s.notes.map(short).join(' → ')}</span><div class="row"><button data-a="show" data-i="${esc(s.id)}">Show on neck</button><button data-a="hear" data-i="${esc(s.id)}">Hear</button><button data-a="del" data-i="${esc(s.id)}">Delete</button></div></li>`).join('')+(gone?`<li><span>Deleted "${esc(gone.name)}".</span><div class="row"><button data-a="back">Undo delete</button></div></li>`:'')}
$('save').onclick=()=>{if(!st.trail.length)return;const old=spots.find(s=>s.id===st.edit),name=st.name.trim()||`${songName(st.song)} idea`,d={id:old?old.id:Date.now().toString(36),name,song:st.song,key:st.key,happy:st.happy,notes:[...st.trail],at:old?old.at:Date.now()};
 const was=spots;spots=old?spots.map(s=>s===old?d:s):[d,...spots];
 if(store()){st.trail=[];st.edit=null;st.name=$('name').value='';msg=`Saved "${name}".`;try{navigator.storage?.persist?.()}catch{}}else{spots=was;list();msg="That didn't save. This browser is blocking storage, which private tabs often do."}marks()};
$('list').onclick=e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.a,s=spots.find(x=>x.id===b.dataset.i);
 if(a==='back'&&gone){spots=[gone,...spots].sort((x,y)=>y.at-x.at);gone=null;store();return}
 if(!s)return;
 if(a==='hear')(oneEach(s.notes)&&s.notes.length>2?strum:play)(s.notes);
 if(a==='show'){Object.assign(st,{song:SONGS.some(x=>x.id===s.song)?s.song:'other',key:s.key,happy:s.happy,trail:[...s.notes],name:s.name,edit:s.id,mode:'find'});$('name').value=s.name;msg='Loaded. Change it here, or tap Clear to start something new.';tab('lick');map();go(Math.min(...s.notes.map(p=>sf(p)[1]))-1);scrollTo({top:0,behavior:calm()?'auto':'smooth'});(oneEach(s.notes)&&s.notes.length>2?strum:play)(s.notes)}
 if(a==='del'){gone=s;spots=spots.filter(x=>x!==s);if(st.edit===s.id)st.edit=null;store();marks()}};
/* a link carries every saved spot to another device */
const pack=()=>location.href.split('#')[0]+'#spots='+btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(spots)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unpack=u=>{const m=/#spots=([\w-]+)/.exec(u);if(!m)return null;try{return clean(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)))))}catch{return null}};
function bring(u){const got=unpack(u);if(!got||!got.length){msg="That link doesn't have any saved spots in it.";marks();return false}
 const have=new Set(spots.map(s=>s.id)),add=got.filter(s=>!have.has(s.id));spots=[...spots,...add].sort((a,b)=>b.at-a.at);const ok=store();msg=!ok?"That didn't save. This browser is blocking storage.":add.length?`Added ${add.length} spot${add.length>1?'s':''}.`:'You already have all of those.';tab('saved');marks();return ok}
$('send').onclick=async()=>{const url=pack();if(navigator.share)try{await navigator.share({title:'My guitar spots',url});return}catch(e){if(e.name==='AbortError')return}
 try{await navigator.clipboard.writeText(url);msg='Link copied. Open it on your other device, or paste it under Bring in a link.'}catch{$('paste').hidden=false;$('link').value=url;$('link').select();msg='Copy this link and open it on your other device.'}marks()};
$('bring').onclick=()=>{$('paste').hidden=!$('paste').hidden;if(!$('paste').hidden){$('link').value='';$('link').focus()}};
$('add').onclick=()=>{if(bring($('link').value)){$('link').value='';$('paste').hidden=true}};
const hash=()=>{if(location.hash.startsWith('#spots=')){bring(location.hash);history.replaceState(null,'',location.pathname)}};
addEventListener('hashchange',hash);
addEventListener('storage',e=>{if(e.key==='guitar-map-spots'){spots=clean(read('guitar-map-spots',[]));list()}});

/* ---------- start ---------- */
$('songs').innerHTML=SONGS.map(s=>`<button data-s="${s.id}">${s.t}</button>`).join('')+'<button data-s="other">Another song</button>';
$('keys').innerHTML=[4,5,6,7,8,9,10,11,0,1,2,3].map(k=>`<button data-k="${k}">${N[k]}</button>`).join('');
$('eight').innerHTML=EIGHT.map(pic).join('');
const o=read('guitar-map',{});
if(o.song==='other'||SONGS.some(s=>s.id===o.song))st.song=o.song;
if(Number.isInteger(o.key)&&o.key>=0&&o.key<12)st.key=o.key;
st.happy=!!o.happy;st.flip=!!o.flip;st.mode=o.mode==='strum'?'strum':'find';st.pad=String(o.pad||'');if(o.tone>=0&&o.tone<=100)st.tone=+o.tone;$('tone').value=st.tone;
if(Array.isArray(o.trail))st.trail=o.trail.filter(p=>typeof p==='string'&&valid(p)).slice(0,32);
st.name=String(o.name||'').slice(0,60);st.edit=typeof o.edit==='string'?o.edit:null;
spots=clean(read('guitar-map-spots',[]));$('name').value=st.name;
neck();list();map();tab(['lick','saved','chords','plan'].includes(o.tab)?o.tab:'lick');go(spot().box);hash();
document.fonts?.ready.then(()=>go(spot().box));
}
