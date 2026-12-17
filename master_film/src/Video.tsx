import React, { useMemo } from 'react';
import { AbsoluteFill, Audio, Img, staticFile, useCurrentFrame } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { charTexture, CharSpec, CH, CW, PX, setFrame, setLook, Eyes, Mouth } from './draw';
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

const Scene3D: React.FC<{ t: number; frame: number; scId: string; u: number; speaking: boolean }> = ({ t, frame, scId, u, speaking }) => {
  const { camera } = useThree();
  const siren = Math.sin(t * 14);
  const redCol = siren > 0 ? '#ff2b3a' : '#2b8aff';

  // Camera NEVER stops moving!
  let camPos: [number, number, number] = [-4.2, 2.2, -7.2];
  let camLook: [number, number, number] = [0, 1.3, 3.0];

  if (scId === 'avatar_stop') {
    const bolt = smooth(clamp((u - 0.36) / 0.64));
    camPos = [lerp(-5.2, -2.6, smooth(u)), lerp(2.05, 1.85, smooth(u)), lerp(-6.2, -4.6, smooth(u))];
    camLook = [lerp(-0.5, 0.4, bolt), 1.25, lerp(1.5, 6.2, bolt)];
  } else if (scId === 'cpp_chase') {
    camPos = [lerp(-4.0, 3.2, smooth(u)) + Math.sin(t * 2.1) * 0.25, 1.65 + Math.sin(t * 1.3) * 0.14, lerp(-6.6, -5.2, smooth(u))];
    camLook = [Math.sin(u * Math.PI * 2.5) * 1.4, 0.95, 7.5];
  } else if (scId === 'cpp_pit') {
    camPos = [lerp(-6.6, -3.4, smooth(u)), lerp(4.2, 3.0, smooth(u)), lerp(-5.6, -3.2, smooth(u))];
    camLook = [lerp(0.6, 2.2, smooth(clamp((u - 0.36) / 0.45))), 0.85, lerp(4.2, 6.4, smooth(u))];
  } else {
    // avatar_recap — warm Supreme Court briefing studio orbit
    camPos = [Math.sin((u - 0.5) * 1.1) * 3.8, lerp(2.05, 1.85, smooth(u)), lerp(-5.8, -4.9, smooth(u))];
    camLook = [0, 1.28, 2.4];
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

  const weave = scId === 'cpp_chase' ? Math.sin(u * Math.PI * 2.5) * 2.85 : 0;
  const pitDone = scId === 'cpp_pit' ? smooth(clamp((u - 0.37) / 0.45)) : 0;
  const pitSparkU = scId === 'cpp_pit' ? (u >= 0.35 && u <= 0.62 ? (u - 0.35) / 0.27 : 0) : 0;

  return (
    <>
      <color attach="background" args={[scId === 'avatar_recap' ? '#172133' : '#0b101c']} />
      <fog attach="fog" args={[scId === 'avatar_recap' ? '#172133' : '#0b101c', 18, 60]} />
      <ambientLight intensity={scId === 'avatar_recap' ? 0.95 : 0.48} color="#a9c2e8" />
      <directionalLight position={[10, 14, -8]} intensity={scId === 'avatar_recap' ? 1.25 : 0.72} color="#ffe4bc" />
      <pointLight position={[0, 4.2, -2.0]} intensity={isChase || scId === 'avatar_stop' ? 18 : 6} distance={24} color={redCol} />

      {/* Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 10]}>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial color={scId === 'avatar_recap' ? '#232e42' : '#101518'} roughness={0.92} />
      </mesh>

      {/* Highway / Wet asphalt road */}
      {scId !== 'avatar_recap' && (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 16]}>
            <planeGeometry args={[13.2, 110]} />
            <meshStandardMaterial color="#1d222c" roughness={0.35} metalness={0.28} />
          </mesh>
          {/* Yellow double center + white edge lines */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.14, 0.02, 16]}>
            <planeGeometry args={[0.14, 110]} />
            <meshBasicMaterial color="#e0b238" />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.14, 0.02, 16]}>
            <planeGeometry args={[0.14, 110]} />
            <meshBasicMaterial color="#e0b238" />
          </mesh>
          {[-5.6, 5.6].map((ex, i) => (
            <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[ex, 0.02, 16]}>
              <planeGeometry args={[0.18, 110]} />
              <meshBasicMaterial color="#d8dde6" />
            </mesh>
          ))}
          {/* Scrolling lane dashes + warm streetlights */}
          {Array.from({ length: 12 }).map((_, i) => {
            const z = -14 + i * 10 - roadOff;
            return (
              <React.Fragment key={i}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2.9, 0.02, z]}>
                  <planeGeometry args={[0.16, 3.2]} />
                  <meshBasicMaterial color="#dce2ea" />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2.9, 0.02, z]}>
                  <planeGeometry args={[0.16, 3.2]} />
                  <meshBasicMaterial color="#dce2ea" />
                </mesh>
                <mesh position={[-7.2, 3.0, z]}>
                  <boxGeometry args={[0.18, 6.0, 0.18]} />
                  <meshStandardMaterial color="#454f5e" />
                </mesh>
                <mesh position={[-7.2, 6.0, z]}>
                  <sphereGeometry args={[0.32, 8, 8]} />
                  <meshBasicMaterial color="#ffd580" />
                </mesh>
                <mesh position={[7.2, 3.0, z]}>
                  <boxGeometry args={[0.18, 6.0, 0.18]} />
                  <meshStandardMaterial color="#454f5e" />
                </mesh>
                <mesh position={[7.2, 6.0, z]}>
                  <sphereGeometry args={[0.32, 8, 8]} />
                  <meshBasicMaterial color="#ffd580" />
                </mesh>
              </React.Fragment>
            );
          })}
        </>
      )}

      {/* SCENE 2: Traffic Stop Refusal — lively walking deputy + fleeing driver */}
      {scId === 'avatar_stop' && (
        <>
          <Car3D pos={[-1.4, 0, -2.0]} rotY={0.1} color="#1f2c42" police siren={siren} />
          <Car3D pos={[1.35 + bolt * 0.5, 0, 5.2 + bolt * 22]} rotY={bolt * 0.08} color="#c2cbd9" brake={u < 0.36} />
          <LockedActor
            pos={[-2.9, 0, lerp(-1.8, 0.7, smooth(clamp(u / 0.36)))]}
            spec={deputySpec}
            frame={frame}
            scale={0.92}
            night
          />
          {u < 0.38 && (
            <LockedActor pos={[2.7, 0, 4.9]} spec={driverSpec} frame={frame} scale={0.86} night />
          )}
        </>
      )}

      {/* SCENE 3: High-Speed Night Chase (Style 2 cars + speed lines + oncoming traffic!) */}
      {scId === 'cpp_chase' && (
        <>
          <Car3D pos={[weave, 0, 9.2]} rotY={Math.cos(u * Math.PI * 2.5) * 0.16} color="#c2cbd9" />
          <Car3D pos={[weave * 0.68, 0, -0.4]} rotY={Math.cos(u * Math.PI * 2.5) * 0.08} color="#1f2c42" police siren={siren} />
          <Car3D pos={[-2.6, 0, -6.2]} color="#1f2c42" police siren={-siren} />
          <Car3D pos={[-3.6, 0, 24 - ((t * 24) % 44)]} rotY={Math.PI} color="#46586e" />
        </>
      )}

      {/* SCENE 4: Push-bumper PIT maneuver + spark burst + spinout */}
      {scId === 'cpp_pit' && (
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
            <LockedActor pos={[-1.9, 0, 2.6]} spec={deputySpec} frame={frame} scale={0.82} night />
          )}
        </>
      )}

      {/* SCENE 6: Courtroom / Case Briefing — Deputy + Justice Scalia + Driver */}
      {scId === 'avatar_recap' && (
        <>
          <mesh position={[0, 3.2, 5.2]}>
            <boxGeometry args={[20, 6.8, 0.5]} />
            <meshStandardMaterial color="#2a364b" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.72, 2.2]}>
            <boxGeometry args={[7.2, 1.44, 1.1]} />
            <meshStandardMaterial color="#5c422c" roughness={0.72} />
          </mesh>
          <LockedActor pos={[-2.35, 0, 1.45]} spec={deputySpec} frame={frame} scale={0.92} night={false} />
          <LockedActor pos={[0, 0.42, 2.7]} spec={scaliaSpec} frame={frame} scale={0.98} night={false} />
          <LockedActor pos={[2.35, 0, 1.45]} spec={driverSpec} frame={frame} scale={0.90} night={false} />
        </>
      )}
    </>
  );
};

// Real-life Wikimedia Commons archival documentary scenes (Scenes 1 & 5) with museum-doc motion & zero overlap!
const DocPhotoScene: React.FC<{ scId: string; u: number }> = ({ scId, u }) => {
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
              }}>ARCHIVE CASE · MARCH 2001</div>
              <div style={{ fontFamily: 'sans-serif', fontWeight: 900, fontSize: 64, color: '#fff', WebkitTextStroke: '3px #111', paintOrder: 'stroke fill' }}>
                SCOTT v. HARRIS
              </div>
              <div style={{ fontFamily: 'sans-serif', fontWeight: 700, fontSize: 28, color: '#ffdc48', marginTop: 6 }}>
                Coweta County, Georgia → U.S. Supreme Court
              </div>
            </div>
            {/* Moved cleanly to bottom-right so 73 MPH badge NEVER overlaps! */}
            <div style={{
              position: 'absolute', right: 24, bottom: 102, background: 'rgba(8,12,20,0.84)',
              border: '1px solid rgba(160,185,215,0.4)', borderRadius: 6, padding: '7px 14px',
              color: '#dbe6f5', fontFamily: 'monospace', fontSize: 14,
            }}>PHOTO: Coweta County Courthouse, Newnan GA (CC BY 2.0)</div>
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
                Georgia State Patrol Cruiser — Wikimedia Commons (CC BY 2.0)
              </div>
            </div>
            <div style={{
              position: 'absolute', right: 64, top: 140, width: 450, background: 'rgba(10,16,26,0.92)',
              border: '3px solid #f04848', borderRadius: 14, padding: '26px 30px',
            }}>
              <div style={{ color: '#ff8a8a', fontFamily: 'monospace', fontWeight: 700, fontSize: 17 }}>RADAR LOG · INITIAL STOP</div>
              <div style={{ color: '#ff4e4e', fontFamily: 'monospace', fontWeight: 900, fontSize: 80, lineHeight: 1.05, margin: '8px 0' }}>
                {Math.round(lerp(55, 73, smooth(min1(su * 2.0))))} MPH
              </div>
              <div style={{ color: '#e2eaf5', fontFamily: 'monospace', fontSize: 18, lineHeight: 1.6 }}>
                POSTED LIMIT: 55 MPH<br />
                <span style={{ color: '#ffdc48' }}>VIOLATION: +18 OVER LIMIT</span><br />
                <span style={{ color: '#ff7070' }}>OUTCOME: DID NOT STOP</span>
              </div>
            </div>
          </>
        )}
      </AbsoluteFill>
    );
  }

  // Scene 5: U.S. Supreme Court real photo + Justice Scalia portrait + animated 8-1 stamp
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
        <div style={{ color: '#eeca5c', fontFamily: 'monospace', fontWeight: 700, fontSize: 17 }}>U.S. SUPREME COURT · APRIL 30, 2007</div>
        <div style={{ color: '#fff', fontFamily: 'sans-serif', fontWeight: 900, fontSize: 48, marginTop: 8 }}>SCOTT v. HARRIS</div>
        <div style={{ color: '#a8cdf2', fontFamily: 'sans-serif', fontWeight: 700, fontSize: 22, marginBottom: 18 }}>
          550 U.S. 372 · Fourth Amendment Precedent
        </div>
        <div style={{ borderTop: '2px solid rgba(130,155,190,0.35)', paddingTop: 14, color: '#e8eef7', fontFamily: 'sans-serif', fontSize: 21, lineHeight: 1.55 }}>
          <b>Majority Opinion:</b> Justice Antonin Scalia<br />
          <b>Sole Dissent:</b> Justice John Paul Stevens
        </div>
        {stampPop > 0 && (
          <div style={{
            display: 'inline-block', marginTop: 22, background: '#be222a', border: '3px solid #ffde6e',
            borderRadius: 10, padding: '12px 26px', color: '#fff', fontFamily: 'sans-serif',
            fontWeight: 900, fontSize: 30, transform: `scale(${lerp(1.38, 1.0, stampPop)})`,
          }}>
            8–1 RULING: LAWFUL
          </div>
        )}
      </div>
      <div style={{
        position: 'absolute', right: 64, top: 108, width: 356, border: '6px solid #d4af37',
        borderRadius: 12, overflow: 'hidden', boxShadow: '0 18px 40px rgba(0,0,0,0.65)',
      }}>
        <Img src={staticFile('photos/scalia.jpg')} style={{ width: '100%', height: 420, objectFit: 'cover', objectPosition: '50% 18%', transform: `scale(${lerp(1.0, 1.08, u)})` }} />
        <div style={{ background: 'rgba(10,14,22,0.9)', color: '#eef2f8', fontFamily: 'monospace', fontSize: 13, textAlign: 'center', padding: 8 }}>
          Justice Antonin Scalia (Public domain)
        </div>
      </div>
      <div style={{
        position: 'absolute', right: 24, bottom: 102, background: 'rgba(8,12,20,0.84)',
        border: '1px solid rgba(160,185,215,0.4)', borderRadius: 6, padding: '7px 14px',
        color: '#dbe6f5', fontFamily: 'monospace', fontSize: 14,
      }}>PHOTO: U.S. Supreme Court Building (CC BY-SA 3.0)</div>
    </AbsoluteFill>
  );
};

const min1 = (v: number) => Math.min(1, Math.max(0, v));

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

  return (
    <AbsoluteFill style={{ backgroundColor: '#0b101c' }}>
      {isDoc ? (
        <DocPhotoScene scId={sc.id} u={u} />
      ) : (
        <ThreeCanvas width={tl.width} height={tl.height} dpr={1} gl={{ antialias: false, preserveDrawingBuffer: true }} camera={{ fov: 44, position: [-4, 2, -6] }}>
          <Scene3D t={t} frame={frame} scId={sc.id} u={u} speaking={speaking} />
        </ThreeCanvas>
      )}

      {/* Comic white speed lines during fast chase & PIT! */}
      {sc.id === 'cpp_chase' && <SpeedLines t={t} intensity={1.0} />}
      {sc.id === 'cpp_pit' && u < 0.42 && <SpeedLines t={t} intensity={0.7} />}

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
      {(sp0 > 0 || sp1 > 0) && (
        <div style={{
          position: 'absolute', left: 24, bottom: 102, background: 'rgba(10,16,26,0.88)',
          border: `2px solid ${spd >= 85 ? '#ff5252' : '#73aae1'}`, borderRadius: 8,
          padding: '8px 18px', fontFamily: 'monospace', fontWeight: 900, fontSize: 24,
          color: spd >= 85 ? '#ff6262' : '#f0f6fc',
        }}>{String(spd).padStart(3, ' ')} MPH</div>
      )}

      {/* Exact master-animated-shorts bold popping single-word caption */}
      {activeW && t <= activeW.e + 0.35 && (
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
