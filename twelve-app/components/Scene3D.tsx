"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Play, Pause, Maximize2, Camera, RotateCcw, Layers, Eye } from "lucide-react";
import {
  FT, LANE_W, LANE_CENTER, stationToX, TRUCK, CAR, MPH,
  CAR_KF_HA, IMPACT, KF3,
} from "@/lib/scene3d";
import { solve, truckSpeedMph, truckStationFt, IMPACT_T, IMPACT_POINT, T_END, KEY_MOMENTS as KM3 } from "@/lib/solver";
import { fmtScene } from "@/lib/ui";

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const smooth = (u: number) => u * u * (3 - 2 * u);
function sampleKF(kf: KF3[], t: number) {
  if (t <= kf[0].t) { const k = kf[0]; return { x: stationToX(k.xFt), z: k.z, yaw: k.yaw, src: k.src }; }
  if (t >= kf[kf.length - 1].t) { const k = kf[kf.length - 1]; return { x: stationToX(k.xFt), z: k.z, yaw: k.yaw, src: k.src }; }
  for (let i = 0; i < kf.length - 1; i++) {
    const a = kf[i], b = kf[i + 1];
    if (t >= a.t && t <= b.t) { const u = smooth((t - a.t) / (b.t - a.t)); return { x: lerp(stationToX(a.xFt), stationToX(b.xFt), u), z: lerp(a.z, b.z, u), yaw: lerp(a.yaw, b.yaw, u), src: u < .5 ? a.src : b.src }; }
  }
  const k = kf[kf.length - 1]; return { x: stationToX(k.xFt), z: k.z, yaw: k.yaw, src: k.src };
}


type Preset = "orbit" | "aerial" | "truck" | "car" | "impact" | "walk";
type Layers = { marks: boolean; trails: boolean; dims: boolean; labels: boolean; ghost: boolean };

export function Scene3D({ jumpT, onLayers }: { jumpT?: number; onLayers?: () => void }) {
  const mount = useRef<HTMLDivElement>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [ready, setReady] = useState(false);
  const [preset, setPreset] = useState<Preset>("orbit");
  const [layers, setLayers] = useState<Layers>({ marks: true, trails: true, dims: true, labels: true, ghost: false });
  const [showLayers, setShowLayers] = useState(false);
  const api = useRef<any>({});
  const rafRef = useRef<number>();
  const lastRef = useRef<number>();

  useEffect(() => {
    if (!mount.current) return;
    const el = mount.current;
    let W = el.clientWidth, H = el.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#DCDBD2");
    scene.fog = new THREE.Fog("#DCDBD2", 120, 520);

    const camera = new THREE.PerspectiveCamera(46, W / H, 0.1, 3000);

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(W, H);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // Filmic tone mapping for realistic highlight roll-off (vs clipped flat look).
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    el.appendChild(renderer.domElement);

    // Image-based lighting: a procedural RoomEnvironment through PMREM gives soft,
    // realistic reflections/fill on the PBR materials without any external HDR file
    // or network dependency. This replaces the strong flat ambient/hemisphere fill.
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    // low hemisphere fill only — the IBL environment does the ambient work now
    scene.add(new THREE.HemisphereLight("#fbfaf4", "#b0ad9c", 0.28));
    // sun from documented solar geometry: azimuth 221°, elevation 51°. Sole shadow caster.
    const sun = new THREE.DirectionalLight("#fff3df", 2.1);
    const az = THREE.MathUtils.degToRad(221), elv = THREE.MathUtils.degToRad(51);
    sun.position.set(stationToX(1500) + Math.cos(az) * 120, Math.sin(elv) * 150, Math.sin(az) * 120);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const S = 140; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 500 });
    sun.shadow.bias = -0.00018;
    sun.target.position.set(stationToX(1550), 0, LANE_CENTER[1]); scene.add(sun); scene.add(sun.target);

    // very large ground so no white void appears at any camera angle
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 2400), new THREE.MeshStandardMaterial({ color: "#c6cab8", roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(stationToX(1500), -0.02, 30); ground.receiveShadow = true; scene.add(ground);

    // road
    const roadLen = 1000, roadW = LANE_W * 3;
    const road = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, roadW), new THREE.MeshStandardMaterial({ color: "#484d55", roughness: 0.96 }));
    road.rotation.x = -Math.PI / 2; road.position.set(stationToX(1500), 0, roadW / 2); road.receiveShadow = true; scene.add(road);
    // shoulder
    const shoulder = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, 2.4), new THREE.MeshStandardMaterial({ color: "#5a5f66", roughness: 1 }));
    shoulder.rotation.x = -Math.PI / 2; shoulder.position.set(stationToX(1500), 0.005, roadW + 1.2); scene.add(shoulder);

    const dashGroup = new THREE.Group(); scene.add(dashGroup);
    const mkLine = (z: number, color: string, dashed: boolean, w = 0.14) => {
      const mat = new THREE.MeshStandardMaterial({ color });
      if (!dashed) { const m = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, w), mat); m.rotation.x = -Math.PI / 2; m.position.set(stationToX(1500), 0.012, z); scene.add(m); }
      else { const dash = 3, gap = 2.4, n = Math.floor(roadLen / (dash + gap)); for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(dash, w), mat); m.rotation.x = -Math.PI / 2; m.position.set(stationToX(1500) - roadLen / 2 + i * (dash + gap) + dash / 2, 0.012, z); dashGroup.add(m); } }
    };
    mkLine(0, "#e9e6d8", false, 0.2); mkLine(LANE_W, "#e6e3d5", true); mkLine(LANE_W * 2, "#e6e3d5", true); mkLine(LANE_W * 3, "#f0eee2", false, 0.22);

    // barrier
    const barrier = new THREE.Mesh(new THREE.BoxGeometry(roadLen, 0.95, 0.5), new THREE.MeshStandardMaterial({ color: "#c2c6bd", roughness: 1 }));
    barrier.position.set(stationToX(1500), 0.47, -0.7); barrier.castShadow = barrier.receiveShadow = true; scene.add(barrier);

    // station posts + labels
    const labelGroup = new THREE.Group(); scene.add(labelGroup);
    const anchors: [number, string][] = [
      [Math.round(solve(6.5).truck.xFt), "P1"],
      [Math.round(solve(9.5).truck.xFt), "P3"],
      [Math.round(IMPACT_POINT.stationFt), "P4"],
      [1848, "FR2"],
      [Math.round(solve(22).truck.xFt), "FR1"],
    ];
    const mkLabel = (text: string, x: number, z: number, y: number, col = "rgba(10,22,51,.92)", scale = 1) => {
      const c = document.createElement("canvas"); c.width = 256; c.height = 72; const ctx = c.getContext("2d")!;
      ctx.fillStyle = col; ctx.font = "600 40px ui-monospace,monospace"; ctx.textBaseline = "middle"; ctx.fillText(text, 6, 40);
      const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      spr.position.set(x, y, z); spr.scale.set(6.4 * scale, 1.8 * scale, 1); labelGroup.add(spr); return spr;
    };
    anchors.forEach(([ft, n]) => { const x = stationToX(ft); const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8), new THREE.MeshStandardMaterial({ color: "#8a91a3" })); post.position.set(x, 0.6, roadW + 0.5); labelGroup.add(post); mkLabel(n, x, roadW + 1.5, 1.7, "rgba(10,22,51,.92)", 0.85); });

    // ---- PBR materials (values chosen for physical plausibility under IBL) ----
    // trailer skin: painted aluminium panel — mid metalness, mid roughness
    const paint = new THREE.MeshStandardMaterial({ color: "#eceadf", roughness: 0.5, metalness: 0.5 });
    // tractor cab: automotive painted metal — clearcoat-like via PhysicalMaterial
    const cabMat = new THREE.MeshPhysicalMaterial({ color: "#0A1633", roughness: 0.34, metalness: 0.6, clearcoat: 0.6, clearcoatRoughness: 0.25 });
    // accent stripe: saturated painted metal
    const accentMat = new THREE.MeshPhysicalMaterial({ color: "#2B48FF", roughness: 0.3, metalness: 0.55, clearcoat: 0.5, clearcoatRoughness: 0.3 });
    // glass: physical transmission for real refraction/reflection, thin, low roughness
    const glassMat = new THREE.MeshPhysicalMaterial({ color: "#afc0e0", roughness: 0.06, metalness: 0, transmission: 0.85, thickness: 0.4, ior: 1.45, transparent: true, opacity: 0.6 });
    // tyres: rubber — no metalness, high roughness
    const tyreMat = new THREE.MeshStandardMaterial({ color: "#12151b", roughness: 0.92, metalness: 0.0 });
    // chrome/steel trim — high metalness, low roughness
    const chrome = new THREE.MeshStandardMaterial({ color: "#cfd3d8", roughness: 0.22, metalness: 0.9 });
    // tail lights: emissive so they read as lamps
    const redMat = new THREE.MeshStandardMaterial({ color: "#d33", emissive: "#5a0000", emissiveIntensity: 0.6, roughness: 0.4 });
    // car body: metallic automotive paint with clearcoat
    const carPaint = new THREE.MeshPhysicalMaterial({ color: "#8f96a2", roughness: 0.3, metalness: 0.6, clearcoat: 0.7, clearcoatRoughness: 0.22 });

    const wheels: THREE.Group[] = [];
    // Wheel: the tyre's cylinder axis must lie along Z (lateral) so the wheel ROLLS
    // when its group spins about Z. We bake the flat orientation into the meshes and
    // spin the *group* on Z in pose(); setting rotation on X (the old bug) made the
    // discs tumble edge-over and look detached.
    function wheel(r: number, width = 0.36) {
      const g = new THREE.Group();
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, width, 28), tyreMat);
      tyre.rotation.x = Math.PI / 2;            // cylinder Y-axis -> Z (lateral): wheel lies upright
      tyre.castShadow = true; g.add(tyre);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, width + 0.02, 14), chrome);
      hub.rotation.x = Math.PI / 2; g.add(hub);
      // a couple of spokes so rotation is legible
      for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(r * 1.3, 0.04, width * 0.4), chrome); sp.rotation.z = (i * Math.PI) / 4; g.add(sp); }
      wheels.push(g); return g;
    }

    // ---- TRACTOR (day-cab) : origin at tractor centre, +x = forward ----
    const TR_W = TRUCK.tractorW, WR = 0.52;              // wheel radius
    const tractor = new THREE.Group();
    {
      // chassis rail so wheels visibly attach to the body
      const rail = new THREE.Mesh(new THREE.BoxGeometry(TRUCK.tractorLen, 0.28, TR_W*0.8), new THREE.MeshStandardMaterial({ color: "#15181f", roughness: .8 })); rail.position.set(0, 0.78, 0); tractor.add(rail);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.0, TR_W), cabMat); hood.position.set(TRUCK.tractorLen/2 - 1.05, 1.42, 0); hood.castShadow = true; tractor.add(hood);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.15, TR_W), cabMat); cabin.position.set(TRUCK.tractorLen/2 - 3.35, 2.05, 0); cabin.castShadow = true; tractor.add(cabin);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.5, TR_W), cabMat); roof.position.set(TRUCK.tractorLen/2 - 3.35, 3.35, 0); tractor.add(roof);
      const wind = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2, TR_W*0.84), glassMat); wind.position.set(TRUCK.tractorLen/2 - 1.92, 2.5, 0); tractor.add(wind);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.15, TR_W), accentMat); stripe.position.set(TRUCK.tractorLen/2 - 4.75, 2.05, 0); tractor.add(stripe);
      const grille = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, TR_W*0.8), chrome); grille.position.set(TRUCK.tractorLen/2 - 0.02, 1.2, 0); tractor.add(grille);
      [[-1],[1]].forEach(([s]) => { const hl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.38), new THREE.MeshStandardMaterial({ color: "#fffdf0", emissive: "#665e2e", emissiveIntensity: 0.5 })); hl.position.set(TRUCK.tractorLen/2 - 0.02, 1.02, s * (TR_W/2 - 0.4)); tractor.add(hl); });
      // steer axle (front) + two drive axles (rear), dual wheels, all on the ground (y=WR)
      const axleX = [TRUCK.tractorLen/2 - 0.95, -1.1, -2.05];
      axleX.forEach((x, ai) => [-1, 1].forEach(s => {
        if (ai === 0) { const w = wheel(WR); w.position.set(x, WR, s*(TR_W/2 - 0.02)); tractor.add(w); }
        else { const w1 = wheel(WR, 0.32); w1.position.set(x, WR, s*(TR_W/2 - 0.02)); tractor.add(w1); const w2 = wheel(WR, 0.32); w2.position.set(x, WR, s*(TR_W/2 - 0.42)); tractor.add(w2); }
      }));
    }
    const truckCrush = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.0, 0.7), new THREE.MeshStandardMaterial({ color: "#2f3646", roughness: 0.9 }));
    truckCrush.position.set(-TRUCK.tractorLen/2 + 0.5, 1.1, -(TR_W/2 - 0.25)); truckCrush.visible = false; tractor.add(truckCrush);

    // ---- TRAILER : origin at the kingpin (front), extends back along -x ----
    const TL_W = TRUCK.trailerW;
    const trailer = new THREE.Group();
    {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(TRUCK.trailerLen, 0.2, TL_W*0.7), new THREE.MeshStandardMaterial({ color: "#15181f", roughness: .8 })); rail.position.set(-TRUCK.trailerLen/2, 1.15, 0); trailer.add(rail);
      const box = new THREE.Mesh(new THREE.BoxGeometry(TRUCK.trailerLen, TRUCK.trailerH, TL_W), paint); box.position.set(-TRUCK.trailerLen/2, 2.35, 0); box.castShadow = box.receiveShadow = true; trailer.add(box);
      // landing gear
      const lg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.0, TL_W*0.7), new THREE.MeshStandardMaterial({ color: "#222" })); lg.position.set(-3.4, 0.6, 0); trailer.add(lg);
      // rear bogie: two axles, dual wheels, on the ground
      [-TRUCK.trailerLen + 1.6, -TRUCK.trailerLen + 3.0].forEach(x => [-1, 1].forEach(s => {
        const w1 = wheel(WR, 0.32); w1.position.set(x, WR, s*(TL_W/2 - 0.08)); trailer.add(w1);
        const w2 = wheel(WR, 0.32); w2.position.set(x, WR, s*(TL_W/2 - 0.48)); trailer.add(w2);
      }));
      // kingpin marker (visual coupling)
      const kp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 8), chrome); kp.position.set(-0.2, 0.9, 0); trailer.add(kp);
    }

    // ---- CAR (mid-size sedan) ----
    const car = new THREE.Group();
    {
      const body = new THREE.Mesh(new THREE.BoxGeometry(CAR.len, 0.72, CAR.w), carPaint); body.position.y = 0.62; body.castShadow = body.receiveShadow = true; car.add(body);
      const cabinC = new THREE.Mesh(new THREE.BoxGeometry(CAR.len*0.52, 0.62, CAR.w*0.9), carPaint); cabinC.position.set(-0.1, 1.2, 0); cabinC.castShadow = true; car.add(cabinC);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(CAR.len*0.5, 0.5, CAR.w*0.84), glassMat); gl.position.set(-0.1, 1.24, 0); car.add(gl);
      // hood + trunk taper
      const hood = new THREE.Mesh(new THREE.BoxGeometry(CAR.len*0.24, 0.5, CAR.w*0.96), carPaint); hood.position.set(CAR.len*0.32, 0.7, 0); car.add(hood);
      [[-1],[1]].forEach(([s]) => { const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.28), redMat); tl.position.set(-CAR.len/2 + 0.02, 0.72, s*(CAR.w/2 - 0.28)); car.add(tl); });
      [[CAR.len/2-0.95,1],[CAR.len/2-0.95,-1],[-CAR.len/2+0.95,1],[-CAR.len/2+0.95,-1]].forEach(([x,s]) => { const w = wheel(0.32, 0.24); w.position.set(x, 0.32, s*(CAR.w/2 - 0.0)); car.add(w); });
    }
    const carCrush = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.66, 0.35), new THREE.MeshStandardMaterial({ color: "#6f757e", roughness: 0.9 }));
    carCrush.position.set(-CAR.len/2 + 0.7, 0.62, CAR.w/2 - 0.1); carCrush.visible = false; car.add(carCrush);

    // ghost car for H-A comparison
    const ghost = new THREE.Group(); const ghostMat = new THREE.MeshStandardMaterial({ color: "#C02626", roughness: 0.5, transparent: true, opacity: 0.32 });
    { const b = new THREE.Mesh(new THREE.BoxGeometry(CAR.len, 0.78, CAR.w), ghostMat); b.position.y = 0.56; ghost.add(b); const c2 = new THREE.Mesh(new THREE.BoxGeometry(CAR.len*0.5, 0.64, CAR.w*0.9), ghostMat); c2.position.set(-0.15, 1.14, 0); ghost.add(c2); }
    ghost.visible = false; scene.add(ghost);

    scene.add(tractor); scene.add(trailer); scene.add(car);

    // ---- soft contact shadows (radial gradient blobs that track each body) ----
    const shadowTex = (() => {
      const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!;
      const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62); grad.addColorStop(0, "rgba(0,0,0,.42)"); grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128); const tx = new THREE.CanvasTexture(c); return tx;
    })();
    const contactShadow = (w: number, l: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, w), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.015; scene.add(m); return m; };
    const shTractor = contactShadow(TRUCK.tractorW * 1.5, TRUCK.tractorLen * 1.25);
    const shTrailer = contactShadow(TRUCK.trailerW * 1.4, TRUCK.trailerLen * 1.05);
    const shCar = contactShadow(CAR.w * 1.6, CAR.len * 1.3);

    // ---- ground marks: yaw curve from P1, debris at impact, rest outlines ----
    const marksGroup = new THREE.Group(); scene.add(marksGroup);
    // yaw marks (two tracks) sampled from truck path
    [-0.5, 0.5].forEach(off => {
      const pts: THREE.Vector3[] = [];
      for (let tt = 6.5; tt <= 13; tt += 0.25) { const st = solve(tt); pts.push(new THREE.Vector3(st.truck.xM, 0.02, st.truck.z + off)); }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: "#1a1c22", transparent: true, opacity: 0.6 }));
      marksGroup.add(line);
    });
    // debris scatter at impact
    for (let i = 0; i < 40; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.12), new THREE.MeshStandardMaterial({ color: "#2b2e35" })); const a = Math.random()*Math.PI*2, r = Math.random()*6; d.position.set(IMPACT_POINT.xM + Math.cos(a)*r, 0.02, IMPACT_POINT.z - CAR.w*0.4 + Math.sin(a)*r*0.6); marksGroup.add(d); }
    // rest outlines
    const restOutline = (x: number, z: number, yaw: number, len: number, w: number, col: string) => { const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(len, 0.02, w)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: col })); l.position.set(x, 0.03, z); l.rotation.y = -THREE.MathUtils.degToRad(yaw); marksGroup.add(l); };
    restOutline(stationToX(1848), LANE_CENTER[0]+0.15, 165, CAR.len, CAR.w, "#C02626");

    // ---- trails ----
    const trailGroup = new THREE.Group(); scene.add(trailGroup);
    const mkTrail = (kind: "truck"|"car", col: string) => { const pts: THREE.Vector3[] = []; for (let tt = 0; tt <= T_END; tt += 0.3) { const st = solve(tt); const p = kind === "truck" ? st.truck : st.car; pts.push(new THREE.Vector3(p.xM, 0.06, p.z)); } const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: col, dashSize: 0.5, gapSize: 0.4 })); l.computeLineDistances(); trailGroup.add(l); };
    mkTrail("truck", "#0A1633"); mkTrail("car", "#6b7180");

    // ---- dimension overlay (dynamic gap truck↔car) ----
    const dimGroup = new THREE.Group(); dimGroup.visible = false; scene.add(dimGroup);

    // impact ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 3.4, 44), new THREE.MeshBasicMaterial({ color: "#C02626", transparent: true, opacity: 0, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(IMPACT_POINT.xM, 0.04, IMPACT_POINT.z); scene.add(ring);

    // ---- camera control ----
    let azim = -0.7, elev = 0.75, dist = 70;
    const target = new THREE.Vector3(stationToX(1500), 1, LANE_CENTER[1]);
    const walkPos = new THREE.Vector3(stationToX(1420), 1.7, LANE_CENTER[1] + 8);
    let walkYaw = -1.4, walkPitch = -0.1;
    let curPreset: Preset = "orbit";
    const keys: Record<string, boolean> = {};
    const applyOrbit = () => { camera.position.set(target.x + dist*Math.cos(elev)*Math.cos(azim), target.y + dist*Math.sin(elev), target.z + dist*Math.cos(elev)*Math.sin(azim)); camera.lookAt(target); };
    applyOrbit();

    let dragging = false, px = 0, py = 0, mode: "rot"|"pan" = "rot";
    const dom = renderer.domElement;
    const onDown = (e: PointerEvent) => { dragging = true; px = e.clientX; py = e.clientY; mode = (e.button === 2 || e.shiftKey) ? "pan" : "rot"; dom.setPointerCapture(e.pointerId); };
    const onMove = (e: PointerEvent) => { if (!dragging) return; const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY;
      if (curPreset === "walk") { walkYaw -= dx*0.003; walkPitch = Math.max(-1.2, Math.min(0.6, walkPitch - dy*0.003)); }
      else if (mode === "rot") { azim -= dx*0.0032; elev = Math.max(0.2, Math.min(1.5, elev - dy*0.0032)); applyOrbit(); }
      else { const right = new THREE.Vector3().crossVectors(camera.up, camera.getWorldDirection(new THREE.Vector3())).normalize(); target.addScaledVector(right, dx*dist*0.0016).addScaledVector(new THREE.Vector3(0,1,0), dy*dist*0.0016); applyOrbit(); } };
    const onUp = () => { dragging = false; };
    const onWheel = (e: WheelEvent) => { e.preventDefault(); dist = Math.max(10, Math.min(200, dist*(1 + Math.sign(e.deltaY)*0.05))); if (curPreset !== "walk") applyOrbit(); };
    const onKey = (down: boolean) => (e: KeyboardEvent) => { keys[e.key.toLowerCase()] = down; };
    dom.addEventListener("pointerdown", onDown); dom.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp);
    dom.addEventListener("wheel", onWheel, { passive: false }); dom.addEventListener("contextmenu", e => e.preventDefault());
    window.addEventListener("keydown", onKey(true)); window.addEventListener("keyup", onKey(false));
    const onResize = () => { W = el.clientWidth; H = el.clientHeight; camera.aspect = W/H; camera.updateProjectionMatrix(); renderer.setSize(W, H); };
    window.addEventListener("resize", onResize);

    function setPresetCam(p: Preset, time: number) {
      curPreset = p;
      const st = solve(time); const T = { x: st.truck.xM, z: st.truck.z, yaw: st.truck.yaw }; const C = { x: st.car.xM, z: st.car.z, yaw: st.car.yaw };
      if (p === "aerial") { target.set(stationToX(1550), 0, LANE_CENTER[1]); azim = -Math.PI/2; elev = 1.45; dist = 95; applyOrbit(); }
      else if (p === "impact") { target.set(IMPACT_POINT.xM, 1.2, LANE_CENTER[1]); azim = -0.9; elev = 0.5; dist = 22; applyOrbit(); }
      else if (p === "truck") { camera.position.set(T.x + Math.cos(THREE.MathUtils.degToRad(T.yaw))*1.5, 2.8, T.z); camera.lookAt(T.x + Math.cos(THREE.MathUtils.degToRad(T.yaw))*30, 1.5, T.z); }
      else if (p === "car") { camera.position.set(C.x + 1.2, 1.4, C.z); camera.lookAt(C.x + 30, 1.0, C.z); }
      else if (p === "walk") { /* handled in loop */ }
      else { azim = -0.7; elev = 0.75; dist = 70; target.set(stationToX(1500), 1, LANE_CENTER[1]); applyOrbit(); }
    }

    function pose(time: number, lyr: Layers) {
      const st = solve(time);
      const T = { x: st.truck.xM, z: st.truck.z, yaw: st.truck.yaw };
      const C = { x: st.car.xM, z: st.car.z, yaw: st.car.yaw };
      // prevent visual interpenetration: the car's right edge must not cross the
      // tractor's left edge while they are abreast (edge contact, no clipping).
      const truckLeftZ = T.z - TRUCK.tractorW / 2;
      const carRightZ = C.z + CAR.w / 2;
      const abreast = Math.abs(T.x - C.x) < (TRUCK.tractorLen / 2 + CAR.len / 2);
      if (abreast && carRightZ > truckLeftZ - 0.04) { C.z = truckLeftZ - 0.04 - CAR.w / 2; }
      const yawT = THREE.MathUtils.degToRad(T.yaw);
      tractor.position.set(T.x, 0, T.z); tractor.rotation.y = -yawT;
      const yawTr = THREE.MathUtils.degToRad(st.trailerYaw);
      const pinX = T.x - Math.cos(yawT)*(TRUCK.tractorLen*0.42), pinZ = T.z + Math.sin(yawT)*(TRUCK.tractorLen*0.42);
      trailer.position.set(pinX, 0, pinZ); trailer.rotation.y = -yawTr;
      car.position.set(C.x, 0, C.z); car.rotation.y = -THREE.MathUtils.degToRad(C.yaw);
      // contact shadows follow their bodies
      shTractor.position.set(T.x, 0.015, T.z); shTractor.rotation.z = yawT;
      shTrailer.position.set(pinX - Math.cos(yawTr) * TRUCK.trailerLen / 2, 0.015, pinZ + Math.sin(yawTr) * TRUCK.trailerLen / 2); shTrailer.rotation.z = THREE.MathUtils.degToRad(st.trailerYaw);
      shCar.position.set(C.x, 0.015, C.z); shCar.rotation.z = THREE.MathUtils.degToRad(C.yaw);
      const spin = (time * st.truck.speedMph * 0.02) % (Math.PI * 2); wheels.forEach(w => { w.rotation.z = -spin; });
      const contacted = time >= IMPACT_T; truckCrush.visible = contacted; carCrush.visible = contacted;
      (ring.material as THREE.MeshBasicMaterial).opacity = st.impactActive ? (1 - Math.abs(time - IMPACT_T)/0.5)*0.6 : 0;
      // ghost H-A
      ghost.visible = lyr.ghost; if (lyr.ghost) { const G = sampleKF(CAR_KF_HA, time); ghost.position.set(G.x, 0, G.z); ghost.rotation.y = -THREE.MathUtils.degToRad(G.yaw); }
      // dynamic dimension line (longitudinal gap between the two vehicles). Only
      dimGroup.visible = false;
      marksGroup.visible = lyr.marks; trailGroup.visible = lyr.trails; labelGroup.visible = lyr.labels;
      return { truckSrc: "", carSrc: "" };
    }

    api.current = {
      setT: (tt: number, lyr: Layers) => { pose(tt, lyr); if (curPreset === "truck" || curPreset === "car") setPresetCam(curPreset, tt); renderer.render(scene, camera); },
      setPreset: (p: Preset, tt: number) => setPresetCam(p, tt),
      resetCam: () => setPresetCam("orbit", 0),
      snapshot: () => { renderer.render(scene, camera); return renderer.domElement.toDataURL("image/png"); },
      dispose: () => { window.removeEventListener("resize", onResize); window.removeEventListener("pointerup", onUp); window.removeEventListener("keydown", onKey(true)); window.removeEventListener("keyup", onKey(false)); dom.removeEventListener("pointerdown", onDown); dom.removeEventListener("pointermove", onMove); dom.removeEventListener("wheel", onWheel); renderer.dispose(); if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement); },
    };

    pose(0, layers); renderer.render(scene, camera); setReady(true);
    let alive = true; let prevTime = performance.now();
    const loop = (now: number) => { if (!alive) return; const dt = (now - prevTime)/1000; prevTime = now;
      if (curPreset === "walk") { const sp = 8*dt; const fwd = new THREE.Vector3(Math.cos(walkYaw), 0, Math.sin(walkYaw)); const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
        if (keys["z"]||keys["w"]||keys["arrowup"]) walkPos.addScaledVector(fwd, sp); if (keys["s"]||keys["arrowdown"]) walkPos.addScaledVector(fwd, -sp);
        if (keys["q"]||keys["a"]||keys["arrowleft"]) walkPos.addScaledVector(right, -sp); if (keys["d"]||keys["arrowright"]) walkPos.addScaledVector(right, sp);
        walkPos.y = 1.7; camera.position.copy(walkPos); camera.lookAt(walkPos.x + Math.cos(walkYaw)*Math.cos(walkPitch)*10, walkPos.y + Math.sin(walkPitch)*10, walkPos.z + Math.sin(walkYaw)*Math.cos(walkPitch)*10); }
      renderer.render(scene, camera); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    return () => { alive = false; api.current.dispose?.(); };
  }, []);

  useEffect(() => { api.current.setT?.(t, layers); }, [t, layers]);
  useEffect(() => { if (jumpT !== undefined) { setPlaying(false); setT(Math.max(0, Math.min(T_END, jumpT))); } }, [jumpT]);
  useEffect(() => { api.current.setPreset?.(preset, t); }, [preset]);

  useEffect(() => {
    if (!playing) { if (rafRef.current) cancelAnimationFrame(rafRef.current); lastRef.current = undefined; return; }
    const step = (now: number) => { if (!lastRef.current) lastRef.current = now; const dt = (now - lastRef.current)/1000*speed; lastRef.current = now; setT(p => { const n = p + dt; if (n >= T_END) { setPlaying(false); return T_END; } return n; }); rafRef.current = requestAnimationFrame(step); };
    rafRef.current = requestAnimationFrame(step); return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [playing, speed]);

  const fs = useCallback(() => { const el = mount.current?.parentElement; if (el) { document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.(); } }, []);
  const snap = useCallback(() => { const url = api.current.snapshot?.(); if (url) { const a = document.createElement("a"); a.href = url; a.download = `martinez-3d-${fmtScene(t).replace(/:/g,"")}.png`; a.click(); } }, [t]);
  const sp = truckSpeedMph(t);
  const presets: [Preset, string][] = [["orbit","Orbit"],["aerial","Aerial"],["impact","Impact"],["truck","Truck cab"],["car","Accord"],["walk","Walk"]];

  return (
    <div className="rounded-2xl overflow-hidden border border-line shadow-s1 bg-[#EAE9E1] relative">
      <div ref={mount} className="w-full relative" style={{ height: 540 }}>
        {!ready && <div className="absolute inset-0 flex items-center justify-center text-ink-3 text-[13px]">Building 3D reconstruction…</div>}
        <div className="absolute top-3 left-3 bg-ink text-white rounded-xl px-4 py-2.5 pointer-events-none shadow-s2">
          <div className="font-mono text-[10px] text-[#AFC0FF] tracking-wide">ECM · corrected CDT · {fmtScene(t)}</div>
          <div className="font-mono num text-[16px] font-semibold mt-0.5 text-white">{sp.toFixed(1)} <span className="text-[10px] font-normal text-[#C3CADD]">mph</span></div>
        </div>
        {/* preset bar */}
        <div className="absolute top-3 left-1/2 -translate-x-1/2 flex gap-1 bg-card/92 border border-line rounded-lg p-1 backdrop-blur">
          {presets.map(([p, l]) => <button key={p} onClick={() => setPreset(p)} className={"font-mono text-[9.5px] px-2 py-1 rounded-md transition-colors " + (preset===p ? "bg-ink text-white" : "text-ink-3 hover:text-ink")}>{l}</button>)}
        </div>
        <div className="absolute top-3 right-3 flex flex-col gap-1.5">
          <button onClick={fs} className="bg-card/92 border border-line rounded-lg p-2 hover:border-ink-4" title="Fullscreen"><Maximize2 size={14} /></button>
          <button onClick={snap} className="bg-card/92 border border-line rounded-lg p-2 hover:border-ink-4" title="Export frame"><Camera size={14} /></button>
          <button onClick={() => { setPreset("orbit"); api.current.resetCam?.(); }} className="bg-card/92 border border-line rounded-lg p-2 hover:border-ink-4" title="Reset"><RotateCcw size={14} /></button>
          <button onClick={() => setShowLayers(s => !s)} className={"border rounded-lg p-2 " + (showLayers ? "bg-ink text-white border-ink" : "bg-card/92 border-line hover:border-ink-4")} title="Layers"><Layers size={14} /></button>
        </div>
        {showLayers && (
          <div className="absolute top-[128px] right-3 bg-card border border-line rounded-xl shadow-s2 p-2 w-[180px]">
            {([["marks","Ground marks"],["trails","Trajectories"],["dims","Dimensions"],["labels","Station labels"],["ghost","H-A ghost path"]] as [keyof Layers,string][]).map(([k,l]) => (
              <button key={k} onClick={() => setLayers(v => ({ ...v, [k]: !v[k] }))} className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-paper text-[12px]">
                <span>{l}</span><Eye size={13} className={layers[k] ? "text-sig" : "text-ink-5"} />
              </button>
            ))}
          </div>
        )}
        {preset === "walk" && <div className="absolute bottom-14 left-1/2 -translate-x-1/2 font-mono text-[10px] text-paper bg-ink/85 rounded-md px-3 py-1.5">WASD / ZQSD to move · drag to look</div>}
        <div className="absolute bottom-3 left-3 font-mono text-[9.5px] text-ink-3 bg-card/85 rounded-md px-2 py-1 pointer-events-none">drag rotate · shift/right-drag pan · scroll zoom</div>
      </div>
      <div className="flex items-center gap-3 px-4 py-2.5 bg-card border-t border-line flex-wrap">
        <button onClick={() => { if (t >= T_END) setT(0); setPlaying(p => !p); }} className="w-8 h-8 rounded-full bg-ink text-white flex items-center justify-center hover:bg-sig transition-colors">{playing ? <Pause size={13} fill="white" /> : <Play size={12} fill="white" className="ml-0.5" />}</button>
        <input type="range" min={0} max={1000} value={t/T_END*1000} onChange={e => { setPlaying(false); setT(+e.target.value/1000*T_END); }} className="flex-1 min-w-[180px] h-1 rounded-full appearance-none bg-line [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-sig [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-white" />
        <span className="font-mono num text-[12.5px] font-medium min-w-[74px] text-right">{fmtScene(t)}</span>
        {[0.25,0.5,1,2].map(s => <button key={s} onClick={() => setSpeed(s)} className={"font-mono text-[9.5px] rounded-full px-2 py-1 border transition-colors " + (speed===s ? "bg-ink text-white border-ink" : "border-line text-ink-3 hover:border-ink-4")}>{s}×</button>)}
      </div>
      {/* key-moment chips */}
      <div className="flex gap-1.5 px-4 py-2 bg-paper border-t border-line overflow-x-auto">
        {KM3.map(([kt, label], i) => <button key={i} onClick={() => { setPlaying(false); setT(kt); }} className={"whitespace-nowrap font-mono text-[9.5px] px-2.5 py-1 rounded-full border transition-colors " + (Math.abs(t-kt)<0.4 ? "bg-sig text-white border-sig" : "bg-card border-line text-ink-2 hover:border-ink-4")}>{fmtScene(kt)} · {label}</button>)}
      </div>
    </div>
  );
}
