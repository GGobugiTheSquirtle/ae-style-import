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
