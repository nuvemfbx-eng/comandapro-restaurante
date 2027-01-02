import React, { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { KeyRound, Eye, EyeOff, LogOut, CheckCircle2 } from 'lucide-react';
import { auth } from '../lib/firebase';
import { apiRequest } from '../lib/api';
import { useRestaurant } from '../context/RestaurantContext';

export function FirstAccessPasswordScreen() {
  const { staffUser, signOut, notify } = useRestaurant();
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (novaSenha.length < 6) {
      setError('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (novaSenha !== confirmar) {
      setError('As senhas digitadas não conferem.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; authEmail?: string }>('/api/auth/change-first-password', {
        method: 'POST',
        body: { novaSenha },
      });
      if (res.authEmail) {
        await signInWithEmailAndPassword(auth, res.authEmail, novaSenha).catch(() => {});
      }
      notify('success', 'Senha atualizada!', 'Sua nova senha pessoal já está ativa.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar senha.');
    } finally {
      setBusy(false);
    }
  };

  const handleKeepCurrent = async () => {
    setBusy(true);
    setError('');
    try {
      await apiRequest('/api/auth/change-first-password', {
        method: 'POST',
        body: { manterAtual: true },
      });
      notify('info', 'Acesso liberado', 'Você pode continuar usando a senha atual.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao confirmar acesso.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAF9F7] px-4 py-8 dark:bg-[#111315]">
      <div className="cp-card w-full max-w-md p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-100 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Primeiro Acesso
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Olá, <strong>{staffUser?.nome}</strong>! Defina sua senha pessoal.
            </p>
          </div>
        </div>

        <p className="mt-4 rounded-xl bg-stone-50 p-3 text-xs leading-relaxed text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
          Como este é o seu primeiro acesso, recomendamos criar uma nova senha que você lembre facilmente. O administrador também poderá consultar sua senha no painel caso precise de suporte.
        </p>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
              Nova Senha (mínimo 6 caracteres)
            </label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                className="cp-input pr-10"
                value={novaSenha}
                onChange={(e) => setNovaSenha(e.target.value)}
                placeholder="Digite sua nova senha"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                tabIndex={-1}
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-slate-500">
              Confirmar Nova Senha
            </label>
            <input
              type={showPass ? 'text' : 'password'}
              className="cp-input"
              value={confirmar}
              onChange={(e) => setConfirmar(e.target.value)}
              placeholder="Repita a nova senha"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </p>
          )}

          <button type="submit" disabled={busy} className="cp-btn-primary w-full py-2.5 text-sm">
            <CheckCircle2 className="h-4 w-4" />
            {busy ? 'Salvando...' : 'Salvar Nova Senha e Entrar'}
          </button>
        </form>

        <div className="mt-4 flex flex-col gap-2 border-t border-stone-200 pt-4 dark:border-slate-800">
          <button
            type="button"
            disabled={busy}
            onClick={handleKeepCurrent}
            className="cp-btn-secondary w-full py-2 text-xs"
          >
            Manter senha inicial e entrar agora
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => signOut()}
            className="inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400"
          >
            <LogOut className="h-3.5 w-3.5" /> Sair desta conta
          </button>
        </div>
      </div>
    </div>
  );
}
