import { useRef, useState } from "react";
import type { Engine } from "../game/engine";
import { ALL_HEROES, SHOWCASE_CATEGORIES, animsForCategory, getAnimEntry, getHeroById } from "../game/hero/catalog";
import type { ShowcaseCategory, UIState } from "../game/types";

type P = { ui: UIState; engine: Engine };

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const SPEEDS = [0.25, 0.5, 1, 1.5];

export function Heroes({ ui, engine }: P) {
  const sc = ui.showcase;
  const hero = getHeroById(sc.heroId);
  const anims = animsForCategory(sc.category);
  const currentAnim = getAnimEntry(sc.animId);
  const [hidden, setHidden] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button, [data-dock]")) return;
    drag.current = { x: e.clientX, y: e.clientY };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    drag.current = { x: e.clientX, y: e.clientY };
    engine.orbitShowcase(-dx * 0.011, dy * 0.008);
  };
  const onUp = () => { drag.current = null; };
  const onWheel = (e: React.WheelEvent) => engine.zoomShowcase(e.deltaY * 0.003);

  return (
    <div
      className="pointer-events-auto absolute inset-0 select-none overflow-hidden"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onWheel={onWheel}
    >
      {/* Minimal top corners — zero obstruction in center */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 flex items-start justify-between gap-2">
        <div className="plate pointer-events-auto flex items-center gap-2.5 px-3 py-1.5">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-xs font-black"
            style={{ background: hex(hero.element), color: "#141028" }}
          >
            {hero.num}
          </span>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="disp text-base sm:text-lg" style={{ color: hex(hero.element2) }}>{hero.name}</span>
              <span className="rounded px-1.5 py-0.5 text-[9px] font-black tracking-wider" style={{ background: hex(hero.element), color: "#141028" }}>
                {hero.role}
              </span>
            </div>
            <div className="text-[10px] font-bold text-white/65">
              {currentAnim.label} · {sc.helmet ? "Helmet On" : "No Helmet"} · Drag to orbit
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            className="btn disp px-3 py-1.5 text-xs"
            style={{ background: hidden ? "var(--sun)" : "var(--navy)", color: hidden ? "var(--ink)" : "var(--paper)" }}
            onClick={() => setHidden((v) => !v)}
          >
            {hidden ? "SHOW UI" : "HIDE UI"}
          </button>
          <button
            className="btn disp px-3 py-1.5 text-xs"
            style={{ background: "var(--coral)" }}
            onClick={() => engine.closeHeroes()}
          >
            MENU ✕
          </button>
        </div>
      </div>

      {/* Single compact bottom dock — leaves the entire upper ~75% wide open */}
      {!hidden && (
        <div
          data-dock
          className="plate pointer-events-auto absolute right-2 bottom-2 left-2 mx-auto flex max-w-6xl flex-col gap-1.5 p-2 sm:right-3 sm:bottom-3 sm:left-3"
          style={{ background: "rgba(23,19,46,0.9)" }}
        >
          {/* Row 1: Hero roster chips */}
          <div className="scroll flex items-center gap-1 overflow-x-auto pb-0.5">
            {ALL_HEROES.map(({ hero: h, defaultTeam }) => {
              const active = h.id === sc.heroId;
              return (
                <button
                  key={h.id}
                  onClick={() => engine.setShowcaseHero(h.id, defaultTeam)}
                  className="btn flex shrink-0 items-center gap-1.5 px-2 py-1 text-left"
                  style={{
                    background: active ? hex(h.element) : "rgba(255,255,255,0.07)",
                    color: active ? "#141028" : "var(--paper)",
                  }}
                >
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded text-[10px] font-black"
                    style={{
                      background: active ? "#141028" : hex(h.element),
                      color: active ? hex(h.element2) : "#141028",
                    }}
                  >
                    {h.num}
                  </span>
                  <span className="text-[11px] font-black tracking-wide">{h.short}</span>
                </button>
              );
            })}
          </div>

          {/* Row 2: Categories + Helmet/Kit/Playback controls */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 border-y border-white/10 py-1">
            <div className="flex flex-wrap items-center gap-1">
              {SHOWCASE_CATEGORIES.map((c) => {
                const active = c.id === sc.category;
                return (
                  <button
                    key={c.id}
                    onClick={() => engine.setShowcaseAnim(c.id as ShowcaseCategory)}
                    className="btn px-2 py-1 text-[10px] font-black tracking-wider"
                    style={{
                      background: active ? "var(--sun)" : "var(--navy)",
                      color: active ? "var(--ink)" : "var(--paper)",
                    }}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                className="btn px-2 py-1 text-[10px] font-black tracking-wider"
                style={{
                  background: sc.helmet ? "var(--teal)" : "rgba(255,255,255,0.1)",
                  color: sc.helmet ? "var(--ink)" : "var(--paper)",
                }}
                onClick={() => engine.setShowcaseHelmet(!sc.helmet)}
              >
                {sc.helmet ? "HELMET: ON" : "HELMET: OFF"}
              </button>
              <button
                className="btn px-2 py-1 text-[10px] font-black tracking-wider"
                style={{ background: "var(--navy)" }}
                onClick={() => engine.setShowcaseHero(sc.heroId, sc.team === 0 ? 1 : 0)}
              >
                {sc.team === 0 ? "HOME KIT" : "AWAY KIT"}
              </button>
              <div className="mx-0.5 h-3.5 w-px bg-white/15" />
              <button
                className="btn px-2 py-1 text-[10px] font-black"
                style={{ background: sc.paused ? "var(--sun)" : "var(--navy)", color: sc.paused ? "var(--ink)" : "var(--paper)" }}
                onClick={() => engine.setShowcasePlayback({ paused: !sc.paused })}
              >
                {sc.paused ? "PLAY ▶" : "PAUSE ❚❚"}
              </button>
              <button
                className="btn px-2 py-1 text-[10px] font-black"
                style={{ background: "var(--navy)" }}
                onClick={() => engine.setShowcasePlayback({ restart: true })}
              >
                ↻
              </button>
              {SPEEDS.map((sp) => (
                <button
                  key={sp}
                  className="btn px-1.5 py-1 text-[10px] font-black"
                  style={{
                    background: sc.speed === sp ? "var(--sun)" : "rgba(255,255,255,0.08)",
                    color: sc.speed === sp ? "var(--ink)" : "var(--paper)",
                  }}
                  onClick={() => engine.setShowcasePlayback({ speed: sp })}
                >
                  {sp}×
                </button>
              ))}
              <button
                className="btn px-2 py-1 text-[10px] font-black"
                style={{ background: "var(--navy)" }}
                onClick={() => engine.resetShowcaseCamera()}
              >
                CAM ↺
              </button>
            </div>
          </div>

          {/* Row 3: Compact horizontal animation strip */}
          <div className="scroll flex items-center gap-1 overflow-x-auto pb-0.5">
            {anims.map((a) => {
              const active = a.id === sc.animId;
              return (
                <button
                  key={a.id}
                  onClick={() => engine.setShowcaseAnim(a.cat, a.id)}
                  className="btn shrink-0 px-2.5 py-1 text-[11px] font-black"
                  style={{
                    background: active ? "var(--teal)" : "rgba(255,255,255,0.07)",
                    color: active ? "var(--ink)" : "var(--paper)",
                  }}
                >
                  {a.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
