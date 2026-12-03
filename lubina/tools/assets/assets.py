import numpy as np, shutil, sys
sys.path.insert(0,'.')
from PIL import Image
from bg import remove_white
S='/root/.claude/uploads/c11595a2-e863-5638-a5c6-1e0f5b195cdc/'
OUT='/home/user/tentativa-de-jogo/lubina/img/'
def clean(im, thr=60):
    a=np.array(im.convert('RGBA')); al=a[...,3].astype(int)
    al=np.where(al<=thr,0,np.clip((al-thr)*255//(200-thr),0,255))  # remove o halo ruidoso, mantém bordas suaves
    a[...,3]=al.astype('uint8'); o=Image.fromarray(a); return o
def trim(o, pad=0):
    b=o.getbbox(); 
    return o.crop((max(0,b[0]-pad),max(0,b[1]-pad),min(o.width,b[2]+pad),min(o.height,b[3]+pad)))
def fit(o, w=None, h=None):
    r=min((w or 1e9)/o.width,(h or 1e9)/o.height)
    return o.resize((max(1,round(o.width*r)),max(1,round(o.height*r))), Image.LANCZOS) if r<1 else o
def save(o,name,q=88):
    o.save(OUT+name+'.webp','WEBP',quality=q,method=6); print(name,o.size)
def sheet(f): return Image.open(S+f+'-image.png').convert('RGBA')
def cut(f, box, thr=60, w=None, h=None, name=None, q=88):
    o=trim(clean(sheet(f).crop(box),thr)); o=fit(o,w,h); save(o,name,q); return o
# 1. logo principal
logo=trim(clean(Image.open(S+'b363bed3-image.png'),40)); save(fit(logo,w=600),'logo',90)
# 2. laço (logo secundária)
bow=Image.open('img/bow-er3.png'); save(fit(bow,h=240),'laco',90)
# 3. favicon: pilha de livros com laço (cartela de ícones)
books=trim(clean(sheet('7f9d6295').crop((32,36,376,360))))
side=max(books.size); sq=Image.new('RGBA',(side,side),(0,0,0,0)); sq.alpha_composite(books,((side-books.width)//2,(side-books.height)//2))
for s in (16,32,48,180,512): sq.resize((s,s),Image.LANCZOS).save(OUT+'icon-%d.png'%s, optimize=True)
bs=bow.copy(); side=max(bs.size); sq2=Image.new('RGBA',(side,side),(0,0,0,0)); sq2.alpha_composite(bs,((side-bs.width)//2,(side-bs.height)//2))
sq2.resize((16,16),Image.LANCZOS).save(OUT+'icon-laco-16.png')
# 4. header original (bytes intactos)
shutil.copy(S+'06ded2b7-image.jpg', OUT+'header.jpg')
# 5/6. matérias
save(fit(remove_white(S+'74f35607-image.jpg'),h=520),'processo-civil',88)
save(fit(remove_white(S+'dfb238d9-image.jpg'),w=520),'direitos-reais',88)
# 7. selos da navegação (cartela 65285fb9, linha de selos y 700–868)
sh=sheet('65285fb9'); al=np.array(sh)[700:868,:,3]>60
cols=al.any(0); xs=[]; inrun=False
for x,v in enumerate(cols):
    if v and not inrun: start=x; inrun=True
    if not v and inrun: xs.append((start,x)); inrun=False
xs=[r for r in xs if r[1]-r[0]>60]; print('selos',xs)
names=['nav-inicio','nav-agenda','nav-atividades','nav-materias','nav-formatura','nav-grafico','nav-trofeu','nav-config']
for (x0,x1),n in zip(xs,names):
    if n in ('nav-formatura','nav-grafico','nav-trofeu'): continue
    cut('65285fb9',(x0-2,696,x1+2,872),w=112,name=n)
# selo em branco para o Pomodoro: selo do gráfico com o miolo coberto pela cor do papel
x0,x1=xs[5]; b=trim(clean(sh.crop((x0-2,696,x1+2,872)))); a=np.array(b).astype(float)
H,W=a.shape[:2]; yy,xx=np.mgrid[0:H,0:W]; cx,cy=W/2,H/2; r=np.hypot(xx-cx,yy-cy)
ring=(r>H*0.30)&(r<H*0.36); med=np.median(a[ring][:,:3],axis=0)
inner=r<H*0.335
noise=np.random.default_rng(1).normal(0,2.2,(H,W,1))
a[...,:3]=np.where(inner[...,None],np.clip(med+noise,0,255),a[...,:3])
save(fit(Image.fromarray(a.astype('uint8')),w=112),'nav-pomodoro')
# 8. ilustrações (cartela 7f9d6295)
for box,n in [((32,36,376,360),'il-livros'),((1176,68,1520,356),'il-calendario'),((56,372,368,708),'il-checklist'),((456,364,732,688),'il-caneta'),((792,680,1120,996),'il-cafe'),((364,720,736,996),'il-notebook'),((1160,736,1504,976),'il-envelope'),((420,20,760,352),'il-balanca'),((808,44,1132,344),'il-tribunal'),((808,396,1116,668),'il-estrela'),((1184,408,1484,668),'il-coracao'),((28,724,364,1012),'il-laco')]:
    cut('7f9d6295',box,w=200,h=200,name=n)
# livros com café (Pomodoro) e planner (estado vazio)
cut('65285fb9',(580,24,860,292),w=260,name='il-livros-cafe')
cut('65285fb9',(516,316,760,596),w=220,name='il-planner')
# 9. ornamentos (cartela dfb95fc6)
cut('dfb95fc6',(424,68,672,288),w=220,name='orn-laco')
cut('dfb95fc6',(140,320,248,448),w=60,name='orn-brilho')
cut('dfb95fc6',(252,364,324,448),w=40,name='orn-brilho-p')
cut('dfb95fc6',(604,352,684,452),w=60,name='orn-coracao')
cut('dfb95fc6',(68,452,1480,572),w=900,name='sep-fita')
cut('dfb95fc6',(248,720,1280,804),w=760,name='sep-arabesco')
cut('dfb95fc6',(180,884,1364,1016),w=800,name='sep-ramos')
# 10. selo de cera (concluídas)
cut('2291529a',(1124,620,1316,820),w=120,name='orn-selo')
# 11. texturas suaves (cartela 4x3)
tx=Image.open(S+'f6ff78b4-image.png').convert('RGB'); W,H=tx.size; tw,th=W/4,H/3
for (c,rw),n in [((0,0),'tx-aquarela'),((2,0),'tx-estrelas'),((3,1),'tx-gingham'),((1,2),'tx-lacos')]:
    t=tx.crop((int(c*tw+14),int(rw*th+14),int((c+1)*tw-14),int((rw+1)*th-14)))
    t=fit(t,w=360); t.save(OUT+n+'.webp','WEBP',quality=80); print(n,t.size)
