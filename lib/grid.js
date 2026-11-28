// Style-grid geometry and ownership detection, from the MIT issue #79 reader.
const SHOT_HEIGHT=720, PITCH=128.6, CELL=120;
const PATCH={x0:30,x1:90,y0:35};
const roundHalfEven = (v) => {
    const r = Math.round(v);
    return r - v === 0.5 && r % 2 !== 0 ? r - 1 : r;
};
const clamp8 = (v) => (v < 0 ? 0 : v > 255 ? 255 : roundHalfEven(v));

/** Per-axis sample weights of OpenCV INTER_AREA: box filter when shrinking, its linear variant when enlarging. */
function axisWeights(ssize, dsize) {
    const scale = ssize / dsize;
    const tab = [];
    for (let d = 0; d < dsize; d++) {
        const cell = [];
        if (scale >= 1) {
            const fs1 = d * scale;
            const fs2 = fs1 + scale;
            const cw = Math.min(scale, ssize - fs1);
            let s2 = Math.floor(fs2);
            let s1 = Math.ceil(fs1);
            s2 = Math.min(s2, ssize - 1);
            s1 = Math.min(s1, s2);
            if (s1 - fs1 > 1e-3)
                cell.push({ s: s1 - 1, w: (s1 - fs1) / cw });
            for (let s = s1; s < s2; s++)
                cell.push({ s, w: 1 / cw });
            if (fs2 - s2 > 1e-3)
                cell.push({ s: s2, w: Math.min(fs2 - s2, 1, cw) / cw });
        }
        else {
            let s = Math.floor(d * scale);
            let fx = d + 1 - (s + 1) / scale;
            fx = fx <= 0 ? 0 : fx - Math.floor(fx);
            if (s >= ssize - 1) {
                s = ssize - 1;
                fx = 0;
            }
            cell.push({ s, w: 1 - fx });
            if (fx > 0)
                cell.push({ s: s + 1, w: fx });
        }
        tab.push(cell);
    }
    return tab;
}
/** OpenCV INTER_AREA resize of an RGB image. */
function resizeArea(src, dw, dh) {
    const { width: sw, height: sh, data } = src;
    const out = new Uint8Array(dw * dh * 3);
    const sx = sw / dw;
    const sy = sh / dh;
    if (Number.isInteger(sx) && Number.isInteger(sy) && sx >= 1 && sy >= 1) {
        // integer factor: plain block average, rounded half up
        const area = sx * sy;
        for (let y = 0; y < dh; y++)
            for (let x = 0; x < dw; x++)
                for (let c = 0; c < 3; c++) {
                    let s = 0;
                    for (let j = 0; j < sy; j++)
                        for (let i = 0; i < sx; i++)
                            s += data[((y * sy + j) * sw + x * sx + i) * 3 + c];
                    out[(y * dw + x) * 3 + c] = Math.floor((s + area / 2) / area);
                }
        return { width: dw, height: dh, data: out };
    }
    const wx = axisWeights(sw, dw);
    const wy = axisWeights(sh, dh);
    const rowBuf = new Float64Array(dw * 3);
    const acc = new Float64Array(dw * 3);
    for (let y = 0; y < dh; y++) {
        acc.fill(0);
        for (const { s: srow, w: wyv } of wy[y]) {
            rowBuf.fill(0);
            const base = srow * sw * 3;
            for (let x = 0; x < dw; x++)
                for (const { s, w } of wx[x]) {
                    const o = base + s * 3;
                    rowBuf[x * 3] += data[o] * w;
                    rowBuf[x * 3 + 1] += data[o + 1] * w;
                    rowBuf[x * 3 + 2] += data[o + 2] * w;
                }
            for (let k = 0; k < acc.length; k++)
                acc[k] += rowBuf[k] * wyv;
        }
        for (let k = 0; k < acc.length; k++)
            out[y * dw * 3 + k] = clamp8(acc[k]);
    }
    return { width: dw, height: dh, data: out };
}
function dropAlpha(img) {
    const out = new Uint8Array(img.width * img.height * 3);
    for (let p = 0, q = 0; q < out.length; p += 4, q += 3) {
        out[q] = img.data[p];
        out[q + 1] = img.data[p + 1];
        out[q + 2] = img.data[p + 2];
    }
    return { width: img.width, height: img.height, data: out };
}
function phase(profile, pitch) {
    let best = -1;
    let bp = 0;
    for (let p10 = 0; p10 < Math.trunc(pitch * 10); p10++) {
        const p = p10 / 10;
        let s = 0;
        let n = 0;
        for (let k = 0; p + k * pitch < profile.length; k++, n++)
            s += profile[Math.trunc(p + k * pitch)];
        const v = Math.fround(s / n);
        if (v > best) {
            best = v;
            bp = p;
        }
    }
    return bp;
}
// The cap is the number AFTER the slash. The crown in a tile only means max level.
const capTemplates = [{"cap":80,"mask":["000111110000001111000","001000011000011000100","011000001000010000110","011000001000110000010","011000011000100000010","000100110000100000010","000111110000100000011","001100011000100000011","010000001000100000010","010000000100110000010","110000001100110000010","011000001000010000110","001100111000001001100","000111110000000111000"]},{"cap":100,"mask":["001100000111100000001111000","011100001100110000011001100","111100011000011000110000110","001100011000011000110000110","001100110000011001100000110","001100110000011001100000110","001100110000001101100000011","001100110000001101100000011","001100110000011001100000110","001100110000011001100000110","001100011000011000110000110","001100011000110000110001100","001100001111110000011111100","001100000111100000001111000"]},{"cap":80,"mask":["001111110000001111100","011100011000011001110","011000001000110000110","011000001000110000010","011100011000110000011","001111110000100000011","001111110001100000011","011100111000100000011","011000001100110000011","110000001100110000011","110000001100110000110","011000001100111000110","011110111000011111100","000111110000001111000"]},{"cap":60,"mask":["0000111000000111100","0001100000001000100","0011000000010000010","0100000000010000011","1100000000110000011","1101110000100000011","1110001100100000011","1000000100100000011","1000000100100000011","1000000100010000011","1100000100010000011","1100001100011000110","0110011100001101100","0001100000000111000"]},{"cap":50,"mask":["0111111100001111100","0110000000011101110","1100000000011000110","1100000000110000011","1100000000110000011","1111110000110000011","0101111000110000011","0000001100110000011","0000001100110000011","0000001100110000011","0000001100110000011","1000001100011000110","1111111000011111100","0111110000000111000"]},{"cap":100,"mask":["00100000011110000000111100","01100000110011000001100110","10100001100001000011000010","00100001000000100010000001","00100001000000100010000001","00100011000000100110000001","00100011000000100110000001","00100011000000100110000001","00100011000001100110000001","00100001000000100010000001","00100001000001100010000011","00100000100001000001000010","00100000110110000001101100","00100000001110000000011100"]},{"cap":60,"mask":["00000111000001111100","00001110000011101110","00011000000011000110","00110000000110000011","01100000000110000011","01111111000110000011","01110011100110000011","11100001100110000011","11000000110110000011","01000000110110000011","01100000110110000011","01100001100011000110","00111111100011111100","00011110000000111000"]},{"cap":90,"mask":["00111111000001111100","01110011100011101110","01100001100011000110","11000000100110000011","11000000100110000011","01100000110110000011","01100001100110000011","00111111100110000011","00011111100110000011","00000001100110000011","00000011000110000011","00000110000011000110","00011100000011111100","00010000000000111000"]}];
const awakenedGem = [[155,75,57],[47,40,40],[255,177,11],[60,60,59],[242,240,234],[229,228,228],[255,250,128],[255,222,31],[12,96,180],[128,71,88],[171,56,58],[182,182,182],[71,223,227],[0,177,206],[0,102,146],[0,131,176],[0,72,105],[90,86,107],[71,237,239],[0,238,238],[0,149,140],[0,227,226],[0,125,121],[104,86,113],[71,238,210],[0,220,166],[0,243,228],[0,246,230],[0,250,241],[102,86,111],[232,157,159],[248,100,59],[0,251,225],[143,49,48],[150,74,96],[229,228,228],[171,171,167],[168,168,164],[232,108,104],[133,133,130],[170,171,167],[172,173,175]];
function pixelAt(img,x,y) {
    return (Math.trunc(y)*img.width+Math.trunc(x))*3;
}
function hasAwakenedGem(crop) {
    // Compare the turquoise centre AND the coloured hexagonal rim.
    for(let y=54;y<=99;y++) for(let x=79;x<=95;x++) {
        let error=0, sample=0;
        for(let j=0;j<=18 && error<2900;j+=3) for(let i=0;i<=15;i+=3) {
            const off=pixelAt(crop,x+i,y+j), target=awakenedGem[sample++];
            // Ignore background and anti-aliased pixels outside the gem.
            if(!(target[0]<80 && target[2]>95 || target[0]>220 && target[2]<110 || j===18 && i===6))continue;
            for(let c=0;c<3;c++) error+=Math.abs(crop.data[off+c]-target[c]);
        }
        if(error<2900) return true;
    }
    return false;
}
function isSelected(crop) {
    function goldSide(start,end) {
        for(let x=start;x<=end;x++) {
            let count=0;
            for(let y=46;y<=74;y+=4) {
                const p=pixelAt(crop,x,y), r=crop.data[p], g=crop.data[p+1], b=crop.data[p+2];
                if(r>190 && r-g>20 && r-g<75 && g-b>57 && g-b<125) count++;
            }
            if(count>=7) return true;
        }
        return false;
    }
    return goldSide(1,13)&&goldSide(108,119);
}
function panelCap(img,shift) {
    // Anchor on the slash: it slopes left as it descends and is taller than a digit.
    const ink=(x,y)=>img.data[pixelAt(img,x,y)+1]<177;
    for(let delta=-5;delta<=5;delta++) {
        const dx=shift+delta;
        if(!ink(476+dx,202)||!ink(474+dx,208)||!ink(470+dx,216))continue;
        let x0=9999,y0=9999,x1=0,y1=0;
        for(let y=194;y<=220;y++)for(let x=481+dx;x<=534+dx;x++)if(ink(x,y)) {
            x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
        }
        const w=x1-x0+1,h=y1-y0+1;
        if(w<12||w>34||h<10||h>21)continue;
        const scores=new Map();
        for(const {cap,mask} of capTemplates) {
            const height=mask.length,width=mask[0].length;
            if(Math.abs(width-w)>2||Math.abs(height-h)>2)continue;
            let both=0,any=0;
            for(let j=0;j<height;j++)for(let i=0;i<width;i++) {
                const a=mask[j][i]==='1',b=ink(x0+Math.floor((i+.5)*w/width),y0+Math.floor((j+.5)*h/height));
                if(a||b)any++;if(a&&b)both++;
            }
            scores.set(cap,Math.max(scores.get(cap)||0,both/any));
        }
        const [first,second]=[...scores].sort((a,b)=>b[1]-a[1]);
        if(first && first[1]>=.77 && first[1]-(second?.[1]||0)>=.055)return first[0];
    }
    return null;
}
function readStyleEvidence(img,cells) {
    if(!cells.length)return;
    for(const cell of cells)cell.awakened=hasAwakenedGem(cell.crop);
    const marked=cells.filter(cell=>isSelected(cell.crop));
    if(marked.length!==1)return;
    const shift=Math.round(cells[0].x)-653;
    if(365+shift<0 || 545+shift>=img.width)return;
    const cap=panelCap(img,shift);
    if(cap)marked[0].cap=cap;
    // Five gold star glyphs are independent evidence if the level digits are unreadable.
    let goldStars=0;
    for(let k=0;k<5;k++) {
        let pixels=0;
        const cx=376+shift+Math.round(20.5*k);
        for(let y=118;y<=135;y++)for(let x=cx-6;x<=cx+6;x++) {
            const i=pixelAt(img,x,y),r=img.data[i],g=img.data[i+1],b=img.data[i+2];
            if(r>175 && r>b+65 && g>b+37 && r>=g)pixels++;
        }
        if(pixels>=18)goldStars++;
    }
    marked[0].fiveStars=goldStars===5;
}

/** Cut the visible 5-column grid of a style screenshot (any aspect ratio) into 120x120 cells. */
function findGridCells(shot) {
    const img = resizeArea(dropAlpha(shot), Math.round((shot.width * SHOT_HEIGHT) / shot.height), SHOT_HEIGHT);
    const W = img.width;
    const g = new Float32Array(W * SHOT_HEIGHT);
    for (let i = 0; i < g.length; i++) {
        const [r, gg, b] = [img.data[i * 3], img.data[i * 3 + 1], img.data[i * 3 + 2]];
        g[i] = (r * 4899 + gg * 9617 + b * 1868 + 8192) >> 14; // OpenCV RGB->gray
    }
    const colMean = (x, y0, y1) => {
        let s = 0;
        for (let y = y0; y < y1; y++)
            s += g[y * W + x];
        return Math.fround(s / (y1 - y0));
    };
    // the grid panel is on the right: search its columns over the right 55 %
    const x0s = Math.trunc(W * 0.45);
    const x1s = W - 10;
    const colProf = new Float64Array(x1s - x0s);
    for (let x = x0s; x < x1s; x++)
        colProf[x - x0s] = colMean(x, 150, 700);
    const px = phase(colProf, PITCH) + x0s;
    const xs = Array.from({ length: 12 }, (_, k) => px + PITCH * (k + 0.5));
    // keep the 5 consecutive centres whose middles are darkest (portraits are darker than the frames)
    const dark = [];
    for (const x of xs) {
        if (!(x + 55 < x1s))
            break;
        let s = 0;
        for (let y = 150; y < 700; y++)
            for (let i = Math.trunc(x) - 30; i < Math.trunc(x) + 30; i++)
                s += g[y * W + i];
        dark.push(-Math.fround(s / (550 * 60)));
    }
    let k0 = 0;
    let bestDark = -Infinity;
    for (let s = 0; s < dark.length - 4; s++) {
        const v = dark[s] + dark[s + 1] + dark[s + 2] + dark[s + 3] + dark[s + 4];
        if (v > bestDark) {
            bestDark = v;
            k0 = s;
        }
    }
    const cols = xs.slice(k0, k0 + 5);
    const top = 128; // visible grid area below the header
    const bot = 708;
    const xa = Math.trunc(cols[0]) - 40;
    const xb = Math.trunc(cols[4]) + 40;
    const rowProf = new Float64Array(bot - top);
    for (let y = top; y < bot; y++) {
        let s = 0;
        for (let x = xa; x < xb; x++)
            s += g[y * W + x];
        rowProf[y - top] = Math.fround(s / (xb - xa));
    }
    const py = phase(rowProf, PITCH) + top;
    const rows = [];
    for (let k = 0; k < 6; k++) {
        const y = py + PITCH * (k + 0.5);
        if (top <= y - 32 && y + 32 <= bot)
            rows.push(y);
    }
    const cells = [];
    rows.forEach((y, r) => cols.forEach((x, c) => {
        const crop = new Uint8Array(CELL * CELL * 3).fill(255); // outside the screenshot = white
        const oy = Math.trunc(y) - CELL / 2;
        const ox = Math.trunc(x) - CELL / 2;
        for (let j = 0; j < CELL; j++) {
            const sy = oy + j;
            if (sy < 0 || sy >= SHOT_HEIGHT)
                continue;
            for (let i = 0; i < CELL; i++) {
                const sx = ox + i;
                if (sx < 0 || sx >= W)
                    continue;
                for (let ch = 0; ch < 3; ch++)
                    crop[(j * CELL + i) * 3 + ch] = img.data[(sy * W + sx) * 3 + ch];
            }
        }
        cells.push({ row: r, col: c, x, y, crop: { width: CELL, height: CELL, data: crop } });
    }));
    readStyleEvidence(img,cells);
    return cells;
}


function highlight(crop) {
    const v = [];
    for (let y = PATCH.y0; y < PATCH.y0 + 35; y++)
        for (let x = PATCH.x0; x < PATCH.x1; x++) {
            const o = (y * crop.width + x) * 3;
            v.push(0.299 * crop.data[o] + 0.587 * crop.data[o + 1] + 0.114 * crop.data[o + 2]);
        }
    v.sort((p, q) => p - q);
    return v[Math.floor(v.length * 0.98)];
}

async function decode(blob) {
    const bmp = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    const { width, height } = bmp;
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    return { width, height, data: ctx.getImageData(0, 0, width, height).data };
}

export {findGridCells, highlight, decode};
