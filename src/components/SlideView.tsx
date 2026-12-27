import { memo } from "react";

type Box = { x: number; y: number; w: number; h: number };
type Element = Box & (
  | { kind: "image"; src: string; alt: string }
  | { kind: "rect"; color: string; radius?: number }
  | { kind: "text"; color: string; lines: string[]; center: boolean; size: number; bold: boolean; leading: number; link?: string }
);
export type Slide = { title: string; background?: string; elements: Element[] };

function Draw({ element: e }: { element: Element }) {
  const { x, y, w, h } = e;
  if (e.kind === "image") return <image x={x} y={y} width={w} height={h} href={e.src} preserveAspectRatio="none" aria-label={e.alt} />;
  if (e.kind === "rect") return <rect x={x} y={y} width={w} height={h} rx={e.radius} fill={e.color} />;
  return (
    <text fill={e.color} fontSize={e.size} fontWeight={e.bold ? 700 : 400} textAnchor={e.center ? "middle" : "start"} textDecoration={e.link ? "underline" : undefined}>
      {e.lines.map((line, i) => (
        <tspan key={i} x={e.center ? x + w / 2 : x} y={y + (i + 0.5) * e.leading + 0.35 * e.size}>{line}</tspan>
      ))}
    </text>
  );
}

export const SlideView = memo(function SlideView({ slide }: { slide: Slide }) {
  return (
    <svg className="slide" role="img" aria-label={slide.elements.map(e => e.kind === "text" ? e.lines.join(" ") : e.kind === "image" ? e.alt : "").filter(Boolean).join(". ") || slide.title} viewBox="0 0 960 540" style={{ background: slide.background || "white" }}>
      {slide.elements.map((e, i) => <Draw key={i} element={e} />)}
    </svg>
  );
});
