"use client";

import React from "react";

export function FiligreeDivider({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#dcd0b8]/22 to-[#dcd0b8]/8" />
      <svg
        width="14"
        height="10"
        viewBox="0 0 14 10"
        fill="none"
        className="shrink-0 text-[#d9a648]/70"
        aria-hidden="true"
      >
        <path
          d="M7 1L11 5L7 9L3 5L7 1Z"
          stroke="currentColor"
          strokeWidth="1.2"
          fill="rgba(217,166,72,0.14)"
        />
      </svg>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#dcd0b8]/22 to-[#dcd0b8]/8" />
    </div>
  );
}

export function ShellMasks({
  hp,
  maxHp,
}: {
  hp: number;
  maxHp: number;
}) {
  const safeMax = Math.max(1, Math.min(12, maxHp));
  return (
    <div className="flex items-center gap-1.5" title={`Vitality: ${hp}/${maxHp}`}>
      {Array.from({ length: safeMax }).map((_, i) => {
        const filled = i < hp;
        return (
          <svg
            key={i}
            width="14"
            height="16"
            viewBox="0 0 14 16"
            fill="none"
            className={`transition-all duration-300 ${
              filled
                ? "text-[#ece6d8] drop-shadow-[0_0_5px_rgba(236,230,216,0.28)]"
                : "text-[#58534c]/55"
            }`}
          >
            {/* Neutral faceted vitality gem / ward */}
            <path
              d="M7 1.2L12.2 5.2L10.4 13.4L7 14.8L3.6 13.4L1.8 5.2L7 1.2Z"
              fill={filled ? "currentColor" : "rgba(20, 23, 33, 0.7)"}
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            {filled && (
              <path
                d="M7 3.2L9.4 5.8L7 12.2L4.6 5.8L7 3.2Z"
                fill="rgba(201, 56, 74, 0.35)"
              />
            )}
          </svg>
        );
      })}
    </div>
  );
}

export function RosaryIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle
        cx="10"
        cy="10"
        r="7"
        fill="rgba(217, 166, 72, 0.2)"
        stroke="#d9a648"
        strokeWidth="1.5"
      />
      <circle cx="10" cy="10" r="2.5" fill="#d9a648" />
    </svg>
  );
}

export function QuestSealBadge({
  questType,
}: {
  questType: string;
}) {
  const styles: Record<
    string,
    { label: string; border: string; bg: string; text: string; dot: string }
  > = {
    main: {
      label: "Main Wish",
      border: "border-[#c9384a]/60",
      bg: "bg-[#c9384a]/15",
      text: "text-[#f28a97]",
      dot: "bg-[#e45063]",
    },
    boss: {
      label: "Boss Trial",
      border: "border-[#d9a648]/65",
      bg: "bg-[#d9a648]/15",
      text: "text-[#f2cb79]",
      dot: "bg-[#d9a648]",
    },
    daily: {
      label: "Daily Rite",
      border: "border-[#4da87b]/55",
      bg: "bg-[#4da87b]/15",
      text: "text-[#82d9ad]",
      dot: "bg-[#4da87b]",
    },
    side: {
      label: "Side Wish",
      border: "border-[#7ecad6]/45",
      bg: "bg-[#7ecad6]/10",
      text: "text-[#a6dee7]",
      dot: "bg-[#7ecad6]",
    },
  };

  const s = styles[questType] ?? styles.side;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider ${s.border} ${s.bg} ${s.text}`}
    >
      <span className={`h-1.5 w-1.5 rotate-45 ${s.dot}`} />
      {s.label}
    </span>
  );
}

export function CardCornerFlourishes() {
  return (
    <>
      <span className="pointer-events-none absolute top-0 left-0 h-2 w-2 border-t border-l border-[#dcd0b8]/28" />
      <span className="pointer-events-none absolute top-0 right-0 h-2 w-2 border-t border-r border-[#dcd0b8]/28" />
      <span className="pointer-events-none absolute bottom-0 left-0 h-2 w-2 border-b border-l border-[#dcd0b8]/28" />
      <span className="pointer-events-none absolute bottom-0 right-0 h-2 w-2 border-b border-r border-[#dcd0b8]/28" />
    </>
  );
}
