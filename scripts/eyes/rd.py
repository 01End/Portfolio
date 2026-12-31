import OpenEXR, numpy as np
def rd(f):
    out={}
    with OpenEXR.File(f) as e:
        for p in e.parts:
            for k,c in p.channels.items(): out['Depth' if 'Depth' in (k+p.name()) else 'Combined' if 'ombined' in (k+p.name()) else k]=np.asarray(c.pixels).astype('f')
    return out
