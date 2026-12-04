import { Award, Medal, Trophy } from 'lucide-react';

interface PodiumBadgeProps {
  rank: number;
  compact?: boolean;
}

export function PodiumBadge({ rank }: PodiumBadgeProps) {
  if (rank === 1) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-lg border border-[#FCD535]/70 bg-[#FCD535]/15 text-[#FCD535] font-mono tabular-nums font-extrabold px-2 py-0.5 text-xs shrink-0"
        title="Puesto #1 (Oro) - Mayor ganancia neta"
      >
        <Trophy className="w-3.5 h-3.5 text-[#FCD535] shrink-0" aria-hidden="true" />
        <span>#1</span>
      </span>
    );
  }

  if (rank === 2) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-lg border border-[#B7BDC6]/55 bg-[#B7BDC6]/15 text-[#EAECEF] font-mono tabular-nums font-extrabold px-2 py-0.5 text-xs shrink-0"
        title="Puesto #2 (Plata)"
      >
        <Medal className="w-3.5 h-3.5 text-[#B7BDC6] shrink-0" aria-hidden="true" />
        <span>#2</span>
      </span>
    );
  }

  if (rank === 3) {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-lg border border-[#E69A52]/60 bg-[#E69A52]/15 text-[#F2B376] font-mono tabular-nums font-extrabold px-2 py-0.5 text-xs shrink-0"
        title="Puesto #3 (Bronce)"
      >
        <Award className="w-3.5 h-3.5 text-[#E69A52] shrink-0" aria-hidden="true" />
        <span>#3</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center justify-center rounded-lg bg-[#161A1E] border border-[#2B3139] text-[#9CA3AF] font-mono tabular-nums font-bold px-2 py-0.5 text-xs min-w-[34px] shrink-0">
      #{rank}
    </span>
  );
}
