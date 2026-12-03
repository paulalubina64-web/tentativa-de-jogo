import numpy as np, sys
from PIL import Image, ImageFilter
from collections import deque
def remove_white(path, flood_min=238, sat=20):
    im=Image.open(path).convert('RGB'); a=np.array(im).astype(float)
    H,W,_=a.shape
    minc=a.min(2); maxc=a.max(2)
    cand=(minc>=flood_min)&((maxc-minc)<=sat)
    bg=np.zeros((H,W),bool); q=deque()
    for x in range(W):
        for y in (0,H-1):
            if cand[y,x] and not bg[y,x]: bg[y,x]=True; q.append((y,x))
    for y in range(H):
        for x in (0,W-1):
            if cand[y,x] and not bg[y,x]: bg[y,x]=True; q.append((y,x))
    while q:
        y,x=q.popleft()
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            ny,nx=y+dy,x+dx
            if 0<=ny<H and 0<=nx<W and cand[ny,nx] and not bg[ny,nx]:
                bg[ny,nx]=True; q.append((ny,nx))
    # banda de borda: pixels de primeiro plano vizinhos do fundo recebem alfa suave
    bgimg=Image.fromarray((bg*255).astype('uint8'))
    near=np.array(bgimg.filter(ImageFilter.MaxFilter(5)))>0
    band=near&~bg
    alpha=np.ones((H,W))
    alpha[bg]=0
    whiteness=(255-minc)/ (255-200)
    alpha[band]=np.clip(whiteness[band],0,1)
    al=alpha[...,None]
    rgb=np.where(al>0.02,(a-255*(1-al))/np.maximum(al,0.02),a)
    rgb=np.clip(rgb,0,255)
    out=np.dstack([rgb,alpha*255]).astype('uint8')
    o=Image.fromarray(out,'RGBA')
    return o.crop(o.getbbox())
