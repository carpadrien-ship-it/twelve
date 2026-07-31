// ============================================================================
// SINGLE SOURCE OF TRUTH — both 2D and 3D read solve(t).
// Mirrors the future document -> measured-constraints -> solver -> render pipe.
//
// Coordinate frame:
//   X = along-highway station (m, northbound +).  Z = lateral (m): 0 = median
//   barrier (LEFT), + toward the right shoulder.  Lane 1 nearest the barrier,
//   lane 3 nearest the shoulder.  Lanes are 12 ft (3.6576 m).
//
// Physics of the documented sequence (H-C):
//   * Longitudinal motion DRIVEN BY THE ECM SPEED RECORD (continuous -> no jumps).
//   * Truck cruises lane 3. Under braking the mismatched RF chamber pulls it
//     toward the shoulder (z +). The driver over-corrects LEFT; the tractor
//     crosses the L2/L3 line INTO lane 2 where Martinez is travelling.
//   * CONTACT is COMPUTED, edge-to-edge: the tractor's LEFT flank meets the
//     Accord's RIGHT-REAR quarter. The truck's lateral path is SOLVED so its
//     left edge reaches the car's right edge exactly at the contact instant,
//     and the Accord's start station is SOLVED so the two are abreast then.
//   * Post-impact the Accord is driven by momentum to its measured rest (FR2).
// ============================================================================
import { FT, MPH, LANE_W, LANE_CENTER, stationToX, CAR, TRUCK } from "@/lib/scene3d";

const smooth = (u: number) => u * u * (3 - 2 * u);
const L1 = LANE_CENTER[0], L2 = LANE_CENTER[1], L3 = LANE_CENTER[2];
const BOUND_23 = 2 * LANE_W;                    // line between lane 2 and lane 3

// ---- ECM speed record (mph), clock-corrected. Source: ECM §4. --------------
const ECM: [number, number][] = [
  [0, 67.2], [3, 67.2], [4, 66.4], [5, 65.6], [6, 64.9], [7, 64.3], [8, 64.0],
  [9, 63.8], [10, 63.5], [11, 63.3], [11.2, 63.1], [12, 60.0], [13, 58.4],
  [14, 50], [15, 44], [16, 36], [18, 21], [20, 8], [22, 0], [26, 0],
];
export function truckSpeedMs(t: number): number {
  for (let i = 0; i < ECM.length - 1; i++) { const a = ECM[i], b = ECM[i + 1]; if (t >= a[0] && t <= b[0]) { const u = smooth((t - a[0]) / ((b[0] - a[0]) || 1)); return (a[1] + (b[1] - a[1]) * u) * MPH; } }
  return 0;
}
export const truckSpeedMph = (t: number) => truckSpeedMs(t) / MPH;

// integrate speed -> distance (m) from t=0, cached
const DT = 0.02;
const _D: number[] = (() => { const arr: number[] = []; let d = 0; for (let t = 0; t <= 26 + 1e-9; t += DT) { arr.push(d); d += truckSpeedMs(t) * DT; } return arr; })();
const distAt = (t: number) => _D[Math.max(0, Math.min(_D.length - 1, Math.round(t / DT)))];

// Anchor: tractor steer axle at CR-3 P1 (station 1267 ft) at its measured t=6.5 s.
const P1_T = 6.5, P1_FT = 1267;
export const truckStationFt = (t: number) => P1_FT + (distAt(t) - distAt(P1_T)) / FT;

// ---- tractor LATERAL path (centre z), from CR-3 measured points -------------
// lane 3 cruise -> slight pull toward shoulder -> hard correction left, crossing
// the L2/L3 line and reaching "4 ft into lane 2" at P3, then jackknife left.
const P3_TRUCK_LEFT = BOUND_23 - 4 * FT;         // left edge 4 ft into lane 2 (CR-3 P3)
const Z_P3 = P3_TRUCK_LEFT + TRUCK.tractorW / 2; // centre at P3
const TRUCK_Z: [number, number][] = [
  [0, L3], [4, L3], [6.5, L3 + 0.28], [8, (L3 + Z_P3) / 2], [9.5, Z_P3],
  [11.2, Z_P3 - 0.15], [13, L2 + 0.55], [16, L2 - 0.35], [19, L2 - 1.15], [22, L2 - 1.8],
];
const TRUCK_YAW: [number, number][] = [
  [0, 0], [6.5, -2], [8, -7], [9.5, -8.5], [11.2, -6], [13, -4], [16, -20], [19, -52], [22, -78],
];
function pick(tb: [number, number][], t: number): number {
  if (t <= tb[0][0]) return tb[0][1]; if (t >= tb[tb.length - 1][0]) return tb[tb.length - 1][1];
  for (let i = 0; i < tb.length - 1; i++) { const a = tb[i], b = tb[i + 1]; if (t >= a[0] && t <= b[0]) { const u = smooth((t - a[0]) / (b[0] - a[0])); return a[1] + (b[1] - a[1]) * u; } }
  return tb[tb.length - 1][1];
}

const truckZ = (t: number) => pick(TRUCK_Z, t);
const truckYawDeg = (t: number) => pick(TRUCK_YAW, t);
// tractor LEFT-front corner (the flank that leads the intrusion), lateral z
const truckLeftEdgeZ = (t: number) => truckZ(t) - TRUCK.tractorW / 2;

// ---- contact time: first instant the tractor's left edge crosses into the ----
// car's right edge band. Car right edge is at L2 + CAR.w/2.
const CAR_RIGHT_Z = L2 + CAR.w / 2;
const CONTACT_T = (() => {
  for (let t = 8; t <= 12; t += DT) { if (truckLeftEdgeZ(t) <= CAR_RIGHT_Z) return t; }
  return 9.6;
})();

// ---- Accord: lane 2, ~60 mph. SOLVE start station so its RIGHT-REAR quarter --
// is abreast of the tractor's left-front corner at CONTACT_T.
const CAR_V = 60 * MPH;
// tractor left-front corner station (ft) accounting for yaw
function truckLFstationFt(t: number) {
  const yaw = truckYawDeg(t) * Math.PI / 180;
  return truckStationFt(t) + Math.cos(yaw) * (TRUCK.tractorLen / 2) / FT;
}
// car rear-axle station = front-center station - len/2 ; solve so rear == LF at contact
const CAR_S0 = truckLFstationFt(CONTACT_T) - (CAR_V * CONTACT_T) / FT + (CAR.len / 2) / FT;
const carFrontStationFt = (t: number) => CAR_S0 + (CAR_V * t) / FT;

export const IMPACT_T = CONTACT_T;
const _lf = { xFt: truckLFstationFt(IMPACT_T), z: truckLeftEdgeZ(IMPACT_T) };
export const IMPACT_POINT = { xM: stationToX(_lf.xFt), z: _lf.z, stationFt: _lf.xFt };

// ---- post-impact Accord: momentum kick left + rotation to measured rest FR2 --
const REST = { xFt: 1848, z: L1 + 0.15, yaw: -165 };
function carState(t: number) {
  if (t <= IMPACT_T) return { xFt: carFrontStationFt(t), z: L2, yaw: 0 };
  const u = Math.min(1, (t - IMPACT_T) / (22 - IMPACT_T));
  const ue = 1 - Math.pow(1 - u, 2.2);
  const x0 = carFrontStationFt(IMPACT_T);
  return { xFt: x0 + (REST.xFt - x0) * ue, z: L2 + (REST.z - L2) * ue, yaw: REST.yaw * ue };
}

// ---- PUBLIC ----------------------------------------------------------------
export interface SolvedState {
  truck: { xFt: number; xM: number; z: number; yaw: number; speedMph: number };
  trailerYaw: number;
  car: { xFt: number; xM: number; z: number; yaw: number };
  impactActive: boolean;
}
export function solve(t: number): SolvedState {
  const stf = truckStationFt(t), tyaw = truckYawDeg(t);
  const trailerYaw = t < 15 ? tyaw * 0.55 : (() => { const u = smooth(Math.min(1, (t - 15) / 7)); return tyaw * 0.55 + ((tyaw + 46) - tyaw * 0.55) * u; })();
  const cs = carState(t);
  return {
    truck: { xFt: stf, xM: stationToX(stf), z: truckZ(t), yaw: tyaw, speedMph: truckSpeedMph(t) },
    trailerYaw,
    car: { xFt: cs.xFt, xM: stationToX(cs.xFt), z: cs.z, yaw: cs.yaw },
    impactActive: t > IMPACT_T - 0.12 && t < IMPACT_T + 0.7,
  };
}
export const T_END = 22;
export const KEY_MOMENTS: [number, string, string][] = [
  [0, "Cruise 67 mph, lane 3", "ECM §4.1"],
  [6.5, "Pull toward shoulder — marks begin (P1)", "CR-3 P1"],
  [9.5, "Correction left, 4 ft into lane 2 (P3)", "CR-3 P3 · Wu p.25"],
  [Math.round(IMPACT_T * 10) / 10, "First contact — left flank → Accord rear (computed)", "geometry · CR-3 P4"],
  [13, "Principal impact 58 mph (X2)", "ECM Δv · CR-3 X2"],
  [22, "Final rest (FR1 / FR2)", "CR-3 FR"],
];
