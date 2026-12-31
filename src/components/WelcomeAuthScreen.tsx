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
  LogIn,
  Wine,
  Grid2X2,
  LayoutDashboard,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { formatCpf } from '../lib/cpf';

interface WelcomeAuthScreenProps {
  onOpenQrMenu: () => void;
  subdomain?: string;
}

const SUBDOMAIN_LOGIN_INFO: Record<
  string,
  {
    badge: string;
    title: string;
    subtitle: string;
    Icon: React.ComponentType<{ className?: string }>;
    accentBg: string;
  }
> = {
  garcom: {
    badge: 'App do Garçom',
    title: 'Acesso do Garçom',
    subtitle: 'Entre com seu e-mail ou CPF para lançar pedidos nas mesas e comandas.',
    Icon: Smartphone,
    accentBg: 'bg-brand-600 text-white',
  },
  cozinha: {
    badge: 'KDS Cozinha',
    title: 'Monitor da Cozinha',
    subtitle: 'Entre para acompanhar e finalizar os pratos em preparo.',
    Icon: ChefHat,
    accentBg: 'bg-amber-600 text-white',
  },
  kds: {
    badge: 'KDS Cozinha',
    title: 'Monitor da Cozinha',
    subtitle: 'Entre para acompanhar e finalizar os pratos em preparo.',
    Icon: ChefHat,
    accentBg: 'bg-amber-600 text-white',
  },
  bar: {
    badge: 'KDS Bar',
    title: 'Monitor do Bar',
    subtitle: 'Entre para acompanhar os pedidos de bebidas e drinks.',
    Icon: Wine,
    accentBg: 'bg-sky-600 text-white',
  },
  caixa: {
    badge: 'Caixa / PDV',
    title: 'Acesso ao Caixa',
    subtitle: 'Entre para receber pagamentos e fechar mesas e comandas.',
    Icon: CreditCard,
    accentBg: 'bg-emerald-600 text-white',
  },
  pdv: {
    badge: 'Caixa / PDV',
    title: 'Acesso ao Caixa',
    subtitle: 'Entre para receber pagamentos e fechar mesas e comandas.',
    Icon: CreditCard,
    accentBg: 'bg-emerald-600 text-white',
  },
  acompanhar: {
    badge: 'Acompanhamento',
    title: 'Acompanhamento de Mesas',
    subtitle: 'Entre para acompanhar o andamento das mesas e pedidos em tempo real.',
    Icon: Grid2X2,
    accentBg: 'bg-indigo-600 text-white',
  },
  mesas: {
    badge: 'Mapa de Mesas',
    title: 'Acompanhamento de Mesas',
    subtitle: 'Entre para acompanhar o andamento das mesas e pedidos em tempo real.',
    Icon: Grid2X2,
    accentBg: 'bg-indigo-600 text-white',
  },
  painel: {
    badge: 'Painel de Gestão',
    title: 'Acesso ao Painel',
    subtitle: 'Entre com seu e-mail ou CPF cadastrado pelo Administrador.',
    Icon: LayoutDashboard,
    accentBg: 'bg-slate-900 text-white dark:bg-brand-600',
  },
  admin: {
    badge: 'Painel Administrativo',
    title: 'Acesso ao Painel',
    subtitle: 'Entre com seu e-mail ou CPF cadastrado pelo Administrador.',
    Icon: LayoutDashboard,
    accentBg: 'bg-slate-900 text-white dark:bg-brand-600',
  },
};

export function WelcomeAuthScreen({ onOpenQrMenu, subdomain }: WelcomeAuthScreenProps) {
  const {
    signInWithEmail,
    resetPassword,
    authLoading,
    authError,
    signOut,
    firebaseUser,
  } = useRestaurant();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const detectedSub =
    subdomain ||
    (typeof window !== 'undefined' ? window.location.hostname.toLowerCase().split('.')[0] : '');
  const subMeta = SUBDOMAIN_LOGIN_INFO[detectedSub];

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

    await signInWithEmail(email.trim(), password);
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

  // Tela simples e direta para subdomínios da equipe (garcom, cozinha, bar, caixa, acompanhar, painel)
  if (subMeta) {
    const SubIcon = subMeta.Icon;
    return (
      <div className="flex min-h-screen flex-col justify-between bg-[#FAF9F7] px-4 py-6 text-slate-900 dark:bg-[#111315] dark:text-slate-100">
        <header className="mx-auto flex w-full max-w-md items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <span className="text-base font-extrabold tracking-tight">Ponto da Areia</span>
          </div>
          <button onClick={onOpenQrMenu} className="cp-btn-secondary px-3 py-1.5 text-xs">
            <QrCode className="h-3.5 w-3.5 text-brand-600" />
            Cardápio
          </button>
        </header>

        <main className="mx-auto my-8 w-full max-w-md">
          <div className="cp-card p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm ${subMeta.accentBg}`}>
                <SubIcon className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                  {subMeta.badge}
                </span>
                <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
                  {subMeta.title}
                </h1>
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{subMeta.subtitle}</p>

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

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Digite sua senha"
                    className="cp-input pl-10"
                  />
                </div>
              </div>

              <button
                id="btn-auth-submit"
                type="submit"
                disabled={authLoading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60"
              >
                <LogIn className="h-4 w-4" />
                {authLoading ? 'Entrando...' : 'Entrar'}
              </button>

              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={handleForgot}
                  className="font-semibold text-brand-600 hover:underline dark:text-brand-400"
                >
                  Esqueci minha senha
                </button>
                <span className="text-slate-400">Acesso da equipe</span>
              </div>
            </form>
          </div>
        </main>

        <footer className="mx-auto w-full max-w-md text-center text-[11px] text-slate-400">
          Caso não tenha acesso, peça ao Administrador.
        </footer>
      </div>
    );
  }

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
                Acesso Restrito da Equipe
              </div>

              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Entrar com e-mail ou CPF
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Use o e-mail ou CPF e a senha cadastrados pelo Administrador dentro do painel.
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
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="cp-input pl-10"
                    />
                  </div>
                </div>

                <button
                  id="btn-auth-submit"
                  type="submit"
                  disabled={authLoading}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" />
                  {authLoading ? 'Processando...' : 'Entrar no Sistema'}
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    onClick={handleForgot}
                    className="text-xs font-semibold text-brand-600 hover:underline dark:text-brand-400"
                  >
                    Esqueci minha senha
                  </button>
                </div>
              </form>

              <div className="mt-6 border-t border-stone-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  Novos acessos:
                </p>
                <p className="mt-1">
                  O cadastro de funcionários é feito exclusivamente pelo Administrador em{' '}
                  <strong>Equipe &amp; Auditoria</strong>.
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
