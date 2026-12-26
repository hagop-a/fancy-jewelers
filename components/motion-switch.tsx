"use client";

import { useSyncExternalStore } from "react";
import { askedByDevice, onStillChange, setMotion, switchedOff } from "@/lib/motion";

const no = () => false;

/** Stops everything that moves by itself or with the scroll, for anyone it bothers. Remembered on their device. */
export function MotionSwitch({ className }: { className?: string }) {
  const off = useSyncExternalStore(onStillChange, switchedOff, no);
  const device = useSyncExternalStore(onStillChange, askedByDevice, no);
  // Their device already asks every site for this, so there is nothing to switch.
  if (device) return null;
  return (
    <button type="button" className={className} onClick={() => setMotion(off)}>
      {off ? "Turn the animations back on" : "Turn off the animations"}
    </button>
  );
}
