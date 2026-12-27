"""base.svg(meiro.kr/subway 도식) + layout.py -> public/map.svg, public/stations.json"""
import re,math,json,random,os
from layout import W,OFF,RIVER
H=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(H,'..','public')
src=open(f'{H}/base.svg').read(); SIGNS=json.load(open(f'{H}/signs.json')); LINES=json.load(open(f'{H}/meta.json'))['lines']
ln=src[src.index('<g class="ln">'):src.index('<g class="tl">')]; st=src[src.index('<g class="st">'):src.index('<g class="ov">')]
S=[]
for m in re.finditer(r'<circle ([^>]*)/>',st):
    a=dict(re.findall(r'([\w-]+)="([^"]*)"',m[1])); S.append((a['data-n'],float(a['cx']),float(a['cy']),a['data-l'].split(),float(a['r'])))
def key(n,l): return n+'|5' if n=='양평' and l=='4' else n
R={key(n,ls[0]):r for n,x,y,ls,r in S}; LS={key(n,ls[0]):[int(i) for i in ls] for n,x,y,ls,r in S}
P=[]
for m in re.finditer(r'<path d="([^"]*)" stroke="([^"]*)" stroke-width="([^"]*)"[^>]*data-l="(\d+)"',ln):
    v=[]
    for c,args in re.findall(r'([MLQ]) ?([-\d., ]+)',m[1]):
        n=[float(x) for x in re.findall(r'-?[\d.]+',args)]
        if c in 'MQ': v.append((n[0],n[1]))
        last=(n[-2],n[-1])
    v.append(last); it=[]; cum=0; segs=[]
    for a,b in zip(v,v[1:]): L=math.dist(a,b); segs.append((a,b,cum,L)); cum+=L
    for n,x,y,ls,r in S:
        if m[4] not in ls: continue
        best=(99,0)
        for a,b,c0,L in segs:
            if L<1e-6: continue
            t=max(0,min(1,((x-a[0])*(b[0]-a[0])+(y-a[1])*(b[1]-a[1]))/L/L)); d=math.dist((a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])),(x,y))
            if d<best[0]-1e-6: best=(d,c0+t*L)
        if best[0]<12: it.append((best[1],key(n,m[4]),(x,y)))
    c0=0
    for i in range(1,len(v)-1):
        c0+=math.dist(v[i-1],v[i]); a,b,d=v[i-1:i+2]
        t=abs((math.atan2(d[1]-b[1],d[0]-b[0])-math.atan2(b[1]-a[1],b[0]-a[0])+math.pi)%(2*math.pi)-math.pi)
        if t>.3 and all(math.dist(b,p[2])>=12 for p in it if p[1]): it.append((c0,'',b))
    it.sort(key=lambda t:t[0]); P.append([int(m[4]),m[2],float(m[3]),[(n,p) for _,n,p in it]])
orig={n:p for _,_,_,it in P for n,p in it if n}
spec={int(l.split(':')[0]):[t.strip() for t in l.split(':',1)[1].split('|')] for l in W.strip().splitlines()}
own={}  # 경로별 역 자리
def lay(i):
    l,c,w,it=P[i]
    if i not in spec: return it
    order=[n for n,_ in it if n]; anc=[]
    for t in spec[i]:
        m=re.match(r'(.*?)(?: (-?[\d.]+),(-?[\d.]+))?$',t); n=m[1]; p=(float(m[2]),float(m[3])) if m[2] else orig[n]
        if n!='~' and key(n,str(l)) not in order: raise SystemExit(f'{i}: {n} 없음 {order}')
        anc.append((key(n,str(l)) if n!='~' else '',p))
    ends=[n for n,_ in anc if n]
    if order.index(ends[0])>order.index(ends[-1]): order.reverse()
    assert (ends[0],ends[-1])==(order[0],order[-1]),(i,order[0],order[-1])
    tail=[]
    while not anc[-1][0]: tail.insert(0,anc.pop())
    out=[anc[0]]; k=0
    while k<len(anc)-1:
        j=k+1
        while not anc[j][0]: j+=1
        mid=order[order.index(anc[k][0])+1:order.index(anc[j][0])]; pts=[p for _,p in anc[k:j+1]]
        tot=sum(math.dist(a,b) for a,b in zip(pts,pts[1:])); items=[]; cum=0
        for a,b in zip(pts,pts[1:]):
            L=math.dist(a,b)
            for q,n in enumerate(mid):
                s=tot*(q+1)/(len(mid)+1)
                if cum<=s<cum+L: items.append((n,(a[0]+(b[0]-a[0])*(s-cum)/L,a[1]+(b[1]-a[1])*(s-cum)/L)))
            cum+=L; items.append(('',b))
        items[-1]=anc[j]; out+=items; k=j
    return out+tail
LAY=[lay(i) for i in range(len(P))]
pos={}
for i in [k for k in range(len(P)) if k in spec]+[k for k in range(len(P)) if k not in spec]:
    for n,p in LAY[i]:
        if not n: continue
        if n in pos and math.dist(p,pos[n])>.6 and not (i in(11,23)): print('자리 불일치',i,n,p,pos[n])
        pos.setdefault(n,p)
for n in('김포공항','마곡나루'): pos[n]=next(p for m,p in LAY[18] if m==n)
pos['동대문역사문화공원']=next(p for m,p in LAY[30] if m=='동대문역사문화공원')
for i,it in enumerate(LAY):
    for (m,a),(n,b) in zip(it,it[1:]):
        if math.dist(a,b)<9: continue
        g=math.degrees(math.atan2(b[1]-a[1],b[0]-a[0]))%45
        if min(g,45-g)>3: print('비스듬',i,m,a,n,b)
def shift(pts,o):  # 꺾은선을 오른쪽으로 o 만큼
    out=[]
    for k,p in enumerate(pts):
        ns=[]
        for a,b in [z for z in [(pts[k-1],p) if k else None,(p,pts[k+1]) if k<len(pts)-1 else None] if z]:
            L=math.dist(a,b); ns.append((-(b[1]-a[1])/L,(b[0]-a[0])/L))
        if len(ns)==1: n=ns[0]
        else:
            q=1+ns[0][0]*ns[1][0]+ns[0][1]*ns[1][1]; n=((ns[0][0]+ns[1][0])/q,(ns[0][1]+ns[1][1])/q)
        out.append((p[0]+n[0]*o,p[1]+n[1]*o))
    return out
def clean(v):
    o=[v[0]]
    for p in v[1:]:
        if math.dist(p,o[-1])>.3: o.append(p)
    k=1
    while k<len(o)-1:
        a,b,c=o[k-1:k+2]
        if abs((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]))<.02*math.dist(a,b)*math.dist(b,c): o.pop(k)
        else: k+=1
    return o
def path(v,r=13):
    v=clean(v); f=lambda p:f'{p[0]:.1f},{p[1]:.1f}'; d='M'+f(v[0])
    for a,b,c in zip(v,v[1:],v[2:]):
        q=min(6 if any(math.dist(b,p)<9 for p in pos.values()) else r,math.dist(a,b)/2,math.dist(b,c)/2); u=lambda e:(b[0]+(e[0]-b[0])*q/math.dist(e,b),b[1]+(e[1]-b[1])*q/math.dist(e,b))
        d+=f' L{f(u(a))} Q{f(b)} {f(u(c))}'
    return d+' L'+f(v[-1]),v
paths=[]; segs=[]
ordr=sorted(range(len(P)),key=lambda i:(P[i][0]==1,))  # 2호선은 맨 위에
for i in ordr:
    it=LAY[i]; names=[n for n,_ in it]; v=[]; cuts=sorted((sorted((names.index(a),names.index(b))),o) for k,a,b,o in OFF if k==i); k=0
    for (a,b),o in cuts: v+=[p for _,p in it[k:a+1]]+shift(clean([p for _,p in it[a:b+1]]),o); k=b
    v+=[p for _,p in it[k:]]; d,vv=path(v,4 if P[i][0]==1 else 13); paths.append(f'<path d="{d}" stroke="{P[i][1]}" stroke-width="{P[i][2]:g}" data-l="{P[i][0]}"/>'); segs+=zip(vv,vv[1:])
# --- 역 이름 자리: 선·역·다른 이름과 덜 겹치는 곳 ---
random.seed(3); names=list(pos)
OP={n:next((s['op'] for s in SIGNS.get(n.split('|')[0],[]) if s['l'] in [LINES[k][0] for k in LS[n]]),'etc') for n in names}
for n in names:
    if OP[n]=='etc' and 21 in LS[n]: OP[n]='sm'
fs=lambda n:12.5 if len(LS[n])>1 else 10.5
def cand(n):
    x,y=pos[n]; f=fs(n); w=len(n.split('|')[0])*f*.93; r=R[n]+3.5; k=r*.72
    for c,(tx,ty,an) in enumerate([(x+r,y+f*.36,'start'),(x-r,y+f*.36,'end'),(x,y-r-1,'middle'),(x,y+r+f*.8,'middle'),(x+k,y-k,'start'),(x-k,y-k,'end'),(x+k,y+k+f*.7,'start'),(x-k,y+k+f*.7,'end'),(x,y-r-f*1.15,'middle'),(x,y+r+f*1.95,'middle')]):
        x0=tx-(w if an=='end' else w/2 if an=='middle' else 0); yield (x0,ty-f*.82,x0+w,ty+f*.16),(tx,ty,an),c
def segbox(a,b,q,m):
    x0,y0,x1,y1=q[0]-m,q[1]-m,q[2]+m,q[3]+m; t0,t1=0,1; dx,dy=b[0]-a[0],b[1]-a[1]
    for p,r in((-dx,a[0]-x0),(dx,x1-a[0]),(-dy,a[1]-y0),(dy,y1-a[1])):
        if abs(p)<1e-9:
            if r<0: return 0
        elif p<0: t0=max(t0,r/p)
        else: t1=min(t1,r/p)
    return max(0,t1-t0)*math.hypot(dx,dy)
C={}
for n in names:
    C[n]=[]
    for q,t,c in cand(n):
        s=[0,0,0,0,1.5,1.5,1.5,1.5,7,7][c]+sum(6+z for z in (segbox(a,b,q,2.6) for a,b in segs) if z>0)
        for m in names:
            X,Y=pos[m]; e=R[m]+1
            if m!=n and q[0]<X+e and q[2]>X-e and q[1]<Y+e and q[3]>Y-e: s+=25
        C[n].append((q,t,s))
ov=lambda a,b:max(0,min(a[2],b[2])+4-max(a[0],b[0]))*max(0,min(a[3],b[3])+.5-max(a[1],b[1]))
nb={n:[m for m in names if m!=n and math.dist(pos[n],pos[m])<190] for n in names}
best=None
for tr in range(12):
    ch={n:min(range(10),key=lambda k:C[n][k][2]+random.random()*tr) for n in names}
    for _ in range(14):
        chg=0; random.shuffle(names)
        for n in names:
            k=min(range(10),key=lambda k:C[n][k][2]+sum((8+o) for o in (ov(C[n][k][0],C[m][ch[m]][0]) for m in nb[n]) if o))
            chg+=k!=ch[n]; ch[n]=k
        if not chg: break
    bad=[(n,m) for n in names for m in nb[n] if n<m and ov(C[n][ch[n]][0],C[m][ch[m]][0])]
    tot=sum(C[n][ch[n]][2] for n in names)+40*len(bad)
    if best is None or tot<best[0]: best=(tot,dict(ch),bad)
_,ch,bad=best; print('이름끼리 겹침',bad); print('선과 겹침',[n for n in names if C[n][ch[n]][2]>=8])
xs=[p[0] for p in pos.values()]; ys=[p[1] for p in pos.values()]
vb=(min(xs)-90,min(ys)-50,max(xs)-min(xs)+180,max(ys)-min(ys)+100)
rv=[tuple(map(float,m)) for m in re.findall(r'(-?\d+),(-?\d+)',RIVER)]
o=[f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(f"{v:.0f}" for v in vb)}">',f'<path class="rv" d="{path(rv,40)[0]}"/>','<g class="ln">',*paths,'</g><g class="st">']
for n in sorted(names,key=lambda n:list(R).index(n)):
    x,y=pos[n]; l=LS[n]; t=f'data-k="{n}"'
    o.append('<circle'+(' class="x"' if len(l)>1 else f' stroke="{LINES[l[0]][1]}"')+f' cx="{x:.1f}" cy="{y:.1f}" r="{R[n]:g}" {t} data-l="{" ".join(map(str,l))}"/>')
o.append('</g><g class="lbl">')
for n in names:
    x,y,a=C[n][ch[n]][1]; o.append(f'<text class="{"i" if len(LS[n])>1 else "r"} {OP[n]}" x="{x:.1f}" y="{y:.1f}" text-anchor="{a}" data-k="{n}">{n.split("|")[0]}</text>')
o.append('</g></svg>'); open(f'{OUT}/map.svg','w').write('\n'.join(o))
def op(n,k):
    o=next((s['op'] for s in SIGNS.get(n.split('|')[0],[]) if s['l']==LINES[k][0]),'etc')
    return 'sm' if k==21 else o
json.dump({'lines':LINES,'stations':{n:[[k,op(n,k),next((s['no'] for s in SIGNS.get(n.split('|')[0],[]) if s['l']==LINES[k][0]),'')] for k in LS[n]] for n in R}},open(f'{OUT}/stations.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(pos),'역')
