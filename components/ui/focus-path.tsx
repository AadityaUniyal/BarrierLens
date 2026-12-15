import { cn } from "./cn";

/**
 * Signature motif: a keyboard focus path moving through controls.
 * - "broken": the path loops back before the last control, showing a barrier.
 * - "restored": the path reaches every control.
 * Purely decorative; always pair it with text that states the meaning.
 */
export function FocusPath({
  state = "restored",
  className,
  animate = true,
}: {
  state?: "broken" | "restored";
  className?: string;
  animate?: boolean;
}) {
  const nodes = [
    { x: 24, y: 60 },
    { x: 104, y: 28 },
    { x: 184, y: 76 },
    { x: 264, y: 40 },
    { x: 344, y: 64 },
  ];
  const restored = "M24 60 C 60 60, 70 28, 104 28 S 150 76, 184 76 S 230 40, 264 40 S 310 64, 344 64";
  const broken = "M24 60 C 60 60, 70 28, 104 28 S 150 76, 184 76 S 230 40, 264 40 C 290 40, 300 110, 200 110 S 40 100, 24 64";

  return (
    <svg viewBox="0 0 368 124" className={cn("h-auto w-full", className)} aria-hidden="true" fill="none">
      <path
        d={state === "restored" ? restored : broken}
        stroke="var(--accent)"
        strokeWidth="2.5"
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray="1"
        strokeDashoffset="0"
        className={animate ? "motion-safe:animate-[focus-path-draw_1.6s_var(--motion-ease)_both]" : undefined}
      />
      {nodes.map((node, index) => {
        const blocked = state === "broken" && index === nodes.length - 1;
        return (
          <g key={index}>
            <rect
              x={node.x - 14}
              y={node.y - 10}
              width="28"
              height="20"
              rx="6"
              fill="var(--surface)"
              stroke={blocked ? "var(--danger-text)" : "var(--border-strong)"}
              strokeDasharray={blocked ? "3 3" : undefined}
              strokeWidth="1.5"
            />
            <circle cx={node.x} cy={node.y} r="3" fill={blocked ? "var(--danger-text)" : "var(--accent)"} />
          </g>
        );
      })}
    </svg>
  );
}
