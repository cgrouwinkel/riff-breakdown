# Makes the example clip: a drop D riff with five mistakes put in on purpose. Nobody plays it; it is drawn and computed.
import numpy as np, cairocffi as cairo, subprocess, json, sys
SR=44100; BPM=100; B=60/BPM; OPEN={6:38,5:45,4:50,3:55,2:59,1:64}; rng=np.random.default_rng(4)
def note(midi,dur,vel=1.0,mute=False,bend=None,slide=None,vib=False,ring=0.25,soft=False):
    n=int((dur+ring)*SR); t=np.arange(n)/SR; st=np.zeros(n)
    if slide is not None: k=np.clip((t-0.0)/0.07,0,1); st+=-slide*(1-k)
    if bend: amt,t0,t1=bend; k=np.clip((t-t0)/(t1-t0),0,1); st+=amt*(k*k*(3-2*k))
    if vib: st+=0.32*np.sin(2*np.pi*5.4*np.maximum(0,t-0.25))*np.clip((t-0.25)/0.2,0,1)
    f=440*2**((midi+st-69)/12); ph=2*np.pi*np.cumsum(f)/SR; y=np.zeros(n); f0=440*2**((midi-69)/12)
    for h in range(1,26):
        if f0*h>9000: break
        a=abs(np.sin(np.pi*h*0.17))/h**(1.0 if not mute else 1.7); d=(0.9+0.35*h*(f0/110)**0.4)*(1 if not mute else 9)
        y+=a*np.exp(-d*t)*np.sin(ph*h*np.sqrt(1+0.00006*h*h)+rng.uniform(0,6))
    if not soft:
        k=int(0.006*SR); nb=rng.normal(size=k)*np.hanning(k); nb=np.diff(nb,prepend=0); y[:k]+=nb*0.9
    y[:60 if not soft else 500]*=np.linspace(0,1,60 if not soft else 500); r=int(0.02*SR); e=int(dur*SR); y[e:]*=np.exp(-np.arange(n-e)/SR/0.018); return y*vel*0.22
# beat, [(string,fret)], length in beats, how, finger
R=[]
def bar(b,l): R.extend([(b*4+x[0],x[1],x[2],x[3] if len(x)>3 else {},x[4] if len(x)>4 else None) for x in l])
v1=lambda:[(0,[(6,0)],.5,{'mute':1}),(.5,[(6,0)],.5,{'mute':1}),(1,[(6,3)],.5,{},1),(1.5,[(6,5)],.5,{},3),(2,[(6,0)],.5,{'mute':1}),(2.5,[(6,0)],.5,{'mute':1}),(3,[(5,3)],.5,{},1),(3.5,[(5,5)],.5,{},3)]
v2=lambda:[(0,[(6,0)],.5,{'mute':1}),(.5,[(6,0)],.5,{'mute':1}),(1,[(5,5)],.5,{},3),(1.5,[(5,3)],.5,{},1),(2,[(4,5)],.5,{},3),(2.5,[(4,7)],.5,{'slide':2},3),(3,[(4,5)],.5,{},1),(3.5,[(4,7)],.5,{'hammer':1},3)]
ch=lambda f:[(6,f),(5,f),(4,f)]
v3=lambda:[(0,ch(0),1),(1,ch(3),1,{},1),(2,ch(5),1,{},1),(3,ch(3),.5,{},1),(3.5,ch(0),.5)]
v4=lambda a:[(0,[(3,7)],1.5,{'bend':a},3),(1.5,[(3,5)],.5,{},1),(2,[(4,7)],.5,{},3),(2.5,[(4,5)],.5,{},1),(3,[(4,7)],1,{'vib':1},3)]
bar(0,v1());bar(1,v2());bar(2,v3());bar(3,v4(2));bar(4,v1());bar(5,v2());bar(6,v3());bar(7,v4(1.62))
off={}; lev={}; how2={}
def at(b,x): return b*4+x
off[at(4,1)]=-0.058; off[at(6,2)]=0.066; lev[at(5,1.5)]=0.3; how2[at(5,3)]={'mute':1}
pre=6.4; ticks=[pre+i*B for i in range(4)]; zero=pre+4*B; end=zero+32*B+1.2; y=np.zeros(int((end+0.5)*SR)); truth=[]
def put(t,w): i=int(t*SR); y[i:i+len(w)]+=w[:len(y)-i]
for k,s in enumerate([6,5,4,3,2,1]): put(0.6+k*0.9,note(OPEN[s]+(0 if s!=2 else 0.14),0.85))
for t in ticks: n=int(0.03*SR); q=np.arange(n)/SR; put(t,0.25*np.sin(2*np.pi*6200*q)*np.hanning(n))
for (b,ns,ln,h,fg) in R:
    h={**h,**how2.get(b,{})}; t=zero+b*B+off.get(b,0)+rng.normal()*0.004; v=lev.get(b,1)*(1+rng.normal()*0.04)
    for j,(s,f) in enumerate(ns): put(t+j*0.004,note(OPEN[s]+f,ln*B*(0.96),v*(0.75 if len(ns)>1 else 1),mute='mute' in h,bend=(h['bend'],0.1,0.32) if 'bend' in h else None,slide=h.get('slide'),vib='vib' in h,soft='hammer' in h or 'slide' in h))
    truth.append(dict(t=round(t,3),beat=b,at=[dict(string=s,fret=f) for s,f in ns],len=ln*B,how=sorted(h),finger=fg))
y+=rng.normal(size=len(y))*0.0008; y=np.tanh(y*1.3)*0.8; y=y/np.max(np.abs(y))*0.8
import wave; w=wave.open('/tmp/ex.wav','wb'); w.setparams((1,2,SR,0,'NONE','')); w.writeframes((y*32767).astype('<i2').tobytes()); w.close()
json.dump(dict(zero=zero,ticks=ticks,bpm=BPM,notes=truth),open('./data/example.json','w'))
# picture: a neck seen from the front, nut on the right, the way a camera sees a right-handed player
W,H,FPS=1280,720,30; fp=lambda f:1-2**(-f/12)
U12=0.5
def hom(src,dst):
    A=[];b=[]
    for (x,y),(u,v) in zip(src,dst): A+= [[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]]; b+=[u,v]
    return np.append(np.linalg.solve(np.array(A,float),np.array(b,float)),1).reshape(3,3)
BASE=hom([(0,0),(0,1),(U12,1),(U12,0)],[(1082,205),(1094,290),(322,418),(306,314)])
def P(s,f,t):  # string, fret -> pixels, true perspective, with a little sway
    q=BASE@np.array([fp(f),(6-s)/5,1]); x,y=q[0]/q[2],q[1]/q[2]; a=np.radians(1.1*np.sin(t*0.9)); cx,cy=700,330; dx,dy=x-cx,y-cy; return cx+7*np.sin(t*0.7)+dx*np.cos(a)-dy*np.sin(a), cy+5*np.sin(t*1.1)+dx*np.sin(a)+dy*np.cos(a)
cor=[P(6,0,1.0),P(1,0,1.0),P(1,12,1.0),P(6,12,1.0)]; json.dump(cor,open('./data/example_corners.json','w'))
ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','bgra','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-i','/tmp/ex.wav','-c:v','libx264','-preset','slow','-crf','25','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-movflags','+faststart','-shortest','./public/demo/example.mp4'],stdin=subprocess.PIPE)
surf=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,H); g=cairo.Context(surf); g.set_line_cap(cairo.LINE_CAP_ROUND)
def quad(p,c): g.move_to(*p[0]); [g.line_to(*q) for q in p[1:]]; g.close_path(); g.set_source_rgb(*c); g.fill()
def finger(p,q,r,c):
    g.set_source_rgb(*c); g.set_line_width(2*r); g.move_to(*p); g.line_to(*q); g.stroke()
skin=(0.80,0.60,0.47); pos=[[2.6,-1.6] for _ in range(4)]
for k in range(int(end*FPS)):
    t=k/FPS; g.set_source_rgb(0.17,0.19,0.22); g.paint(); bx,by=P(3.5,19.5,t); g.set_source_rgb(0.42,0.13,0.10); g.arc(bx-120,by+40,215,0,7); g.fill(); g.arc(bx+60,by+175,150,0,7); g.fill()
    quad([P(7.1,-2.6,t),P(-0.1,-2.6,t),P(0.2,0,t),P(6.8,0,t)],(0.30,0.18,0.12)); quad([P(6.8,0,t),P(0.2,0,t),P(0.2,21,t),P(6.8,21,t)],(0.20,0.12,0.09))
    for f in (3,5,7,9,15,17,19): g.set_source_rgb(0.86,0.84,0.78); x,yy=P(3.5,f-0.5,t); g.arc(x,yy,5,0,7); g.fill()
    for s in (2,5): x,yy=P(s,11.5,t); g.set_source_rgb(0.86,0.84,0.78); g.arc(x,yy,5,0,7); g.fill()
    for f in range(0,22): g.set_source_rgb(*((0.93,0.91,0.85) if f==0 else (0.66,0.66,0.64))); g.set_line_width(6 if f==0 else 2.4); g.move_to(*P(6.8,f,t)); g.line_to(*P(0.2,f,t)); g.stroke()
    for s in range(1,7): g.set_source_rgb(0.80,0.78,0.72); g.set_line_width(0.9+s*0.28); g.move_to(*P(s,-1.5,t)); g.line_to(*P(s,24,t)); g.stroke()
    if t>pre-0.6:
        cur=[n for n in truth if n['t']-0.15<=t]; n=cur[-1] if cur else truth[2]; fr=[c for c in n['at'] if c['fret']]; base=None
        nx=next((m for m in (([n] if fr else [])+[m for m in truth if m['t']>t]) if any(c['fret'] for c in m['at'])),truth[2]); c0=max((c for c in nx['at'] if c['fret']),key=lambda c:c['string']); base=c0['fret']-((nx['finger'] or 1)-1)*(1 if (nx['finger'] or 1)<3 else 2/2); 
        for j in range(4):
            tf,ts=base+j-0.45,-0.9-0.35*(j%2)
            if fr and (n['finger'] or 1)==j+1: tf,ts=fr[0]['fret']-0.4,max(c['string'] for c in fr)
            pos[j][0]+=(tf-pos[j][0])*0.55; pos[j][1]+=(ts-pos[j][1])*0.6
        hx,hy=P(-5.2,sum(p[0] for p in pos)/4,t); g.set_source_rgb(0.72,0.52,0.40); g.save(); g.translate(hx,hy+20); g.scale(1.25,1); g.arc(0,0,74,0,7); g.restore(); g.fill(); g.set_line_width(92); g.move_to(hx+20,hy+60); g.line_to(hx+150,hy+420); g.stroke()
        for j in (3,2,1,0): a=P(pos[j][1],pos[j][0],t); b=P(-4.2,pos[j][0]*0.75+(sum(p[0] for p in pos)/4)*0.25,t); finger(b,a,12.5-(j==3)*2,tuple(v*(0.93+0.03*j) for v in skin))
    ff.stdin.write(bytes(surf.get_data()))
ff.stdin.close(); ff.wait(); print('zero',zero,'end',end,'corners',[tuple(round(v,1) for v in c) for c in cor])
