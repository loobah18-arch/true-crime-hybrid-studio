import React, { useMemo } from 'react';
import { AbsoluteFill, Audio, Img, staticFile, useCurrentFrame } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { charTexture, CharSpec, CH, CW, PX, setFrame, setLook, Eyes, Mouth } from './draw';
import { asphaltTex, grassFieldTex, woodPlankTex, marbleTex, hwySignTex, paintedNightSkyTex, cobbleTex, brickTex } from './env';
import tl from './timeline.json';

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};

// Blink rhythm mirroring master-animated-shorts lookmotion.ts
function blinkEyes(base: Eyes, frame: number, seed: number): Eyes {
  const period = 92 + (seed % 37);
  const m = (frame + seed * 19) % period;
  if (m === 0 || m === 3) return 'half';
  if (m === 1 || m === 2) return 'line';
  return base;
}

// Lip-sync mouth modulation tied to spoken words
function speakMouth(base: Mouth, t: number, speaking: boolean, frame: number): Mouth {
  if (!speaking) return base;
  const k = Math.floor(frame / 4) % 4;
  return k === 0 ? 'open' : k === 1 ? 'o' : k === 2 ? base : 'smile';
}

// Case-driven cast: a case JSON names a preset per role (with optional overrides);
// missing roles fall back to the era default. Only look fields live here - acting stays in code.
const CAST_PRESETS: Record<string, Partial<CharSpec>> = {
  // Victorian (1888)
  inspector: { coat: '#22293a', trousers: '#1a1f2b', accent: '#b08a3e', hat: 'bowler', hatCol: '#12141a', outfit: 'greatcoat', mustache: true, headShape: 'squircle', bodyShape: 'bean' },
  constable: { coat: '#1b2a45', trousers: '#141a26', accent: '#d9b64a', hat: 'peaked', hatCol: '#0e1520', outfit: 'uniform', mustache: true, headShape: 'squircle', bodyShape: 'bean' },
  suspect: { coat: '#241d1a', trousers: '#1a1613', accent: '#6d5a44', hat: 'top', hatCol: '#0c0c0e', outfit: 'greatcoat', scarf: '#5a1d22', mustache: true, headShape: 'bean', bodyShape: 'bean' },
  cabbie: { coat: '#20242c', trousers: '#181b21', accent: '#6b4a2f', hat: 'bowler', hatCol: '#14161b', outfit: 'gent', mustache: true, headShape: 'bean', bodyShape: 'bean' },
  coroner: { coat: '#141720', trousers: '#141720', accent: '#e8edf5', outfit: 'frock', robe: true, collar: true, hairStyle: 'swept', hairCol: '#8a8f99', glasses: true, headShape: 'egg', bodyShape: 'stout' },
  // Modern
  deputy: { coat: '#1d3254', trousers: '#142038', accent: '#f5cf48', hat: 'peaked', hatCol: '#162742', outfit: 'uniform', epaulettes: '#f5cf48', mustache: true, headShape: 'squircle', bodyShape: 'bean' },
  witness: { coat: '#c4424e', trousers: '#232c3d', accent: '#eef2f7', hat: 'beanie', hatCol: '#2e384b', headShape: 'bean', bodyShape: 'bean' },
  judge: { coat: '#141720', trousers: '#141720', accent: '#e8edf5', outfit: 'doctor', robe: true, collar: true, hairStyle: 'swept', hairCol: '#cbd2dc', glasses: true, headShape: 'egg', bodyShape: 'stout' },
};

const castLook = (role: string, fallback: string): Partial<CharSpec> => {
  const c = ((tl as any).cast ?? {})[role] ?? {};
  return { ...(CAST_PRESETS[c.preset ?? fallback] ?? {}), ...(c.overrides ?? {}) };
};

// Real master-animated-shorts billboard character card standing flush on y=0
const LockedActor: React.FC<{
  pos: [number, number, number];
  spec: CharSpec;
  frame: number;
  scale?: number;
  night?: boolean;
}> = ({ pos, spec, frame, scale = 0.88, night = true }) => {
  const { camera } = useThree();
  setLook('locked', night);
  setFrame(frame);
  const tex = charTexture(spec);
  const w = (CW / PX) * scale;
  const h = (CH / PX) * scale;
  const footLift = ((CH / 2 - 32) / PX) * scale;
  const yaw = Math.atan2(camera.position.x - pos[0], camera.position.z - pos[2]);

  return (
    <group position={[pos[0], pos[1], pos[2]]}>
      {/* Contact shadow pool */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
        <circleGeometry args={[0.52 * scale, 18]} />
        <meshBasicMaterial color="#090b10" transparent opacity={0.55} />
      </mesh>
      <mesh position={[0, footLift, 0]} rotation={[0, yaw, 0]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={tex} transparent side={THREE.DoubleSide} alphaTest={0.04} />
      </mesh>
    </group>
  );
};

// Style 2 exact car models & colours with wet-road bounce reflections
const Car3D: React.FC<{
  pos: [number, number, number];
  rotY?: number;
  color: string;
  police?: boolean;
  siren?: number;
  brake?: boolean;
  scale?: number;
}> = ({ pos, rotY = 0, color, police = false, siren = 0, brake = false, scale = 1 }) => (
  <group position={pos} rotation={[0, rotY, 0]} scale={[scale, scale, scale]}>
    {/* Ground shadow */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
      <planeGeometry args={[2.55, 4.95]} />
      <meshBasicMaterial color="#070a10" transparent opacity={0.58} />
    </mesh>
    {/* Body */}
    <mesh position={[0, 0.62, 0]}>
      <boxGeometry args={[2.0, 0.72, 4.3]} />
      <meshStandardMaterial color={color} roughness={0.32} metalness={0.28} />
    </mesh>
    {/* Cabin (white for cruiser, matching body for sedan) */}
    <mesh position={[0, 1.24, 0.14]}>
      <boxGeometry args={[1.65, 0.56, 2.2]} />
      <meshStandardMaterial color={police ? '#e8edf5' : color} roughness={0.30} metalness={0.2} />
    </mesh>
    {/* Windows */}
    <mesh position={[0, 1.26, 0.14]}>
      <boxGeometry args={[1.69, 0.36, 1.88]} />
      <meshStandardMaterial color="#162133" roughness={0.14} metalness={0.6} />
    </mesh>
    {/* Wheels */}
    {[[-1.02, 0.36, 1.3], [1.02, 0.36, 1.3], [-1.02, 0.36, -1.3], [1.02, 0.36, -1.3]].map((w, i) => (
      <mesh key={i} position={w as [number, number, number]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.36, 0.36, 0.28, 12]} />
        <meshStandardMaterial color="#141720" roughness={0.85} />
      </mesh>
    ))}
    {/* Taillights */}
    <mesh position={[-0.68, 0.68, -2.16]}>
      <boxGeometry args={[0.45, 0.18, 0.08]} />
      <meshBasicMaterial color={brake ? '#ff2424' : '#c01c24'} />
    </mesh>
    <mesh position={[0.68, 0.68, -2.16]}>
      <boxGeometry args={[0.45, 0.18, 0.08]} />
      <meshBasicMaterial color={brake ? '#ff2424' : '#c01c24'} />
    </mesh>
    {/* Headlights + road beam pool */}
    <mesh position={[-0.68, 0.64, 2.16]}>
      <boxGeometry args={[0.4, 0.16, 0.08]} />
      <meshBasicMaterial color="#fff3cf" />
    </mesh>
    <mesh position={[0.68, 0.64, 2.16]}>
      <boxGeometry args={[0.4, 0.16, 0.08]} />
      <meshBasicMaterial color="#fff3cf" />
    </mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 7.2]}>
      <planeGeometry args={[3.8, 10.5]} />
      <meshBasicMaterial color="#ffe8b0" transparent opacity={0.14} />
    </mesh>
    {/* Police lightbar + wet road reflection pool */}
    {police && (
      <group position={[0, 1.62, 0.1]}>
        <mesh position={[-0.36, 0, 0]}>
          <boxGeometry args={[0.52, 0.16, 0.28]} />
          <meshBasicMaterial color={siren > 0 ? '#ff2838' : '#4a151c'} />
        </mesh>
        <mesh position={[0.36, 0, 0]}>
          <boxGeometry args={[0.52, 0.16, 0.28]} />
          <meshBasicMaterial color={siren <= 0 ? '#2b8aff' : '#14264a'} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[siren > 0 ? -1.4 : 1.4, -1.58, -1.2]}>
          <circleGeometry args={[3.6, 20]} />
          <meshBasicMaterial color={siren > 0 ? '#ff2838' : '#2b8aff'} transparent opacity={0.22} />
        </mesh>
      </group>
    )}
  </group>
);

// Spark burst for PIT impact
const SparkBurst: React.FC<{ pos: [number, number, number]; u: number }> = ({ pos, u }) => {
  const pts = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2 + 0.25;
        return { dx: Math.cos(a), dy: Math.abs(Math.sin(a)) * 0.9 + 0.15, dz: Math.sin(a) * 0.7 };
      }),
    [],
  );
  if (u <= 0 || u >= 1) return null;
  return (
    <group position={pos}>
      {pts.map((p, i) => (
        <mesh key={i} position={[p.dx * u * 2.8, p.dy * u * 1.9 - u * u * 0.8, p.dz * u * 2.0]}>
          <sphereGeometry args={[0.11 * (1 - u * 0.7), 6, 6]} />
          <meshBasicMaterial color={i % 2 === 0 ? '#ffdf6b' : '#ff9b38'} transparent opacity={1 - u} />
        </mesh>
      ))}
    </group>
  );
};

// White comic speed lines (exact master-animated-shorts energy!)
const SpeedLines: React.FC<{ t: number; intensity: number }> = ({ t, intensity }) => {
  if (intensity <= 0.02) return null;
  const lines = Array.from({ length: 24 }, (_, i) => {
    const an = (i / 24) * Math.PI * 2 + Math.sin(i * 7.1) * 0.09;
    const r0 = 380 + ((i * 97 + Math.floor(t * 22) * 31) % 160);
    const len = 210 + ((i * 53) % 190);
    return (
      <line
        key={i}
        x1={640 + Math.cos(an) * r0}
        y1={360 + Math.sin(an) * r0 * 0.72}
        x2={640 + Math.cos(an) * (r0 + len)}
        y2={360 + Math.sin(an) * (r0 + len) * 0.72}
        stroke="#ffffff"
        strokeWidth={4 + (i % 3) * 2}
        strokeLinecap="round"
      />
    );
  });
  return (
    <svg width={1280} height={720} style={{ position: 'absolute', inset: 0, opacity: intensity * 0.42, pointerEvents: 'none' }}>
      {lines}
    </svg>
  );
};

// Painted Georgia tree (tapered bark trunk + layered multi-puff foliage, master-animated-shorts style)
const StylizedTree: React.FC<{ pos: [number, number, number]; pine?: boolean; scale?: number }> = ({ pos, pine = false, scale = 1 }) => (
  <group position={pos} scale={[scale, scale, scale]}>
    <mesh position={[0, 1.5, 0]}>
      <cylinderGeometry args={[0.18, 0.32, 3.0, 7]} />
      <meshStandardMaterial color="#4a3829" roughness={0.92} />
    </mesh>
    {pine ? (
      <>
        <mesh position={[0, 3.2, 0]}>
          <coneGeometry args={[1.65, 2.8, 8]} />
          <meshStandardMaterial color="#274230" roughness={0.85} />
        </mesh>
        <mesh position={[0, 4.7, 0]}>
          <coneGeometry args={[1.25, 2.5, 8]} />
          <meshStandardMaterial color="#32553a" roughness={0.85} />
        </mesh>
        <mesh position={[0, 6.0, 0]}>
          <coneGeometry args={[0.82, 2.0, 8]} />
          <meshStandardMaterial color="#3f6946" roughness={0.82} />
        </mesh>
      </>
    ) : (
      <>
        <mesh position={[0, 3.6, 0]}>
          <sphereGeometry args={[1.55, 9, 8]} />
          <meshStandardMaterial color="#314f32" roughness={0.88} />
        </mesh>
        <mesh position={[0.75, 4.1, 0.4]}>
          <sphereGeometry args={[1.05, 8, 7]} />
          <meshStandardMaterial color="#456b3f" roughness={0.85} />
        </mesh>
        <mesh position={[-0.7, 3.9, -0.35]}>
          <sphereGeometry args={[1.1, 8, 7]} />
          <meshStandardMaterial color="#28422b" roughness={0.88} />
        </mesh>
      </>
    )}
  </group>
);

// Curved streetlamp with overhanging mast arm & amber glow pool
const StreetLamp: React.FC<{ pos: [number, number, number]; side: -1 | 1 }> = ({ pos, side }) => (
  <group position={pos}>
    <mesh position={[0, 3.1, 0]}>
      <cylinderGeometry args={[0.09, 0.14, 6.2, 6]} />
      <meshStandardMaterial color="#4c5666" roughness={0.65} metalness={0.4} />
    </mesh>
    <mesh position={[side * -0.95, 6.1, 0]} rotation={[0, 0, side * -0.15]}>
      <boxGeometry args={[2.0, 0.12, 0.12]} />
      <meshStandardMaterial color="#4c5666" roughness={0.6} metalness={0.4} />
    </mesh>
    <mesh position={[side * -1.85, 5.98, 0]}>
      <sphereGeometry args={[0.28, 8, 8]} />
      <meshBasicMaterial color="#ffdf94" />
    </mesh>
    {/* Warm pool cast onto wet asphalt */}
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[side * -2.0, 0.032, 0]}>
      <circleGeometry args={[3.4, 18]} />
      <meshBasicMaterial color="#ffc96e" transparent opacity={0.14} />
    </mesh>
  </group>
);

// Rolling Georgia horizon hills
const HorizonHills: React.FC = () => (
  <group>
    {[
      [-36, -1.5, 42, 18, 10, '#1e2c3a'],
      [0, -2.0, 48, 22, 11, '#243546'],
      [34, -1.2, 40, 19, 10, '#1b2836'],
      [-20, -2.0, 56, 26, 13, '#172330'],
      [22, -1.8, 54, 24, 12, '#1d2b3b'],
    ].map(([x, y, z, r, h, col], i) => (
      <mesh key={i} position={[x as number, y as number, z as number]} scale={[1.8, (h as number) / (r as number), 0.7]}>
        <sphereGeometry args={[r as number, 14, 10]} />
        <meshStandardMaterial color={col as string} roughness={0.98} />
      </mesh>
    ))}
  </group>
);

// ---------- Victorian London set (1888 case): brick terraces, gas lamps, hansom cab ----------
const Terrace: React.FC<{ side: -1 | 1; z: number; h?: number }> = ({ side, z, h = 8.5 }) => {
  const brick = useMemo(() => brickTex(), []);
  const zw = 16;
  const lit = (n: number) => (n + Math.abs(Math.round(z))) % 4 !== 0;
  return (
    <group position={[side * 11.5, 0, z]}>
      <mesh position={[0, h / 2, 0]}>
        <boxGeometry args={[6, h, zw]} />
        <meshStandardMaterial map={brick} roughness={0.96} />
      </mesh>
      <mesh position={[0, h + 0.45, 0]}>
        <boxGeometry args={[6.5, 0.45, zw + 0.3]} />
        <meshStandardMaterial color="#1c1f26" roughness={0.8} />
      </mesh>
      <mesh position={[side * -1.2, h + 1.25, -zw / 2 + 3]}>
        <boxGeometry args={[0.9, 1.6, 1.2]} />
        <meshStandardMaterial map={brick} roughness={0.95} />
      </mesh>
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3].map((c) => (
          <mesh key={`${r}-${c}`} position={[side * -3.01, 1.8 + r * 2.4, -zw / 2 + 2.4 + c * 4.0]} rotation={[0, (side * -Math.PI) / 2, 0]}>
            <planeGeometry args={[1.15, 1.7]} />
            <meshBasicMaterial color={lit(r * 4 + c) ? '#f2c274' : '#0c1016'} />
          </mesh>
        )),
      )}
      <mesh position={[side * -3.02, 1.2, zw / 2 - 1.8]} rotation={[0, (side * -Math.PI) / 2, 0]}>
        <planeGeometry args={[1.1, 2.4]} />
        <meshBasicMaterial color="#08090c" />
      </mesh>
    </group>
  );
};

const GasLamp: React.FC<{ pos: [number, number, number] }> = ({ pos }) => (
  <group position={pos}>
    <mesh position={[0, 0.2, 0]}>
      <cylinderGeometry args={[0.26, 0.34, 0.4, 8]} />
      <meshStandardMaterial color="#14151a" roughness={0.7} />
    </mesh>
    <mesh position={[0, 2.0, 0]}>
      <cylinderGeometry args={[0.07, 0.12, 4.0, 8]} />
      <meshStandardMaterial color="#14151a" roughness={0.6} metalness={0.3} />
    </mesh>
    <mesh position={[0, 4.2, 0]}>
      <boxGeometry args={[0.5, 0.66, 0.5]} />
      <meshBasicMaterial color="#ffd27a" />
    </mesh>
    <mesh position={[0, 4.62, 0]}>
      <coneGeometry args={[0.44, 0.42, 4]} />
      <meshStandardMaterial color="#14151a" roughness={0.6} />
    </mesh>
    <mesh position={[0, 3.86, 0]}>
      <boxGeometry args={[0.58, 0.08, 0.58]} />
      <meshStandardMaterial color="#14151a" />
    </mesh>
    <pointLight position={[0, 4.15, 0]} intensity={9} distance={13} color="#ffbe66" />
  </group>
);

const Horse: React.FC<{ pos: [number, number, number]; gallop: number; scale?: number }> = ({ pos, gallop, scale = 1 }) => (
  <group position={pos} scale={[scale, scale, scale]}>
    <mesh position={[0, 1.25, 0]}>
      <boxGeometry args={[0.62, 0.66, 1.55]} />
      <meshStandardMaterial color="#5a3d27" roughness={0.85} />
    </mesh>
    <mesh position={[0, 1.72, 0.85]} rotation={[0.55, 0, 0]}>
      <boxGeometry args={[0.34, 0.8, 0.38]} />
      <meshStandardMaterial color="#5a3d27" roughness={0.85} />
    </mesh>
    <mesh position={[0, 2.08, 1.2]}>
      <boxGeometry args={[0.3, 0.32, 0.62]} />
      <meshStandardMaterial color="#5a3d27" roughness={0.85} />
    </mesh>
    <mesh position={[0.1, 2.28, 1.02]} rotation={[0, 0, 0.2]}>
      <boxGeometry args={[0.08, 0.22, 0.08]} />
      <meshStandardMaterial color="#33241a" />
    </mesh>
    <mesh position={[-0.1, 2.28, 1.02]} rotation={[0, 0, -0.2]}>
      <boxGeometry args={[0.08, 0.22, 0.08]} />
      <meshStandardMaterial color="#33241a" />
    </mesh>
    <mesh position={[0, 1.45, -0.85]} rotation={[-0.7, 0, 0]}>
      <boxGeometry args={[0.14, 0.7, 0.14]} />
      <meshStandardMaterial color="#2a1d14" />
    </mesh>
    {[0, 1, 2, 3].map((i) => {
      const ph = Math.sin(gallop + i * Math.PI * 0.5);
      return (
        <group key={i} position={[i % 2 === 0 ? 0.22 : -0.22, 0.92, i < 2 ? 0.55 : -0.55]} rotation={[ph * 0.55, 0, 0]}>
          <mesh position={[0, -0.46, 0]}>
            <boxGeometry args={[0.14, 0.92, 0.14]} />
            <meshStandardMaterial color="#3a281a" roughness={0.9} />
          </mesh>
        </group>
      );
    })}
  </group>
);

const HansomCab: React.FC<{ pos: [number, number, number]; spin: number; gallop: number; driver: CharSpec; frame: number; rotY?: number }> = ({ pos, spin, gallop, driver, frame, rotY = 0 }) => {
  const wood = useMemo(() => woodPlankTex(), []);
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <Horse pos={[0, 0, 3.2]} gallop={gallop} scale={1.18} />
      <mesh position={[0, 0.85, 1.7]}>
        <boxGeometry args={[0.08, 0.08, 2.8]} />
        <meshStandardMaterial color="#1a1c22" />
      </mesh>
      <mesh position={[0, 1.35, -0.15]}>
        <boxGeometry args={[1.55, 1.5, 1.7]} />
        <meshStandardMaterial color="#16181f" roughness={0.65} />
      </mesh>
      <mesh position={[0, 1.28, -0.15]}>
        <boxGeometry args={[1.45, 1.0, 1.5]} />
        <meshStandardMaterial map={wood} roughness={0.7} />
      </mesh>
      <mesh position={[0, 2.18, -0.15]}>
        <boxGeometry args={[1.7, 0.16, 1.9]} />
        <meshStandardMaterial color="#0f1116" roughness={0.7} />
      </mesh>
      <mesh position={[0, 2.0, -1.15]}>
        <boxGeometry args={[1.0, 0.18, 0.7]} />
        <meshStandardMaterial color="#1a1c22" />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.92, 0.85, -0.6]} rotation={[0, Math.PI / 2, 0]}>
          <group rotation={[0, 0, spin]}>
            <mesh>
              <torusGeometry args={[0.82, 0.07, 6, 16]} />
              <meshStandardMaterial color="#23262e" roughness={0.6} />
            </mesh>
            {[0, 1, 2, 3].map((k) => (
              <mesh key={k} rotation={[0, 0, (k * Math.PI) / 4]}>
                <boxGeometry args={[0.05, 1.6, 0.05]} />
                <meshStandardMaterial color="#3a3f4a" />
              </mesh>
            ))}
          </group>
        </group>
      ))}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.82, 0.5, 1.35]} rotation={[0, Math.PI / 2, 0]}>
          <group rotation={[0, 0, spin * 1.6]}>
            <mesh>
              <torusGeometry args={[0.46, 0.06, 6, 14]} />
              <meshStandardMaterial color="#23262e" roughness={0.6} />
            </mesh>
          </group>
        </group>
      ))}
      <pointLight position={[0, 1.7, -1.1]} intensity={5} distance={8} color="#ffcf8a" />
      <LockedActor pos={[0, 2.2, -1.3]} spec={driver} frame={frame} scale={0.5} night />
    </group>
  );
};

const VictorianStreet: React.FC<{ scroll: number }> = ({ scroll }) => (
  <>
    {Array.from({ length: 7 }).map((_, i) => {
      const z = -40 + i * 18 - (scroll % 18);
      return (
        <React.Fragment key={i}>
          <Terrace side={-1} z={z} h={8 + ((i * 3) % 3)} />
          <Terrace side={1} z={z + 9} h={7.5 + ((i * 5) % 3)} />
        </React.Fragment>
      );
    })}
    {Array.from({ length: 6 }).map((_, i) => {
      const z = -30 + i * 14 - ((scroll * 1.2) % 28);
      return <GasLamp key={i} pos={[i % 2 === 0 ? -7.4 : 7.4, 0, z]} />;
    })}
  </>
);

const Scene3D: React.FC<{ t: number; frame: number; scId: string; u: number; speaking: boolean; shot: number }> = ({ t, frame, scId, u, speaking, shot }) => {
  const { camera } = useThree();
  const victorian = ((tl as any).setting ?? 'modern') === 'victorian';
  const lookLead = (base: CharSpec) => ({ ...base, ...castLook('lead', victorian ? 'inspector' : 'deputy') });
  const lookSuspect = (base: CharSpec) => ({ ...base, ...castLook('suspect', victorian ? 'suspect' : 'witness') });
  const lookDriver = (base: CharSpec) => ({ ...base, ...castLook('driver', 'cabbie') });
  const lookOfficial = (base: CharSpec) => ({ ...base, ...castLook('official', victorian ? 'coroner' : 'judge') });
  const siren = Math.sin(t * 14);
  const redCol = victorian ? '#ffb45e' : siren > 0 ? '#ff2b3a' : '#2b8aff';

  const roadMap = useMemo(() => asphaltTex(), []);
  const grassMap = useMemo(() => grassFieldTex(), []);
  const woodMap = useMemo(() => woodPlankTex(), []);
  const marbleMap = useMemo(() => marbleTex(), []);
  const skyMap = useMemo(() => paintedNightSkyTex(), []);
  const sign1 = useMemo(() => hwySignTex('E1 WHITECHAPEL', 'SPEED LIMIT 55'), []);
  const sign2 = useMemo(() => hwySignTex('WHITECHAPEL', 'MILEPOST 10'), []);
  const cobbleMap = useMemo(() => cobbleTex(), []);

  // Camera NEVER stops moving — and stays strictly clear of the cruiser taillight in Scene 3!
  let camPos: [number, number, number] = [-4.2, 2.2, -7.2];
  let camLook: [number, number, number] = [0, 1.3, 3.0];

  if (scId === 'avatar_stop') {
    const bolt = smooth(clamp((u - 0.36) / 0.64));
    camPos = [lerp(-5.6, -2.8, smooth(u)), lerp(2.25, 2.0, smooth(u)), lerp(-6.6, -5.0, smooth(u))];
    camLook = [lerp(-0.4, 0.4, bolt), 1.3, lerp(1.6, 6.2, bolt)];
  } else if (scId === 'cpp_chase') {
    // Raised clear high-rear tracking arc — zero clipping with cruiser!
    camPos = [lerp(-4.6, 3.8, smooth(u)), 2.55 + Math.sin(t * 1.4) * 0.16, lerp(-7.8, -6.8, smooth(u))];
    camLook = [Math.sin(u * Math.PI * 2.5) * 1.2, 1.0, 8.5];
  } else if (scId === 'cpp_pit') {
    camPos = [lerp(-7.2, -3.9, smooth(u)), lerp(4.5, 3.1, smooth(u)), lerp(-5.8, -3.4, smooth(u))];
    camLook = [lerp(0.6, 2.2, smooth(clamp((u - 0.36) / 0.45))), 0.85, lerp(4.2, 6.4, smooth(u))];
  } else {
    // avatar_recap — crisp Supreme Court briefing hall framing all 3 characters clearly!
    camPos = [Math.sin((u - 0.5) * 0.85) * 3.1, lerp(2.05, 1.9, smooth(u)), lerp(-5.8, -5.0, smooth(u))];
    camLook = [0, 1.45, 2.0];
  }
  // Each 3D beat gets its own framing so cuts land on narration changes
  if (shot > 0) {
    camPos = [camPos[0] + Math.sin(shot * 2.1) * 1.1, camPos[1] + (shot % 2) * 0.4, camPos[2] - (shot % 2) * 1.2];
    camLook = [camLook[0] + Math.cos(shot * 1.7) * 0.7, camLook[1] + (shot % 2) * 0.15, camLook[2]];
  }
  camera.position.set(...camPos);
  camera.lookAt(...camLook);

  // Expressive continuous character acting!
  const walkSwing = Math.sin(t * 8.5);
  const waveArm = Math.sin(t * 5.2);
  const isChase = scId === 'cpp_chase' || scId === 'cpp_pit';
  const roadOff = scId === 'avatar_recap' ? 0 : (t * (scId === 'cpp_chase' ? 34 : scId === 'cpp_pit' ? lerp(26, 0, smooth(clamp((u - 0.37) / 0.45))) : lerp(4, 24, smooth(clamp((u - 0.36) / 0.64))))) % 10;

  // Deputy Scott (master-animated-shorts locked look: peaked police cap, uniform, badge, radio/hand!)
  const bolt = scId === 'avatar_stop' ? smooth(clamp((u - 0.36) / 0.64)) : 0;
  const deputyWalk = scId === 'avatar_stop' && u < 0.36;
  const deputyShock = scId === 'avatar_stop' && u >= 0.36;
  const deputySpec: CharSpec = {
    coat: '#1d3254',
    trousers: '#142038',
    accent: '#f5cf48',
    hat: 'peaked',
    hatCol: '#162742',
    outfit: 'uniform',
    epaulettes: '#f5cf48',
    mustache: true,
    headShape: 'squircle',
    bodyShape: 'bean',
    eyes: deputyShock ? 'ring' : blinkEyes('dot', frame, 11),
    mouth: deputyShock ? 'o' : speakMouth('line', t, speaking && scId === 'avatar_recap', frame),
    brow: deputyShock ? 0.65 : scId === 'avatar_recap' ? -0.15 : -0.35,
    look: deputyShock ? 0.6 : Math.sin(t * 1.4) * 0.25,
    armL: deputyWalk ? walkSwing * 0.45 : deputyShock ? -1.15 : -0.25 + waveArm * 0.12,
    armR: deputyWalk ? -walkSwing * 0.45 : deputyShock ? 1.05 : 0.72 + waveArm * 0.18,
    legL: deputyWalk ? -walkSwing * 0.32 : 0.04,
    legR: deputyWalk ? walkSwing * 0.32 : -0.04,
    propR: scId === 'avatar_recap' ? 'paper' : 'phone',
    lean: deputyShock ? -0.14 : deputyWalk ? 0.06 : Math.sin(t * 1.6) * 0.03,
    bodyY: deputyWalk ? Math.abs(walkSwing) * 6 : 0,
    headRot: Math.sin(t * 2.1) * 0.05,
    sweat: deputyShock,
  };

  // Victor Harris (fleeing driver)
  const driverSpec: CharSpec = {
    coat: '#c4424e',
    trousers: '#232c3d',
    accent: '#eef2f7',
    hat: 'beanie',
    hatCol: '#2e384b',
    headShape: 'bean',
    bodyShape: 'bean',
    eyes: scId === 'avatar_recap' ? blinkEyes('half', frame, 29) : blinkEyes('dot', frame, 29),
    mouth: scId === 'avatar_recap' ? 'squiggle' : 'smirk',
    brow: scId === 'avatar_recap' ? 0.3 : -0.4,
    look: -0.4,
    armL: -0.35 + Math.sin(t * 3.8) * 0.15,
    armR: 0.35 - Math.sin(t * 3.8) * 0.15,
    legL: 0,
    legR: 0,
    lean: scId === 'avatar_recap' ? 0.08 : -0.05,
    headRot: Math.sin(t * 1.9 + 1) * 0.06,
    sweat: scId === 'avatar_recap',
  };

  // Justice Antonin Scalia (Supreme Court robe + gavel!)
  const scaliaSpec: CharSpec = {
    coat: '#141720',
    trousers: '#141720',
    accent: '#e8edf5',
    outfit: 'doctor',
    robe: true,
    collar: true,
    hairStyle: 'swept',
    hairCol: '#cbd2dc',
    glasses: true,
    headShape: 'egg',
    bodyShape: 'stout',
    eyes: blinkEyes('dot', frame, 43),
    mouth: speakMouth('line', t, speaking && scId === 'avatar_recap', frame),
    brow: -0.22,
    look: Math.sin(t * 1.2) * 0.2,
    armL: -0.22,
    armR: 0.65 + Math.sin(t * 4.2) * 0.28,
    legL: 0,
    legR: 0,
    propR: 'gavel',
    headRot: Math.sin(t * 1.5) * 0.04,
  };

  // Victorian cast (1888 case): constable with lantern, fleeing suspect, cab driver, coroner
  const constableRun = scId === 'cpp_chase' || scId === 'cpp_pit';
  const constableWalk = scId === 'avatar_stop' && u < 0.4;
  const stride = Math.sin(t * 9.0);
  const constableSpec: CharSpec = {
    coat: '#22293a',
    trousers: '#1a1f2b',
    accent: '#b08a3e',
    hat: 'bowler',
    hatCol: '#12141a',
    outfit: 'greatcoat',
    mustache: true,
    headShape: 'squircle',
    bodyShape: 'bean',
    eyes: blinkEyes('dot', frame, 11),
    mouth: speakMouth('line', t, speaking && scId === 'avatar_recap', frame),
    brow: -0.3,
    look: Math.sin(t * 1.4) * 0.25,
    armL: constableWalk ? stride * 0.4 : constableRun ? stride * 0.55 : -0.25 + Math.sin(t * 5.2) * 0.12,
    armR: constableWalk ? -stride * 0.4 : constableRun ? -stride * 0.55 : 0.72 + Math.sin(t * 5.2) * 0.18,
    legL: constableWalk ? -stride * 0.45 : constableRun ? -stride * 0.5 : 0.04,
    legR: constableWalk ? stride * 0.45 : constableRun ? stride * 0.5 : -0.04,
    propR: scId === 'avatar_recap' ? 'paper' : 'stick',
    lean: constableWalk ? 0.05 : constableRun ? 0.12 : 0.03,
    bodyY: constableWalk || constableRun ? Math.abs(stride) * 7 : 0,
    headRot: Math.sin(t * 2.1) * 0.05,
  };

  const sStride = Math.sin(t * 9.0 + 1.2);
  const suspectSpec: CharSpec = {
    coat: '#241d1a',
    trousers: '#1a1613',
    accent: '#6d5a44',
    hat: 'top',
    hatCol: '#0c0c0e',
    outfit: 'greatcoat',
    scarf: '#5a1d22',
    mustache: true,
    headShape: 'bean',
    bodyShape: 'bean',
    eyes: blinkEyes('ring', frame, 29),
    mouth: 'smirk',
    brow: -0.45,
    look: -0.4,
    armL: -0.35 + Math.sin(t * 3.8) * 0.15,
    armR: 0.35 - Math.sin(t * 3.8) * 0.15,
    legL: scId !== 'avatar_recap' ? -sStride * 0.5 : 0,
    legR: scId !== 'avatar_recap' ? sStride * 0.5 : 0,
    lean: -0.08,
    headRot: Math.sin(t * 1.9 + 1) * 0.06,
    sweat: true,
  };

  const driverVictorianSpec: CharSpec = {
    coat: '#20242c',
    trousers: '#181b21',
    accent: '#6b4a2f',
    hat: 'bowler',
    hatCol: '#14161b',
    outfit: 'gent',
    mustache: true,
    headShape: 'bean',
    bodyShape: 'bean',
    eyes: blinkEyes('half', frame, 7),
    mouth: 'line',
    brow: -0.15,
    look: 0.2,
    armL: -0.2,
    armR: 0.5 + Math.sin(t * 3.2) * 0.25,
    legL: 0,
    legR: 0,
    propR: 'whip',
    lean: 0.05,
    headRot: Math.sin(t * 1.3) * 0.05,
  };

  const coronerSpec: CharSpec = {
    coat: '#141720',
    trousers: '#141720',
    accent: '#e8edf5',
    outfit: 'frock',
    robe: true,
    collar: true,
    hairStyle: 'swept',
    hairCol: '#8a8f99',
    glasses: true,
    headShape: 'egg',
    bodyShape: 'stout',
    eyes: blinkEyes('dot', frame, 43),
    mouth: speakMouth('line', t, speaking && scId === 'avatar_recap', frame),
    brow: -0.22,
    look: Math.sin(t * 1.2) * 0.2,
    armL: -0.22,
    armR: 0.65 + Math.sin(t * 4.2) * 0.28,
    legL: 0,
    legR: 0,
    propR: 'gavel',
    headRot: Math.sin(t * 1.5) * 0.04,
  };

  const weave = scId === 'cpp_chase' ? Math.sin(u * Math.PI * 2.5) * 2.85 : 0;
  const pitDone = scId === 'cpp_pit' ? smooth(clamp((u - 0.37) / 0.45)) : 0;
  const pitSparkU = scId === 'cpp_pit' ? (u >= 0.35 && u <= 0.62 ? (u - 0.35) / 0.27 : 0) : 0;

  return (
    <>
      <color attach="background" args={[scId === 'avatar_recap' ? '#202838' : '#1b2c4e']} />
      <fog attach="fog" args={[scId === 'avatar_recap' ? '#202838' : '#2a3b5c', victorian ? 14 : 26, victorian ? 62 : 78]} />
      <hemisphereLight args={['#a9c6f0', '#2b382c', scId === 'avatar_recap' ? 0.95 : victorian ? 1.1 : 0.88]} />
      <directionalLight position={[14, 18, -10]} intensity={scId === 'avatar_recap' ? 1.45 : 1.05} color="#ffebc9" />
      <pointLight position={[0, 4.2, -2.0]} intensity={isChase || scId === 'avatar_stop' ? 20 : 8} distance={26} color={redCol} />

      {/* Painted moonlit sky dome (outside scenes) */}
      {scId !== 'avatar_recap' && (
        <>
          <mesh position={[0, 4, 28]}>
            <sphereGeometry args={[72, 24, 16]} />
            <meshBasicMaterial map={skyMap} side={THREE.BackSide} fog={false} />
          </mesh>
          <HorizonHills />
        </>
      )}

      {/* Ground: painted Georgia olive/sage meadow grass OR warm courtroom marble floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 14]}>
        <planeGeometry args={[140, 140]} />
        <meshStandardMaterial
          map={scId === 'avatar_recap' ? marbleMap : victorian ? cobbleMap : grassMap}
          color={scId === 'avatar_recap' ? '#524b42' : '#ffffff'}
          roughness={scId === 'avatar_recap' ? 0.42 : victorian ? 0.6 : 0.92}
        />
      </mesh>

      {/* Highway / Painted wet asphalt road + gravel shoulders + wooden guardrail + trees + signs */}
      {scId !== 'avatar_recap' && !victorian && (
        <>
          {/* Sandy gravel shoulder borders */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 16]}>
            <planeGeometry args={[16.0, 118]} />
            <meshStandardMaterial color="#585349" roughness={0.95} />
          </mesh>
          {/* Painted asphalt road */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 16]}>
            <planeGeometry args={[13.2, 118]} />
            <meshStandardMaterial map={roadMap} roughness={0.42} metalness={0.18} />
          </mesh>
          {/* Double yellow center + white edge lines */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.15, 0.022, 16]}>
            <planeGeometry args={[0.15, 118]} />
            <meshBasicMaterial color="#ecc040" />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.15, 0.022, 16]}>
            <planeGeometry args={[0.15, 118]} />
            <meshBasicMaterial color="#ecc040" />
          </mesh>
          {[-5.6, 5.6].map((ex, i) => (
            <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[ex, 0.022, 16]}>
              <planeGeometry args={[0.20, 118]} />
              <meshBasicMaterial color="#e4e9f0" />
            </mesh>
          ))}
          {/* Scrolling lane dashes, guardrails, Georgia pine/oak trees, curved streetlamps */}
          {Array.from({ length: 12 }).map((_, i) => {
            const z = -14 + i * 10 - roadOff;
            return (
              <React.Fragment key={i}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2.9, 0.022, z]}>
                  <planeGeometry args={[0.16, 3.2]} />
                  <meshBasicMaterial color="#e4e9f0" />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2.9, 0.022, z]}>
                  <planeGeometry args={[0.16, 3.2]} />
                  <meshBasicMaterial color="#e4e9f0" />
                </mesh>
                {/* Wooden guardrail posts along both shoulders */}
                <mesh position={[-7.6, 0.45, z]}>
                  <boxGeometry args={[0.16, 0.9, 0.16]} />
                  <meshStandardMaterial color="#6e563d" roughness={0.9} />
                </mesh>
                <mesh position={[7.6, 0.45, z]}>
                  <boxGeometry args={[0.16, 0.9, 0.16]} />
                  <meshStandardMaterial color="#6e563d" roughness={0.9} />
                </mesh>
                <mesh position={[-7.6, 0.65, z + 5]}>
                  <boxGeometry args={[0.1, 0.18, 10.0]} />
                  <meshStandardMaterial color="#8f98a6" roughness={0.5} metalness={0.45} />
                </mesh>
                <mesh position={[7.6, 0.65, z + 5]}>
                  <boxGeometry args={[0.1, 0.18, 10.0]} />
                  <meshStandardMaterial color="#8f98a6" roughness={0.5} metalness={0.45} />
                </mesh>
                {/* Overhanging streetlamps every other segment */}
                {i % 2 === 0 && <StreetLamp pos={[-8.2, 0, z]} side={-1} />}
                {i % 2 === 1 && <StreetLamp pos={[8.2, 0, z]} side={1} />}
                {/* Georgia pines & oaks lining both sides */}
                <StylizedTree pos={[-12.5 - (i % 3) * 2.2, 0, z + 2]} pine={i % 2 === 0} scale={0.95 + (i % 3) * 0.18} />
                <StylizedTree pos={[12.5 + ((i + 1) % 3) * 2.2, 0, z - 1]} pine={i % 2 === 1} scale={0.92 + ((i + 1) % 3) * 0.2} />
              </React.Fragment>
            );
          })}
          {/* Green painted Georgia highway signs */}
          <group position={[8.6, 0, scId === 'cpp_pit' ? 14 : 22]}>
            <mesh position={[-1.4, 2.0, 0]}><boxGeometry args={[0.16, 4.0, 0.16]} /><meshStandardMaterial color="#586170" /></mesh>
            <mesh position={[1.4, 2.0, 0]}><boxGeometry args={[0.16, 4.0, 0.16]} /><meshStandardMaterial color="#586170" /></mesh>
            <mesh position={[0, 3.6, 0]}>
              <boxGeometry args={[4.4, 2.1, 0.18]} />
              <meshBasicMaterial map={scId === 'cpp_pit' ? sign2 : sign1} />
            </mesh>
          </group>
        </>
      )}

      {/* Victorian London: brick terraces, gas lamps, cobbles (1888 case) */}
      {scId !== 'avatar_recap' && victorian && (
        <VictorianStreet scroll={scId === 'cpp_chase' ? t * 18 : scId === 'cpp_pit' ? t * 8 * (1 - pitDone) : t * 1.5} />
      )}

      {/* SCENE 2: Traffic Stop Refusal — lively walking deputy + fleeing driver */}
      {scId === 'avatar_stop' && (victorian ? (
        <>
          <GasLamp pos={[-6.4, 0, 2.2]} />
          <LockedActor
            pos={[-2.9, 0, lerp(-1.8, 0.7, smooth(clamp(u / 0.36)))]}
            spec={lookLead(constableSpec)}
            frame={frame}
            scale={0.92}
            night
          />
          {u < 0.38 && (
            <LockedActor pos={[2.7, 0, 4.9]} spec={lookSuspect(suspectSpec)} frame={frame} scale={0.86} night />
          )}
        </>
      ) : (
        <>
          <Car3D pos={[-1.4, 0, -2.0]} rotY={0.1} color="#1f2c42" police siren={siren} />
          <Car3D pos={[1.35 + bolt * 0.5, 0, 5.2 + bolt * 22]} rotY={bolt * 0.08} color="#c2cbd9" brake={u < 0.36} />
          <LockedActor
            pos={[-2.9, 0, lerp(-1.8, 0.7, smooth(clamp(u / 0.36)))]}
            spec={lookLead(deputySpec)}
            frame={frame}
            scale={0.92}
            night
          />
          {u < 0.38 && (
            <LockedActor pos={[2.7, 0, 4.9]} spec={lookSuspect(driverSpec)} frame={frame} scale={0.86} night />
          )}
        </>
      ))}

      {/* SCENE 3: High-Speed Night Chase (Style 2 cars + speed lines + oncoming traffic!) */}
      {scId === 'cpp_chase' && (victorian ? (
        <>
          <HansomCab pos={[weave * 0.4, 0, 7.2]} spin={-t * 9} gallop={t * 10} driver={lookDriver(driverVictorianSpec)} frame={frame} rotY={0.32} />
          <LockedActor pos={[-2.6, 0, 0.5]} spec={lookLead(constableSpec)} frame={frame} scale={0.9} night />
        </>
      ) : (
        <>
          <Car3D pos={[weave, 0, 9.2]} rotY={Math.cos(u * Math.PI * 2.5) * 0.16} color="#c2cbd9" />
          <Car3D pos={[weave * 0.68, 0, -0.4]} rotY={Math.cos(u * Math.PI * 2.5) * 0.08} color="#1f2c42" police siren={siren} />
          <Car3D pos={[-2.6, 0, -6.2]} color="#1f2c42" police siren={-siren} />
          <Car3D pos={[-3.6, 0, 24 - ((t * 24) % 44)]} rotY={Math.PI} color="#46586e" />
        </>
      ))}

      {/* SCENE 4: Push-bumper PIT maneuver + spark burst + spinout */}
      {scId === 'cpp_pit' && (victorian ? (
        <>
          <HansomCab pos={[lerp(0.4, 2.2, pitDone), 0, 7.2]} spin={-t * 9 * (1 - pitDone)} gallop={t * 10 * (1 - pitDone)} driver={lookDriver(driverVictorianSpec)} frame={frame} rotY={0.55} />
          <LockedActor pos={[lerp(3.4, 1.8, pitDone), 0, lerp(-2.5, 2.6, pitDone)]} spec={lookSuspect(suspectSpec)} frame={frame} scale={0.86} night />
          <LockedActor pos={[-1.2, 0, 3.2]} spec={lookLead(constableSpec)} frame={frame} scale={0.9} night />
        </>
      ) : (
        <>
          <Car3D
            pos={[lerp(0.8, 4.3, pitDone), 0, lerp(5.4, 7.6, pitDone)]}
            rotY={lerp(0, 2.6, pitDone)}
            color="#c2cbd9"
            brake={u > 0.37}
          />
          <Car3D
            pos={[lerp(-1.4, -0.25, smooth(clamp(u / 0.40))), 0, lerp(-1.2, 2.2, smooth(clamp(u / 0.40)))]}
            rotY={lerp(0, 0.22, smooth(clamp(u / 0.40)))}
            color="#1f2c42"
            police
            siren={siren}
            brake={u > 0.37}
          />
          <Car3D
            pos={[lerp(3.4, 2.1, pitDone), 0, lerp(-8.8, 2.8, pitDone)]}
            rotY={-0.32}
            color="#1f2c42"
            police
            siren={-siren}
          />
          <SparkBurst pos={[0.2, 0.65, 3.8]} u={pitSparkU} />
          {/* Little deputy watching from cruiser after stop */}
          {u > 0.72 && (
            <LockedActor pos={[-1.9, 0, 2.6]} spec={lookLead(deputySpec)} frame={frame} scale={0.82} night />
          )}
        </>
      ))}

      {/* SCENE 6: Rich Supreme Court / Case Briefing hall (marble pillars, velvet curtain, walnut bench, Justice Scalia clearly visible!) */}
      {scId === 'avatar_recap' && (
        <>
          {/* Cream marble back wall */}
          <mesh position={[0, 3.6, 5.2]}>
            <boxGeometry args={[22, 7.6, 0.5]} />
            <meshStandardMaterial map={marbleMap} roughness={0.78} />
          </mesh>
          {/* Walnut wainscoting */}
          <mesh position={[0, 1.0, 4.9]}>
            <boxGeometry args={[22, 2.0, 0.18]} />
            <meshStandardMaterial map={woodMap} roughness={0.72} />
          </mesh>
          {/* Crimson velvet Supreme Court drape behind judge */}
          <mesh position={[0, 3.4, 4.78]}>
            <boxGeometry args={[5.8, 5.8, 0.16]} />
            <meshStandardMaterial color="#6e1d26" roughness={0.9} />
          </mesh>
          {/* Tall marble columns */}
          {[-6.5, -3.5, 3.5, 6.5].map((cx, i) => (
            <mesh key={i} position={[cx, 3.6, 4.55]}>
              <cylinderGeometry args={[0.42, 0.46, 7.4, 14]} />
              <meshStandardMaterial map={marbleMap} roughness={0.55} />
            </mesh>
          ))}
          {/* Brass trim bar along judge bench */}
          <mesh position={[0, 0.56, 2.0]}>
            <boxGeometry args={[6.4, 1.12, 1.0]} />
            <meshStandardMaterial map={woodMap} roughness={0.62} />
          </mesh>
          <mesh position={[0, 1.14, 1.98]}>
            <boxGeometry args={[6.6, 0.08, 1.12]} />
            <meshStandardMaterial color="#d4af37" roughness={0.3} metalness={0.75} />
          </mesh>
          {/* Judge dais so Justice Scalia's full robe, collar, glasses, & gavel sit clearly above the bench! */}
          <LockedActor pos={[-2.55, 0, 0.82]} spec={lookLead(victorian ? constableSpec : deputySpec)} frame={frame} scale={0.95} night={false} />
          <LockedActor pos={[0, 0.72, 2.85]} spec={lookOfficial(victorian ? coronerSpec : scaliaSpec)} frame={frame} scale={1.02} night={false} />
          <LockedActor pos={[2.55, 0, 0.82]} spec={lookSuspect(victorian ? suspectSpec : driverSpec)} frame={frame} scale={0.93} night={false} />
        </>
      )}
    </>
  );
};

// Real-life Wikimedia Commons archival documentary scenes (Scenes 1 & 5) with museum-doc motion & zero overlap!
const DEFAULT_PLATE: Record<string, any> = {
  badge: 'ARCHIVE CASE · MARCH 2001',
  title: 'SCOTT v. HARRIS',
  subtitle: 'Coweta County, Georgia → U.S. Supreme Court',
  photoCredit: 'PHOTO: Coweta County Courthouse, Newnan GA (CC BY 2.0)',
  evidenceCaption: 'Georgia State Patrol Cruiser — Wikimedia Commons (CC BY 2.0)',
  fileTitle: 'RADAR LOG · INITIAL STOP',
  fileValueFrom: 55,
  fileValueTo: 73,
  fileSuffix: ' MPH',
  fileLines: ['POSTED LIMIT: 55 MPH', 'VIOLATION: +18 OVER LIMIT', 'OUTCOME: DID NOT STOP'],
  kicker: 'U.S. SUPREME COURT · APRIL 30, 2007',
  lines: [['Majority Opinion:', 'Justice Antonin Scalia'], ['Sole Dissent:', 'Justice John Paul Stevens']],
  stamp: '8–1 RULING: LAWFUL',
  portrait: 'Justice Antonin Scalia (Public domain)',
};

const DocPhotoScene: React.FC<{ sc: any; u: number }> = ({ sc, u }) => {
  const scId = sc.id;
  const plate = { ...DEFAULT_PLATE, ...(sc.plate ?? {}) };
  if (scId === 'setup_photos') {
    const isSecond = u >= 0.52;
    const su = isSecond ? (u - 0.52) / 0.48 : u / 0.52;
    const zoom = isSecond ? lerp(1.02, 1.13, su) : lerp(1.04, 1.18, su);
    const slide = lerp(34, 0, smooth(min1(su * 2.5)));
    return (
      <AbsoluteFill style={{ background: '#0c121e', overflow: 'hidden' }}>
        {!isSecond ? (
          <>
            <Img
              src={staticFile('photos/coweta.jpg')}
              style={{
                width: '100%', height: '100%', objectFit: 'cover',
                transform: `scale(${zoom})`, filter: 'brightness(0.58) contrast(1.12)',
              }}
            />
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(8,12,20,0.85) 0%, rgba(8,12,20,0.28) 70%)' }} />
            <div style={{ position: 'absolute', left: 68, top: 158 + slide }}>
              <div style={{
                display: 'inline-block', background: '#c92a35', color: '#fff',
                fontFamily: 'monospace', fontWeight: 700, fontSize: 18, padding: '8px 18px', borderRadius: 6, marginBottom: 16,
              }}>{plate.badge}</div>
              <div style={{ fontFamily: 'sans-serif', fontWeight: 900, fontSize: 64, color: '#fff', WebkitTextStroke: '3px #111', paintOrder: 'stroke fill' }}>
                {plate.title}
              </div>
              <div style={{ fontFamily: 'sans-serif', fontWeight: 700, fontSize: 28, color: '#ffdc48', marginTop: 6 }}>
                {plate.subtitle}
              </div>
            </div>
            <div style={{
              position: 'absolute', right: 24, bottom: 12, background: 'rgba(8,12,20,0.84)',
              border: '1px solid rgba(160,185,215,0.4)', borderRadius: 6, padding: '7px 14px',
              color: '#dbe6f5', fontFamily: 'monospace', fontSize: 14,
            }}>{plate.photoCredit}</div>
          </>
        ) : (
          <>
            <Img
              src={staticFile('photos/gsp.jpg')}
              style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(16px) brightness(0.32)', transform: 'scale(1.18)' }}
            />
            <div style={{
              position: 'absolute', left: 64, top: 112 + slide, width: 650,
              background: '#eeece6', padding: 12, borderRadius: 10, boxShadow: '0 18px 40px rgba(0,0,0,0.6)',
            }}>
              <Img src={staticFile('photos/gsp.jpg')} style={{ width: '100%', height: 390, objectFit: 'cover', borderRadius: 4, transform: `scale(1)` }} />
              <div style={{ color: '#222', fontFamily: 'monospace', fontWeight: 700, fontSize: 14, paddingTop: 8 }}>
                {plate.evidenceCaption}
              </div>
            </div>
            <div style={{
              position: 'absolute', right: 64, top: 140, width: 450, background: 'rgba(10,16,26,0.92)',
              border: '3px solid #f04848', borderRadius: 14, padding: '26px 30px',
            }}>
              <div style={{ color: '#ff8a8a', fontFamily: 'monospace', fontWeight: 700, fontSize: 17 }}>{plate.fileTitle}</div>
              <div style={{ color: '#ff4e4e', fontFamily: 'monospace', fontWeight: 900, fontSize: 80, lineHeight: 1.05, margin: '8px 0' }}>
                {Math.round(lerp(plate.fileValueFrom, plate.fileValueTo, smooth(min1(su * 2.0))))}{plate.fileSuffix}
              </div>
              <div style={{ color: '#e2eaf5', fontFamily: 'monospace', fontSize: 18, lineHeight: 1.6 }}>
                {plate.fileLines[0]}<br />
                <span style={{ color: '#ffdc48' }}>{plate.fileLines[1]}</span><br />
                <span style={{ color: '#ff7070' }}>{plate.fileLines[2]}</span>
              </div>
            </div>
          </>
        )}
      </AbsoluteFill>
    );
  }

  // Scene 5: archival photo + portrait + animated stamp
  const stampPop = u > 0.38 ? smooth(min1((u - 0.38) / 0.14)) : 0;
  return (
    <AbsoluteFill style={{ background: '#0c121e', overflow: 'hidden' }}>
      <Img
        src={staticFile('photos/scotus.jpg')}
        style={{
          width: '100%', height: '100%', objectFit: 'cover',
          transform: `scale(${lerp(1.03, 1.15, u)})`, filter: 'brightness(0.50) contrast(1.12)',
        }}
      />
      <div style={{
        position: 'absolute', left: 64, top: 108, width: 690, background: 'rgba(12,18,30,0.92)',
        border: '3px solid #d4af37', borderRadius: 14, padding: '28px 34px',
      }}>
        <div style={{ color: '#eeca5c', fontFamily: 'monospace', fontWeight: 700, fontSize: 17 }}>{plate.kicker}</div>
        <div style={{ color: '#fff', fontFamily: 'sans-serif', fontWeight: 900, fontSize: 48, marginTop: 8 }}>{plate.title}</div>
        <div style={{ color: '#a8cdf2', fontFamily: 'sans-serif', fontWeight: 700, fontSize: 22, marginBottom: 18 }}>
          {plate.subtitle}
        </div>
        <div style={{ borderTop: '2px solid rgba(130,155,190,0.35)', paddingTop: 14, color: '#e8eef7', fontFamily: 'sans-serif', fontSize: 21, lineHeight: 1.55 }}>
          {plate.lines.map((l: string[], i: number) => (
            <React.Fragment key={i}>
              <b>{l[0]}</b> {l[1]}{i < plate.lines.length - 1 ? <br /> : null}
            </React.Fragment>
          ))}
        </div>
        {stampPop > 0 && (
          <div style={{
            display: 'inline-block', marginTop: 22, background: '#be222a', border: '3px solid #ffde6e',
            borderRadius: 10, padding: '12px 26px', color: '#fff', fontFamily: 'sans-serif',
            fontWeight: 900, fontSize: 30, transform: `scale(${lerp(1.38, 1.0, stampPop)})`,
          }}>
            {plate.stamp}
          </div>
        )}
      </div>
      <div style={{
        position: 'absolute', right: 64, top: 108, width: 356, border: '6px solid #d4af37',
        borderRadius: 12, overflow: 'hidden', boxShadow: '0 18px 40px rgba(0,0,0,0.65)',
      }}>
        <Img src={staticFile('photos/scalia.jpg')} style={{ width: '100%', height: 420, objectFit: 'cover', objectPosition: '50% 18%', transform: `scale(${lerp(1.0, 1.08, u)})` }} />
        <div style={{ background: 'rgba(10,14,22,0.9)', color: '#eef2f8', fontFamily: 'monospace', fontSize: 13, textAlign: 'center', padding: 8 }}>
          {plate.portrait}
        </div>
      </div>
      <div style={{
        position: 'absolute', right: 24, bottom: 12, background: 'rgba(8,12,20,0.84)',
        border: '1px solid rgba(160,185,215,0.4)', borderRadius: 6, padding: '7px 14px',
        color: '#dbe6f5', fontFamily: 'monospace', fontSize: 14,
      }}>{plate.photoCredit}</div>
    </AbsoluteFill>
  );
};

const min1 = (v: number) => Math.min(1, Math.max(0, v));

// Documentary cutaways that replace the 3D shot for a narration beat: a case-file card or an archival photo.
const GraphicBeat: React.FC<{ beat: any; t: number }> = ({ beat, t }) => {
  const u = clamp((t - beat.start) / Math.max(0.01, beat.end - beat.start));
  const inU = smooth(clamp(u / 0.18));
  if (beat.kind === 'photo') {
    return (
      <AbsoluteFill style={{ background: '#0c121e', overflow: 'hidden' }}>
        <Img
          src={staticFile(`photos/${beat.photo}.jpg`)}
          style={{
            width: '100%', height: '100%', objectFit: 'cover',
            transform: `scale(${lerp(1.06, 1.18, u)}) translateX(${lerp(14, -14, u)}px)`,
            filter: 'brightness(0.55) contrast(1.12)',
          }}
        />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, rgba(6,9,15,0.92) 0%, rgba(6,9,15,0.15) 45%, rgba(6,9,15,0.4) 100%)' }} />
        <div style={{ position: 'absolute', left: 70, bottom: 150, transform: `translateY(${lerp(26, 0, inU)}px)`, opacity: inU }}>
          {beat.kicker && (
            <div style={{ display: 'inline-block', background: '#c92a35', color: '#fff', fontFamily: 'monospace', fontWeight: 700, fontSize: 16, padding: '7px 16px', borderRadius: 5, marginBottom: 14 }}>
              {beat.kicker}
            </div>
          )}
          <div style={{ fontFamily: 'sans-serif', fontWeight: 900, fontSize: 54, color: '#fff', WebkitTextStroke: '2px #101418', paintOrder: 'stroke fill', maxWidth: 1000 }}>
            {beat.caption}
          </div>
        </div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(circle at 70% 30%, #1b2434 0%, #0a0e15 62%)', overflow: 'hidden' }}>
      <div style={{
        position: 'absolute', left: 90, top: 120, width: 1100, background: '#101925',
        border: '2px solid #2c3f58', borderRadius: 14, padding: '38px 46px',
        boxShadow: '0 24px 70px rgba(0,0,0,0.6)', transform: `translateY(${lerp(30, 0, inU)}px)`, opacity: inU,
      }}>
        <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: 20, color: '#7fb4e8', letterSpacing: 2 }}>{beat.kicker}</div>
        <div style={{ fontFamily: 'sans-serif', fontWeight: 900, fontSize: 64, color: '#fff', margin: '10px 0 22px' }}>{beat.title}</div>
        {(beat.items ?? []).map((it: string, i: number) => (
          <div key={i} style={{
            display: 'flex', alignItems: 'baseline', gap: 18, padding: '12px 0',
            borderTop: '1px solid rgba(120,150,190,0.22)',
            opacity: smooth(clamp((u - 0.12 - i * 0.1) / 0.15)),
          }}>
            <span style={{ fontFamily: 'monospace', fontWeight: 900, fontSize: 26, color: '#e3b64f' }}>{String(i + 1).padStart(2, '0')}</span>
            <span style={{ fontFamily: 'sans-serif', fontWeight: 700, fontSize: 34, color: '#e8eef7' }}>{it}</span>
          </div>
        ))}
        {beat.stamp && (
          <div style={{
            display: 'inline-block', marginTop: 24, border: '3px solid #ff5a63', color: '#ff5a63',
            borderRadius: 8, padding: '10px 24px', fontFamily: 'sans-serif', fontWeight: 900, fontSize: 30,
            transform: `rotate(-4deg) scale(${lerp(1.3, 1, smooth(clamp((u - 0.3) / 0.15)))})`,
            opacity: smooth(clamp((u - 0.3) / 0.15)),
          }}>{beat.stamp}</div>
        )}
      </div>
    </AbsoluteFill>
  );
};

export const Video: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / tl.fps;
  const sc = tl.scenes.find((s) => t >= s.start && t < s.end) || tl.scenes[tl.scenes.length - 1];
  const u = clamp((t - sc.start) / Math.max(0.01, sc.duration));

  // Find active spoken word for master-animated-shorts popping one-word captions!
  let active = -1;
  for (let i = 0; i < tl.words.length; i++) {
    if (tl.words[i].s <= t + 0.02) active = i;
    else break;
  }
  const activeW = active >= 0 ? tl.words[active] : null;
  const speaking = Boolean(activeW && t <= activeW.e + 0.06);
  const pop = activeW ? clamp((t - activeW.s + 0.02) / 0.07) : 1;

  const isDoc = sc.id === 'setup_photos' || sc.id === 'scotus_photos';
  const sp0 = sc.speed_range[0], sp1 = sc.speed_range[1];
  const spd = Math.round(sp0 + (sp1 - sp0) * u);

  // Narration beats: the last beat that started stays on screen until the next one
  const beats: any[] = (sc as any).beats ?? [];
  let beat: any = null;
  for (const b of beats) if (t >= b.start) beat = b;
  const graphic = Boolean(beat && (beat.kind === 'card' || beat.kind === 'photo'));
  let shot = 0;
  for (const b of beats) {
    if (b === beat) break;
    if ((b.kind ?? '3d') === '3d') shot++;
  }

  return (
    <AbsoluteFill style={{ backgroundColor: '#0b101c' }}>
      {graphic ? (
        <GraphicBeat beat={beat} t={t} />
      ) : isDoc ? (
        <DocPhotoScene sc={sc} u={u} />
      ) : (
        <ThreeCanvas width={tl.width} height={tl.height} dpr={1} gl={{ antialias: false, preserveDrawingBuffer: true }} camera={{ fov: 44, position: [-4, 2, -6] }}>
          <Scene3D t={t} frame={frame} scId={sc.id} u={u} speaking={speaking} shot={shot} />
        </ThreeCanvas>
      )}

      {/* Film grade: vignette + slight top/bottom falloff */}
      <AbsoluteFill style={{ pointerEvents: 'none', background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 52%, rgba(0,0,0,0.45) 100%)' }} />
      <AbsoluteFill style={{ pointerEvents: 'none', background: 'linear-gradient(180deg, rgba(8,10,18,0.28), rgba(0,0,0,0) 18%, rgba(0,0,0,0) 82%, rgba(8,10,18,0.38))' }} />

      {/* Comic white speed lines during fast chase & PIT! */}
      {!graphic && sc.id === 'cpp_chase' && <SpeedLines t={t} intensity={1.0} />}
      {!graphic && sc.id === 'cpp_pit' && u < 0.42 && <SpeedLines t={t} intensity={0.7} />}

      {/* Unified top true-crime radio bar */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 54,
        background: 'rgba(8, 12, 20, 0.80)', borderBottom: '2px solid rgba(90, 145, 220, 0.5)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 22px',
        fontFamily: 'monospace', fontSize: 15, fontWeight: 700, color: '#e8f0fa',
      }}>
        <span>
          <span style={{ color: '#ff3b46', marginRight: 10 }}>{frame % 30 < 20 ? '●' : '○'}</span>
          {sc.cam} | {sc.location}
        </span>
        <span style={{
          background: 'rgba(20, 36, 58, 0.9)', border: '1px solid rgba(100, 180, 255, 0.7)',
          borderRadius: 6, padding: '6px 14px', color: '#9cd2ff',
        }}>{sc.radio}</span>
      </div>

      {/* Bottom-left speed telemetry badge (never overlaps photo credit!) */}
      {!graphic && (sp0 > 0 || sp1 > 0) && (
        <div style={{
          position: 'absolute', left: 24, bottom: 102, background: 'rgba(10,16,26,0.88)',
          border: `2px solid ${spd >= 85 ? '#ff5252' : '#73aae1'}`, borderRadius: 8,
          padding: '8px 18px', fontFamily: 'monospace', fontWeight: 900, fontSize: 24,
          color: spd >= 85 ? '#ff6262' : '#f0f6fc',
        }}>{String(spd).padStart(3, ' ')} MPH</div>
      )}

      {/* Exact master-animated-shorts bold popping single-word caption */}
      {!graphic && activeW && t <= activeW.e + 0.35 && (
        <div style={{ position: 'absolute', left: 40, right: 40, bottom: 84, textAlign: 'center', pointerEvents: 'none' }}>
          <span style={{
            display: 'inline-block',
            transform: `scale(${0.82 + 0.18 * pop})`,
            fontFamily: 'sans-serif', fontWeight: 900, fontSize: 64, lineHeight: 1.05,
            color: '#ffffff', WebkitTextStroke: '11px #160C0E', paintOrder: 'stroke fill',
            textShadow: '0 6px 16px rgba(0,0,0,0.55)',
          }}>
            {activeW.w.replace(/[.,!?:;—"]+/g, '')}
          </span>
        </div>
      )}

      <Audio src={staticFile('mix.wav')} />
    </AbsoluteFill>
  );
};
