"use client";

import React from "react";

export function FiligreeDivider({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#dcd0b8]/25 to-[#dcd0b8]/10" />
      <svg
        width="18"
        height="12"
        viewBox="0 0 18 12"
        fill="none"
        className="shrink-0 text-[#d9a648]/80"
        aria-hidden="true"
      >
        <path
          d="M9 1L14 6L9 11L4 6L9 1Z"
          stroke="currentColor"
          strokeWidth="1.2"
          fill="rgba(201,56,74,0.22)"
        />
        <circle cx="1.5" cy="6" r="1" fill="currentColor" />
        <circle cx="16.5" cy="6" r="1" fill="currentColor" />
      </svg>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#dcd0b8]/25 to-[#dcd0b8]/10" />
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
    <div className="flex items-center gap-1" title={`Shell Masks: ${hp}/${maxHp}`}>
      {Array.from({ length: safeMax }).map((_, i) => {
        const filled = i < hp;
        return (
          <svg
            key={i}
            width="16"
            height="19"
            viewBox="0 0 16 19"
            fill="none"
            className={`transition-all duration-300 ${
              filled
                ? "text-[#ece6d8] drop-shadow-[0_0_6px_rgba(236,230,216,0.35)]"
                : "text-[#58534c]/55"
            }`}
          >
            {/* Hollow Knight / Silksong horned mask silhouette */}
            <path
              d="M3.5 1.5C3.5 4.2 4.4 5.5 5.2 6.2H10.8C11.6 5.5 12.5 4.2 12.5 1.5C13.7 3.2 14.3 5.4 13.7 7.8C14.3 9.2 14.4 11.4 13.4 13.6C12.2 16 10.2 17.5 8 17.5C5.8 17.5 3.8 16 2.6 13.6C1.6 11.4 1.7 9.2 2.3 7.8C1.7 5.4 2.3 3.2 3.5 1.5Z"
              fill={filled ? "currentColor" : "rgba(20, 23, 33, 0.7)"}
              stroke="currentColor"
              strokeWidth="1.2"
            />
            <ellipse
              cx="5.8"
              cy="11.2"
              rx="1.2"
              ry="1.7"
              fill={filled ? "#08090d" : "rgba(88, 83, 76, 0.5)"}
            />
            <ellipse
              cx="10.2"
              cy="11.2"
              rx="1.2"
              ry="1.7"
              fill={filled ? "#08090d" : "rgba(88, 83, 76, 0.5)"}
            />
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
        fill="rgba(217, 166, 72, 0.22)"
        stroke="#d9a648"
        strokeWidth="1.5"
      />
      <circle cx="10" cy="10" r="2.5" fill="#d9a648" />
      <path d="M10 1.5V4M10 16V18.5" stroke="#d9a648" strokeWidth="1.3" strokeLinecap="round" />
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
      label: "Wayfarer",
      border: "border-[#c9384a]/60",
      bg: "bg-[#c9384a]/15",
      text: "text-[#f28a97]",
      dot: "bg-[#e45063]",
    },
    boss: {
      label: "Apex Trial",
      border: "border-[#d9a648]/65",
      bg: "bg-[#d9a648]/15",
      text: "text-[#f2cb79]",
      dot: "bg-[#d9a648]",
    },
    daily: {
      label: "Pilgrim Rite",
      border: "border-[#4da87b]/55",
      bg: "bg-[#4da87b]/15",
      text: "text-[#82d9ad]",
      dot: "bg-[#4da87b]",
    },
    side: {
      label: "Wish",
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
      <span className="pointer-events-none absolute top-0 left-0 h-2.5 w-2.5 border-t border-l border-[#dcd0b8]/35" />
      <span className="pointer-events-none absolute top-0 right-0 h-2.5 w-2.5 border-t border-r border-[#dcd0b8]/35" />
      <span className="pointer-events-none absolute bottom-0 left-0 h-2.5 w-2.5 border-b border-l border-[#dcd0b8]/35" />
      <span className="pointer-events-none absolute bottom-0 right-0 h-2.5 w-2.5 border-b border-r border-[#dcd0b8]/35" />
    </>
  );
}
