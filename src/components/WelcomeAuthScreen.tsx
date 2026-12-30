import React, { useState } from 'react';
import {
  UtensilsCrossed,
  Smartphone,
  Printer,
  ChefHat,
  CreditCard,
  QrCode,
  AlertCircle,
  ShieldCheck,
  Mail,
  Lock,
  User,
  LogIn,
  UserPlus,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { formatCpf } from '../lib/cpf';

interface WelcomeAuthScreenProps {
  onOpenQrMenu: () => void;
}

export function WelcomeAuthScreen({ onOpenQrMenu }: WelcomeAuthScreenProps) {
  const {
    signInWithEmail,
    registerWithEmail,
    resetPassword,
    authLoading,
    authError,
    signOut,
    firebaseUser,
  } = useRestaurant();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleIdentifierChange = (val: string) => {
    // Se estiver digitando apenas números/pontos/traços (sem @ ou letras), aplica máscara de CPF
    if (/^[\d.\-\s]*$/.test(val) && val.replace(/\D/g, '').length > 0) {
      setEmail(formatCpf(val));
    } else {
      setEmail(val);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!email.trim() || !password) {
      setLocalError('Informe seu e-mail ou CPF e a senha.');
      return;
    }

    if (mode === 'register') {
      if (nome.trim().length < 2) {
        setLocalError('Informe seu nome completo.');
        return;
      }
      if (password.length < 6) {
        setLocalError('A senha deve ter no mínimo 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('As senhas digitadas não coincidem.');
        return;
      }
      await registerWithEmail(nome.trim(), email.trim(), password);
    } else {
      await signInWithEmail(email.trim(), password);
    }
  };

  const handleForgot = async () => {
    setLocalError(null);
    if (!email.trim()) {
      setLocalError('Digite seu e-mail acima para receber o link de recuperação de senha.');
      return;
    }
    await resetPassword(email.trim());
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-slate-900 dark:bg-[#111315] dark:text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
        {/* Top bar */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-sm">
              <UtensilsCrossed className="h-6 w-6" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                ComandaPro
              </span>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Operação & Gestão Gastronômica
              </p>
            </div>
          </div>

          <button onClick={onOpenQrMenu} className="cp-btn-secondary text-xs sm:text-sm">
            <QrCode className="h-4 w-4 text-brand-600" />
            Ver Cardápio Digital
          </button>
        </header>

        {/* Main hero + login/register panel */}
        <main className="my-10 grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.1] dark:text-white">
              Do celular do garçom à cozinha, bar e caixa em tempo real.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-400">
              Centralize atendimento de salão, roteamento automático de impressão por setor,
              monitores KDS, PDV com divisão de contas, estoque com ficha técnica e indicadores
              financeiros em uma única plataforma.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="cp-card flex items-start gap-3 p-4">
                <div className="rounded-xl bg-brand-50 p-2.5 text-brand-600 dark:bg-brand-900/30 dark:text-brand-400">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold">App do Garçom (PWA)</h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Lançamento rápido no celular com adicionais, observações e aviso de prato pronto.
                  </p>
                </div>
              </div>

              <div className="cp-card flex items-start gap-3 p-4">
                <div className="rounded-xl bg-sky-50 p-2.5 text-sky-600 dark:bg-sky-900/30 dark:text-sky-400">
                  <Printer className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold">Impressão Bar & Cozinha</h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Separação automática por setor via agente ESC/POS sem depender do caixa.
                  </p>
                </div>
              </div>

              <div className="cp-card flex items-start gap-3 p-4">
                <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">
                  <ChefHat className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold">Monitor KDS em Tempo Real</h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Fila organizada por preparo com cronômetro e alertas de atraso.
                  </p>
                </div>
              </div>

              <div className="cp-card flex items-start gap-3 p-4">
                <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400">
                  <CreditCard className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold">PDV, Estoque & Financeiro</h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Pagamentos combinados, divisão por pessoa/item, ficha técnica e relatórios.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="cp-card p-6 sm:p-8">
              <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                <ShieldCheck className="h-4 w-4" />
                Acesso Individual por Cadastro
              </div>

              {/* Mode Switcher */}
              <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-stone-100 p-1 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setLocalError(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-bold transition ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setLocalError(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-bold transition ${
                    mode === 'register'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                  }`}
                >
                  Criar Cadastro
                </button>
              </div>

              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {mode === 'login' ? 'Entrar com e-mail ou CPF' : 'Criar conta de acesso'}
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {mode === 'login'
                  ? 'Use o e-mail ou CPF e a senha cadastrados pelo Administrador.'
                  : 'Informe seu e-mail ou CPF. O primeiro cadastro configura o Administrador do restaurante.'}
              </p>

              {displayError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="space-y-2">
                    <p>{displayError}</p>
                    {firebaseUser && (
                      <button
                        type="button"
                        onClick={signOut}
                        className="font-semibold underline hover:text-red-900"
                      >
                        Sair da conta atual ({firebaseUser.email})
                      </button>
                    )}
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
                {mode === 'register' && (
                  <div>
                    <label className="cp-label" htmlFor="auth-nome">
                      Nome Completo
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="auth-nome"
                        type="text"
                        required
                        value={nome}
                        onChange={(e) => setNome(e.target.value)}
                        placeholder="Ex: João Silva"
                        className="cp-input pl-10"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="cp-label" htmlFor="auth-email">
                    E-mail ou CPF
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="auth-email"
                      type="text"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => handleIdentifierChange(e.target.value)}
                      placeholder="seu@email.com ou 000.000.000-00"
                      className="cp-input pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="cp-label" htmlFor="auth-password">
                    Senha
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="cp-input pl-10"
                    />
                  </div>
                </div>

                {mode === 'register' && (
                  <div>
                    <label className="cp-label" htmlFor="auth-confirm-password">
                      Confirmar Senha
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        id="auth-confirm-password"
                        type="password"
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repita a senha"
                        className="cp-input pl-10"
                      />
                    </div>
                  </div>
                )}

                <button
                  id="btn-auth-submit"
                  type="submit"
                  disabled={authLoading}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60"
                >
                  {mode === 'login' ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                  {authLoading
                    ? 'Processando...'
                    : mode === 'login'
                    ? 'Entrar no Sistema'
                    : 'Criar Cadastro e Entrar'}
                </button>

                {mode === 'login' && (
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={handleForgot}
                      className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
                    >
                      Esqueci minha senha
                    </button>
                  </div>
                )}
              </form>

              <div className="mt-6 border-t border-stone-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  Perfis com login e permissões individuais:
                </p>
                <p className="mt-1">
                  Administrador · Gerente · Garçom (Celular) · Caixa (PDV) · Cozinha (KDS) · Bar (KDS)
                </p>
              </div>
            </div>
          </div>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200/80 pt-5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>ComandaPro · Gestão de Restaurantes e Bares (pt-BR · R$)</span>
          <span>Fuso horário: America/Sao_Paulo</span>
        </footer>
      </div>
    </div>
  );
}
