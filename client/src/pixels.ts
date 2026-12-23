import { SEA_SIZE, type Ship } from '@cards/engine';

/** Battleship's pictures are drawn here, pixel by pixel. One grid square is 16 pixels. */
const SQUARE = 16;
/** The width and height of a whole sea. */
export const SEA_PIXELS = SEA_SIZE * SQUARE;

type Ctx = CanvasRenderingContext2D;
const made = new Map<string, string>();

/** Draws each picture once. */
function picture(key: string, width: number, height: number, draw: (c: Ctx) => void) {
  let url = made.get(key);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d')!);
    url = canvas.toDataURL();
    made.set(key, url);
  }
  return url;
}
const box = (c: Ctx, color: string, x: number, y: number, w = 1, h = 1) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
/** The same "random" numbers every time. */
const noise = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

const INK = '#0a1220';
/** Bow to the right. An outline, a lit and a shaded edge, then the deck. */
function hull(c: Ctx, L: number, half: number, bow: number, stern: number, light: string, shade: string, deck: string) {
  [INK, light, deck].forEach((color, k) => {
    for (let x = 1 + k; x < L - 1 - k; x++) {
      const front = L - 2 - k - x;
      const back = x - 1 - k;
      let h = half - k;
      if (front < bow) h = Math.max(1, Math.round(h * Math.sqrt((front + 1) / (bow + 1))));
      if (back < stern) h = Math.max(1, Math.min(h, Math.round((half - k) * Math.sqrt((back + 1.6) / (stern + 1.6)))));
      box(c, color, x, 8 - h, 1, h * 2);
      if (k === 1) box(c, shade, x, 8, 1, h);
    }
  });
}
function turret(c: Ctx, x: number, way: 1 | -1, metal = '#7d8aa0') {
  box(c, INK, x - 3, 5, 6, 6);
  box(c, metal, x - 2, 5, 4, 6); box(c, metal, x - 3, 6, 6, 4);
  box(c, '#c3ccda', x - 2, 6, 3, 2);
  for (const y of [6, 9]) box(c, INK, way > 0 ? x + 3 : x - 7, y, 4, 1);
}
function plane(c: Ctx, x: number, y: number) {
  box(c, '#cfe3f5', x, y, 5, 1); box(c, '#cfe3f5', x + 2, y - 2, 1, 5); box(c, '#8fb6d8', x, y - 1, 1, 3);
}

const DRAW: Record<Ship['id'], (c: Ctx, L: number) => void> = {
  carrier(c, L) {
    hull(c, L, 7, 7, 0, '#8b93a5', '#5b6375', '#474e5f');
    for (let x = 5; x < L - 9; x += 6) box(c, '#eef2f8', x, 8, 3, 1);
    for (let x = 6; x < L - 16; x++) if (x % 3) box(c, '#e8b93f', x, 11 - Math.floor((x - 6) / 14), 1, 1);
    box(c, '#6a7285', 14, 4, 7, 4); box(c, '#2f3543', 14, 4, 7, 1);
    plane(c, 24, 5); plane(c, 32, 5); plane(c, 54, 6);
    box(c, INK, 41, 1, 11, 5); box(c, '#a9b3c4', 42, 2, 9, 3); box(c, '#5fb2e6', 48, 2, 2, 3); box(c, '#dfe6f0', 43, 2, 3, 1); box(c, '#d64545', 46, 3);
  },
  battleship(c, L) {
    hull(c, L, 6, 15, 3, '#9aa5b7', '#5f6a7e', '#b9803f');
    for (let x = 4; x < L - 7; x += 4) box(c, '#93622b', x, 5, 1, 6);
    box(c, '#d59c56', 4, 4, L - 18, 1);
    turret(c, 9, -1); turret(c, 48, 1); turret(c, 39, 1);
    box(c, INK, 16, 3, 18, 10); box(c, '#8895aa', 17, 4, 16, 8); box(c, '#b8c3d3', 17, 4, 16, 2);
    box(c, INK, 19, 6, 4, 4); box(c, '#3a4252', 20, 7, 2, 2);
    box(c, '#5fb2e6', 30, 5, 2, 6); box(c, '#dfe6f0', 25, 6, 3, 4); box(c, INK, 26, 7, 1, 2);
  },
  cruiser(c, L) {
    hull(c, L, 5, 13, 3, '#c2cbd8', '#7c8799', '#97a3b5');
    turret(c, 9, -1, '#6c788d'); turret(c, 33, 1, '#6c788d');
    box(c, INK, 15, 4, 13, 8); box(c, '#b3bdcc', 16, 5, 11, 6); box(c, '#dfe6f0', 16, 5, 11, 1);
    box(c, '#5fb2e6', 25, 6, 1, 4); box(c, INK, 18, 7, 3, 2); box(c, '#d64545', 22, 7, 2, 2);
  },
  submarine(c, L) {
    hull(c, L, 4, 8, 11, '#5d6b7d', '#263141', '#3a4757');
    box(c, INK, 2, 3, 3, 10); box(c, '#4b596b', 3, 4, 1, 8);
    box(c, '#8394a8', 10, 6, 24, 1);
    box(c, INK, 20, 5, 11, 6); box(c, '#566577', 21, 6, 9, 4); box(c, '#8394a8', 21, 6, 9, 1); box(c, '#e8b93f', 27, 7, 1, 2); box(c, INK, 23, 7, 2, 2);
    for (const x of [12, 15, 35]) box(c, INK, x, 8, 2, 1);
  },
  destroyer(c, L) {
    hull(c, L, 5, 11, 2, '#d3dae4', '#8591a3', '#a8b3c3');
    box(c, INK, 9, 4, 8, 8); box(c, '#c0c9d6', 10, 5, 6, 6); box(c, '#5fb2e6', 14, 6, 1, 4); box(c, '#eef2f8', 10, 5, 6, 1);
    turret(c, 20, 1, '#6c788d');
    for (const y of [5, 7, 9]) box(c, '#c8503c', 4, y, 2, 1);
  },
};

export const shipPicture = ({ id, length, upright }: Pick<Ship, 'id' | 'length' | 'upright'>, burnt = false) => {
  const long = length * SQUARE;
  return picture([id, upright, burnt].join(), upright ? SQUARE : long, upright ? long : SQUARE, (c) => {
    // The ships are drawn lying down, so an upright one is a quarter turn.
    if (upright) c.setTransform(0, 1, -1, 0, SQUARE, 0);
    DRAW[id](c, long);
    if (burnt) char(c);
  });
};

/** Turns what is drawn into a black wreck that still glows here and there. */
function char(c: Ctx) {
  const image = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
  for (let i = 0; i < image.data.length; i += 4) {
    const grey = (image.data[i] + image.data[i + 1] + image.data[i + 2]) / 3;
    const n = noise(i);
    const v = 14 + grey * (0.12 + n * 0.16);
    image.data.set(n > 0.95 ? [255, 120 + n * 60, 30] : [v + 5, v, v + 2], i);
  }
  c.putImageData(image, 0, 0);
}

/** A disc with a ragged edge. */
function disc(c: Ctx, color: string, cx: number, cy: number, r: number, seed: number) {
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    if (Math.hypot(x, y) < r - 0.4 + (noise(seed + x * 13 + y * 57) - 0.5) * 1.8) box(c, color, cx + x, cy + y);
  }
}

// The moving pictures hold their frames side by side. style.css shows one after the other, so it knows how many there are.

/** 4 frames, over and over. */
export const firePicture = () => picture('fire', 4 * SQUARE, SQUARE, (c) => {
  for (let f = 0; f < 4; f++) for (const [color, half, height] of [['#c9331f', 6, 15], ['#f07a22', 4, 11], ['#ffd34d', 2, 7]] as const) {
    for (let y = 0; y < height; y++) {
      const t = y / height;
      const width = Math.round(half * (t < 0.25 ? 0.75 + t : 1.15 - t) + (noise(f * 31 + y * 7 + half) - 0.5) * 1.6);
      const lean = Math.round(Math.sin(f * 1.6 + y * 0.6) * t * 1.8);
      if (width > 0) box(c, color, f * SQUARE + 8 - width + lean, 14 - y, width * 2);
    }
  }
});

/** 7 frames, each two squares wide. */
export const blastPicture = () => picture('blast', 7 * 32, 32, (c) => {
  const frames: [color: string, r: number][][] = [
    [['#ffffff', 4]], [['#ffd34d', 8], ['#ffffff', 5]], [['#f07a22', 11], ['#ffd34d', 8], ['#fff6cf', 4]], [['#c9331f', 13], ['#f07a22', 10], ['#ffd34d', 5]],
    [['#5a4a4a', 14], ['#c9331f', 9], ['#f07a22', 5]], [['#4a4a55', 13], ['#6b6b78', 7]], [['#4a4a55', 8]],
  ];
  frames.forEach((discs, f) => {
    const x = f * 32 + 16;
    discs.forEach(([color, r], i) => disc(c, color, x, 16 - (f > 4 ? f - 3 : 0), r, f * 101 + i * 17));
    if (f > 1 && f < 6) for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + f;
      box(c, '#ffd34d', Math.round(x + Math.cos(a) * (6 + f * 2)), Math.round(16 + Math.sin(a) * (6 + f * 2)), 2, 2);
    }
  });
});

/** 6 frames, each two squares wide: a ring, a column of water and drops. */
export const splashPicture = () => picture('splash', 6 * 32, 32, (c) => {
  [6, 14, 17, 12, 5, 0].forEach((height, f) => {
    const x = f * 32 + 16;
    const r = 3 + f * 2.2;
    for (let a = 0; a < 40; a++) if (noise(a + f * 50) > f * 0.13) box(c, '#a9dcf7', Math.round(x + Math.cos(a / 6.4) * r), Math.round(20 + Math.sin(a / 6.4) * r * 0.55));
    for (let y = 0; y < height; y++) {
      const w = Math.max(1, Math.round(4 - (y / height) * 3));
      box(c, y > height * 0.6 ? '#ffffff' : '#cfeefd', x - w, 20 - y, w * 2);
    }
    if (f > 0 && f < 5) for (let i = 0; i < 8; i++) box(c, '#ffffff', Math.round(x + (i - 3.5) * (1 + f * 0.8)), Math.round(12 - Math.sin(i) * 4 - f + f * f));
  });
});

/** The still water of a whole sea. */
export function paintWater(c: Ctx, seed: number) {
  const tones = ['#12375a', '#164268', '#1a4c76', '#205884'];
  const lattice = (x: number, y: number) => noise(seed + x * 17.3 + y * 91.7);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const layer = (x: number, y: number, size: number) => {
    const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
    const [u, v] = [smooth(x / size - i), smooth(y / size - j)];
    return (lattice(i, j) * (1 - u) + lattice(i + 1, j) * u) * (1 - v) + (lattice(i, j + 1) * (1 - u) + lattice(i + 1, j + 1) * u) * v;
  };
  for (let y = 0; y < SEA_PIXELS; y++) for (let x = 0; x < SEA_PIXELS; x++) {
    // Wide and flat patches, like swell seen from above.
    const v = layer(x, y * 1.7, 34) * 0.62 + layer(x + 300, y * 2, 13) * 0.3 + noise(seed + x * 3.1 + y * 7.7) * 0.08;
    box(c, tones[Math.max(0, Math.min(3, Math.floor((v - 0.22) * 6.6)))], x, y);
  }
}
/** Small moving crests. Each lives for 16 steps, then comes back somewhere else. */
export function paintWaves(c: Ctx, step: number, seed: number) {
  for (let i = 0; i < 26; i++) {
    const age = (step + i * 5) % 16;
    const life = Math.floor((step + i * 5) / 16);
    const x = Math.floor(noise(seed + i * 9 + life * 31) * 154) + Math.floor(age / 5);
    const y = Math.floor(noise(seed + i * 23 + life * 57) * 157);
    const w = age < 3 || age > 12 ? 2 : 4 + (i % 3);
    box(c, age < 3 || age > 12 ? '#2f74a6' : '#4a9bd0', x, y, w, 1);
    if (i % 3 === 0 && age > 4 && age < 11) box(c, '#2f74a6', x + 2, y + 1, w, 1);
  }
}
