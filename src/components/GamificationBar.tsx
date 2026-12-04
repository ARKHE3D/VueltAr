import { useState, type FormEvent } from 'react';
import { Check, Flame, Pencil, Target, Trophy, X } from 'lucide-react';
import type { GamificationProfile } from '../lib/firestoreOperations';
import {
  computeOperatorLevel,
  formatArs,
  parseCapitalInput,
} from '../utils/arbitrage';

interface GamificationBarProps {
  gamification: GamificationProfile;
  todayProfitArs: number;
  isSyncedToFirebase: boolean;
  onUpdateDailyGoal: (nextGoalArs: number) => Promise<void>;
}

export function GamificationBar({
  gamification,
  todayProfitArs,
  onUpdateDailyGoal,
}: GamificationBarProps) {
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [goalDraft, setGoalDraft] = useState(
    gamification.dailyGoalArs.toLocaleString('es-AR')
  );
  const [isSavingGoal, setIsSavingGoal] = useState(false);

  const levelMeta = computeOperatorLevel(gamification.xp);
  const safeGoal = Math.max(1_000, gamification.dailyGoalArs);
  const clampedToday = Math.max(0, todayProfitArs);
  const goalPct = Math.min(100, Math.round((clampedToday / safeGoal) * 100));

  const handleOpenEdit = () => {
    setGoalDraft(gamification.dailyGoalArs.toLocaleString('es-AR'));
    setIsEditingGoal(true);
  };

  const handleSaveGoal = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseCapitalInput(goalDraft);
    if (!parsed || parsed < 1_000) return;
    setIsSavingGoal(true);
    try {
      await onUpdateDailyGoal(parsed);
      setIsEditingGoal(false);
    } finally {
      setIsSavingGoal(false);
    }
  };

  return (
    <section
      aria-label="Meta diaria, racha y nivel"
      className="bg-[#1E2329] border border-[#2B3139] rounded-xl px-3.5 py-3 space-y-2.5 transition-all duration-500"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-sm font-bold">
          <span
            data-testid="operator-level-badge"
            className="inline-flex items-center gap-1.5 font-extrabold"
            style={{ color: 'var(--level-accent)' }}
          >
            <Trophy className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Nv.{levelMeta.level}</span>
            <span className="font-mono tabular-nums text-xs text-[#9CA3AF] font-semibold">
              {gamification.xp} Pts
            </span>
          </span>

          <span aria-hidden="true" className="text-[#474D57]">·</span>

          <span
            data-testid="operator-streak-badge"
            className="inline-flex items-center gap-1 text-[#FCD535] font-mono tabular-nums"
          >
            <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {gamification.streakDays} {gamification.streakDays === 1 ? 'día' : 'días'}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-sm">
          <Target className="w-4 h-4 theme-accent-text shrink-0" aria-hidden="true" />
          {isEditingGoal ? (
            <form onSubmit={handleSaveGoal} className="inline-flex items-center gap-1.5">
              <span className="font-mono text-[#9CA3AF]">$</span>
              <input
                type="text"
                inputMode="numeric"
                value={goalDraft}
                onChange={(e) => setGoalDraft(e.target.value)}
                aria-label="Editar meta diaria en ARS"
                className="w-24 min-h-[36px] px-2 rounded-lg bg-[#0B0E11] border border-[var(--accent)] font-mono tabular-nums text-sm font-bold text-[#EAECEF] focus:outline-none"
                autoFocus
              />
              <button
                type="submit"
                disabled={isSavingGoal}
                aria-label="Guardar meta"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-[#0ECB81] text-[#0B0E11]"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setIsEditingGoal(false)}
                aria-label="Cancelar"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-[#2B3139] text-[#EAECEF]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={handleOpenEdit}
              data-testid="edit-daily-goal-btn"
              className="inline-flex items-center gap-1.5 py-1 font-mono tabular-nums font-bold text-[#EAECEF] hover:text-[var(--accent)] transition-colors"
              title="Tocá para editar tu meta diaria"
            >
              <span>
                {formatArs(clampedToday)} / {formatArs(safeGoal)}
              </span>
              <Pencil className="w-3.5 h-3.5 text-[#9CA3AF]" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <div
          role="progressbar"
          aria-valuenow={goalPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progreso de meta diaria"
          className="flex-1 h-2 bg-[#0B0E11] rounded-full overflow-hidden"
        >
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${goalPct}%`,
              backgroundColor: goalPct >= 100 ? '#0ECB81' : 'var(--accent)',
            }}
          />
        </div>
        <span className="font-mono tabular-nums text-xs font-extrabold text-[#0ECB81] min-w-[36px] text-right">
          {goalPct}%
        </span>
      </div>
    </section>
  );
}
