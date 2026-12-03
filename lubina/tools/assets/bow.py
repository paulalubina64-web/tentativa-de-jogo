import numpy as np
from PIL import Image, ImageFilter
from collections import deque
src='/root/.claude/uploads/c11595a2-e863-5638-a5c6-1e0f5b195cdc/b363bed3-image.png'
im=Image.open(src).convert('RGBA'); A=np.array(im)
def label(mask):
    H,W=mask.shape; lab=np.zeros((H,W),np.int32); n=0; info=[]
    ys,xs=np.nonzero(mask)
    for y,x in zip(ys,xs):
        if lab[y,x]: continue
        n+=1; q=deque([(y,x)]); lab[y,x]=n; c=0; x0=x1=x; y0=y1=y
        while q:
            cy,cx=q.popleft(); c+=1
            if cx<x0:x0=cx
            if cx>x1:x1=cx
            if cy<y0:y0=cy
            if cy>y1:y1=cy
            for ny,nx in ((cy+1,cx),(cy-1,cx),(cy,cx+1),(cy,cx-1)):
                if 0<=ny<H and 0<=nx<W and mask[ny,nx] and not lab[ny,nx]:
                    lab[ny,nx]=n; q.append((ny,nx))
        info.append((n,c,(x0,y0,x1,y1)))
    return lab,info
for er in (3,5,7,9):
    m=Image.fromarray(((A[...,3]>120)*255).astype('uint8')).filter(ImageFilter.MinFilter(er))
    lab,info=label(np.array(m)>0)
    big=[i for i in info if i[1]>500]
    print(er, [(i[0],i[1],i[2]) for i in big])
    # bow = component whose bbox contains the knot (~940,260)
    k=lab[260,940]
    if k and all(not (i[2][0]<300) for i in info if i[0]==k):
        bowmask=Image.fromarray(((lab==k)*255).astype('uint8')).filter(ImageFilter.MaxFilter(er+4))
        bm=np.array(bowmask)>0
        out=A.copy(); out[...,3]=np.where(bm,A[...,3],0)
        o=Image.fromarray(out); o=o.crop(o.getbbox()); o.save('img/bow-er%d.png'%er); print('saved',o.size)
        bg=Image.new('RGBA',o.size,(255,255,255,255)); bg.alpha_composite(o); bg.convert('RGB').save('img/bow-er%d.jpg'%er)
        break
