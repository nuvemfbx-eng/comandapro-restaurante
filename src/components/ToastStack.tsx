import React from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';

export function ToastStack() {
  const { toasts, dismissToast } = useRestaurant();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-20 right-4 z-[80] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5 md:bottom-5">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : t.type === 'error' ? (
            <AlertCircle className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          ) : (
            <Info className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
          );

        return (
          <div
            key={t.id}
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-elevated dark:border-slate-700 dark:bg-[#1E2228]"
          >
            {icon}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t.description}</p>
              )}
            </div>
            <button
              onClick={() => dismissToast(t.id)}
              className="rounded-lg p-1 text-slate-400 hover:bg-stone-100 hover:text-slate-600 dark:hover:bg-slate-800"
              aria-label="Fechar notificação"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
