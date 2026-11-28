"""Build lookup fingerprints from PNG references named charNNNN.png.
Usage: python scripts/build_bank.py PATH_TO_PNGS  (requires numpy and opencv-python)
"""
from pathlib import Path
import json
import random
import sys
import cv2
import numpy as np

root = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1])
catalog = json.loads((root/'data/styles.json').read_text('utf-8'))
rng = random.Random(1427)
# Each bit compares two 5x5 neighbourhoods in the same colour channel.
pairs = [[rng.randrange(2,58), rng.randrange(2,48), rng.randrange(2,58),
          rng.randrange(2,48), rng.randrange(3)] for _ in range(256)]
ax, ay, bx, by, channel = np.asarray(pairs).T
cv2.setNumThreads(1)
entries = []
with (root/'data/fingerprints.bin').open('wb') as output:
    for path in sorted(source.glob('char*.png')):
        ident = int(path.stem[4:])
        if str(ident) not in catalog: continue
        im = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
        rgb = cv2.cvtColor(im, cv2.COLOR_BGRA2RGB if im.shape[2]==4 else cv2.COLOR_BGR2RGB)
        if im.shape[2] == 4:
            alpha = im[:,:,3:4].astype(np.float32)/255
            rgb = (rgb*alpha + 255*(1-alpha)).astype(np.uint8)
        h = round(104 * im.shape[0] / im.shape[1])
        rgb = cv2.resize(rgb, (104,h), interpolation=cv2.INTER_AREA)
        sums = cv2.boxFilter(rgb,cv2.CV_32S,(5,5),normalize=False)
        y,x = np.mgrid[0:h-49:4, 0:45:4]
        x,y = x.reshape(-1,1), y.reshape(-1,1)
        bits = sums[y+ay,x+ax,channel] > sums[y+by,x+bx,channel]
        packed = np.packbits(bits,axis=1,bitorder='little')
        entries.append([ident,len(packed)])
        output.write(packed.tobytes())
if not entries: raise ValueError('No character references matched the catalog')
(root/'data/fingerprints.json').write_text(json.dumps(dict(pairs=pairs,entries=entries),separators=(',',':')),encoding='utf8')
print(len(entries), 'portraits;', sum(n for _,n in entries),'fingerprints')
