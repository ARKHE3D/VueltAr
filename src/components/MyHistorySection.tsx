import { History, LogIn, Trash2 } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { FirestoreOperationRecord } from '../lib/firestoreOperations';
import { formatArs, formatSignedArs, formatSignedPct } from '../utils/arbitrage';

interface MyHistorySectionProps {
  firebaseUser: User | null;
  operations: FirestoreOperationRecord[];
  isLoading: boolean;
  errorMessage: string | null;
  onSignIn: () => void;
  onDeleteOperation: (operationId: string) => void;
}

export function MyHistorySection({
  firebaseUser,
  operations,
  isLoading,
  errorMessage,
  onSignIn,
  onDeleteOperation,
}: MyHistorySectionProps) {
  const totalNetProfit = operations.reduce((sum, op) => sum + op.gananciaNeta, 0);

  return (
    <section
      id="mi-historial"
      aria-labelledby="mi-historial-heading"
      className="bg-[#1E2329] border border-[#2B3139] rounded-xl p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 theme-accent-text shrink-0" aria-hidden="true" />
          <div>
            <h2 id="mi-historial-heading" className="text-base font-extrabold text-[#EAECEF]">
              Historial en la nube
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              {firebaseUser
                ? `${operations.length} operaciones · ${firebaseUser.email ?? 'Sincronizado'}`
                : 'Conectá Google para guardar tus operaciones y puntos'}
            </p>
          </div>
        </div>

        {firebaseUser && operations.length > 0 && (
          <div
            className={`text-base font-mono tabular-nums font-extrabold ${
              totalNetProfit >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
            }`}
          >
            {formatSignedArs(totalNetProfit)}
          </div>
        )}
      </div>

      {!firebaseUser ? (
        <div className="bg-[#161A1E] border border-[#2B3139] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#D1D5DB]">
            Guardá cada operación, tu racha y tus puntos en tu cuenta.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-xl font-extrabold text-sm whitespace-nowrap shrink-0 theme-accent-btn"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>Ingresar con Google</span>
          </button>
        </div>
      ) : errorMessage ? (
        <div
          role="alert"
          className="bg-[#F6465D]/10 border border-[#F6465D]/40 rounded-xl p-3.5 text-sm text-[#F6465D]"
        >
          {errorMessage}
        </div>
      ) : isLoading ? (
        <div className="space-y-2" aria-busy="true">
          <div className="h-16 rounded-xl bg-[#161A1E] animate-pulse" />
          <div className="h-16 rounded-xl bg-[#161A1E] animate-pulse" />
        </div>
      ) : operations.length === 0 ? (
        <div className="bg-[#161A1E] border border-[#2B3139] rounded-xl p-4 text-center text-sm text-[#9CA3AF]">
          Tocá <strong className="text-[#0ECB81]">Registrar</strong> en cualquier ruta del Radar para guardarla aquí.
        </div>
      ) : (
        <ul className="divide-y divide-[#2B3139] bg-[#161A1E] border border-[#2B3139] rounded-xl overflow-hidden">
          {operations.map((op) => {
            const parsedDate = op.fecha ? new Date(op.fecha) : null;
            const formattedDate =
              parsedDate && !Number.isNaN(parsedDate.getTime())
                ? parsedDate.toLocaleString('es-AR', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : op.fecha || 'Reciente';
            const positive = op.gananciaNeta >= 0;

            return (
              <li
                key={op.id}
                className="p-3.5 flex items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-extrabold text-[#EAECEF] truncate">
                    {op.ruta}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-[#9CA3AF]">
                    {formattedDate} · {formatArs(op.capitalUsado)} ·{' '}
                    {formatSignedPct(op.spreadNetoPct)}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`font-mono tabular-nums text-base font-extrabold ${
                      positive ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                    }`}
                  >
                    {formatSignedArs(op.gananciaNeta)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteOperation(op.id)}
                    aria-label={`Eliminar operación ${op.ruta}`}
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-[#9CA3AF] hover:text-[#F6465D] hover:bg-[#252B33] transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
