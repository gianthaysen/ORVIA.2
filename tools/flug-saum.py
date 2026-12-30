#!/usr/bin/env python3
"""Schreibt in den Blaukanal der Flugtiefen, wie weit alles hinter der Kante vom nahen Ufer entfernt sind (0 = am Ufer, 255 = 30 Punkte entfernt).
Dort laufen zwei Ansichten weich ineinander, statt an der Uferlinie eine zweite, verschobene Kante zu zeigen. Rot und Grün (die Tiefe) bleiben unverändert."""
import glob,os,numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt as D,maximum_filter
for f in sorted(glob.glob('assets/flug/v[34]/*-*.png')):
    a=np.asarray(Image.open(f).convert('RGB')).copy();v=np.maximum(a[...,0].astype(int)*256+a[...,1],26)/65535;w=2.069/v
    # Uferlinie: Die Tiefenkarte liegt dort zwei bis drei Punkte neben dem Bild. Offenes Wasser mit der Entfernung des Ufers bekommt die Entfernung des Spiegelbilds dahinter.
    t=f.replace('.png','-tag.webp')
    if os.path.exists(t):
        c=np.asarray(Image.open(t).convert('RGB').resize((v.shape[1],v.shape[0]),Image.BOX)).astype(int);wasser=(w<50)&(c[...,0]<62)&(c[...,1]-c[...,0]>20);fern=w>70
        d,(iy,ix)=D(~fern,return_indices=True);q=wasser&(d<7);a[...,:2][q]=a[iy,ix][...,:2][q];v=np.maximum(a[...,0].astype(int)*256+a[...,1],26)/65535;w=2.069/v;print(f,'Ufer',int(q.sum()))
    kante=(w<45)&(maximum_filter(w,5)>2*w)            # nahes Ufer, direkt dahinter viel tiefer: dort endet, was diese Ansicht vom Wasser kennt
    b=np.full(v.shape,255,'uint8')
    if kante.any():b=np.where(w>60,np.clip((D(~kante)-1)/30,0,1)*255,255).round().astype('uint8')
    a[...,2]=b;Image.fromarray(a).save(f,optimize=True)
