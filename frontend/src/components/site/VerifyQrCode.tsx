// Zero-dependency ISO/IEC 18004 QR code generator (Byte mode, ECC Level M, Versions 1-6).
// Renders a crisp accessible SVG with a 4-module quiet zone for certificate verification URLs.

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
        GF_EXP[i] = x;
        GF_LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
        GF_EXP[i] = GF_EXP[i - 255];
    }
})();

function gfMul(a: number, b: number): number {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree: number): number[] {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
        const next = new Array<number>(poly.length + 1).fill(0);
        const factor = GF_EXP[i];
        for (let j = 0; j < poly.length; j++) {
            next[j] ^= poly[j];
            next[j + 1] ^= gfMul(poly[j], factor);
        }
        poly = next;
    }
    return poly;
}

function rsEncode(data: number[], ecLen: number): number[] {
    const gen = rsGenerator(ecLen);
    const out = new Array<number>(data.length + ecLen).fill(0);
    for (let i = 0; i < data.length; i++) out[i] = data[i];
    for (let i = 0; i < data.length; i++) {
        const coef = out[i];
        if (coef === 0) continue;
        for (let j = 0; j < gen.length; j++) {
            out[i + j] ^= gfMul(gen[j], coef);
        }
    }
    return out.slice(data.length);
}

// Level M capacities (total data codewords, ec per block, block sizes, alignment centers)
interface VersionSpec {
    version: number;
    size: number;
    dataCodewords: number;
    ecPerBlock: number;
    blocks: number[];
    align: number[];
}

const VERSIONS: VersionSpec[] = [
    { version: 1, size: 21, dataCodewords: 16, ecPerBlock: 10, blocks: [16], align: [] },
    { version: 2, size: 25, dataCodewords: 28, ecPerBlock: 16, blocks: [28], align: [6, 18] },
    { version: 3, size: 29, dataCodewords: 44, ecPerBlock: 26, blocks: [44], align: [6, 22] },
    { version: 4, size: 33, dataCodewords: 64, ecPerBlock: 18, blocks: [32, 32], align: [6, 26] },
    { version: 5, size: 37, dataCodewords: 86, ecPerBlock: 24, blocks: [43, 43], align: [6, 30] },
    { version: 6, size: 41, dataCodewords: 108, ecPerBlock: 16, blocks: [27, 27, 27, 27], align: [6, 34] },
];

// BCH(15,5) format string for ECC Level M (00) and mask 0..7
const FORMAT_MASK = 0x5412;
function formatBits(mask: number): number {
    const data = (0b00 << 3) | mask;
    let rem = data << 10;
    const poly = 0x537;
    for (let i = 14; i >= 10; i--) {
        if ((rem >> i) & 1) rem ^= poly << (i - 10);
    }
    return ((data << 10) | rem) ^ FORMAT_MASK;
}

function encodeData(bytes: Uint8Array, spec: VersionSpec): number[] {
    const bits: number[] = [];
    const pushBits = (val: number, len: number) => {
        for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    // Byte mode indicator (0100) + 8-bit length (versions 1..9)
    pushBits(0b0100, 4);
    pushBits(bytes.length, 8);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    const maxBits = spec.dataCodewords * 8;
    const term = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords: number[] = [];
    for (let i = 0; i < bits.length; i += 8) {
        let byte = 0;
        for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
        codewords.push(byte);
    }
    const pads = [0xec, 0x11];
    let p = 0;
    while (codewords.length < spec.dataCodewords) {
        codewords.push(pads[p++ % 2]);
    }

    // Split into blocks and compute Reed-Solomon EC codewords
    const dataBlocks: number[][] = [];
    const ecBlocks: number[][] = [];
    let offset = 0;
    for (const blockLen of spec.blocks) {
        const block = codewords.slice(offset, offset + blockLen);
        offset += blockLen;
        dataBlocks.push(block);
        ecBlocks.push(rsEncode(block, spec.ecPerBlock));
    }

    const interleaved: number[] = [];
    const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxDataLen; i++) {
        for (const b of dataBlocks) if (i < b.length) interleaved.push(b[i]);
    }
    for (let i = 0; i < spec.ecPerBlock; i++) {
        for (const b of ecBlocks) if (i < b.length) interleaved.push(b[i]);
    }
    return interleaved;
}

function makeMatrix(size: number): (boolean | null)[][] {
    return Array.from({ length: size }, () => Array<boolean | null>(size).fill(null));
}

function setFinder(m: (boolean | null)[][], row: number, col: number) {
    const size = m.length;
    for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
            const rr = row + r;
            const cc = col + c;
            if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
            const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
            const dark =
                inOuter &&
                (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
            m[rr][cc] = dark;
        }
    }
}

function setAlignment(m: (boolean | null)[][], centerR: number, centerC: number) {
    for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
            const dist = Math.max(Math.abs(r), Math.abs(c));
            m[centerR + r][centerC + c] = dist !== 1;
        }
    }
}

function applyMask(base: (boolean | null)[][], isFunc: boolean[][], mask: number): boolean[][] {
    const size = base.length;
    const out: boolean[][] = Array.from({ length: size }, (_, r) =>
        Array.from({ length: size }, (_, c) => {
            const v = Boolean(base[r][c]);
            if (isFunc[r][c]) return v;
            let flip = false;
            switch (mask) {
                case 0: flip = (r + c) % 2 === 0; break;
                case 1: flip = r % 2 === 0; break;
                case 2: flip = c % 3 === 0; break;
                case 3: flip = (r + c) % 3 === 0; break;
                case 4: flip = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; break;
                case 5: flip = ((r * c) % 2) + ((r * c) % 3) === 0; break;
                case 6: flip = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; break;
                case 7: flip = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; break;
            }
            return flip ? !v : v;
        }),
    );

    const fmt = formatBits(mask);
    const bit = (i: number) => Boolean((fmt >> i) & 1);
    for (let i = 0; i <= 5; i++) out[8][i] = bit(14 - i);
    out[8][7] = bit(8);
    out[8][8] = bit(7);
    out[7][8] = bit(6);
    for (let i = 9; i <= 14; i++) out[14 - i][8] = bit(14 - i);

    for (let i = 0; i < 8; i++) out[8][size - 1 - i] = bit(i);
    for (let i = 0; i < 7; i++) out[size - 1 - i][8] = bit(14 - i);
    return out;
}

function penalty(m: boolean[][]): number {
    const n = m.length;
    let score = 0;
    for (let r = 0; r < n; r++) {
        let run = 1;
        for (let c = 1; c < n; c++) {
            if (m[r][c] === m[r][c - 1]) run++;
            else {
                if (run >= 5) score += 3 + (run - 5);
                run = 1;
            }
        }
        if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < n; c++) {
        let run = 1;
        for (let r = 1; r < n; r++) {
            if (m[r][c] === m[r - 1][c]) run++;
            else {
                if (run >= 5) score += 3 + (run - 5);
                run = 1;
            }
        }
        if (run >= 5) score += 3 + (run - 5);
    }
    return score;
}

export function encodeQrMatrix(value: string): boolean[][] {
    const bytes = new TextEncoder().encode(value);
    const spec = VERSIONS.find((v) => bytes.length + 2 <= v.dataCodewords) ?? VERSIONS[VERSIONS.length - 1];
    const safeBytes = bytes.slice(0, spec.dataCodewords - 2);
    const codewords = encodeData(safeBytes, spec);
    const size = spec.size;

    const base = makeMatrix(size);
    setFinder(base, 0, 0);
    setFinder(base, 0, size - 7);
    setFinder(base, size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
        if (base[6][i] === null) base[6][i] = i % 2 === 0;
        if (base[i][6] === null) base[i][6] = i % 2 === 0;
    }

    // Alignment patterns
    for (const r of spec.align) {
        for (const c of spec.align) {
            if (base[r][c] === null) setAlignment(base, r, c);
        }
    }

    // Reserve format information areas and dark module
    for (let i = 0; i <= 8; i++) {
        if (base[8][i] === null) base[8][i] = false;
        if (base[i][8] === null) base[i][8] = false;
    }
    for (let i = 0; i < 8; i++) {
        if (base[8][size - 1 - i] === null) base[8][size - 1 - i] = false;
        if (base[size - 1 - i][8] === null) base[size - 1 - i][8] = false;
    }
    base[size - 8][8] = true;

    const isFunc = base.map((row) => row.map((cell) => cell !== null));

    // Place data bits in zig-zag columns
    const stream: boolean[] = [];
    for (const cw of codewords) {
        for (let b = 7; b >= 0; b--) stream.push(Boolean((cw >> b) & 1));
    }
    let idx = 0;
    let upward = true;
    for (let col = size - 1; col > 0; col -= 2) {
        if (col === 6) col--;
        for (let step = 0; step < size; step++) {
            const r = upward ? size - 1 - step : step;
            for (const dx of [0, 1]) {
                const c = col - dx;
                if (!isFunc[r][c]) {
                    base[r][c] = idx < stream.length ? stream[idx++] : false;
                }
            }
        }
        upward = !upward;
    }

    let best = applyMask(base, isFunc, 0);
    let bestScore = penalty(best);
    for (let mask = 1; mask < 8; mask++) {
        const candidate = applyMask(base, isFunc, mask);
        const s = penalty(candidate);
        if (s < bestScore) {
            best = candidate;
            bestScore = s;
        }
    }
    return best;
}

export function VerifyQrCode({
    value,
    label,
    size = 112,
    className = "",
}: {
    value: string;
    label: string;
    size?: number;
    className?: string;
}) {
    const matrix = encodeQrMatrix(value);
    const quiet = 4;
    const dim = matrix.length + quiet * 2;
    const paths: string[] = [];
    for (let r = 0; r < matrix.length; r++) {
        for (let c = 0; c < matrix.length; c++) {
            if (matrix[r][c]) {
                paths.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
            }
        }
    }

    return (
        <svg
            role="img"
            aria-label={label}
            width={size}
            height={size}
            viewBox={`0 0 ${dim} ${dim}`}
            shapeRendering="crispEdges"
            className={className}
            data-testid="verify-qr-svg"
        >
            <rect width={dim} height={dim} fill="#ffffff" />
            <path d={paths.join("")} fill="#141816" />
        </svg>
    );
}
