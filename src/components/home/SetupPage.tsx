"use client";

import { ReactNode, useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";

import type { Strip } from "@/lib/setup/resumeStrips";

const PITCH = 56;
const STEP = 1 / 120;
/** The lines of a page nobody has filled yet. */
const BARS = ["w-1/2", "w-2/3", "w-2/5", "w-3/5", "w-1/2", "w-2/3"];

interface Body {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  vr: number;
  lift: number;
  wait: number;
  to: { x: number; y: number; r: number };
}

/**
 * The page that stays in view through the whole setup. Its lines are paper
 * strips on springs: they fall on, change places, or slide off to the side.
 */
export default function SetupPage({
  name,
  note,
  logo,
  strips,
  tint,
  picture,
  children,
}: {
  name: string | null;
  note: string;
  logo: ReactNode;
  strips: Strip[];
  /** Colour of the two best strips. */
  tint?: string;
  /** Covers the whole page, which stays mounted underneath. */
  picture?: ReactNode;
  /** Lies on the page in place of the strips. */
  children?: ReactNode;
}) {
  // Strips that left stay mounted, or they could not slide away.
  const [known, setKnown] = useState(strips);
  const added = strips.filter((s) => !known.some((k) => k.id === s.id));
  if (added.length > 0) setKnown([...known, ...added]);

  const els = useRef(new Map<string, HTMLElement>());
  const bodies = useRef(new Map<string, Body>());

  useLayoutEffect(() => {
    const all = bodies.current;
    const first = all.size === 0;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const id of els.current.keys()) {
      const place = strips.findIndex((s) => s.id === id);
      const body = all.get(id) ?? {
        x: place % 2 ? 16 : -12,
        y: -170 - place * 12,
        r: place % 2 ? 5 : -4,
        vx: 0,
        vy: 0,
        vr: 0,
        lift: 0,
        wait: 0,
        to: { x: 0, y: 0, r: 0 },
      };
      body.to =
        place < 0
          ? { x: 480, y: body.y + 40, r: 9 }
          : { x: 0, y: place * PITCH, r: 0 };
      body.wait = place < 0 ? 0 : 0.05 + place * 0.07;
      if (first || calm) Object.assign(body, body.to, { wait: 0 });
      all.set(id, body);
    }

    const draw = () =>
      all.forEach((b, id) => {
        const el = els.current.get(id);
        if (!el) return;
        el.style.transform = `translate(${b.x}px, ${b.y - b.lift * 5}px) rotate(${b.r + b.vx * 0.006}deg)`;
        const drop = 1 + b.lift * 9;
        el.style.boxShadow = `0 ${drop}px ${drop * 2.2}px rgb(19 27 46 / 0.27)`;
        el.style.zIndex = b.lift > 0.2 ? "1" : "0";
      });
    draw();
    if (first || calm) return;

    let frame = 0;
    let last: number | null = null;
    let left = 0;
    const tick = (now: number) => {
      left += Math.min((now - (last ?? now)) / 1000, 0.05);
      last = now;
      let moving = false;
      for (; left >= STEP; left -= STEP)
        all.forEach((b) => {
          if (b.wait > 0) {
            b.wait -= STEP;
            return;
          }
          b.vx += ((b.to.x - b.x) * 70 - b.vx * 15) * STEP;
          b.vy += ((b.to.y - b.y) * 70 - b.vy * 15) * STEP;
          b.vr += ((b.to.r - b.r) * 60 - b.vr * 11) * STEP;
          b.x += b.vx * STEP;
          b.y += b.vy * STEP;
          b.r += b.vr * STEP;
          const speed = Math.min(1, Math.hypot(b.vx, b.vy) / 260);
          const tau = speed > b.lift ? 0.05 : 0.16;
          b.lift += (speed - b.lift) * (1 - Math.exp(-STEP / tau));
        });
      all.forEach((b) => {
        const far = Math.hypot(b.to.x - b.x, b.to.y - b.y);
        if (b.wait > 0 || far > 0.2 || Math.hypot(b.vx, b.vy) > 1)
          moving = true;
        else Object.assign(b, b.to, { vx: 0, vy: 0, vr: 0, lift: 0 });
      });
      draw();
      if (moving) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [strips, known]);

  return (
    <div className="bg-agent-surface-highest relative flex h-[33.5rem] items-center justify-center overflow-hidden">
      <div className="shadow-paper relative isolate h-[30rem] w-[23rem] bg-white text-neutral-900">
        <div className="flex h-20 items-start justify-between px-6 pt-5 font-sans">
          <div className="min-w-0">
            {name === null ? (
              <div aria-hidden className="space-y-2.5 pt-1">
                <div className="h-5 w-40 rounded bg-neutral-300" />
                <div className="h-3 w-56 rounded bg-neutral-200" />
              </div>
            ) : (
              <>
                <p className="text-primary-800 truncate text-2xl leading-tight font-bold">
                  {name}
                </p>
                <p className="truncate text-sm">{note}</p>
              </>
            )}
          </div>
          {logo}
        </div>
        {strips.length === 0 && (
          <div aria-hidden className="absolute inset-x-4 top-20">
            {BARS.map((width, i) => (
              <div
                key={i}
                className="flex h-14 flex-col justify-center gap-2 px-4"
              >
                <div className={cn("h-3 rounded bg-neutral-300", width)} />
                <div className="h-2.5 w-11/12 rounded bg-neutral-200" />
              </div>
            ))}
          </div>
        )}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-4 top-20 font-sans"
        >
          {known.map((strip) => (
            <div
              key={strip.id}
              ref={(el) => {
                if (el) els.current.set(strip.id, el);
                return () => {
                  els.current.delete(strip.id);
                };
              }}
              className={cn(
                "absolute inset-x-0 top-0 flex h-[3.375rem] flex-col justify-center bg-white px-4 transition-colors duration-300",
                tint &&
                  strips.slice(0, 2).some((s) => s.id === strip.id) &&
                  tint
              )}
            >
              <p
                className={cn(
                  "text-[13px] leading-snug",
                  strip.detail ? "truncate font-bold" : "line-clamp-2"
                )}
              >
                {strip.title}
              </p>
              {strip.detail && (
                <p className="truncate text-xs">{strip.detail}</p>
              )}
            </div>
          ))}
        </div>
        {children && (
          <div className="animate-page-slot absolute inset-x-4 top-20 bottom-4 overflow-y-auto">
            {children}
          </div>
        )}
      </div>
      {picture && (
        <div className="bg-agent-surface-highest animate-page-slot absolute inset-0 flex items-center justify-center">
          <div className="w-[23rem]">{picture}</div>
        </div>
      )}
    </div>
  );
}
