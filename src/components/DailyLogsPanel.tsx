import { Download, Trash2 } from 'lucide-react';
import {
  formatArs,
  formatSignedArs,
  type CompletedRoundLog,
} from '../utils/arbitrage';

interface DailyLogsPanelProps {
  logs: CompletedRoundLog[];
  onClearLogs: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
}

export function DailyLogsPanel({
  logs,
  onClearLogs,
  onExportCsv,
  onExportJson,
}: DailyLogsPanelProps) {
  const totalToday = logs.reduce((sum, item) => sum + item.netProfitArs, 0);

  return (
    <section
      aria-label="Tus ganancias cobradas hoy"
      className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-[#EAECEF]">
            Cobradas hoy
          </h2>
          <p className="text-sm text-[#9CA3AF] font-mono tabular-nums">
            {logs.length} {logs.length === 1 ? 'vuelta' : 'vueltas'} ·{' '}
            <span className={totalToday >= 0 ? 'text-[#0ECB81] font-extrabold' : 'text-[#F6465D] font-extrabold'}>
              {formatSignedArs(totalToday)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 min-h-[42px] rounded-xl bg-[#0B0E11] hover:bg-[#252B33] border border-[#2B3139] text-sm font-bold text-[#EAECEF] transition-colors"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Planilla</span>
          </button>
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-1.5 px-3 min-h-[42px] rounded-xl bg-[#0B0E11] hover:bg-[#252B33] border border-[#2B3139] text-sm font-bold text-[#EAECEF] transition-colors"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Respaldo</span>
          </button>
          {logs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              aria-label="Limpiar historial de hoy"
              className="inline-flex items-center justify-center min-h-[42px] min-w-[42px] rounded-xl text-[#9CA3AF] hover:text-[#F6465D] transition-colors"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {logs.length === 0 ? (
        <p className="text-sm text-[#9CA3AF] bg-[#161A1E] border border-[#2B3139] rounded-xl p-3.5">
          Todavía no cobraste vueltas hoy. Destapá una ruta y marcá &ldquo;¡Ya cobré!&rdquo; para sumar a tu Meta Diaria (+1 punto si cerrás en menos de 3 min).
        </p>
      ) : (
        <div className="space-y-2">
          {logs.map((log) => {
            const elapsedMins = (log.elapsedSec / 60).toFixed(1).replace('.', ',');
            return (
              <div
                key={log.id}
                className="bg-[#161A1E] border border-[#2B3139] rounded-xl p-3.5 flex items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-extrabold text-[#EAECEF] truncate">
                    {log.buyExchangeName} → {log.sellExchangeName}
                  </div>
                  <div className="text-xs text-[#9CA3AF] font-mono tabular-nums">
                    {log.time} hs · {formatArs(log.capitalArs)} · {elapsedMins} min
                    {log.elapsedSec < 180 ? (
                      <span className="text-[#FCD535] font-bold ml-1.5">⚡ +1 Pt</span>
                    ) : null}
                  </div>
                </div>
                <div
                  className={`font-mono tabular-nums text-base font-extrabold shrink-0 ${
                    log.netProfitArs >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                  }`}
                >
                  {formatSignedArs(log.netProfitArs)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
