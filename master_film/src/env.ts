// Procedural painted environment textures & sky dome matching master-animated-shorts locked look.
// Drawn once onto offscreen canvases and cached (fast on SwiftShader CPU, zero external assets!).
import * as THREE from 'three';

const rng = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const cache = new Map<string, THREE.Texture>();
function ct(
  key: string,
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, r: () => number) => void,
  repeat?: [number, number],
): THREE.Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, rng(key.length * 7919 + w + h * 13));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  cache.set(key, t);
  return t;
}

// Painted wet asphalt with aggregate grain, tire tracks, cracks & subtle blue-indigo moonlight tint
export const asphaltTex = () =>
  ct(
    'asphalt',
    512,
    512,
    (g, r) => {
      g.fillStyle = '#2d3444';
      g.fillRect(0, 0, 512, 512);
      // Darker tire wear bands
      g.fillStyle = 'rgba(20, 24, 34, 0.36)';
      g.fillRect(92, 0, 68, 512);
      g.fillRect(198, 0, 68, 512);
      g.fillRect(298, 0, 68, 512);
      // Blotches / damp sheen patches
      for (let i = 0; i < 42; i++) {
        const x = r() * 512, y = r() * 512, rad = 28 + r() * 75;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, r() < 0.5 ? 'rgba(65, 78, 102, 0.24)' : 'rgba(18, 22, 32, 0.28)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      // Fine gravel speckles
      for (let i = 0; i < 4800; i++) {
        g.globalAlpha = 0.14 + r() * 0.28;
        g.fillStyle = i % 3 === 0 ? '#5b667d' : i % 3 === 1 ? '#1a1e28' : '#7a8499';
        const s = 1 + r() * 2.5;
        g.fillRect(r() * 512, r() * 512, s, s);
      }
      g.globalAlpha = 1;
      // Subtle tar cracks
      g.strokeStyle = 'rgba(14, 16, 22, 0.48)';
      g.lineWidth = 2;
      for (let k = 0; k < 5; k++) {
        let x = r() * 512, y = r() * 512;
        g.beginPath();
        g.moveTo(x, y);
        for (let s = 0; s < 6; s++) {
          x += (r() - 0.5) * 44;
          y += 18 + r() * 26;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    },
    [1, 10],
  );

// Painted Georgia meadow/grass shoulder (warm olive & deep sage turf, dirt flecks, blade strokes)
export const grassFieldTex = () =>
  ct(
    'grassField',
    512,
    512,
    (g, r) => {
      g.fillStyle = '#384c35';
      g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 55; i++) {
        const x = r() * 512, y = r() * 512, rad = 30 + r() * 90;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, r() < 0.5 ? 'rgba(34, 48, 32, 0.48)' : 'rgba(84, 106, 62, 0.35)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      for (let i = 0; i < 3600; i++) {
        g.globalAlpha = 0.25 + r() * 0.4;
        g.strokeStyle = i % 3 === 0 ? '#5b7548' : i % 3 === 1 ? '#293a27' : '#7c8c58';
        g.lineWidth = 1.2 + r() * 1.4;
        const x = r() * 512, y = r() * 512;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 6, y - 6 - r() * 10);
        g.stroke();
      }
      g.globalAlpha = 1;
    },
    [12, 12],
  );

// Painted warm walnut wood planks (for Supreme Court judge bench & paneling)
export const woodPlankTex = () =>
  ct(
    'woodPlank',
    512,
    256,
    (g, r) => {
      g.fillStyle = '#6f4c31';
      g.fillRect(0, 0, 512, 256);
      for (let y = 0; y < 256; y += 64) {
        g.fillStyle = y % 128 === 0 ? 'rgba(130, 88, 52, 0.25)' : 'rgba(65, 42, 24, 0.20)';
        g.fillRect(0, y, 512, 64);
        for (let i = 0; i < 28; i++) {
          g.strokeStyle = r() < 0.5 ? 'rgba(40, 24, 12, 0.32)' : 'rgba(210, 168, 120, 0.14)';
          g.lineWidth = 1 + r() * 2;
          let py = y + 4 + r() * 56;
          g.beginPath();
          g.moveTo(0, py);
          for (let x = 0; x <= 512; x += 32) {
            g.lineTo(x, py + Math.sin(x * 0.02 + i) * 2.5);
          }
          g.stroke();
        }
        g.fillStyle = 'rgba(24, 14, 8, 0.65)';
        g.fillRect(0, y, 512, 3);
      }
      // Subtle brass trim shadow
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, 'rgba(255, 224, 180, 0.14)');
      gr.addColorStop(1, 'rgba(18, 10, 6, 0.28)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 512, 256);
    },
    [2, 1],
  );

// Painted cream marble/plaster wall (Supreme Court hall pillars & walls)
export const marbleTex = () =>
  ct(
    'marble',
    512,
    512,
    (g, r) => {
      g.fillStyle = '#ddd6c7';
      g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 24; i++) {
        g.strokeStyle = 'rgba(155, 144, 126, 0.28)';
        g.lineWidth = 1.5 + r() * 3.5;
        let x = r() * 512, y = 0;
        g.beginPath();
        g.moveTo(x, y);
        while (y < 512) {
          x += (r() - 0.5) * 26;
          y += 28 + r() * 30;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      // Subtle panel seams
      g.strokeStyle = 'rgba(110, 98, 82, 0.22)';
      g.lineWidth = 3;
      g.strokeRect(4, 4, 504, 504);
    },
    [1, 1],
  );

// Painted wet Victorian cobblestones (granite setts, puddle sheen) for 1888 London streets
export const cobbleTex = () =>
  ct(
    'cobble',
    512,
    512,
    (g, r) => {
      g.fillStyle = '#1f2229';
      g.fillRect(0, 0, 512, 512);
      const s = 32;
      for (let row = 0; row < 18; row++) {
        const off = (row % 2) * (s / 2);
        for (let col = -1; col < 18; col++) {
          const x = col * s + off, y = row * s;
          const v = Math.floor(r() * 24);
          g.fillStyle = `rgb(${34 + v},${37 + v},${45 + v})`;
          g.fillRect(x + 2, y + 2, s - 4, s - 4);
          g.fillStyle = `rgba(150,170,205,${0.04 + r() * 0.07})`;
          g.fillRect(x + 4, y + 3, s - 8, 6);
        }
      }
      for (let i = 0; i < 16; i++) {
        const x = r() * 512, y = r() * 512, rad = 18 + r() * 55;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, 'rgba(105,125,165,0.28)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    },
    [16, 16],
  );

// Soot-stained Victorian brick terrace wall (dark red-brown, mortar, grime)
export const brickTex = () =>
  ct(
    'brick',
    512,
    512,
    (g, r) => {
      g.fillStyle = '#2e2320';
      g.fillRect(0, 0, 512, 512);
      const bw = 62, bh = 25;
      for (let row = 0; row < 21; row++) {
        const off = (row % 2) * (bw / 2);
        for (let col = -1; col < 9; col++) {
          const v = Math.floor(r() * 22);
          g.fillStyle = `rgb(${82 + v},${46 + v * 0.6},${36 + v * 0.5})`;
          g.fillRect(col * bw + off + 2, row * bh + 2, bw - 4, bh - 4);
        }
      }
      const gr = g.createLinearGradient(0, 0, 0, 512);
      gr.addColorStop(0, 'rgba(8,7,6,0.55)');
      gr.addColorStop(0.55, 'rgba(8,7,6,0.12)');
      gr.addColorStop(1, 'rgba(8,7,6,0.42)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 512, 512);
    },
    [6, 4],
  );

// Painted green highway sign texture ("GA HWY 16 · SPEED 55")
export const hwySignTex = (line1: string, line2: string) =>
  ct(`sign_${line1}_${line2}`, 512, 256, (g) => {
    g.fillStyle = '#176e42';
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#f2f5f3';
    g.lineWidth = 12;
    g.strokeRect(14, 14, 484, 228);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 58px sans-serif';
    g.fillText(line1, 256, 98);
    g.font = 'bold 38px sans-serif';
    g.fillStyle = '#ffdf70';
    g.fillText(line2, 256, 174);
  });

// Fast painted dusk/moonlit sky gradient dome with soft clouds & stars (zero slow raymarching!)
export const paintedNightSkyTex = () =>
  ct('nightSky', 1024, 512, (g, r) => {
    const gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0.0, '#101c36');
    gr.addColorStop(0.38, '#1e3156');
    gr.addColorStop(0.68, '#364a72');
    gr.addColorStop(0.86, '#585c78');
    gr.addColorStop(1.0, '#2a3242');
    g.fillStyle = gr;
    g.fillRect(0, 0, 1024, 512);
    // Soft moon halo
    const mg = g.createRadialGradient(740, 150, 10, 740, 150, 120);
    mg.addColorStop(0, 'rgba(255, 248, 225, 0.95)');
    mg.addColorStop(0.18, 'rgba(240, 232, 200, 0.45)');
    mg.addColorStop(1, 'rgba(240, 232, 200, 0)');
    g.fillStyle = mg;
    g.fillRect(600, 20, 280, 260);
    // Twinkling stars
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(245, 248, 255, ${0.3 + r() * 0.7})`;
      const s = 1 + r() * 2.2;
      g.fillRect(r() * 1024, r() * 260, s, s);
    }
    // Painted flat-ish cumulus clouds with warm/silver rim tops
    for (let i = 0; i < 20; i++) {
      const cx = r() * 1024, cy = 225 + r() * 135;
      const w = 90 + r() * 140, h = 22 + r() * 34;
      g.fillStyle = 'rgba(130, 152, 192, 0.24)';
      g.beginPath();
      g.ellipse(cx, cy - 6, w * 0.55, h * 0.58, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(42, 54, 84, 0.42)';
      g.beginPath();
      g.ellipse(cx + 8, cy + 7, w * 0.52, h * 0.45, 0, 0, Math.PI * 2);
      g.fill();
    }
  });
