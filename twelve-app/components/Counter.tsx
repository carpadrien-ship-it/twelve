"use client";
import { useEffect, useRef, useState } from "react";

export function Counter({ to, dur = 900, className = "", format = true }: { to: number; dur?: number; className?: string; format?: boolean }) {
  const [v, setV] = useState(0);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const t0 = performance.now();
    const tick = (now: number) => {
      const u = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - u, 3);
      setV(Math.round(to * e));
      if (u < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [to, dur]);
  return <span className={"num " + className}>{format ? v.toLocaleString("en-US") : v}</span>;
}
