// ============================================================================
// Deterministic scene model for Martinez v. Apex — every value traceable.
// X = along-highway station (m, northbound +), Z = lateral (m; 0 = barrier,
// + toward right shoulder), Y = up. Lanes 3.66 m (12 ft). Stations from CR-3.
// ============================================================================
export const FT = 0.3048;
export const MPH = 0.44704;
export const LANE_W = 12 * FT;                        // 3.6576 m
export const LANE_CENTER = [1, 2, 3].map(i => (i - 0.5) * LANE_W);
export const stationToX = (ftStation: number) => ftStation * FT;

export const TRUCK = {
  tractorLen: 6.8, tractorW: 2.6, tractorH: 3.9,
  trailerLen: 53 * FT, trailerW: 2.59, trailerH: 4.0,
  couplingGap: 0.6, mass: 36287,                      // kg loaded (~80,000 lb)
};
export const CAR = { len: 4.882, w: 1.849, h: 1.466, mass: 1560 };

export interface KF3 { t: number; xFt: number; z: number; yaw: number; src: string; }
const L3 = LANE_CENTER[2], L2 = LANE_CENTER[1], L1 = LANE_CENTER[0];

// ---- H-C (documented) truck path: cruise → pull right → correct left → jackknife
export const TRUCK_KF: KF3[] = [
  { t: 0,    xFt: 1180, z: L3,             yaw: 0,    src: "ECM §4.1 — cruise 67 mph, lane 3" },
  { t: 3,    xFt: 1225, z: L3,             yaw: 0,    src: "ECM §4.1 — cruise" },
  { t: 4,    xFt: 1238, z: L3,             yaw: 0,    src: "ECM §4.1 — brake −0.18 g" },
  { t: 6.5,  xFt: 1267, z: L3 - 0.20,      yaw: 3.0,  src: "CR-3 P1 — yaw marks begin, lane 3" },
  { t: 8,    xFt: 1352, z: L3 - LANE_W*0.55, yaw: 6.0, src: "CR-3 P2 — crosses L3/L2 line" },
  { t: 9.5,  xFt: 1410, z: L2 + 0.30,      yaw: 6.5,  src: "CR-3 P3 — 4 ft into lane 2" },
  { t: 11.2, xFt: 1438, z: L2 + 0.08,      yaw: 3.0,  src: "CR-3 P4/X1 — first contact zone" },
  { t: 13,   xFt: 1560, z: L2 - 0.05,      yaw: -3.0, src: "CR-3 X2 — principal impact" },
  { t: 16,   xFt: 1700, z: L2 - 0.9,       yaw: -20,  src: "post-impact yaw (interp. CR-3 marks)" },
  { t: 19,   xFt: 1830, z: L2 - 1.7,       yaw: -52,  src: "jackknife onset (interp.)" },
  { t: 22,   xFt: 1905, z: L2 - 2.3,       yaw: -78,  src: "CR-3 FR1 — final rest, jackknifed" },
];

// ---- Car path: stays in lane 2 → struck FR→LB → rotates → barrier → rest FR2
export const CAR_KF: KF3[] = [
  { t: 0,    xFt: 1250, z: L2,        yaw: 0,    src: "receipt/ECM timeline — lane 2, ~60 mph" },
  { t: 8,    xFt: 1420, z: L2,        yaw: 0,    src: "Wu p.27 — remained in lane 2" },
  { t: 9.5,  xFt: 1470, z: L2,        yaw: 0,    src: "CR-3 — first contact FR→LB" },
  { t: 10.5, xFt: 1512, z: L2 - 0.35, yaw: -14,  src: "post-contact rotation begins (interp.)" },
  { t: 11.5, xFt: 1560, z: L2 - 0.75, yaw: -46,  src: "yaw + lateral push (interp.)" },
  { t: 12.4, xFt: 1620, z: L1 + 0.25, yaw: -92,  src: "CR-3 X1 — barrier strike" },
  { t: 13,   xFt: 1655, z: L1 + 0.55, yaw: -120, src: "CR-3 X2 — second contact / rebound" },
  { t: 15,   xFt: 1720, z: L1 + 0.30, yaw: -150, src: "rebound + slide (interp.)" },
  { t: 18,   xFt: 1795, z: L1 + 0.20, yaw: -162, src: "slide toward rest (interp.)" },
  { t: 22,   xFt: 1848, z: L1 + 0.15, yaw: -165, src: "CR-3 FR2 — final rest, rotated 165°" },
];

// ---- H-A (defense theory) car path: Accord changes lanes into the truck
export const CAR_KF_HA: KF3[] = [
  { t: 0,    xFt: 1250, z: L1 + 0.2, yaw: 0,  src: "H-A hypothesis — Accord in lane 1" },
  { t: 6,    xFt: 1360, z: L1 + 0.3, yaw: 0,  src: "H-A — begins lane change" },
  { t: 8.5,  xFt: 1420, z: L1 + LANE_W*0.5, yaw: 14, src: "H-A — crossing into lane 2" },
  { t: 9.5,  xFt: 1460, z: L2, yaw: 8, src: "H-A — enters truck path" },
  { t: 10.5, xFt: 1505, z: L2 - 0.4, yaw: -20, src: "H-A — contact" },
  { t: 12.4, xFt: 1620, z: L1 + 0.25, yaw: -92, src: "barrier strike" },
  { t: 22,   xFt: 1848, z: L1 + 0.15, yaw: -165, src: "final rest FR2" },
];

// ---- ECM speed (mph), clock-corrected — used to DRIVE motion (no separate jumps)
export const SPEED_MPH: [number, number][] = [
  [0,67.2],[3,67.2],[4,66.4],[7,64.3],[11,63.5],[11.2,63.1],[13,58.4],[15,44],[18,21],[22,0],[26,0],
];
const smooth = (u: number) => u * u * (3 - 2 * u);
export function speedAt(t: number): number {
  const P = SPEED_MPH;
  for (let i=0;i<P.length-1;i++){const a=P[i],b=P[i+1];if(t>=a[0]&&t<=b[0]){const u=smooth((t-a[0])/((b[0]-a[0])||1));return a[1]+(b[1]-a[1])*u;}}
  return 0;
}

export const IMPACT = (() => {
  const vTruck = 58.4 * MPH, vCarPre = 55 * MPH, mT = TRUCK.mass, mC = CAR.mass;
  const vPost = (mT*vTruck)/(mT+mC);
  const dvCarLong = Math.abs(vTruck - vCarPre);
  const contact = 0.12;
  const forceCar = (mC * vTruck) / contact;
  const g = 9.80665;
  return {
    vTruckMph: 58.4, vCarMph: 55, vTruckMs: vTruck, vCarMs: vCarPre,
    massTruck: mT, massCar: mC, dvCar: dvCarLong, dvCarMph: dvCarLong/MPH,
    contact, forceCar, forceCarTons: forceCar/9806.65,
    accelCarG: (vTruck/contact)/g, keTruckMJ: 0.5*mT*vTruck*vTruck/1e6, keCarMJ: 0.5*mC*vCarPre*vCarPre/1e6,
    brakingDistFt: 110, slideFt: 190, encroachFt: 4.0,
  };
})();

export const T_END = 22;

// key moments for scrub chips (t, label, source)
export const KM3: [number, string, string][] = [
  [0,"Cruise 67 mph, lane 3","ECM §4.1"],
  [6.5,"Pull right — marks begin (P1)","CR-3 P1"],
  [9.5,"4 ft into lane 2 (P3)","CR-3 P3 · Wu p.25"],
  [11.2,"First contact FR→LB (P4)","CR-3 P4"],
  [13,"Principal impact 58 mph (X2)","ECM Δv · CR-3 X2"],
  [22,"Final rest (FR1 / FR2)","CR-3 FR"],
];
