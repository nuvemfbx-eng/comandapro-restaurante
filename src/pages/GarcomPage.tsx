import React, { useMemo, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  ShoppingBag,
  Send,
  ArrowLeft,
  Users,
  Clock,
  CheckCircle2,
  ChefHat,
  Wine,
  Receipt,
  AlertTriangle,
  Ban,
  BellRing,
  Volume2,
  VolumeX,
  Smartphone,
  Repeat,
  Utensils,
  Sparkles,
  QrCode,
  Hash,
  UserPlus,
  ShieldCheck,
  X,
  ChevronDown,
  ChevronUp,
  CreditCard,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest, createIdempotencyKey } from '../lib/api';
import { isVibrationSupported } from '../lib/waiterAlerts';
import {
  formatComandaNumber,
  parseComandaNumericCode,
} from '../lib/cpf';
import {
  ComandaIndividualDraft,
  ComandaIndividualEntryList,
  createEmptyComandaDraft,
  suggestNextFreeComandaNumber,
  validateComandaDrafts,
} from '../components/ComandaIndividualEntryList';
import { QrComandaScannerModal } from '../components/QrComandaScannerModal';
import {
  Comanda,
  FORMA_PAGAMENTO_LABELS,
  FormaPagamento,
  Mesa,
  Produto,
  formatBRL,
  formatDuration,
  formatTimeBR,
  ItemPedido,
} from '../types/domain';

interface CartItem {
  localId: string;
  produto: Produto;
  quantidade: number;
  variacaoId?: string;
  variacaoNome?: string;
  adicionaisIds: string[];
  adicionaisResumo: Array<{ nome: string; preco: number }>;
  observacoes: string;
  precoUnitario: number;
}

const QUICK_NOTES = ['Sem cebola', 'Sem tomate', 'Molho à parte', 'Bem passado', 'Ao ponto', 'Sem gelo', 'Com limão'];

interface GarcomPageProps {
  initialMesaId?: string | null;
  onClearInitialMesa?: () => void;
}

export function GarcomPage({ initialMesaId, onClearInitialMesa }: GarcomPageProps) {
  const {
    staffUser,
    mesas,
    ambientes,
    comandas,
    categorias,
    produtos,
    setores,
    itensPedido,
    solicitacoesMesa,
    can,
    notify,
    online,
    alertPrefs,
    updateAlertPrefs,
    audioUnlocked,
    notificationPerm,
    enableAndTestAlerts,
  } = useRestaurant();

  const [homeFilter, setHomeFilter] = useState<'disponiveis' | 'minhas' | 'todas' | 'historico'>('todas');
  const [selectedMesaId, setSelectedMesaId] = useState<string | null>(initialMesaId || null);
  const [selectedComandaId, setSelectedComandaId] = useState<string | null>(null);
  const [mesaViewTab, setMesaViewTab] = useState<'cardapio' | 'comanda'>('cardapio');

  // Confirmação obrigatória do número ou QR Code da Comanda antes de lançar pedido
  const [verifiedComandaId, setVerifiedComandaId] = useState<string | null>(null);
  const [verifiedComandaCode, setVerifiedComandaCode] = useState<string>('');
  const [gateInputCode, setGateInputCode] = useState<string>('');
  const [scannerMode, setScannerMode] = useState<'closed' | 'home_quick' | 'order_gate'>('closed');
  const gateInputRef = useRef<HTMLInputElement | null>(null);

  // Busca rápida por Nº de comanda na tela inicial
  const [homeQuickCode, setHomeQuickCode] = useState('');
  const [alertsBarExpanded, setAlertsBarExpanded] = useState(false);

  // Modal de Abrir Mesa (vinculando 1 ou mais Comandas Individuais)
  const [openModalMesa, setOpenModalMesa] = useState<Mesa | null>(null);
  const [guestCount, setGuestCount] = useState(2);
  const [openComandaDrafts, setOpenComandaDrafts] = useState<ComandaIndividualDraft[]>([]);
  const [openingTable, setOpeningTable] = useState(false);

  // Modal de Vincular Nova(s) Comanda(s) em Mesa Já Aberta OU Abrir Comanda Avulsa
  const [linkModalMode, setLinkModalMode] = useState<'closed' | 'mesa_existente' | 'avulsa'>('closed');
  const [linkDrafts, setLinkDrafts] = useState<ComandaIndividualDraft[]>([]);
  const [linkingBusy, setLinkingBusy] = useState(false);

  // Menu & Cart state
  const [selectedCatId, setSelectedCatId] = useState<string>('todas');
  const [search, setSearch] = useState('');
  const [customizingProd, setCustomizingProd] = useState<Produto | null>(null);
  const [customQty, setCustomQty] = useState(1);
  const [customVarId, setCustomVarId] = useState<string>('');
  const [customAdicionais, setCustomAdicionais] = useState<string[]>([]);
  const [customObs, setCustomObs] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [sendingOrder, setSendingOrder] = useState(false);
  const [batchIdempotencyKey, setBatchIdempotencyKey] = useState(() => createIdempotencyKey('garcom'));

  // Cancel item modal (only if authorized)
  const [cancelingItem, setCancelingItem] = useState<ItemPedido | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelingBusy, setCancelingBusy] = useState(false);

  // Fechar Mesa / Comanda (Garçom recebe, divide por pessoas e envia ao Caixa para conferência)
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closeScope, setCloseScope] = useState<'comanda' | 'mesa'>('comanda');
  const [splitPeopleCount, setSplitPeopleCount] = useState<number>(1);
  const [closePayments, setClosePayments] = useState<
    Array<{
      id: string;
      pagadorLabel: string;
      formaPagamento: FormaPagamento;
      valor: number;
      valorRecebido: number;
      pago: boolean;
    }>
  >([]);
  const [closeObs, setCloseObs] = useState('');
  const [closingBusy, setClosingBusy] = useState(false);

  React.useEffect(() => {
    if (initialMesaId) {
      setSelectedMesaId(initialMesaId);
      setSelectedComandaId(null);
      setVerifiedComandaId(null);
      setVerifiedComandaCode('');
      setMesaViewTab('cardapio');
      onClearInitialMesa?.();
    }
  }, [initialMesaId, onClearInitialMesa]);

  const myUid = staffUser?.uid || staffUser?.id || '';
  const setoresMap = useMemo(() => new Map(setores.map((s) => [s.id, s])), [setores]);
  const ambientesMap = useMemo(() => new Map(ambientes.map((a) => [a.id, a.nome])), [ambientes]);

  // Todas as comandas de salão abertas/aguardando pagamento
  const openSalaoComandas = useMemo(
    () =>
      comandas
        .filter(
          (c) =>
            c.tipo === 'salao' &&
            (c.status === 'aberta' || c.status === 'aguardando_pagamento')
        )
        .sort((a, b) => Number(a.numero) - Number(b.numero)),
    [comandas]
  );

  // Agrupamento de comandas abertas por mesaId
  const comandasByMesaMap = useMemo(() => {
    const map = new Map<string, Comanda[]>();
    for (const c of openSalaoComandas) {
      const targetIds = new Set<string>();
      if (c.mesaId) targetIds.add(c.mesaId);
      for (const mid of c.mesasVinculadas || []) targetIds.add(mid);
      for (const mid of targetIds) {
        const arr = map.get(mid) || [];
        arr.push(c);
        map.set(mid, arr);
      }
    }
    return map;
  }, [openSalaoComandas]);

  // Comandas avulsas (sem mesa vinculada)
  const openAvulsaComandas = useMemo(
    () => openSalaoComandas.filter((c) => !c.mesaId),
    [openSalaoComandas]
  );

  const selectedMesa = useMemo(
    () => (selectedMesaId ? mesas.find((m) => m.id === selectedMesaId) || null : null),
    [mesas, selectedMesaId]
  );

  const selectedMesaComandas = useMemo(
    () => (selectedMesa ? comandasByMesaMap.get(selectedMesa.id) || [] : []),
    [selectedMesa, comandasByMesaMap]
  );

  // Comanda ativa em foco (de uma mesa ou avulsa)
  const activeComanda = useMemo(() => {
    if (selectedComandaId) {
      const found = openSalaoComandas.find((c) => c.id === selectedComandaId);
      if (found) return found;
    }
    if (selectedMesaComandas.length > 0) {
      return selectedMesaComandas[0];
    }
    return null;
  }, [selectedComandaId, openSalaoComandas, selectedMesaComandas]);

  const isCurrentComandaVerified = Boolean(
    activeComanda &&
      verifiedComandaId === activeComanda.id &&
      parseComandaNumericCode(verifiedComandaCode) === Number(activeComanda.numero)
  );

  const activeComandaItens = useMemo(() => {
    if (!activeComanda) return [];
    return itensPedido.filter((i) => i.comandaId === activeComanda.id);
  }, [itensPedido, activeComanda]);

  // Pedidos prontos para retirar (priorizando os do garçom)
  const readyItens = useMemo(
    () =>
      itensPedido.filter(
        (i) =>
          i.statusPreparo === 'pronto' &&
          (can('mesas_ver_todas') || i.garcomId === myUid)
      ),
    [itensPedido, can, myUid]
  );

  // Alertas da cozinha/bar (falta ou esclarecimento)
  const alertItens = useMemo(
    () =>
      itensPedido.filter(
        (i) =>
          i.statusPreparo !== 'cancelado' &&
          i.statusPreparo !== 'entregue' &&
          (i.faltaInsumo || Boolean(i.esclarecimento))
      ),
    [itensPedido]
  );

  const pendingCalls = useMemo(
    () => solicitacoesMesa.filter((s) => s.status === 'pendente'),
    [solicitacoesMesa]
  );

  const visibleMesas = useMemo(() => {
    return mesas.filter((m) => {
      if (m.status === 'indisponivel') return false;
      const mComs = comandasByMesaMap.get(m.id) || [];
      const hasOpen = mComs.length > 0 || Boolean(m.comandaId);
      if (homeFilter === 'disponiveis') return m.status === 'disponivel' && !hasOpen;
      if (homeFilter === 'minhas') {
        return hasOpen && (m.garcomId === myUid || mComs.some((c) => c.garcomId === myUid));
      }
      if (!can('mesas_ver_todas') && hasOpen && m.garcomId !== myUid) return false;
      return true;
    });
  }, [mesas, homeFilter, myUid, can, comandasByMesaMap]);

  const myHistoryComandas = useMemo(
    () => comandas.filter((c) => c.garcomId === myUid).slice(0, 30),
    [comandas, myUid]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return produtos.filter((p) => {
      if (!p.ativo) return false;
      if (selectedCatId !== 'todas' && p.categoriaId !== selectedCatId) return false;
      if (q && !p.nome.toLowerCase().includes(q) && !p.descricao.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [produtos, selectedCatId, search]);

  // Resolve um número ou QR Code de comanda (na tela inicial ou dentro da mesa)
  const verifyAndSelectComandaByCode = async (rawCode: string, restrictToCurrentMesa = false) => {
    const parsed = parseComandaNumericCode(rawCode);
    if (!parsed) {
      notify('warning', 'Código inválido', 'Digite o número da Comanda Individual ou escaneie o QR Code.');
      return false;
    }

    let found = openSalaoComandas.find((c) => Number(c.numero) === parsed) || null;
    if (!found) {
      try {
        const remote = await apiRequest<{ comanda: Comanda }>(`/api/comandas/ativa/${encodeURIComponent(String(parsed))}`);
        found = remote.comanda;
      } catch (err) {
        notify(
          'error',
          `Comanda #${formatComandaNumber(parsed)} não encontrada`,
          err instanceof Error ? err.message : 'Verifique se a comanda já foi aberta.'
        );
        return false;
      }
    }

    if (restrictToCurrentMesa && selectedMesa && found.mesaId && found.mesaId !== selectedMesa.id) {
      notify(
        'info',
        `Alternando para Mesa ${found.mesaNumero}`,
        `A Comanda #${formatComandaNumber(found.numero)} (${found.clienteNome || 'Cliente'}) pertence à Mesa ${found.mesaNumero}.`
      );
    }

    if (cart.length > 0 && verifiedComandaId && verifiedComandaId !== found.id) {
      setCart([]);
    }

    setSelectedMesaId(found.mesaId || null);
    setSelectedComandaId(found.id);
    setVerifiedComandaId(found.id);
    setVerifiedComandaCode(rawCode);
    setGateInputCode('');
    setMesaViewTab('cardapio');
    setBatchIdempotencyKey(createIdempotencyKey('garcom'));
    notify(
      'success',
      `Comanda #${formatComandaNumber(found.numero)} confirmada!`,
      `${found.clienteNome || 'Cliente'}${found.mesaNumero && found.mesaNumero !== 'AVULSA' ? ` · Mesa ${found.mesaNumero}` : ' · Comanda Avulsa'}`
    );
    return true;
  };

  const openProductModal = (prod: Produto) => {
    if (!isCurrentComandaVerified) {
      notify(
        'warning',
        'Informe a Comanda primeiro',
        'Digite o número da Comanda Individual ou escaneie o QR Code antes de lançar o pedido.'
      );
      gateInputRef.current?.focus();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!prod.disponivel) {
      notify('warning', 'Produto indisponível', `"${prod.nome}" está pausado no cardápio.`);
      return;
    }
    setCustomizingProd(prod);
    setCustomQty(1);
    setCustomVarId(prod.variacoes?.[0]?.id || '');
    const defaultAds: string[] = [];
    for (const grp of prod.gruposAdicionais || []) {
      if (grp.obrigatorio && grp.opcoes?.length > 0) {
        defaultAds.push(grp.opcoes[0].id);
      }
    }
    setCustomAdicionais(defaultAds);
    setCustomObs('');
  };

  const toggleAdicional = (grupoId: string, opId: string, max: number) => {
    const prod = customizingProd;
    if (!prod) return;
    const grupo = prod.gruposAdicionais.find((g) => g.id === grupoId);
    if (!grupo) return;
    const groupOpIds = new Set(grupo.opcoes.map((o) => o.id));

    setCustomAdicionais((prev) => {
      if (prev.includes(opId)) {
        return prev.filter((id) => id !== opId);
      }
      if (max === 1) {
        return [...prev.filter((id) => !groupOpIds.has(id)), opId];
      }
      const countInGroup = prev.filter((id) => groupOpIds.has(id)).length;
      if (max > 0 && countInGroup >= max) {
        notify('info', `Limite de ${max} opções em "${grupo.nome}"`);
        return prev;
      }
      return [...prev, opId];
    });
  };

  const customUnitPrice = useMemo(() => {
    if (!customizingProd) return 0;
    const v = customizingProd.variacoes?.find((x) => x.id === customVarId);
    let base = v ? v.preco : customizingProd.preco;
    for (const g of customizingProd.gruposAdicionais || []) {
      for (const op of g.opcoes || []) {
        if (customAdicionais.includes(op.id)) base += op.preco;
      }
    }
    return base;
  }, [customizingProd, customVarId, customAdicionais]);

  const handleAddToCart = () => {
    if (!customizingProd) return;
    for (const g of customizingProd.gruposAdicionais || []) {
      const picked = (g.opcoes || []).filter((o) => customAdicionais.includes(o.id));
      if (g.obrigatorio && picked.length < Math.max(1, g.min || 1)) {
        notify('warning', `Escolha obrigatória: ${g.nome}`);
        return;
      }
    }

    const v = customizingProd.variacoes?.find((x) => x.id === customVarId);
    const resumo: Array<{ nome: string; preco: number }> = [];
    for (const g of customizingProd.gruposAdicionais || []) {
      for (const op of g.opcoes || []) {
        if (customAdicionais.includes(op.id)) resumo.push({ nome: op.nome, preco: op.preco });
      }
    }

    setCart((prev) => [
      ...prev,
      {
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        produto: customizingProd,
        quantidade: customQty,
        variacaoId: v?.id,
        variacaoNome: v?.nome,
        adicionaisIds: [...customAdicionais],
        adicionaisResumo: resumo,
        observacoes: customObs.trim(),
        precoUnitario: customUnitPrice,
      },
    ]);
    setCustomizingProd(null);
    notify('success', 'Adicionado ao carrinho', `${customQty}x ${customizingProd.nome}`);
  };

  const cartTotal = useMemo(
    () => cart.reduce((acc, i) => acc + i.precoUnitario * i.quantidade, 0),
    [cart]
  );

  const cartSectorSummary = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      const sName = setoresMap.get(item.produto.setorId)?.nome || 'Geral';
      map.set(sName, (map.get(sName) || 0) + item.quantidade);
    }
    return Array.from(map.entries());
  }, [cart, setoresMap]);

  const prepareOpenMesaModal = (mesa: Mesa) => {
    const suggested = suggestNextFreeComandaNumber(openSalaoComandas);
    setOpenModalMesa(mesa);
    setGuestCount(1);
    setOpenComandaDrafts([createEmptyComandaDraft(suggested)]);
  };

  const handleOpenMesa = async () => {
    if (!openModalMesa || openingTable) return;
    const validation = validateComandaDrafts(openComandaDrafts, openSalaoComandas, true);
    if (!validation.ok || !validation.payload) {
      notify('warning', 'Verifique as Comandas Individuais', validation.error);
      return;
    }

    setOpeningTable(true);
    try {
      const resp = await apiRequest<Comanda & { comandasCriadas?: Comanda[] }>(
        `/api/mesas/${openModalMesa.id}/abrir`,
        {
          method: 'POST',
          body: {
            pessoas: Math.max(guestCount, validation.payload.length),
            comandas: validation.payload,
          },
        }
      );
      const criadas = resp.comandasCriadas || [resp];
      notify(
        'success',
        `Mesa ${openModalMesa.numero} aberta!`,
        `${criadas.length} comanda(s) vinculada(s): ${criadas
          .map((c) => `#${formatComandaNumber(c.numero)}`)
          .join(', ')}. Confirme o número ou QR para lançar pedidos.`
      );
      setSelectedMesaId(openModalMesa.id);
      setSelectedComandaId(criadas[0]?.id || null);
      // Exige digitar o número ou escanear o QR antes de lançar o pedido
      setVerifiedComandaId(null);
      setVerifiedComandaCode('');
      setGateInputCode('');
      setMesaViewTab('cardapio');
      setOpenModalMesa(null);
      setBatchIdempotencyKey(createIdempotencyKey('garcom'));
    } catch (err) {
      notify('error', 'Não foi possível abrir a mesa', err instanceof Error ? err.message : String(err));
    } finally {
      setOpeningTable(false);
    }
  };

  const handleSaveLinkedOrAvulsaComandas = async () => {
    if (linkingBusy) return;
    const isAvulsa = linkModalMode === 'avulsa';
    const validation = validateComandaDrafts(linkDrafts, openSalaoComandas, !isAvulsa);
    if (!validation.ok || !validation.payload) {
      notify('warning', 'Dados incompletos', validation.error);
      return;
    }

    setLinkingBusy(true);
    try {
      if (isAvulsa) {
        const first = validation.payload[0];
        const created = await apiRequest<Comanda>('/api/comandas/individual', {
          method: 'POST',
          body: first,
        });
        notify(
          'success',
          `Comanda Avulsa #${formatComandaNumber(created.numero)} aberta!`,
          `${created.clienteNome || 'Cliente'} cadastrado com sucesso.`
        );
        setLinkModalMode('closed');
        setSelectedMesaId(null);
        setSelectedComandaId(created.id);
        setVerifiedComandaId(null);
        setVerifiedComandaCode('');
        setMesaViewTab('cardapio');
      } else if (selectedMesa) {
        const resp = await apiRequest<{ comandasAdicionadas: Comanda[] }>(
          `/api/mesas/${selectedMesa.id}/vincular-comandas`,
          {
            method: 'POST',
            body: { comandas: validation.payload },
          }
        );
        const novas = resp.comandasAdicionadas || [];
        notify(
          'success',
          `${novas.length} comanda(s) vinculada(s) à Mesa ${selectedMesa.numero}!`,
          novas.map((c) => `#${formatComandaNumber(c.numero)} (${c.clienteNome})`).join(', ')
        );
        setLinkModalMode('closed');
        if (novas[0]) {
          setSelectedComandaId(novas[0].id);
          setVerifiedComandaId(null);
          setVerifiedComandaCode('');
        }
      }
    } catch (err) {
      notify('error', 'Falha ao abrir/vincular comanda', err instanceof Error ? err.message : String(err));
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleSendOrder = async () => {
    if (!activeComanda || cart.length === 0 || sendingOrder) return;
    if (!isCurrentComandaVerified) {
      notify(
        'warning',
        'Confirme o Nº ou QR Code da Comanda',
        'Antes de enviar o pedido, digite o número ou escaneie o QR Code da Comanda Individual.'
      );
      setCartOpen(false);
      gateInputRef.current?.focus();
      return;
    }
    if (!online) {
      notify('warning', 'Sem conexão', 'Aguarde a internet estabilizar e tente novamente. Seu carrinho foi preservado.');
      return;
    }
    setSendingOrder(true);
    try {
      const resp = await apiRequest<{
        pedido: { numero: number };
        jobsImpressao: Array<{ setorNome: string; impressoraNome: string }>;
        duplicadoEvitado?: boolean;
      }>('/api/pedidos', {
        method: 'POST',
        body: {
          idempotencyKey: batchIdempotencyKey,
          comandaId: activeComanda.id,
          comandaCodigoConfirmado: verifiedComandaCode,
          tipo: 'salao',
          itens: cart.map((c) => ({
            produtoId: c.produto.id,
            quantidade: c.quantidade,
            variacaoId: c.variacaoId,
            adicionaisIds: c.adicionaisIds,
            observacoes: c.observacoes,
          })),
        },
      });

      const setoresEnviados = Array.from(new Set((resp.jobsImpressao || []).map((j) => j.setorNome))).join(' + ');
      notify(
        'success',
        `Pedido #${resp.pedido.numero} enviado na Comanda #${formatComandaNumber(activeComanda.numero)}!`,
        `Cliente: ${activeComanda.clienteNome || '—'} · Roteado para: ${setoresEnviados || 'Produção'}.`
      );
      setCart([]);
      setCartOpen(false);
      // Limpa a verificação após o envio para exigir confirmação da comanda no próximo pedido
      setVerifiedComandaId(null);
      setVerifiedComandaCode('');
      setGateInputCode('');
      setBatchIdempotencyKey(createIdempotencyKey('garcom'));
      setMesaViewTab('comanda');
    } catch (err) {
      notify('error', 'Falha ao enviar pedido', err instanceof Error ? err.message : String(err));
    } finally {
      setSendingOrder(false);
    }
  };

  const handleMarkDelivered = async (itemId: string) => {
    try {
      await apiRequest(`/api/itens-pedido/${itemId}/status`, {
        method: 'PATCH',
        body: { statusPreparo: 'entregue' },
      });
      notify('success', 'Item marcado como entregue');
    } catch (err) {
      notify('error', 'Erro ao atualizar item', err instanceof Error ? err.message : String(err));
    }
  };

  const handleRequestBill = async () => {
    if (!activeComanda) return;
    try {
      await apiRequest(`/api/comandas/${activeComanda.id}/solicitar-conta`, {
        method: 'POST',
        body: { imprimirPreConta: true },
      });
      notify(
        'success',
        `Pré-conta da Comanda #${formatComandaNumber(activeComanda.numero)} solicitada!`,
        `${activeComanda.clienteNome || 'Cliente'} marcada como aguardando pagamento e enviada ao Caixa.`
      );
    } catch (err) {
      notify('error', 'Erro ao solicitar conta', err instanceof Error ? err.message : String(err));
    }
  };

  const handleCancelItem = async () => {
    if (!cancelingItem || !cancelReason.trim() || cancelingBusy) return;
    setCancelingBusy(true);
    try {
      await apiRequest(`/api/itens-pedido/${cancelingItem.id}/cancelar`, {
        method: 'POST',
        body: { motivo: cancelReason.trim() },
      });
      notify('info', 'Item cancelado', 'Setor de produção notificado e auditoria registrada.');
      setCancelingItem(null);
      setCancelReason('');
    } catch (err) {
      notify('error', 'Cancelamento bloqueado', err instanceof Error ? err.message : String(err));
    } finally {
      setCancelingBusy(false);
    }
  };

  const handleAttendCall = async (id: string) => {
    try {
      await apiRequest(`/api/solicitacoes/${id}/atender`, { method: 'PATCH' });
      notify('success', 'Chamado atendido');
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    }
  };

  const round2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100;

  const getCloseTargetTotal = (scope: 'comanda' | 'mesa') => {
    if (!activeComanda) return 0;
    const effectiveScope = selectedMesa && selectedMesaComandas.length > 1 ? scope : 'comanda';
    const targetComandas = effectiveScope === 'mesa' && selectedMesa ? selectedMesaComandas : [activeComanda];
    return Math.max(
      0,
      round2(targetComandas.reduce((acc, c) => acc + Math.max(0, (c.total || 0) - (c.valorPago || 0)), 0))
    );
  };

  const buildSplitLines = (totalTarget: number, count: number, clienteNome?: string | null) => {
    const safeCount = Math.max(1, Math.min(20, Math.floor(count) || 1));
    const totalCents = Math.max(0, Math.round(totalTarget * 100));
    const baseCents = Math.floor(totalCents / safeCount);
    const remCents = totalCents - baseCents * safeCount;
    return Array.from({ length: safeCount }, (_, i) => {
      const val = (baseCents + (i < remCents ? 1 : 0)) / 100;
      return {
        id: `gp-${i + 1}-${Date.now()}`,
        pagadorLabel: safeCount === 1 ? clienteNome || 'Pagamento único' : `Pessoa ${i + 1}`,
        formaPagamento: 'pix' as FormaPagamento,
        valor: val,
        valorRecebido: val,
        pago: false,
      };
    });
  };

  const openWaiterCloseModal = (scope: 'comanda' | 'mesa') => {
    if (!activeComanda) return;
    const effectiveScope = selectedMesa && selectedMesaComandas.length > 1 ? scope : 'comanda';
    const totalPendente = getCloseTargetTotal(effectiveScope);
    setCloseScope(effectiveScope);
    setSplitPeopleCount(1);
    setClosePayments(
      buildSplitLines(
        totalPendente,
        1,
        effectiveScope === 'comanda' ? activeComanda.clienteNome : null
      )
    );
    setCloseObs('');
    setCloseModalOpen(true);
  };

  const handleChangeSplitCount = (nextCount: number) => {
    const clamped = Math.max(1, Math.min(20, Math.floor(nextCount) || 1));
    const totalPendente = getCloseTargetTotal(closeScope);
    setSplitPeopleCount(clamped);
    setClosePayments(
      buildSplitLines(
        totalPendente,
        clamped,
        closeScope === 'comanda' ? activeComanda?.clienteNome : null
      )
    );
  };

  const handleUpdateCloseLineValue = (idx: number, rawVal: number) => {
    const totalPendente = getCloseTargetTotal(closeScope);
    const editedVal = Math.max(0, round2(rawVal));

    setClosePayments((prev) => {
      const fixedOtherPaid = prev.reduce(
        (acc, p, i) => (i !== idx && p.pago ? round2(acc + p.valor) : acc),
        0
      );
      const remainingForUnpaid = Math.max(0, round2(totalPendente - fixedOtherPaid - editedVal));
      const otherUnpaidIndices = prev
        .map((p, i) => ({ p, i }))
        .filter(({ p, i }) => i !== idx && !p.pago)
        .map(({ i }) => i);

      const remCents = Math.round(remainingForUnpaid * 100);
      const n = otherUnpaidIndices.length;
      const baseCents = n > 0 ? Math.floor(remCents / n) : 0;
      const extraCents = n > 0 ? remCents - baseCents * n : 0;

      return prev.map((line, i) => {
        if (i === idx) {
          return {
            ...line,
            valor: editedVal,
            valorRecebido: line.formaPagamento === 'dinheiro' ? Math.max(editedVal, line.valorRecebido) : editedVal,
          };
        }
        const pos = otherUnpaidIndices.indexOf(i);
        if (pos !== -1) {
          const share = (baseCents + (pos < extraCents ? 1 : 0)) / 100;
          return {
            ...line,
            valor: share,
            valorRecebido: line.formaPagamento === 'dinheiro' ? Math.max(share, share) : share,
          };
        }
        return line;
      });
    });
  };

  const handleWaiterCloseSubmit = async () => {
    if (!activeComanda || closingBusy) return;
    const targetComandas =
      closeScope === 'mesa' && selectedMesa && selectedMesaComandas.length > 1
        ? selectedMesaComandas
        : [activeComanda];
    const totalPendente = getCloseTargetTotal(closeScope);
    const validPags = closePayments.filter((p) => Number(p.valor) > 0);
    if (validPags.length === 0) {
      notify('error', 'Informe o pagamento', 'Digite o valor recebido e a forma de pagamento.');
      return;
    }

    if (closePayments.length > 1) {
      const paidSum = round2(closePayments.filter((p) => p.pago).reduce((acc, p) => acc + Number(p.valor || 0), 0));
      const missing = round2(totalPendente - paidSum);
      if (missing > 0.01) {
        notify(
          'warning',
          `Ainda falta receber ${formatBRL(missing)}`,
          'Marque cada pessoa como "Pago" conforme for recebendo até zerar a conta.'
        );
        return;
      }
    }

    setClosingBusy(true);
    try {
      await apiRequest('/api/garcom/fechar-conta', {
        method: 'POST',
        body: {
          comandaIds: targetComandas.map((c) => c.id),
          escopo: closeScope,
          pagamentos: validPags.map((p) => ({
            pagadorLabel: p.pagadorLabel,
            formaPagamento: p.formaPagamento,
            valor: Number(p.valor),
            valorRecebido: Number(p.valorRecebido || p.valor),
          })),
          observacao: closeObs.trim(),
        },
      });
      notify(
        'success',
        closeScope === 'mesa'
          ? `Mesa ${selectedMesa?.numero || ''} fechada e enviada ao Caixa!`
          : `Comanda #${formatComandaNumber(activeComanda.numero)}${activeComanda.clienteNome ? ` (${activeComanda.clienteNome})` : ''} fechada e enviada ao Caixa!`,
        'O Caixa recebeu o aviso para conferir o valor/pagamento e dar baixa no sistema.'
      );
      setCloseModalOpen(false);
    } catch (err) {
      notify('error', 'Erro ao fechar conta', err instanceof Error ? err.message : String(err));
    } finally {
      setClosingBusy(false);
    }
  };

  // =========================================================================
  // VIEW B: INSIDE A SELECTED TABLE OR STANDALONE COMANDA INDIVIDUAL
  // =========================================================================
  if (activeComanda) {
    const tableCombinedTotal = selectedMesa
      ? selectedMesaComandas.reduce((acc, c) => acc + (c.total || 0), 0)
      : activeComanda.total;

    return (
      <div className="mx-auto max-w-5xl space-y-4 pb-24">
        {/* Table / Comanda Header (sticky apenas em telas maiores para não cobrir o conteúdo no celular) */}
        <div className="cp-card space-y-3.5 p-4 sm:sticky sm:top-14 sm:z-20 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <button
                onClick={() => {
                  setSelectedMesaId(null);
                  setSelectedComandaId(null);
                  setVerifiedComandaId(null);
                  setVerifiedComandaCode('');
                  setCart([]);
                }}
                className="mt-0.5 rounded-xl border border-stone-200 p-2 hover:bg-stone-100 dark:border-slate-700 dark:hover:bg-slate-800"
                aria-label="Voltar para mesas"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    {selectedMesa ? `Mesa ${selectedMesa.numero}` : 'Comanda Avulsa'}
                  </h2>
                  <span className="rounded-full bg-brand-600 px-2.5 py-0.5 font-mono text-xs font-extrabold text-white">
                    Comanda #{formatComandaNumber(activeComanda.numero)}
                  </span>
                </div>
                {activeComanda.clienteNome && (
                  <p className="mt-0.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                    {activeComanda.clienteNome}
                  </p>
                )}
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {activeComanda.clienteCpfMascarado ? `CPF ${activeComanda.clienteCpfMascarado} · ` : ''}
                  Comanda:{' '}
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {formatBRL(activeComanda.total)}
                  </strong>
                  {selectedMesa && selectedMesaComandas.length > 1 && (
                    <>
                      {' '}
                      · Mesa ({selectedMesaComandas.length} com.):{' '}
                      <strong className="font-mono text-slate-900 dark:text-white">
                        {formatBRL(tableCombinedTotal)}
                      </strong>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setMesaViewTab('cardapio')}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  mesaViewTab === 'cardapio'
                    ? 'bg-brand-600 text-white'
                    : 'bg-stone-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                + Lançar Pedido
              </button>
              <button
                onClick={() => setMesaViewTab('comanda')}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  mesaViewTab === 'comanda'
                    ? 'bg-brand-600 text-white'
                    : 'bg-stone-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Itens ({activeComandaItens.filter((i) => i.statusPreparo !== 'cancelado').length})
              </button>
              <button
                type="button"
                onClick={() => openWaiterCloseModal(selectedMesa ? 'mesa' : 'comanda')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <CreditCard className="h-3.5 w-3.5" />
                {selectedMesa ? 'Fechar Mesa' : 'Fechar Comanda'}
              </button>
            </div>
          </div>

          {activeComanda.fechamentoGarcom?.statusConferencia === 'pendente' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              <span>
                Conta fechada por {activeComanda.fechamentoGarcom.garcomNome} (
                {activeComanda.fechamentoGarcom.pagamentosInformados
                  .map((p) => `${FORMA_PAGAMENTO_LABELS[p.formaPagamento]} ${formatBRL(p.valor)}`)
                  .join(' + ')}
                ) — aguardando conferência e baixa do Caixa.
              </span>
            </div>
          )}

          {activeComanda.fechamentoGarcom?.statusConferencia === 'rejeitado' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200">
              <span>
                Fechamento devolvido pelo Caixa ({activeComanda.fechamentoGarcom.conferidoPor}):{' '}
                {activeComanda.fechamentoGarcom.motivoRejeicao || 'Confira o valor e forma de pagamento e envie novamente.'}
              </span>
            </div>
          )}

          {/* Barra de Comandas Individuais vinculadas à Mesa */}
          {selectedMesa && (
            <div className="space-y-1.5 border-t border-stone-200/80 pt-3 dark:border-slate-800">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Comandas na Mesa ({selectedMesaComandas.length})
              </span>
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                {selectedMesaComandas.map((com) => {
                  const isSelected = com.id === activeComanda.id;
                  const isVerified =
                    verifiedComandaId === com.id &&
                    parseComandaNumericCode(verifiedComandaCode) === Number(com.numero);
                  return (
                    <button
                      key={com.id}
                      type="button"
                      onClick={() => {
                        if (com.id !== activeComanda.id) {
                          if (cart.length > 0) setCart([]);
                          setSelectedComandaId(com.id);
                          setVerifiedComandaId(null);
                          setVerifiedComandaCode('');
                          setGateInputCode('');
                        }
                      }}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        isSelected
                          ? 'border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-950/40 dark:text-brand-200'
                          : 'border-stone-200 bg-white text-slate-700 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <span className="font-mono font-extrabold">#{formatComandaNumber(com.numero)}</span>
                      <span className="max-w-36 truncate">{com.clienteNome || 'Cliente'}</span>
                      <span className="font-mono text-[11px] opacity-75">({formatBRL(com.total)})</span>
                      {isVerified && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    const nextFree = suggestNextFreeComandaNumber(openSalaoComandas);
                    setLinkDrafts([createEmptyComandaDraft(nextFree)]);
                    setLinkModalMode('mesa_existente');
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-dashed border-brand-400 bg-brand-50/40 px-3 py-1.5 text-xs font-extrabold text-brand-700 hover:bg-brand-50 dark:border-brand-700 dark:bg-brand-950/20 dark:text-brand-300"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  + Nova Comanda
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Tab 1: Fast Menu Entry (gated by Comanda Number or QR Scan) */}
        {mesaViewTab === 'cardapio' && (
          <div className="space-y-4">
            {/* BLOQUEIO / CONFIRMAÇÃO OBRIGATÓRIA DO NÚMERO OU QR CODE DA COMANDA */}
            {!isCurrentComandaVerified ? (
              <div className="rounded-2xl border-2 border-amber-400 bg-amber-50/90 p-4 shadow-xs dark:border-amber-700 dark:bg-amber-950/30">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-extrabold leading-snug text-amber-950 dark:text-amber-200">
                      <QrCode className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
                      <span>Identifique a Comanda Individual antes de lançar o pedido</span>
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                      Digite o número do cartão do cliente
                      {selectedMesaComandas.length > 0
                        ? ` (nesta mesa: ${selectedMesaComandas
                            .map((c) => `#${formatComandaNumber(c.numero)}`)
                            .join(', ')})`
                        : ''}{' '}
                      ou escaneie o QR Code pela câmera.
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    verifyAndSelectComandaByCode(gateInputCode, true);
                  }}
                  className="mt-3 flex flex-wrap gap-2.5"
                >
                  <div className="relative min-w-[140px] flex-1">
                    <Hash className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      ref={gateInputRef}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={gateInputCode}
                      onChange={(e) => setGateInputCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Nº da comanda"
                      className="cp-input border-amber-300 bg-white pl-9 text-base font-extrabold dark:bg-slate-900"
                    />
                  </div>
                  <button type="submit" className="cp-btn-primary px-4">
                    Confirmar Nº
                  </button>
                  <button
                    type="button"
                    onClick={() => setScannerMode('order_gate')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-slate-800 dark:bg-white dark:text-slate-900"
                  >
                    <QrCode className="h-4 w-4" />
                    Escanear QR Code
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-emerald-300 bg-emerald-50/90 px-4 py-3 dark:border-emerald-800 dark:bg-emerald-950/30">
                <div className="flex items-center gap-2 text-xs font-extrabold leading-snug text-emerald-900 dark:text-emerald-200">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Comanda #{formatComandaNumber(activeComanda.numero)} confirmada ({activeComanda.clienteNome || 'Cliente'}) — pronta para lançar pedido!
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVerifiedComandaId(null);
                    setVerifiedComandaCode('');
                    setGateInputCode('');
                    setCart([]);
                  }}
                  className="rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300"
                >
                  Trocar Comanda / Ler Outro QR
                </button>
              </div>
            )}

            {/* Search bar */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar produto no cardápio..."
                className="cp-input pl-10 text-base"
              />
            </div>

            {/* Large touch category buttons */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button
                onClick={() => setSelectedCatId('todas')}
                className={`shrink-0 rounded-2xl px-4 py-2.5 text-sm font-bold transition ${
                  selectedCatId === 'todas'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'border border-stone-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                Todos
              </button>
              {categorias
                .filter((c) => c.ativa)
                .map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCatId(cat.id)}
                    className={`shrink-0 rounded-2xl px-4 py-2.5 text-sm font-bold transition ${
                      selectedCatId === cat.id
                        ? 'bg-brand-600 text-white shadow-sm'
                        : 'border border-stone-200 bg-white text-slate-700 hover:bg-stone-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {cat.nome}
                  </button>
                ))}
            </div>

            {/* Products Grid */}
            <div
              className={`grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 ${
                !isCurrentComandaVerified ? 'opacity-70' : ''
              }`}
            >
              {filteredProducts.map((prod) => {
                const setor = setoresMap.get(prod.setorId);
                const isBar = setor?.codigo === 'BAR';
                return (
                  <button
                    key={prod.id}
                    onClick={() => openProductModal(prod)}
                    disabled={!prod.disponivel}
                    className={`cp-card flex flex-col justify-between p-3.5 text-left transition active:scale-[0.98] ${
                      prod.disponivel
                        ? 'hover:border-brand-400 hover:shadow-elevated'
                        : 'cursor-not-allowed opacity-55'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {prod.fotoUrl && (
                        <img
                          src={prod.fotoUrl}
                          alt={prod.nome}
                          className="h-14 w-14 shrink-0 rounded-xl border border-stone-200/80 object-cover dark:border-slate-700"
                          referrerPolicy="no-referrer"
                          loading="lazy"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-bold leading-snug text-slate-900 sm:text-base dark:text-white">
                            {prod.nome}
                          </h3>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              isBar
                                ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300'
                                : 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-300'
                            }`}
                          >
                            {isBar ? <Wine className="h-3 w-3" /> : <ChefHat className="h-3 w-3" />}
                            {setor?.nome || 'Setor'}
                          </span>
                        </div>
                        {prod.descricao && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                            {prod.descricao}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-3.5 flex items-center justify-between">
                      <span className="font-mono text-base font-extrabold text-brand-600 dark:text-brand-400">
                        {prod.variacoes?.length > 0
                          ? `A partir de ${formatBRL(Math.min(...prod.variacoes.map((v) => v.preco)))}`
                          : formatBRL(prod.preco)}
                      </span>
                      {prod.disponivel ? (
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-400">
                          <Plus className="h-5 w-5" />
                        </span>
                      ) : (
                        <span className="rounded-lg bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                          Indisponível
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Tab 2: Active Comanda Individual Consumption History */}
        {mesaViewTab === 'comanda' && (
          <div className="space-y-4">
            <div className="cp-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-bold">
                    Comanda Individual #{formatComandaNumber(activeComanda.numero)}{' '}
                    {activeComanda.clienteNome ? `— ${activeComanda.clienteNome}` : ''}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeComanda.clienteCpfMascarado ? `CPF ${activeComanda.clienteCpfMascarado} · ` : ''}
                    Aberta às {formatTimeBR(activeComanda.abertaEm)} ({formatDuration(activeComanda.abertaEm)})
                  </p>
                </div>
                <button
                  onClick={handleRequestBill}
                  disabled={activeComanda.status === 'aguardando_pagamento'}
                  className="cp-btn-primary bg-amber-600 hover:bg-amber-700"
                >
                  <Receipt className="h-4 w-4" />
                  {activeComanda.status === 'aguardando_pagamento'
                    ? 'Pré-conta Solicitada'
                    : 'Fechar esta Comanda'}
                </button>
              </div>

              <div className="mt-4 space-y-2.5">
                {activeComandaItens.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    Nenhum item lançado nesta comanda individual ainda. Toque em <strong>+ Lançar Pedido</strong>.
                  </p>
                ) : (
                  activeComandaItens.map((item) => {
                    const statusMap: Record<string, { label: string; cls: string }> = {
                      novo: { label: 'Na fila', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
                      preparando: { label: 'Preparando', cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300' },
                      finalizando: { label: 'Finalizando', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
                      pronto: { label: 'PRONTO!', cls: 'bg-emerald-600 text-white' },
                      entregue: { label: 'Entregue', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' },
                      cancelado: { label: 'Cancelado', cls: 'bg-red-100 text-red-700 line-through dark:bg-red-900/40 dark:text-red-300' },
                    };
                    const st = statusMap[item.statusPreparo] || statusMap.novo;

                    return (
                      <div
                        key={item.id}
                        className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-3.5 ${
                          item.statusPreparo === 'cancelado'
                            ? 'border-red-200/60 bg-red-50/40 opacity-70 dark:border-red-900/40 dark:bg-red-950/20'
                            : item.statusPreparo === 'pronto'
                            ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/20'
                            : 'border-stone-200/80 dark:border-slate-800'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-400">
                              Ped #{item.pedidoNumero}
                            </span>
                            <span className="text-sm font-bold">
                              {item.quantidade}x {item.produtoNome}
                              {item.variacaoNome ? ` (${item.variacaoNome})` : ''}
                            </span>
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${st.cls}`}>
                              {st.label}
                            </span>
                            <span className="rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800">
                              {item.setorNome}
                            </span>
                          </div>
                          {item.adicionais?.length > 0 && (
                            <p className="mt-1 text-xs text-slate-500">
                              + {item.adicionais.map((a) => a.nome).join(', ')}
                            </p>
                          )}
                          {item.observacoes && (
                            <p className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                              Obs: {item.observacoes}
                            </p>
                          )}
                          {item.motivoCancelamento && (
                            <p className="mt-1 text-xs text-red-600">
                              Cancelado por {item.canceladoPorNome}: {item.motivoCancelamento}
                            </p>
                          )}
                          <p className="mt-1 text-[11px] text-slate-400">
                            Lançado por {item.garcomNome} às {formatTimeBR(item.criadoEm)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold">
                            {formatBRL(item.totalItem)}
                          </span>
                          {item.statusPreparo === 'pronto' && (
                            <button
                              onClick={() => handleMarkDelivered(item.id)}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                              Entregar
                            </button>
                          )}
                          {item.statusPreparo !== 'cancelado' && can('pedido_cancelar_enviado') && (
                            <button
                              onClick={() => setCancelingItem(item)}
                              title="Cancelar item (autorizado)"
                              className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="mt-5 space-y-1.5 border-t border-stone-200 pt-4 text-sm dark:border-slate-800">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal da Comanda #{formatComandaNumber(activeComanda.numero)}</span>
                  <span className="font-mono">{formatBRL(activeComanda.subtotal)}</span>
                </div>
                {activeComanda.taxaServicoAtiva && (
                  <div className="flex justify-between text-slate-500">
                    <span>Taxa de serviço</span>
                    <span className="font-mono">{formatBRL(activeComanda.taxaServico)}</span>
                  </div>
                )}
                {activeComanda.desconto > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Desconto</span>
                    <span className="font-mono">-{formatBRL(activeComanda.desconto)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1 text-base font-extrabold">
                  <span>Total Individual</span>
                  <span className="font-mono text-brand-600 dark:text-brand-400">
                    {formatBRL(activeComanda.total)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Sticky Floating Cart Bar */}
        {cart.length > 0 && (
          <div className="fixed bottom-16 left-4 right-4 z-30 mx-auto max-w-2xl lg:bottom-6">
            <button
              onClick={() => setCartOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-brand-600 px-5 py-4 text-white shadow-elevated transition hover:bg-brand-700 active:scale-[0.99]"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20 font-mono text-sm font-extrabold">
                  {cart.reduce((a, b) => a + b.quantidade, 0)}
                </span>
                <div className="text-left">
                  <p className="text-sm font-extrabold">
                    Enviar p/ Comanda #{formatComandaNumber(activeComanda.numero)} ({activeComanda.clienteNome || 'Cliente'})
                  </p>
                  <p className="text-[11px] text-white/85">
                    {cartSectorSummary.map(([s, q]) => `${s}: ${q}`).join(' · ')}
                  </p>
                </div>
              </div>
              <span className="font-mono text-base font-extrabold">{formatBRL(cartTotal)}</span>
            </button>
          </div>
        )}

        {/* Product Customization Modal */}
        {customizingProd && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4">
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-[#181B1F]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700 dark:bg-brand-900/30 dark:text-brand-300">
                    Comanda #{formatComandaNumber(activeComanda.numero)} · Setor: {setoresMap.get(customizingProd.setorId)?.nome}
                  </span>
                  <h3 className="mt-1 text-lg font-extrabold">{customizingProd.nome}</h3>
                  {customizingProd.descricao && (
                    <p className="mt-0.5 text-xs text-slate-500">{customizingProd.descricao}</p>
                  )}
                </div>
                <button
                  onClick={() => setCustomizingProd(null)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Variations */}
              {customizingProd.variacoes?.length > 0 && (
                <div className="mt-5">
                  <p className="cp-label">Tamanho / Variação (Obrigatório)</p>
                  <div className="grid gap-2">
                    {customizingProd.variacoes.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setCustomVarId(v.id)}
                        className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                          customVarId === v.id
                            ? 'border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-900/30 dark:text-brand-200'
                            : 'border-stone-200 dark:border-slate-700'
                        }`}
                      >
                        <span>{v.nome}</span>
                        <span className="font-mono font-bold">{formatBRL(v.preco)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Addition Groups */}
              {(customizingProd.gruposAdicionais || []).map((grp) => (
                <div key={grp.id} className="mt-5">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      {grp.nome}
                    </p>
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-slate-500 dark:bg-slate-800">
                      {grp.obrigatorio ? 'Obrigatório' : 'Opcional'} · máx {grp.max || '∞'}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {grp.opcoes.map((op) => {
                      const active = customAdicionais.includes(op.id);
                      return (
                        <button
                          key={op.id}
                          type="button"
                          onClick={() => toggleAdicional(grp.id, op.id, grp.max)}
                          className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm transition ${
                            active
                              ? 'border-brand-600 bg-brand-50 font-bold text-brand-800 dark:bg-brand-900/30 dark:text-brand-200'
                              : 'border-stone-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <span>{op.nome}</span>
                          <span className="font-mono text-xs font-semibold">
                            {op.preco > 0 ? `+ ${formatBRL(op.preco)}` : 'Grátis'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Quick notes & free notes */}
              <div className="mt-5">
                <p className="cp-label">Observações / Remoções</p>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {QUICK_NOTES.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() =>
                        setCustomObs((prev) =>
                          prev.includes(chip) ? prev : prev ? `${prev}, ${chip}` : chip
                        )
                      }
                      className="rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={customObs}
                  onChange={(e) => setCustomObs(e.target.value)}
                  placeholder="Ex: Sem cebola, molho à parte, bem gelada..."
                  className="cp-input"
                />
              </div>

              {/* Quantity & Add CTA */}
              <div className="mt-6 flex items-center gap-3">
                <div className="flex items-center gap-2 rounded-xl border border-stone-200 p-1 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setCustomQty((q) => Math.max(1, q - 1))}
                    className="rounded-lg p-2 hover:bg-stone-100 dark:hover:bg-slate-800"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-8 text-center font-mono text-base font-bold">{customQty}</span>
                  <button
                    type="button"
                    onClick={() => setCustomQty((q) => Math.min(99, q + 1))}
                    className="rounded-lg p-2 hover:bg-stone-100 dark:hover:bg-slate-800"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="cp-btn-primary flex-1 py-3.5 text-base"
                >
                  Adicionar · {formatBRL(customUnitPrice * customQty)}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Cart Review & Send Drawer */}
        {cartOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4">
            <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-[#181B1F]">
              <div className="flex items-center justify-between border-b border-stone-200 pb-3 dark:border-slate-800">
                <div>
                  <h3 className="text-lg font-extrabold">
                    Comanda #{formatComandaNumber(activeComanda.numero)} — {activeComanda.clienteNome || 'Cliente'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {selectedMesa ? `Mesa ${selectedMesa.numero} · ` : 'Comanda Avulsa · '}
                    Separação automática por setor ao enviar
                  </p>
                </div>
                <button
                  onClick={() => setCartOpen(false)}
                  className="rounded-xl p-2 text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Automatic sector routing preview */}
              <div className="mt-3 flex flex-wrap gap-2">
                {cartSectorSummary.map(([setorNome, qtd]) => (
                  <span
                    key={setorNome}
                    className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-brand-600" />
                    Impressão {setorNome}: {qtd} {qtd === 1 ? 'item' : 'itens'}
                  </span>
                ))}
              </div>

              <div className="mt-4 space-y-2.5">
                {cart.map((item) => (
                  <div
                    key={item.localId}
                    className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 p-3 dark:border-slate-800"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">
                        {item.quantidade}x {item.produto.nome}
                        {item.variacaoNome ? ` (${item.variacaoNome})` : ''}
                      </p>
                      <p className="text-[11px] font-semibold text-brand-600">
                        Setor: {setoresMap.get(item.produto.setorId)?.nome}
                      </p>
                      {item.adicionaisResumo.length > 0 && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          + {item.adicionaisResumo.map((a) => a.nome).join(', ')}
                        </p>
                      )}
                      {item.observacoes && (
                        <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-400">
                          Obs: {item.observacoes}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm font-bold">
                        {formatBRL(item.precoUnitario * item.quantidade)}
                      </p>
                      <button
                        onClick={() => setCart((prev) => prev.filter((c) => c.localId !== item.localId))}
                        className="mt-1 text-xs font-semibold text-red-600 hover:underline"
                      >
                        Remover
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-stone-200 pt-4 dark:border-slate-800">
                <span className="text-sm font-bold text-slate-500">Total deste pedido</span>
                <span className="font-mono text-xl font-extrabold text-brand-600">
                  {formatBRL(cartTotal)}
                </span>
              </div>

              <button
                id="btn-enviar-pedido"
                onClick={handleSendOrder}
                disabled={sendingOrder || cart.length === 0 || !isCurrentComandaVerified}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 py-4 text-base font-extrabold uppercase tracking-wide text-white shadow-elevated transition hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60"
              >
                <Send className="h-5 w-5" />
                {sendingOrder
                  ? 'Enviando e Roteando...'
                  : `ENVIAR PEDIDO · COMANDA #${formatComandaNumber(activeComanda.numero)}`}
              </button>
            </div>
          </div>
        )}

        {/* Modal de Vincular Nova Comanda na Mesa */}
        {linkModalMode === 'mesa_existente' && selectedMesa && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4">
            <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-[#181B1F]">
              <div className="flex items-center justify-between border-b border-stone-200 pb-3 dark:border-slate-800">
                <div>
                  <h3 className="text-lg font-extrabold">
                    Vincular Nova Comanda — Mesa {selectedMesa.numero}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Cadastre ou anexe mais uma Comanda Individual nesta mesa
                  </p>
                </div>
                <button
                  onClick={() => setLinkModalMode('closed')}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4">
                <ComandaIndividualEntryList
                  entries={linkDrafts}
                  onChange={setLinkDrafts}
                  activeComandas={openSalaoComandas}
                  allowMultiple
                  allowAttachAvulsa
                />
              </div>

              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setLinkModalMode('closed')}
                  className="cp-btn-secondary flex-1 py-3"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSaveLinkedOrAvulsaComandas}
                  disabled={linkingBusy}
                  className="cp-btn-primary flex-1 py-3"
                >
                  <UserPlus className="h-4 w-4" />
                  {linkingBusy ? 'Vinculando...' : 'Vincular na Mesa'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Authorized Cancellation Modal */}
        {cancelingItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-[#181B1F]">
              <h3 className="text-base font-extrabold text-red-600">Cancelar Item Enviado</h3>
              <p className="mt-1 text-xs text-slate-500">
                {cancelingItem.quantidade}x {cancelingItem.produtoNome} — Mesa {cancelingItem.mesaNumero}. O setor{' '}
                <strong>{cancelingItem.setorNome}</strong> será comunicado automaticamente.
              </p>
              <div className="mt-4">
                <label className="cp-label">Motivo obrigatório do cancelamento</label>
                <textarea
                  rows={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Ex: Cliente desistiu antes do preparo / erro de lançamento"
                  className="cp-input"
                />
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <button onClick={() => setCancelingItem(null)} className="cp-btn-secondary">
                  Voltar
                </button>
                <button
                  onClick={handleCancelItem}
                  disabled={cancelingBusy || cancelReason.trim().length < 3}
                  className="cp-btn-danger"
                >
                  {cancelingBusy ? 'Cancelando...' : 'Confirmar Cancelamento'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Garçom Fechar Mesa / Comanda e Informar Pagamento ao Caixa */}
        {closeModalOpen && (() => {
          const totalTarget = getCloseTargetTotal(closeScope);
          const paidSum = round2(
            closePayments.filter((p) => p.pago).reduce((acc, p) => acc + (Number(p.valor) || 0), 0)
          );
          const faltaReceber = Math.max(0, round2(totalTarget - paidSum));
          const isSplit = closePayments.length > 1;
          const allPaidOrSingle = !isSplit || faltaReceber <= 0.01;

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4">
              <div className="my-auto w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl dark:bg-[#181B1F]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {closeScope === 'mesa' && selectedMesa
                        ? `Fechar Mesa ${selectedMesa.numero} (${selectedMesaComandas.length} comandas)`
                        : `Fechar Comanda #${formatComandaNumber(activeComanda.numero)}${
                            activeComanda.clienteNome ? ` — ${activeComanda.clienteNome}` : ''
                          }`}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Receba da mesa/cliente e confirme para enviar ao Caixa conferir e dar baixa.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCloseModalOpen(false)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Confirmação clara da Comanda & Nome do Cliente */}
                <div className="mt-3 rounded-xl border border-brand-200 bg-brand-50/80 px-3.5 py-2.5 text-xs dark:border-brand-900/50 dark:bg-brand-950/30">
                  {closeScope === 'comanda' ? (
                    <p className="font-bold text-brand-900 dark:text-brand-200">
                      Confirmar fechamento da Comanda{' '}
                      <span className="font-mono font-extrabold">
                        #{formatComandaNumber(activeComanda.numero)}
                      </span>{' '}
                      {activeComanda.clienteNome ? (
                        <>
                          de <span className="underline">{activeComanda.clienteNome}</span>?
                        </>
                      ) : (
                        '(sem nome cadastrado)?'
                      )}
                    </p>
                  ) : (
                    <div className="space-y-1 text-brand-900 dark:text-brand-200">
                      <p className="font-bold">
                        Fechando todas as comandas da Mesa {selectedMesa?.numero}:
                      </p>
                      <p className="text-[11px]">
                        {selectedMesaComandas
                          .map(
                            (c) =>
                              `#${formatComandaNumber(c.numero)} ${c.clienteNome || 'Cliente'} (${formatBRL(
                                Math.max(0, (c.total || 0) - (c.valorPago || 0))
                              )})`
                          )
                          .join(' · ')}
                      </p>
                    </div>
                  )}
                </div>

                {selectedMesa && selectedMesaComandas.length > 1 && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openWaiterCloseModal('comanda')}
                      className={`rounded-xl border p-2.5 text-left text-xs font-bold transition ${
                        closeScope === 'comanda'
                          ? 'border-brand-600 bg-brand-50 text-brand-800 dark:border-brand-500 dark:bg-brand-950/30 dark:text-brand-200'
                          : 'border-stone-200 bg-stone-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300'
                      }`}
                    >
                      <p className="truncate">
                        Só #{formatComandaNumber(activeComanda.numero)}{' '}
                        {activeComanda.clienteNome ? `(${activeComanda.clienteNome})` : ''}
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-extrabold">
                        {formatBRL(Math.max(0, (activeComanda.total || 0) - (activeComanda.valorPago || 0)))}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => openWaiterCloseModal('mesa')}
                      className={`rounded-xl border p-2.5 text-left text-xs font-bold transition ${
                        closeScope === 'mesa'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/30 dark:text-emerald-200'
                          : 'border-stone-200 bg-stone-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300'
                      }`}
                    >
                      <p>Mesa inteira ({selectedMesaComandas.length} com.)</p>
                      <p className="mt-0.5 font-mono text-sm font-extrabold">
                        {formatBRL(
                          selectedMesaComandas.reduce(
                            (acc, c) => acc + Math.max(0, (c.total || 0) - (c.valorPago || 0)),
                            0
                          )
                        )}
                      </p>
                    </button>
                  </div>
                )}

                {/* Divisão por Pessoas */}
                <div className="mt-4 rounded-xl border border-stone-200 bg-stone-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                        Dividir entre quantas pessoas?
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Se alguém pagar um valor diferente, o sistema recalcula o restante automaticamente.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleChangeSplitCount(splitPeopleCount - 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-300 bg-white text-sm font-extrabold hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={splitPeopleCount}
                        onChange={(e) => handleChangeSplitCount(Number(e.target.value))}
                        className="cp-input h-8 w-14 py-1 text-center font-mono text-sm font-extrabold"
                      />
                      <button
                        type="button"
                        onClick={() => handleChangeSplitCount(splitPeopleCount + 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-300 bg-white text-sm font-extrabold hover:bg-stone-100 dark:border-slate-700 dark:bg-slate-800"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => handleChangeSplitCount(n)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                          splitPeopleCount === n
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                            : 'bg-white text-slate-600 hover:bg-stone-200 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {n === 1 ? 'Sem divisão (1x)' : `${n} pessoas`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Resumo de Abatimento Progressivo */}
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-stone-100 p-2 dark:bg-slate-800/70">
                    <p className="text-[10px] font-bold uppercase text-slate-500">Total da Conta</p>
                    <p className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                      {formatBRL(totalTarget)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-2 dark:bg-emerald-950/30">
                    <p className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                      Já Recebido
                    </p>
                    <p className="font-mono text-sm font-extrabold text-emerald-700 dark:text-emerald-300">
                      {formatBRL(paidSum)}
                    </p>
                  </div>
                  <div
                    className={`rounded-xl p-2 ${
                      faltaReceber <= 0.01
                        ? 'bg-emerald-100 dark:bg-emerald-900/40'
                        : 'bg-amber-50 dark:bg-amber-950/30'
                    }`}
                  >
                    <p
                      className={`text-[10px] font-bold uppercase ${
                        faltaReceber <= 0.01
                          ? 'text-emerald-800 dark:text-emerald-200'
                          : 'text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {faltaReceber <= 0.01 ? 'Conta Zerada!' : 'Falta Receber'}
                    </p>
                    <p
                      className={`font-mono text-sm font-extrabold ${
                        faltaReceber <= 0.01
                          ? 'text-emerald-800 dark:text-emerald-200'
                          : 'text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {formatBRL(faltaReceber)}
                    </p>
                  </div>
                </div>

                {/* Lista de Pagadores / Formas de Pagamento */}
                <div className="mt-3 max-h-[38vh] space-y-2 overflow-y-auto pr-0.5">
                  {closePayments.map((line, idx) => (
                    <div
                      key={line.id}
                      className={`rounded-xl border p-2.5 transition ${
                        line.pago
                          ? 'border-emerald-400 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/25'
                          : 'border-stone-200 bg-stone-50/70 dark:border-slate-800 dark:bg-slate-900/50'
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <input
                          value={line.pagadorLabel}
                          onChange={(e) => {
                            const next = [...closePayments];
                            next[idx] = { ...line, pagadorLabel: e.target.value };
                            setClosePayments(next);
                          }}
                          className="w-40 rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 text-xs font-extrabold text-slate-900 focus:border-stone-300 focus:bg-white dark:text-white dark:focus:bg-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...closePayments];
                            next[idx] = { ...line, pago: !line.pago };
                            setClosePayments(next);
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-extrabold transition ${
                            line.pago
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'border border-emerald-600 bg-white text-emerald-700 hover:bg-emerald-50 dark:bg-slate-800 dark:text-emerald-300'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {line.pago ? 'Pago ✓ (Desfazer)' : 'Marcar Pago'}
                        </button>
                      </div>

                      <div className="grid grid-cols-12 items-end gap-2">
                        <div className={line.formaPagamento === 'dinheiro' ? 'col-span-5' : 'col-span-6'}>
                          <label className="text-[10px] font-bold uppercase text-slate-500">Forma</label>
                          <select
                            value={line.formaPagamento}
                            onChange={(e) => {
                              const next = [...closePayments];
                              next[idx] = { ...line, formaPagamento: e.target.value as FormaPagamento };
                              setClosePayments(next);
                            }}
                            className="cp-input py-1.5 text-xs"
                          >
                            {(Object.keys(FORMA_PAGAMENTO_LABELS) as FormaPagamento[]).map((fp) => (
                              <option key={fp} value={fp}>
                                {FORMA_PAGAMENTO_LABELS[fp]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className={line.formaPagamento === 'dinheiro' ? 'col-span-4' : 'col-span-6'}>
                          <label className="text-[10px] font-bold uppercase text-slate-500">Valor (R$)</label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            disabled={line.pago}
                            value={line.valor}
                            onChange={(e) => handleUpdateCloseLineValue(idx, Number(e.target.value))}
                            className="cp-input py-1.5 font-mono text-xs disabled:opacity-75"
                          />
                        </div>
                        {line.formaPagamento === 'dinheiro' && (
                          <div className="col-span-3">
                            <label className="text-[10px] font-bold uppercase text-slate-500">Recebido</label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={line.valorRecebido}
                              onChange={(e) => {
                                const next = [...closePayments];
                                next[idx] = { ...line, valorRecebido: Number(e.target.value) };
                                setClosePayments(next);
                              }}
                              className="cp-input py-1.5 font-mono text-xs"
                            />
                          </div>
                        )}
                      </div>

                      {line.formaPagamento === 'dinheiro' && line.valorRecebido > line.valor && (
                        <p className="mt-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                          Troco a devolver: {formatBRL(line.valorRecebido - line.valor)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-3">
                  <label className="cp-label">Observação para o Caixa (opcional)</label>
                  <input
                    value={closeObs}
                    onChange={(e) => setCloseObs(e.target.value)}
                    placeholder="Ex: Mariah pagou R$ 70 no PIX e o restante em dinheiro"
                    className="cp-input text-xs"
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCloseModalOpen(false)}
                    className="cp-btn-secondary"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleWaiterCloseSubmit}
                    disabled={closingBusy || !allPaidOrSingle}
                    className="cp-btn-primary bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {closingBusy
                      ? 'Enviando ao Caixa...'
                      : !allPaidOrSingle
                      ? `Falta receber ${formatBRL(faltaReceber)}`
                      : 'Enviar Fechamento ao Caixa'}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        <QrComandaScannerModal
          open={scannerMode === 'order_gate'}
          title="Confirmar Comanda para Lançar Pedido"
          subtitle="Aponte a câmera para o QR Code da Comanda Individual do cliente"
          onClose={() => setScannerMode('closed')}
          onDetected={(_num, rawCode) => {
            setScannerMode('closed');
            verifyAndSelectComandaByCode(rawCode, true);
          }}
        />
      </div>
    );
  }

  // =========================================================================
  // VIEW A: WAITER HOME (QUICK COMANDA SCAN, TABLES, READY ORDERS & CALLS)
  // =========================================================================
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      {/* Waiter greeting card */}
      <div className="cp-card flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
        <div className="flex items-center gap-3.5">
          {staffUser?.fotoUrl ? (
            <img
              src={staffUser.fotoUrl}
              alt={staffUser.nome}
              className="h-12 w-12 rounded-2xl object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-lg font-extrabold text-white">
              {(staffUser?.nome || 'G').charAt(0).toUpperCase()}
            </div>
          )}
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
              Olá, {staffUser?.nome?.split(' ')[0]}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Escaneie o QR Code / Nº da Comanda Individual ou toque em uma mesa para iniciar
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-emerald-50 px-3.5 py-2 text-center dark:bg-emerald-900/30">
            <p className="font-mono text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
              {mesas.filter((m) => m.status === 'disponivel').length}
            </p>
            <p className="text-[10px] font-bold uppercase text-emerald-700/80 dark:text-emerald-300/80">
              Livres
            </p>
          </div>
          <div className="rounded-xl bg-brand-50 px-3.5 py-2 text-center dark:bg-brand-900/30">
            <p className="font-mono text-lg font-extrabold text-brand-700 dark:text-brand-300">
              {openSalaoComandas.length}
            </p>
            <p className="text-[10px] font-bold uppercase text-brand-700/80 dark:text-brand-300/80">
              Comandas
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 px-3.5 py-2 text-center dark:bg-amber-900/30">
            <p className="font-mono text-lg font-extrabold text-amber-700 dark:text-amber-300">
              {readyItens.length}
            </p>
            <p className="text-[10px] font-bold uppercase text-amber-700/80 dark:text-amber-300/80">
              Prontos
            </p>
          </div>
        </div>
      </div>

      {/* BARRA DE ATENDIMENTO DIRETO POR COMANDA INDIVIDUAL (Nº OU QR CODE) */}
      <div className="cp-card border-brand-200 bg-gradient-to-r from-brand-50/70 via-white to-stone-50 p-4 dark:border-brand-900/40 dark:from-brand-950/25 dark:via-[#16191D] dark:to-[#16191D]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
              <QrCode className="h-4 w-4 text-brand-600" />
              Lançar Pedido por Comanda Individual
            </h3>
            <p className="text-[11px] text-slate-500">
              Digite o número da comanda ou escaneie o QR Code para ir direto ao lançamento de produtos
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const nextFree = suggestNextFreeComandaNumber(openSalaoComandas);
              setLinkDrafts([createEmptyComandaDraft(nextFree)]);
              setLinkModalMode('avulsa');
            }}
            className="cp-btn-secondary py-1.5 text-xs font-bold"
          >
            <UserPlus className="h-3.5 w-3.5 text-brand-600" />
            + Abrir Comanda Avulsa (Balcão)
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            verifyAndSelectComandaByCode(homeQuickCode, false);
            setHomeQuickCode('');
          }}
          className="mt-3 flex flex-wrap gap-2"
        >
          <div className="relative min-w-[160px] flex-1">
            <Hash className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={homeQuickCode}
              onChange={(e) => setHomeQuickCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Nº da comanda"
              className="cp-input pl-9 text-base font-extrabold"
            />
          </div>
          <button type="submit" className="cp-btn-primary px-4">
            Acessar Comanda
          </button>
          <button
            type="button"
            onClick={() => setScannerMode('home_quick')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-slate-800 dark:bg-white dark:text-slate-900"
          >
            <QrCode className="h-4 w-4" />
            Escanear QR
          </button>
        </form>

        {/* Lista rápida de Comandas Avulsas abertas (sem mesa) */}
        {openAvulsaComandas.length > 0 && (
          <div className="mt-3 flex items-center gap-2 overflow-x-auto border-t border-stone-200/80 pt-2.5 dark:border-slate-800">
            <span className="shrink-0 text-[11px] font-bold text-slate-500">Comandas Avulsas:</span>
            {openAvulsaComandas.map((av) => (
              <button
                key={av.id}
                type="button"
                onClick={() => {
                  setSelectedMesaId(null);
                  setSelectedComandaId(av.id);
                  setVerifiedComandaId(null);
                  setVerifiedComandaCode('');
                  setMesaViewTab('cardapio');
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:border-brand-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <span className="font-mono font-extrabold text-brand-600">
                  #{formatComandaNumber(av.numero)}
                </span>
                <span>{av.clienteNome || 'Cliente'}</span>
                <span className="font-mono text-[11px] text-slate-400">{formatBRL(av.total)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Mobile Sound, Vibration & Wake Lock Control Bar (minimized by default) */}
      <div className="cp-card overflow-hidden">
        <button
          type="button"
          onClick={() => setAlertsBarExpanded((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition hover:bg-stone-50 dark:hover:bg-slate-800/40"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                alertPrefs.somAtivo || alertPrefs.vibracaoAtiva
                  ? 'bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-400'
                  : 'bg-stone-100 text-slate-400 dark:bg-slate-800'
              }`}
            >
              <BellRing className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                Alertas no Celular
              </p>
              <p className="truncate text-[10px] text-slate-500">
                {!audioUnlocked || notificationPerm === 'default'
                  ? 'Toque para ativar som e notificações'
                  : `${alertPrefs.somAtivo ? 'Som ativo' : 'Mudo'} · ${
                      alertPrefs.vibracaoAtiva ? 'Vibração ativa' : 'Sem vibração'
                    }`}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {(!audioUnlocked || notificationPerm === 'default') && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                Configurar
              </span>
            )}
            {alertsBarExpanded ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </div>
        </button>

        {alertsBarExpanded && (
          <div className="border-t border-stone-100 px-3.5 py-3 dark:border-slate-800">
            <p className="mb-2.5 text-[11px] text-slate-500">
              {!audioUnlocked || notificationPerm === 'default'
                ? 'Toque em "Ativar / Testar" no início do turno para liberar som e notificações no celular (chamados de mesa e pratos prontos).'
                : `Toque ${alertPrefs.somAtivo ? 'ativo' : 'mudo'} · Vibração ${
                    isVibrationSupported()
                      ? alertPrefs.vibracaoAtiva
                        ? 'ativa'
                        : 'pausada'
                      : 'via notificação do sistema'
                  }`}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => updateAlertPrefs({ somAtivo: !alertPrefs.somAtivo })}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                  alertPrefs.somAtivo
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : 'border-stone-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800'
                }`}
              >
                {alertPrefs.somAtivo ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                Som
              </button>

              <button
                type="button"
                onClick={() => updateAlertPrefs({ vibracaoAtiva: !alertPrefs.vibracaoAtiva })}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                  alertPrefs.vibracaoAtiva
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                    : 'border-stone-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800'
                }`}
                title={
                  isVibrationSupported()
                    ? 'Vibração direta no celular Android'
                    : 'No iPhone, a vibração ocorre pelas notificações do PWA instalado na Tela de Início'
                }
              >
                <Smartphone className="h-3.5 w-3.5" />
                Vibrar
              </button>

              <button
                type="button"
                onClick={() =>
                  updateAlertPrefs({ repetirEnquantoPendente: !alertPrefs.repetirEnquantoPendente })
                }
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                  alertPrefs.repetirEnquantoPendente
                    ? 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-300'
                    : 'border-stone-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800'
                }`}
                title="Repetir toque e vibração a cada 20s até que o chamado da mesa seja atendido"
              >
                <Repeat className="h-3.5 w-3.5" />
                Repetir 20s
              </button>

              <button
                type="button"
                onClick={enableAndTestAlerts}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-extrabold transition ${
                  !audioUnlocked || notificationPerm === 'default'
                    ? 'bg-brand-600 text-white shadow-sm hover:bg-brand-700'
                    : 'border border-stone-200 bg-stone-100 text-slate-800 hover:bg-stone-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <BellRing className="h-3.5 w-3.5" />
                {!audioUnlocked || notificationPerm === 'default' ? 'Ativar / Testar' : 'Testar Toque'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Ready orders banner — instant KDS sync */}
      {readyItens.length > 0 && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/30">
          <div className="mb-2.5 flex items-center gap-2 text-sm font-extrabold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="h-5 w-5" />
            Pedidos Prontos para Retirar ({readyItens.length})
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {readyItens.map((it) => (
              <div
                key={it.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-white p-3 shadow-xs dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {it.mesaNumero !== 'AVULSA' ? `Mesa ${it.mesaNumero}` : 'Avulsa'}
                    {it.comandaNumero ? ` · Comanda #${formatComandaNumber(it.comandaNumero)}` : ''} ·{' '}
                    {it.quantidade}x {it.produtoNome}
                  </p>
                  <p className="text-xs text-slate-500">
                    {it.clienteNome ? `${it.clienteNome} · ` : ''}
                    {it.setorNome} · Pronto às {formatTimeBR(it.prontoEm)}
                  </p>
                </div>
                <button
                  onClick={() => handleMarkDelivered(it.id)}
                  className="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  Entregue
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* KDS Alerts & QR Table Calls */}
      {(alertItens.length > 0 || pendingCalls.length > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {alertItens.map((it) => (
            <div
              key={it.id}
              className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs dark:border-amber-800 dark:bg-amber-950/30"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  Aviso {it.setorNome} — Mesa {it.mesaNumero}
                  {it.comandaNumero ? ` (Comanda #${formatComandaNumber(it.comandaNumero)})` : ''} · {it.produtoNome}
                </p>
                <p className="mt-0.5 text-amber-800 dark:text-amber-300">
                  {it.faltaInsumo ? 'Falta de produto/insumo reportada. ' : ''}
                  {it.esclarecimento || ''}
                </p>
              </div>
            </div>
          ))}
          {pendingCalls.map((call) => (
            <div
              key={call.id}
              className="flex items-center justify-between gap-3 rounded-2xl border-2 border-rose-400 bg-rose-50 p-4 text-xs shadow-sm dark:border-rose-700 dark:bg-rose-950/35"
            >
              <div className="flex items-start gap-2.5">
                <BellRing className="mt-0.5 h-5 w-5 shrink-0 animate-bounce text-rose-600 dark:text-rose-400" />
                <div>
                  <p className="text-sm font-extrabold text-rose-900 dark:text-rose-100">
                    Mesa {call.mesaNumero}{' '}
                    {call.tipo === 'pedir_conta'
                      ? '— Pediu a Conta'
                      : call.tipo === 'pedido_qr'
                      ? '— Pedido via QR'
                      : '— Chamando Garçom'}
                  </p>
                  <p className="mt-0.5 text-rose-800 dark:text-rose-200">{call.mensagem}</p>
                  <p className="mt-1 text-[10px] font-semibold text-rose-600/80 dark:text-rose-300/80">
                    Recebido às {formatTimeBR(call.criadoEm)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => handleAttendCall(call.id)}
                className="shrink-0 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-rose-700"
              >
                Atender Agora
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            ['todas', 'Todas as Mesas'],
            ['disponiveis', 'Disponíveis'],
            ['minhas', 'Minhas Mesas'],
            ['historico', 'Meus Atendimentos'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setHomeFilter(key)}
            className={`shrink-0 rounded-2xl px-4 py-2 text-sm font-bold transition ${
              homeFilter === key
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'border border-stone-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tables Grid or Waiter History */}
      {homeFilter === 'historico' ? (
        <div className="cp-card divide-y divide-stone-200 dark:divide-slate-800">
          {myHistoryComandas.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Você ainda não possui atendimentos registrados.
            </div>
          ) : (
            myHistoryComandas.map((c) => (
              <div key={c.id} className="flex items-center justify-between p-4">
                <div>
                  <p className="text-sm font-bold">
                    Comanda #{formatComandaNumber(c.numero)} {c.clienteNome ? `— ${c.clienteNome}` : ''} ·{' '}
                    {c.mesaNumero !== 'AVULSA' ? `Mesa ${c.mesaNumero}` : 'Avulsa'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Aberta {formatTimeBR(c.abertaEm)} · Status:{' '}
                    <span className="font-semibold uppercase">{c.status}</span>
                  </p>
                </div>
                <span className="font-mono text-sm font-extrabold">{formatBRL(c.total)}</span>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {visibleMesas.map((mesa) => {
            const mesaComs = comandasByMesaMap.get(mesa.id) || [];
            const totalMesa = mesaComs.reduce((acc, c) => acc + (c.total || 0), 0);
            const firstCom = mesaComs[0] || null;
            const statusStyle: Record<string, string> = {
              disponivel: 'border-emerald-300 bg-emerald-50/70 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/25',
              ocupada: 'border-red-300 bg-red-50/70 hover:bg-red-50 dark:border-red-800 dark:bg-red-950/25',
              pedido_andamento: 'border-blue-300 bg-blue-50/70 hover:bg-blue-50 dark:border-blue-800 dark:bg-blue-950/25',
              aguardando_pagamento: 'border-amber-300 bg-amber-50/70 hover:bg-amber-50 dark:border-amber-800 dark:bg-amber-950/25',
              indisponivel: 'border-slate-300 bg-slate-100 opacity-60',
            };
            const dotStyle: Record<string, string> = {
              disponivel: 'bg-emerald-500',
              ocupada: 'bg-red-500',
              pedido_andamento: 'bg-blue-500',
              aguardando_pagamento: 'bg-amber-500',
              indisponivel: 'bg-slate-400',
            };

            return (
              <button
                key={mesa.id}
                onClick={() => {
                  if (mesa.status === 'disponivel' && mesaComs.length === 0) {
                    prepareOpenMesaModal(mesa);
                  } else {
                    setSelectedMesaId(mesa.id);
                    setSelectedComandaId(mesaComs[0]?.id || null);
                    // Ao entrar pelo mapa da mesa, exige digitar o número ou escanear QR antes de lançar
                    setVerifiedComandaId(null);
                    setVerifiedComandaCode('');
                    setGateInputCode('');
                    setMesaViewTab('cardapio');
                    setBatchIdempotencyKey(createIdempotencyKey('garcom'));
                  }
                }}
                className={`flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition active:scale-[0.97] ${
                  statusStyle[mesa.status] || statusStyle.disponivel
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xl font-extrabold text-slate-900 dark:text-white">
                      {mesa.numero}
                    </span>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {ambientesMap.get(mesa.ambienteId) || 'Salão'}
                    </p>
                  </div>
                  <span className={`mt-1 h-3 w-3 rounded-full ${dotStyle[mesa.status]}`} />
                </div>

                {firstCom ? (
                  <div className="mt-3.5 space-y-1">
                    <p className="font-mono text-base font-extrabold text-slate-900 dark:text-white">
                      {formatBRL(totalMesa)}
                    </p>
                    <p className="truncate font-mono text-[11px] font-extrabold text-brand-700 dark:text-brand-300">
                      {mesaComs.map((c) => `#${formatComandaNumber(c.numero)}`).join(', ')}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3" /> {Math.max(mesa.pessoas || 0, mesaComs.length)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {formatDuration(mesa.abertaEm || firstCom.abertaEm)}
                      </span>
                    </div>
                    <p className="truncate text-[11px] font-semibold text-slate-500">
                      {mesaComs.length === 1
                        ? firstCom.clienteNome || firstCom.garcomNome
                        : `${mesaComs.length} comandas ativas`}
                    </p>
                  </div>
                ) : (
                  <div className="mt-5 flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <span>Disponível</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-normal text-slate-500">
                      <Utensils className="h-3 w-3" /> {mesa.capacidade} lug.
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Open Table Modal (Vincular 1 ou mais Comandas Individuais com CPF) */}
      {openModalMesa && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-[#181B1F]">
            <div className="flex items-start justify-between gap-3 border-b border-stone-200 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-xl font-extrabold">Abrir Mesa {openModalMesa.numero}</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {ambientesMap.get(openModalMesa.ambienteId)} · Vincule uma ou mais Comandas Individuais (CPF + telefone opcional)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenModalMesa(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              <ComandaIndividualEntryList
                entries={openComandaDrafts}
                onChange={(next) => {
                  setOpenComandaDrafts(next);
                  if (guestCount < next.length) setGuestCount(next.length);
                }}
                activeComandas={openSalaoComandas}
                allowMultiple
                allowAttachAvulsa
              />
            </div>

            <div className="mt-4 flex items-center justify-between rounded-2xl border border-stone-200 px-3.5 py-2.5 dark:border-slate-800">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Total de pessoas na mesa
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setGuestCount((n) => Math.max(openComandaDrafts.length, n - 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-stone-300 font-bold hover:bg-stone-100 dark:border-slate-700"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-6 text-center font-mono text-base font-extrabold">
                  {Math.max(guestCount, openComandaDrafts.length)}
                </span>
                <button
                  type="button"
                  onClick={() => setGuestCount((n) => Math.min(30, Math.max(openComandaDrafts.length, n) + 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-stone-300 font-bold hover:bg-stone-100 dark:border-slate-700"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <button onClick={() => setOpenModalMesa(null)} className="cp-btn-secondary flex-1 py-3">
                Cancelar
              </button>
              <button
                onClick={handleOpenMesa}
                disabled={openingTable}
                className="cp-btn-primary flex-1 py-3"
              >
                <ShoppingBag className="h-4 w-4" />
                {openingTable
                  ? 'Abrindo...'
                  : `Abrir Mesa (${openComandaDrafts.length} ${openComandaDrafts.length === 1 ? 'Comanda' : 'Comandas'})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Abrir Comanda Individual Avulsa (Balcão / Entrada) */}
      {linkModalMode === 'avulsa' && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl dark:bg-[#181B1F]">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-extrabold">Abrir Comanda Individual Avulsa</h3>
                <p className="text-xs text-slate-500">
                  Ideal para clientes no balcão/portaria (pode ser vinculada a uma mesa depois)
                </p>
              </div>
              <button
                onClick={() => setLinkModalMode('closed')}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              <ComandaIndividualEntryList
                entries={linkDrafts}
                onChange={setLinkDrafts}
                activeComandas={openSalaoComandas}
                allowMultiple={false}
                allowAttachAvulsa={false}
              />
            </div>

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setLinkModalMode('closed')}
                className="cp-btn-secondary flex-1 py-3"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveLinkedOrAvulsaComandas}
                disabled={linkingBusy}
                className="cp-btn-primary flex-1 py-3"
              >
                <ShoppingBag className="h-4 w-4" />
                {linkingBusy ? 'Abrindo...' : 'Abrir Comanda Avulsa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Scanner na Tela Inicial do Garçom */}
      <QrComandaScannerModal
        open={scannerMode === 'home_quick'}
        title="Escanear QR Code da Comanda Individual"
        subtitle="Aponte para o cartão do cliente para acessar a comanda e lançar pedidos"
        onClose={() => setScannerMode('closed')}
        onDetected={(_num, rawCode) => {
          setScannerMode('closed');
          verifyAndSelectComandaByCode(rawCode, false);
        }}
      />
    </div>
  );
}
