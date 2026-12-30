import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  User as FirebaseUser,
} from 'firebase/auth';
import { collection, doc, onSnapshot, query, where, Unsubscribe } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { apiRequest } from '../lib/api';
import { cleanCpf, isValidCpf } from '../lib/cpf';
import {
  WaiterAlertPrefs,
  isAudioContextUnlocked,
  loadWaiterAlertPrefs,
  playWaiterAlertSound,
  requestWaiterNotificationPermission,
  saveWaiterAlertPrefs,
  triggerFullWaiterAlert,
  unlockWaiterAudio,
  vibrateWaiterPhone,
} from '../lib/waiterAlerts';
import {
  Ambiente,
  Caixa,
  Categoria,
  Cliente,
  Comanda,
  Compra,
  Despesa,
  Estabelecimento,
  EstoqueItem,
  FilaImpressao,
  Fornecedor,
  Impressora,
  ItemPedido,
  LogAuditoria,
  Mesa,
  MovimentacaoCaixa,
  MovimentacaoEstoque,
  Pagamento,
  Pedido,
  PermissaoKey,
  Produto,
  Reserva,
  Setor,
  SolicitacaoMesa,
  Usuario,
} from '../types/domain';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

interface RestaurantContextValue {
  firebaseUser: FirebaseUser | null;
  staffUser: Usuario | null;
  authLoading: boolean;
  authError: string | null;
  online: boolean;
  darkMode: boolean;
  toggleDarkMode: () => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (nome: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  can: (perm: PermissaoKey) => boolean;
  toasts: ToastMessage[];
  notify: (type: ToastMessage['type'], title: string, description?: string) => void;
  dismissToast: (id: string) => void;

  // Alertas sonoros e vibração no celular do garçom
  alertPrefs: WaiterAlertPrefs;
  updateAlertPrefs: (patch: Partial<WaiterAlertPrefs>) => void;
  audioUnlocked: boolean;
  notificationPerm: string;
  enableAndTestAlerts: () => Promise<void>;

  // Dados sincronizados em tempo real
  estabelecimento: Estabelecimento | null;
  usuarios: Usuario[];
  setores: Setor[];
  ambientes: Ambiente[];
  mesas: Mesa[];
  reservas: Reserva[];
  comandas: Comanda[];
  categorias: Categoria[];
  produtos: Produto[];
  pedidos: Pedido[];
  itensPedido: ItemPedido[];
  impressoras: Impressora[];
  filasImpressao: FilaImpressao[];
  caixas: Caixa[];
  movimentacoesCaixa: MovimentacaoCaixa[];
  pagamentos: Pagamento[];
  estoque: EstoqueItem[];
  movimentacoesEstoque: MovimentacaoEstoque[];
  fornecedores: Fornecedor[];
  compras: Compra[];
  despesas: Despesa[];
  clientes: Cliente[];
  solicitacoesMesa: SolicitacaoMesa[];
  logsAuditoria: LogAuditoria[];
}

const RestaurantContext = createContext<RestaurantContextValue | null>(null);

function translateAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'E-mail ou senha incorretos.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Este e-mail já possui cadastro. Acesse pela aba "Entrar".';
  }
  if (code === 'auth/weak-password') {
    return 'A senha deve ter pelo menos 6 caracteres.';
  }
  if (code === 'auth/invalid-email') {
    return 'Informe um endereço de e-mail válido.';
  }
  if (code === 'auth/user-disabled') {
    return 'Esta conta foi desativada pelo Administrador.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
  }
  return err instanceof Error ? err.message : 'Não foi possível concluir a autenticação.';
}

export function RestaurantProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [staffUser, setStaffUser] = useState<Usuario | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem('cp_theme') === 'dark');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Collections state
  const [estabelecimento, setEstabelecimento] = useState<Estabelecimento | null>(null);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [setores, setSetores] = useState<Setor[]>([]);
  const [ambientes, setAmbientes] = useState<Ambiente[]>([]);
  const [mesas, setMesas] = useState<Mesa[]>([]);
  const [reservas, setReservas] = useState<Reserva[]>([]);
  const [comandas, setComandas] = useState<Comanda[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [produtosBase, setProdutosBase] = useState<Produto[]>([]);
  const [produtosCustos, setProdutosCustos] = useState<Record<string, { custo: number; variacoesCustos?: Record<string, number> }>>({});
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [itensPedidoBase, setItensPedidoBase] = useState<ItemPedido[]>([]);
  const [itensPedidoCustos, setItensPedidoCustos] = useState<Record<string, number>>({});
  const [impressoras, setImpressoras] = useState<Impressora[]>([]);
  const [filasImpressao, setFilasImpressao] = useState<FilaImpressao[]>([]);
  const [caixas, setCaixas] = useState<Caixa[]>([]);
  const [movimentacoesCaixa, setMovimentacoesCaixa] = useState<MovimentacaoCaixa[]>([]);
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([]);
  const [estoque, setEstoque] = useState<EstoqueItem[]>([]);
  const [movimentacoesEstoque, setMovimentacoesEstoque] = useState<MovimentacaoEstoque[]>([]);
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [compras, setCompras] = useState<Compra[]>([]);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [solicitacoesMesa, setSolicitacoesMesa] = useState<SolicitacaoMesa[]>([]);
  const [logsAuditoria, setLogsAuditoria] = useState<LogAuditoria[]>([]);

  const readyItemsSeenRef = useRef<Set<string>>(new Set());
  const initialItensLoadedRef = useRef(false);
  const callsSeenRef = useRef<Set<string>>(new Set());
  const initialCallsLoadedRef = useRef(false);
  const pendingRegisterNameRef = useRef<string>('');

  const [alertPrefs, setAlertPrefs] = useState<WaiterAlertPrefs>(() => loadWaiterAlertPrefs());
  const [audioUnlocked, setAudioUnlocked] = useState<boolean>(() => isAudioContextUnlocked());
  const [notificationPerm, setNotificationPerm] = useState<string>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const alertPrefsRef = useRef<WaiterAlertPrefs>(alertPrefs);
  const mesasRef = useRef<Mesa[]>([]);

  useEffect(() => {
    alertPrefsRef.current = alertPrefs;
  }, [alertPrefs]);

  useEffect(() => {
    mesasRef.current = mesas;
  }, [mesas]);

  const notify = useCallback((type: ToastMessage['type'], title: string, description?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ id, type, title, description }, ...prev].slice(0, 5));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updateAlertPrefs = useCallback((patch: Partial<WaiterAlertPrefs>) => {
    setAlertPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveWaiterAlertPrefs(next);
      return next;
    });
  }, []);

  const enableAndTestAlerts = useCallback(async () => {
    const unlocked = await unlockWaiterAudio();
    if (unlocked) setAudioUnlocked(true);
    const perm = await requestWaiterNotificationPermission();
    setNotificationPerm(perm);

    const nextPrefs: WaiterAlertPrefs = {
      ...alertPrefsRef.current,
      somAtivo: true,
      vibracaoAtiva: true,
    };
    setAlertPrefs(nextPrefs);
    saveWaiterAlertPrefs(nextPrefs);

    vibrateWaiterPhone('chamar_garcom');
    await playWaiterAlertSound('chamar_garcom');
    notify(
      'success',
      'Toque e vibração ativados!',
      'Seu celular irá tocar e vibrar sempre que um cliente chamar na mesa ou um prato ficar pronto.'
    );
  }, [notify]);

  // Desbloqueia automaticamente o canal de áudio do celular no primeiro toque em qualquer tela
  useEffect(() => {
    if (audioUnlocked) return;
    const handleFirstGesture = () => {
      unlockWaiterAudio().then((ok) => {
        if (ok) setAudioUnlocked(true);
      });
    };
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('touchstart', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, [audioUnlocked]);

  // Mantém a tela do celular do garçom ligada durante o atendimento (Screen Wake Lock API)
  useEffect(() => {
    if (!staffUser || !alertPrefs.manterTelaAtiva) return;
    const isFloorStaff =
      staffUser.cargo === 'GARCOM' ||
      staffUser.cargo === 'ADMIN' ||
      Boolean(staffUser.permissoes?.garcom_lancar_pedido);
    if (!isFloorStaff) return;

    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (!nav.wakeLock) return;

    let sentinel: { release: () => Promise<void> } | null = null;
    let active = true;

    const acquire = async () => {
      if (!active || document.visibilityState !== 'visible') return;
      try {
        sentinel = await nav.wakeLock!.request('screen');
      } catch {
        // Alguns navegadores negam Wake Lock em economia extrema de bateria
      }
    };

    acquire();
    const onVis = () => {
      if (document.visibilityState === 'visible') acquire();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVis);
      if (sentinel) sentinel.release().catch(() => {});
    };
  }, [staffUser, alertPrefs.manterTelaAtiva]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('cp_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      notify('success', 'Conexão restabelecida', 'Sincronização em tempo real ativa.');
    };
    const onOffline = () => {
      setOnline(false);
      notify('warning', 'Sem conexão com a internet', 'Aguardando reconexão para enviar novos pedidos.');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [notify]);

  const toggleDarkMode = useCallback(() => setDarkMode((v) => !v), []);

  const signInWithEmail = useCallback(async (identifier: string, password: string) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const raw = identifier.trim();
      let authEmail = raw.toLowerCase();
      if (!raw.includes('@')) {
        const cpf11 = cleanCpf(raw);
        if (!isValidCpf(cpf11)) {
          throw new Error('CPF inválido. Confira os 11 dígitos ou informe seu e-mail.');
        }
        const resp = await fetch('/api/public/resolve-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: cpf11 }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.authEmail) {
          throw new Error(data.error || 'Não foi possível localizar o acesso deste CPF.');
        }
        authEmail = data.authEmail;
      }
      await signInWithEmailAndPassword(auth, authEmail, password);
    } catch (err) {
      setAuthError(err instanceof Error && !('code' in err) ? err.message : translateAuthError(err));
      setAuthLoading(false);
    }
  }, []);

  const registerWithEmail = useCallback(async (nome: string, identifier: string, password: string) => {
    setAuthError(null);
    setAuthLoading(true);
    pendingRegisterNameRef.current = nome.trim();
    try {
      const raw = identifier.trim();
      let authEmail = raw.toLowerCase();
      if (!raw.includes('@')) {
        const cpf11 = cleanCpf(raw);
        if (!isValidCpf(cpf11)) {
          throw new Error('CPF inválido. Confira os 11 dígitos ou informe um e-mail.');
        }
        authEmail = `cpf.${cpf11}@acesso.comandapro.local`;
      }
      const cred = await createUserWithEmailAndPassword(auth, authEmail, password);
      if (nome.trim()) {
        await updateProfile(cred.user, { displayName: nome.trim() });
      }
    } catch (err) {
      pendingRegisterNameRef.current = '';
      setAuthError(err instanceof Error && !('code' in err) ? err.message : translateAuthError(err));
      setAuthLoading(false);
    }
  }, []);

  const resetPassword = useCallback(async (identifier: string) => {
    setAuthError(null);
    const raw = identifier.trim();
    if (!raw.includes('@')) {
      setAuthError('Para contas acessadas por CPF sem e-mail, peça ao Administrador para redefinir sua senha em Equipe & Auditoria.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, raw.toLowerCase());
      notify('success', 'E-mail de recuperação enviado', `Verifique a caixa de entrada de ${raw}.`);
    } catch (err) {
      setAuthError(translateAuthError(err));
    }
  }, [notify]);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setStaffUser(null);
    setEstabelecimento(null);
    initialItensLoadedRef.current = false;
    readyItemsSeenRef.current.clear();
    initialCallsLoadedRef.current = false;
    callsSeenRef.current.clear();
  }, []);

  // Auth lifecycle + bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setStaffUser(null);
        setAuthLoading(false);
        return;
      }
      setAuthLoading(true);
      setAuthError(null);
      const nomeToSend = pendingRegisterNameRef.current || user.displayName || '';
      pendingRegisterNameRef.current = '';
      try {
        const resp = await apiRequest<{ usuario: Usuario; estabelecimento: Estabelecimento }>('/api/bootstrap', {
          method: 'POST',
          body: nomeToSend ? { nome: nomeToSend } : {},
        });
        setStaffUser(resp.usuario);
        setEstabelecimento(resp.estabelecimento);
      } catch (err) {
        setStaffUser(null);
        setAuthError(err instanceof Error ? err.message : 'Erro ao carregar perfil do funcionário.');
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // Realtime Firestore listeners — estritamente autenticados dentro de user && staffUser!
  useEffect(() => {
    if (!firebaseUser || !staffUser) {
      setUsuarios([]);
      setSetores([]);
      setAmbientes([]);
      setMesas([]);
      setReservas([]);
      setComandas([]);
      setCategorias([]);
      setProdutosBase([]);
      setProdutosCustos({});
      setPedidos([]);
      setItensPedidoBase([]);
      setItensPedidoCustos({});
      setImpressoras([]);
      setFilasImpressao([]);
      setCaixas([]);
      setMovimentacoesCaixa([]);
      setPagamentos([]);
      setEstoque([]);
      setMovimentacoesEstoque([]);
      setFornecedores([]);
      setCompras([]);
      setDespesas([]);
      setClientes([]);
      setSolicitacoesMesa([]);
      setLogsAuditoria([]);
      return;
    }

    const canPerm = (p: PermissaoKey) =>
      staffUser.cargo === 'ADMIN' || Boolean(staffUser.permissoes?.[p]);

    const unsubs: Unsubscribe[] = [];
    const bindQuery = <T,>(
      q: ReturnType<typeof query> | ReturnType<typeof collection>,
      colName: string,
      setter: (items: T[]) => void,
      extra?: (items: T[]) => void
    ) => {
      const u = onSnapshot(
        q,
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
          setter(list);
          if (extra) extra(list);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, colName);
        }
      );
      unsubs.push(u);
    };

    bindQuery<Estabelecimento>(collection(db, 'estabelecimentos'), 'estabelecimentos', (list) => {
      if (list.length > 0) setEstabelecimento(list[0]);
    });

    if (canPerm('usuarios_gerenciar') || canPerm('dashboard_ver')) {
      bindQuery<Usuario>(collection(db, 'usuarios'), 'usuarios', (list) => {
        setUsuarios(list);
        const mine = list.find((u) => u.id === firebaseUser.uid || u.uid === firebaseUser.uid);
        if (mine) setStaffUser(mine);
      });
    } else {
      const selfUnsub = onSnapshot(
        doc(db, 'usuarios', firebaseUser.uid),
        (snap) => {
          if (snap.exists()) {
            const me = { id: snap.id, ...snap.data() } as Usuario;
            setStaffUser(me);
            setUsuarios([me]);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `usuarios/${firebaseUser.uid}`)
      );
      unsubs.push(selfUnsub);
    }

    bindQuery<Setor>(collection(db, 'setores'), 'setores', setSetores);
    bindQuery<Ambiente>(collection(db, 'ambientes'), 'ambientes', (l) =>
      setAmbientes([...l].sort((a, b) => (a.ordem || 0) - (b.ordem || 0)))
    );
    bindQuery<Mesa>(collection(db, 'mesas'), 'mesas', (l) =>
      setMesas([...l].sort((a, b) => String(a.numero).localeCompare(String(b.numero), 'pt-BR', { numeric: true })))
    );
    bindQuery<Categoria>(collection(db, 'categorias'), 'categorias', (l) =>
      setCategorias([...l].sort((a, b) => (a.ordem || 0) - (b.ordem || 0)))
    );
    bindQuery<Produto>(collection(db, 'produtos'), 'produtos', (l) =>
      setProdutosBase([...l].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))
    );
    bindQuery<SolicitacaoMesa>(
      collection(db, 'solicitacoes_mesa'),
      'solicitacoes_mesa',
      (l) => setSolicitacoesMesa([...l].sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)))),
      (list) => {
        if (!initialCallsLoadedRef.current) {
          for (const c of list) {
            if (c.status === 'pendente') callsSeenRef.current.add(c.id);
          }
          initialCallsLoadedRef.current = true;
          return;
        }

        const receivesFloorCalls = canPerm('garcom_lancar_pedido') || canPerm('mesas_ver_todas');
        for (const call of list) {
          if (call.status === 'pendente' && !callsSeenRef.current.has(call.id)) {
            callsSeenRef.current.add(call.id);

            const isBillForCashier = call.tipo === 'pedir_conta' && canPerm('caixa_operar');
            if (!receivesFloorCalls && !isBillForCashier) continue;

            const mesaObj = mesasRef.current.find((m) => m.numero === call.mesaNumero);
            const isRelevantTable =
              canPerm('mesas_ver_todas') ||
              !mesaObj?.garcomId ||
              mesaObj.garcomId === firebaseUser.uid ||
              isBillForCashier;
            if (!isRelevantTable) continue;

            const title =
              call.tipo === 'pedir_conta'
                ? `Mesa ${call.mesaNumero} pediu a conta!`
                : call.tipo === 'pedido_qr'
                ? `Novo pedido QR — Mesa ${call.mesaNumero}!`
                : `Mesa ${call.mesaNumero} chamando garçom!`;

            notify('warning', title, call.mensagem);
            triggerFullWaiterAlert(
              call.tipo,
              title,
              call.mensagem || 'Cliente aguardando atendimento na mesa.',
              alertPrefsRef.current,
              `call-${call.id}`
            );
          }
        }
      }
    );

    // Custos internos de produtos — restrito a gestão/cardápio/estoque/relatórios
    if (
      canPerm('cardapio_gerenciar') ||
      canPerm('estoque_gerenciar') ||
      canPerm('relatorios_ver') ||
      canPerm('dashboard_ver')
    ) {
      bindQuery<{ id: string; custo: number; variacoesCustos?: Record<string, number> }>(
        collection(db, 'produtos_custos'),
        'produtos_custos',
        (list) => {
          const map: Record<string, { custo: number; variacoesCustos?: Record<string, number> }> = {};
          for (const item of list) map[item.id] = { custo: item.custo || 0, variacoesCustos: item.variacoesCustos };
          setProdutosCustos(map);
        }
      );
    }

    // Reservas (telefone PII) — restrito a mesas_gerenciar ou clientes_gerenciar
    if (canPerm('mesas_gerenciar') || canPerm('clientes_gerenciar')) {
      bindQuery<Reserva>(collection(db, 'reservas'), 'reservas', (l) =>
        setReservas([...l].sort((a, b) => String(b.dataHora).localeCompare(String(a.dataHora))))
      );
    }

    const canReadFinancialOrders =
      canPerm('caixa_operar') ||
      canPerm('dashboard_ver') ||
      canPerm('relatorios_ver');

    // Comandas: financeiro vê todas; delivery vê delivery/retirada; garçom vê salão ABERTAS; KDS não assina
    if (canReadFinancialOrders) {
      bindQuery<Comanda>(collection(db, 'comandas'), 'comandas', (l) =>
        setComandas([...l].sort((a, b) => (b.numero || 0) - (a.numero || 0)))
      );
    } else if (canPerm('delivery_gerenciar')) {
      bindQuery<Comanda>(
        query(collection(db, 'comandas'), where('tipo', 'in', ['delivery', 'retirada'])),
        'comandas',
        (l) => setComandas([...l].sort((a, b) => (b.numero || 0) - (a.numero || 0)))
      );
    } else if (canPerm('mesas_ver_todas')) {
      bindQuery<Comanda>(
        query(
          collection(db, 'comandas'),
          where('tipo', '==', 'salao'),
          where('status', 'in', ['aberta', 'aguardando_pagamento'])
        ),
        'comandas',
        (l) => setComandas([...l].sort((a, b) => (b.numero || 0) - (a.numero || 0)))
      );
    } else if (canPerm('garcom_lancar_pedido')) {
      bindQuery<Comanda>(
        query(
          collection(db, 'comandas'),
          where('tipo', '==', 'salao'),
          where('status', 'in', ['aberta', 'aguardando_pagamento']),
          where('garcomId', '==', firebaseUser.uid)
        ),
        'comandas',
        (l) => setComandas([...l].sort((a, b) => (b.numero || 0) - (a.numero || 0)))
      );
    }

    // Pedidos: financeiro vê todos; delivery vê delivery/retirada; garçom vê salão ABERTOS; KDS não assina
    if (canReadFinancialOrders) {
      bindQuery<Pedido>(collection(db, 'pedidos'), 'pedidos', (l) =>
        setPedidos([...l].sort((a, b) => (b.numero || 0) - (a.numero || 0)))
      );
    } else if (canPerm('delivery_gerenciar')) {
      bindQuery<Pedido>(
        query(collection(db, 'pedidos'), where('tipo', 'in', ['delivery', 'retirada'])),
        'pedidos',
        (l) => setPedidos([...l].sort((a, b) => (b.numero || 0) - (a.numero || 0)))
      );
    } else if (canPerm('mesas_ver_todas')) {
      bindQuery<Pedido>(
        query(collection(db, 'pedidos'), where('tipo', '==', 'salao'), where('comandaAberta', '==', true)),
        'pedidos',
        (l) => setPedidos([...l].sort((a, b) => (b.numero || 0) - (a.numero || 0)))
      );
    } else if (canPerm('garcom_lancar_pedido')) {
      bindQuery<Pedido>(
        query(
          collection(db, 'pedidos'),
          where('tipo', '==', 'salao'),
          where('comandaAberta', '==', true),
          where('garcomId', '==', firebaseUser.uid)
        ),
        'pedidos',
        (l) => setPedidos([...l].sort((a, b) => (b.numero || 0) - (a.numero || 0)))
      );
    }

    // Itens de pedido: estritamente condicionado às permissões reais do funcionário
    const itensQ = canReadFinancialOrders
      ? collection(db, 'itens_pedido')
      : canPerm('kds_cozinha') || canPerm('kds_bar')
      ? query(collection(db, 'itens_pedido'), where('comandaAberta', '==', true))
      : canPerm('delivery_gerenciar')
      ? query(collection(db, 'itens_pedido'), where('tipo', 'in', ['delivery', 'retirada']))
      : canPerm('mesas_ver_todas')
      ? query(collection(db, 'itens_pedido'), where('tipo', '==', 'salao'), where('comandaAberta', '==', true))
      : canPerm('garcom_lancar_pedido')
      ? query(
          collection(db, 'itens_pedido'),
          where('tipo', '==', 'salao'),
          where('comandaAberta', '==', true),
          where('garcomId', '==', firebaseUser.uid)
        )
      : null;

    if (itensQ) {
      bindQuery<ItemPedido>(
        itensQ,
        'itens_pedido',
        (l) => setItensPedidoBase([...l].sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm)))),
        (list) => {
          if (!initialItensLoadedRef.current) {
            for (const it of list) {
              if (it.statusPreparo === 'pronto') readyItemsSeenRef.current.add(it.id);
            }
            initialItensLoadedRef.current = true;
            return;
          }
          for (const it of list) {
            if (it.statusPreparo === 'pronto' && !readyItemsSeenRef.current.has(it.id)) {
              readyItemsSeenRef.current.add(it.id);
              const title = `Pronto para retirar — Mesa ${it.mesaNumero}`;
              const desc = `${it.quantidade}x ${it.produtoNome} (${it.setorNome})`;
              notify('success', title, desc);
              if (canPerm('garcom_lancar_pedido')) {
                triggerFullWaiterAlert('pronto', title, desc, alertPrefsRef.current, `ready-${it.id}`);
              }
            }
          }
        }
      );
    }

    // Custos unitários (CMV) dos itens vendidos — restrito a relatórios/dashboard/estoque
    if (canPerm('relatorios_ver') || canPerm('dashboard_ver') || canPerm('estoque_gerenciar')) {
      bindQuery<{ id: string; custoUnitario: number }>(
        collection(db, 'itens_pedido_custos'),
        'itens_pedido_custos',
        (list) => {
          const map: Record<string, number> = {};
          for (const item of list) map[item.id] = item.custoUnitario || 0;
          setItensPedidoCustos(map);
        }
      );
    }

    // Impressoras e Fila de Impressão (KDS não assina pré-contas)
    const canReadAllPrintJobs =
      canPerm('impressoras_gerenciar') || canPerm('impressao_reimprimir') || canPerm('caixa_operar');
    if (canReadAllPrintJobs || canPerm('kds_cozinha') || canPerm('kds_bar')) {
      bindQuery<Impressora>(collection(db, 'impressoras'), 'impressoras', setImpressoras);
      const filaQ = canReadAllPrintJobs
        ? collection(db, 'filas_impressao')
        : query(collection(db, 'filas_impressao'), where('tipoJob', 'in', ['producao', 'cancelamento', 'teste']));
      bindQuery<FilaImpressao>(filaQ, 'filas_impressao', (l) =>
        setFilasImpressao([...l].sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm))))
      );
    }

    if (canPerm('caixa_operar') || canPerm('dashboard_ver') || canPerm('relatorios_ver')) {
      bindQuery<Caixa>(collection(db, 'caixas'), 'caixas', (l) =>
        setCaixas([...l].sort((a, b) => String(b.abertoEm).localeCompare(String(a.abertoEm))))
      );
      bindQuery<MovimentacaoCaixa>(collection(db, 'movimentacoes_caixa'), 'movimentacoes_caixa', (l) =>
        setMovimentacoesCaixa([...l].sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm))))
      );
      bindQuery<Pagamento>(collection(db, 'pagamentos'), 'pagamentos', (l) =>
        setPagamentos([...l].sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm))))
      );
    }

    // Estoque (cardápio lê apenas /estoque para montar ficha técnica)
    if (canPerm('estoque_gerenciar') || canPerm('cardapio_gerenciar') || canPerm('relatorios_ver')) {
      bindQuery<EstoqueItem>(collection(db, 'estoque'), 'estoque', (l) =>
        setEstoque([...l].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))
      );
    }

    // Movimentações, fornecedores (PII) e compras — estritamente estoque/relatórios
    if (canPerm('estoque_gerenciar') || canPerm('relatorios_ver')) {
      bindQuery<MovimentacaoEstoque>(collection(db, 'movimentacoes_estoque'), 'movimentacoes_estoque', (l) =>
        setMovimentacoesEstoque([...l].sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm))))
      );
      bindQuery<Fornecedor>(collection(db, 'fornecedores'), 'fornecedores', setFornecedores);
      bindQuery<Compra>(collection(db, 'compras'), 'compras', (l) =>
        setCompras([...l].sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm))))
      );
    }

    // Despesas operacionais — estritamente relatórios/dashboard
    if (canPerm('relatorios_ver') || canPerm('dashboard_ver')) {
      bindQuery<Despesa>(collection(db, 'despesas'), 'despesas', (l) =>
        setDespesas([...l].sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm))))
      );
    }

    if (canPerm('clientes_gerenciar') || canPerm('delivery_gerenciar') || canPerm('caixa_operar')) {
      bindQuery<Cliente>(collection(db, 'clientes'), 'clientes', (l) =>
        setClientes([...l].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))
      );
    }

    if (canPerm('usuarios_gerenciar') || canPerm('configuracoes_gerenciar') || canPerm('relatorios_ver')) {
      bindQuery<LogAuditoria>(collection(db, 'logs_auditoria'), 'logs_auditoria', (l) =>
        setLogsAuditoria([...l].sort((a, b) => String(b.criadoEm).localeCompare(String(a.criadoEm))).slice(0, 250))
      );
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, [firebaseUser, staffUser?.id, notify]);

  const can = useCallback(
    (perm: PermissaoKey) => {
      if (!staffUser || !staffUser.ativo) return false;
      if (staffUser.cargo === 'ADMIN') return true;
      return Boolean(staffUser.permissoes?.[perm]);
    },
    [staffUser]
  );

  // Lembrete sonoro/vibratório a cada 20 segundos enquanto houver chamado de cliente pendente sem atendimento
  useEffect(() => {
    if (!staffUser || !firebaseUser || !alertPrefs.repetirEnquantoPendente) return;
    const isFloorOrCashier = can('garcom_lancar_pedido') || can('mesas_ver_todas') || can('caixa_operar');
    if (!isFloorOrCashier) return;

    const pendingRelevant = solicitacoesMesa.filter((c) => {
      if (c.status !== 'pendente') return false;
      if (!can('garcom_lancar_pedido') && !can('mesas_ver_todas')) {
        return c.tipo === 'pedir_conta' && can('caixa_operar');
      }
      if (can('mesas_ver_todas')) return true;
      const m = mesas.find((x) => x.numero === c.mesaNumero);
      return !m?.garcomId || m.garcomId === firebaseUser.uid;
    });

    if (pendingRelevant.length === 0) return;

    const interval = setInterval(() => {
      const top = pendingRelevant[0];
      if (alertPrefsRef.current.vibracaoAtiva) vibrateWaiterPhone(top.tipo);
      if (alertPrefsRef.current.somAtivo) playWaiterAlertSound(top.tipo);
    }, 20000);

    return () => clearInterval(interval);
  }, [solicitacoesMesa, mesas, staffUser, firebaseUser, alertPrefs.repetirEnquantoPendente, can]);

  const produtos = React.useMemo(
    () =>
      produtosBase.map((p) => {
        const cInfo = produtosCustos[p.id];
        return {
          ...p,
          custo: cInfo?.custo ?? 0,
          variacoes: (p.variacoes || []).map((v) => ({
            ...v,
            custo: cInfo?.variacoesCustos?.[v.id] ?? v.custo,
          })),
        };
      }),
    [produtosBase, produtosCustos]
  );

  const itensPedido = React.useMemo(
    () =>
      itensPedidoBase.map((it) => ({
        ...it,
        custoUnitario: itensPedidoCustos[it.id] ?? 0,
      })),
    [itensPedidoBase, itensPedidoCustos]
  );

  return (
    <RestaurantContext.Provider
      value={{
        firebaseUser,
        staffUser,
        authLoading,
        authError,
        online,
        darkMode,
        toggleDarkMode,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        signOut,
        can,
        toasts,
        notify,
        dismissToast,
        alertPrefs,
        updateAlertPrefs,
        audioUnlocked,
        notificationPerm,
        enableAndTestAlerts,
        estabelecimento,
        usuarios,
        setores,
        ambientes,
        mesas,
        reservas,
        comandas,
        categorias,
        produtos,
        pedidos,
        itensPedido,
        impressoras,
        filasImpressao,
        caixas,
        movimentacoesCaixa,
        pagamentos,
        estoque,
        movimentacoesEstoque,
        fornecedores,
        compras,
        despesas,
        clientes,
        solicitacoesMesa,
        logsAuditoria,
      }}
    >
      {children}
    </RestaurantContext.Provider>
  );
}

export function useRestaurant() {
  const ctx = useContext(RestaurantContext);
  if (!ctx) throw new Error('useRestaurant deve ser usado dentro de RestaurantProvider');
  return ctx;
}
