import numpy as np
from PIL import Image
from scipy import ndimage
O='/private/tmp/claude-501/s/468825780325/scratchpad/cyp/out/'
# camera frames in Blender world (z up): d = view dir, r = image right
D=[(0,-1,0),(0.866,-0.5,0),(0.866,0.5,0)]; R=[(-1,0,0),(-0.5,-0.866,0),(0.5,-0.866,0)]
cols=[];nrms=[]
for k in range(3):
    c=np.asarray(Image.open(O+f'imp_col{k}.png').convert('RGBA')).astype(np.float32)/255
    n=np.asarray(Image.open(O+f'imp_nrm{k}.png').convert('RGBA')).astype(np.float32)/255
    a=c[...,3]; N=n[...,:3]*2-1
    d=np.array(D[k]); r=np.array(R[k]); up=np.array([0,0,1.0]); f=-d
    tx=N@r; ty=N@up; tz=N@f
    flip=tz<0; tx[flip]*=-1; ty[flip]*=-1; tz=np.abs(tz)   # a card seen from its back: the side facing the eye
    H,W=a.shape
    # the crown's own roundness: per row, the silhouette's centre and half width -> a cylinder normal
    xs=np.arange(W)[None,:].repeat(H,0); m=a>0.3
    cx=np.where(m.any(1), (xs*m).sum(1)/np.maximum(m.sum(1),1), W/2)
    hw=np.where(m.any(1), np.array([ (np.ptp(np.nonzero(row)[0])/2+1) if row.any() else 1 for row in m]), 1.0)
    hw=ndimage.uniform_filter1d(hw.astype(float), 41); cx=ndimage.uniform_filter1d(cx.astype(float), 41)
    u=np.clip((xs-cx[:,None])/hw[:,None], -1, 1); cz=np.sqrt(np.clip(1-u*u,0,1))
    bx=0.45*tx+0.55*u; by=0.45*ty+0.1; bz=0.45*tz+0.55*cz
    L=np.sqrt(bx*bx+by*by+bz*bz)+1e-6; nn=np.stack([bx/L,by/L,bz/L],-1)*0.5+0.5
    # dilate colour and normal into the transparent texels (no dark fringe in the mips)
    inside=a>0.02; idx=ndimage.distance_transform_edt(~inside, return_distances=False, return_indices=True)
    rgb=c[...,:3][idx[0],idx[1]]; nn=nn[idx[0],idx[1]]
    cols.append(np.dstack([rgb,a])); nrms.append(nn)
C=np.concatenate(cols,1); Nn=np.concatenate(nrms,1)
Image.fromarray((C*255+0.5).astype(np.uint8),'RGBA').save(O+'vine_cypress5_imp.webp', quality=90, method=6)
Image.fromarray((Nn*255+0.5).astype(np.uint8),'RGB').save(O+'vine_cypress5_imp_nrm.jpg', quality=90)
print(C.shape)
