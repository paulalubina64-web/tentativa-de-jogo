import sys; sys.path.insert(0,'.')
import numpy as np
from PIL import Image
from collections import deque
S='/root/.claude/uploads/c11595a2-e863-5638-a5c6-1e0f5b195cdc/'
sh=Image.open(S+'65285fb9-image.png').convert('RGBA').crop((351,696,512,872))
a=np.array(sh); al=a[...,3].astype(int); thr=60
al=np.where(al<=thr,0,np.clip((al-thr)*255//(140),0,255)); a[...,3]=al
m=al>0; H,W=m.shape; lab=np.zeros((H,W),int); n=0; sizes={}
for y in range(H):
    for x in range(W):
        if m[y,x] and not lab[y,x]:
            n+=1; q=deque([(y,x)]); lab[y,x]=n; c=0
            while q:
                cy,cx=q.popleft(); c+=1
                for ny,nx in ((cy+1,cx),(cy-1,cx),(cy,cx+1),(cy,cx-1)):
                    if 0<=ny<H and 0<=nx<W and m[ny,nx] and not lab[ny,nx]: lab[ny,nx]=n; q.append((ny,nx))
            sizes[n]=c
big=max(sizes,key=sizes.get); a[...,3]=np.where(lab==big,a[...,3],0)
o=Image.fromarray(a.astype('uint8')); o=o.crop(o.getbbox()); o=o.resize((112,round(o.height*112/o.width)),Image.LANCZOS)
o.save('/home/user/tentativa-de-jogo/lubina/img/nav-atividades.webp','WEBP',quality=88,method=6); print(o.size)
