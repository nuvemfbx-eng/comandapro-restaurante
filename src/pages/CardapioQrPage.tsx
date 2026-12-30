import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  ExternalLink,
  Bell,
  Receipt,
  ArrowLeft,
  UtensilsCrossed,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Star,
  Camera,
  Palette,
  LayoutGrid,
  List,
  Smartphone,
  Copy,
  Save,
  Clock,
  Sparkles,
  Search,
  ShoppingBag,
  Plus,
  Minus,
  BookOpen,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest } from '../lib/api';
import { ImageUploadField } from '../components/ImageUploadField';
import { compressImageFile } from '../lib/imageUpload';
import {
  CardapioDigitalConfig,
  Categoria,
  Produto,
  formatBRL,
} from '../types/domain';
import { buildComandaQrPayload, formatComandaNumber } from '../lib/cpf';

const DEFAULT_DIGITAL_CFG: CardapioDigitalConfig = {
  ativo: true,
  tituloBoasVindas: 'Sabores preparados na hora para você',
  subtitulo: 'Explore nosso cardápio digital completo com fotos, ingredientes e opções de preparo.',
  bannerUrl: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1200&q=80',
  corDestaque: '#DC5332',
  layoutProdutos: 'grade',
  exibirFotos: true,
  exibirDestaques: true,
  exibirTempoPreparo: true,
  ocultarIndisponiveis: false,
  avisoTopo: '',
  permitirChamarGarcom: true,
  permitirPedirConta: true,
};

const COLOR_PRESETS = [
  { hex: '#DC5332', name: 'Terracota Gourmet' },
  { hex: '#B91C1C', name: 'Vermelho Brasa' },
  { hex: '#0F766E', name: 'Verde Bistrô' },
  { hex: '#1D4ED8', name: 'Azul Marinho' },
  { hex: '#B45309', name: 'Âmbar Artesanal' },
  { hex: '#18181B', name: 'Preto Minimalista' },
];

const SELO_OPTIONS = ['', 'Sugestão do Chef', 'Mais Pedido', 'Novo', 'Especial da Casa', 'Promoção'];

type AdminSubTab = 'organizar' | 'aparencia' | 'preview' | 'qrcodes' | 'comandas_qr';

export function CardapioQrAdminPage({
  onOpenPublicPreview,
  onGoToProducts,
}: {
  onOpenPublicPreview: (mesaNum: string) => void;
  onGoToProducts?: () => void;
}) {
  const { mesas, categorias, produtos, estabelecimento, notify } = useRestaurant();

  const [subTab, setSubTab] = useState<AdminSubTab>('organizar');
  const [selectedCatId, setSelectedCatId] = useState<string>('todas');
  const [editingCat, setEditingCat] = useState<Categoria | null>(null);
  const [busy, setBusy] = useState(false);

  // Quick photo upload per product card
  const quickPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [quickPhotoTargetId, setQuickPhotoTargetId] = useState<string | null>(null);
  const [uploadingProdId, setUploadingProdId] = useState<string | null>(null);

  // Appearance config state
  const [cfg, setCfg] = useState<CardapioDigitalConfig>(DEFAULT_DIGITAL_CFG);
  const [logoUrl, setLogoUrl] = useState<string>('');
  const [permitirPedidoQr, setPermitirPedidoQr] = useState<boolean>(false);

  useEffect(() => {
    if (!estabelecimento) return;
    setCfg({
      ...DEFAULT_DIGITAL_CFG,
      ...(estabelecimento.cardapioDigital || {}),
    });
    setLogoUrl(estabelecimento.logoUrl || '');
    setPermitirPedidoQr(Boolean(estabelecimento.permitirPedidoClienteQr));
  }, [estabelecimento]);

  // Sorted categories
  const sortedCategorias = useMemo(() => {
    return [...categorias].sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  }, [categorias]);

  // Products filtered & sorted for organization
  const organizedProdutos = useMemo(() => {
    return [...produtos]
      .filter((p) => p.ativo !== false)
      .filter((p) => {
        if (selectedCatId === 'todas') return true;
        if (selectedCatId === '__destaques__') return Boolean(p.destaqueDigital);
        if (selectedCatId === '__sem_foto__') return !p.fotoUrl;
        return p.categoriaId === selectedCatId;
      })
      .sort((a, b) => {
        if (a.categoriaId !== b.categoriaId) {
          const ca = sortedCategorias.findIndex((c) => c.id === a.categoriaId);
          const cb = sortedCategorias.findIndex((c) => c.id === b.categoriaId);
          if (ca !== cb) return ca - cb;
        }
        const oa = Number.isFinite(Number(a.ordemDigital)) ? Number(a.ordemDigital) : 50;
        const ob = Number.isFinite(Number(b.ordemDigital)) ? Number(b.ordemDigital) : 50;
        if (oa !== ob) return oa - ob;
        return a.nome.localeCompare(b.nome, 'pt-BR');
      });
  }, [produtos, selectedCatId, sortedCategorias]);

  // Stats
  const stats = useMemo(() => {
    const activeProds = produtos.filter((p) => p.ativo !== false);
    const visiveis = activeProds.filter((p) => p.visivelDigital !== false).length;
    const comFoto = activeProds.filter((p) => Boolean(p.fotoUrl)).length;
    const destaques = activeProds.filter((p) => Boolean(p.destaqueDigital)).length;
    return { total: activeProds.length, visiveis, comFoto, semFoto: activeProds.length - comFoto, destaques };
  }, [produtos]);

  // QR Codes generation (mesas)
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  useEffect(() => {
    if (subTab !== 'qrcodes') return;
    let active = true;
    const gen = async () => {
      const next: Record<string, string> = {};
      for (const m of mesas) {
        const url = `${window.location.origin}/?cardapio-digital=1&mesa=${encodeURIComponent(m.numero)}`;
        next[m.id] = await QRCode.toDataURL(url, { width: 220, margin: 1 });
      }
      if (active) setQrMap(next);
    };
    gen();
    return () => {
      active = false;
    };
  }, [mesas, subTab]);

  // Cartões físicos de Comanda Individual (QR Code numérico)
  const [comandaRangeIni, setComandaRangeIni] = useState<number>(1);
  const [comandaRangeFim, setComandaRangeFim] = useState<number>(24);
  const [comandaQrMap, setComandaQrMap] = useState<Record<number, string>>({});

  const comandaCardNumbers = useMemo(() => {
    const start = Math.max(1, Math.min(99999, Math.floor(comandaRangeIni || 1)));
    const end = Math.max(start, Math.min(start + 99, Math.floor(comandaRangeFim || start)));
    const list: number[] = [];
    for (let n = start; n <= end; n++) list.push(n);
    return list;
  }, [comandaRangeIni, comandaRangeFim]);

  useEffect(() => {
    if (subTab !== 'comandas_qr') return;
    let active = true;
    const gen = async () => {
      const next: Record<number, string> = {};
      for (const num of comandaCardNumbers) {
        next[num] = await QRCode.toDataURL(buildComandaQrPayload(num), { width: 220, margin: 1 });
      }
      if (active) setComandaQrMap(next);
    };
    gen();
    return () => {
      active = false;
    };
  }, [comandaCardNumbers, subTab]);

  // Move category up or down
  const handleMoveCategory = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sortedCategorias.length || busy) return;
    const reordered = [...sortedCategorias];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    const payload = reordered.map((c, idx) => ({ id: c.id, ordem: idx + 1 }));
    setBusy(true);
    try {
      await apiRequest('/api/cardapio-digital/organizar', {
        method: 'POST',
        body: { categorias: payload },
      });
      notify('success', 'Ordem das categorias atualizada');
    } catch (err) {
      notify('error', 'Erro ao reordenar', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleCategoryVisible = async (cat: Categoria) => {
    const nextVis = cat.visivelDigital === false;
    try {
      await apiRequest(`/api/categorias/${cat.id}`, {
        method: 'PATCH',
        body: { visivelDigital: nextVis },
      });
      notify(
        'info',
        nextVis
          ? `Categoria "${cat.nome}" exibida no Cardápio Digital`
          : `Categoria "${cat.nome}" ocultada do Cardápio Digital`
      );
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveCategoryDetails = async () => {
    if (!editingCat || !editingCat.nome.trim() || busy) return;
    setBusy(true);
    try {
      await apiRequest(`/api/categorias/${editingCat.id}`, {
        method: 'PATCH',
        body: {
          nome: editingCat.nome.trim(),
          descricao: (editingCat.descricao || '').trim(),
          visivelDigital: editingCat.visivelDigital !== false,
        },
      });
      notify('success', 'Categoria atualizada');
      setEditingCat(null);
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  // Move product up or down inside its category
  const handleMoveProductInCategory = async (prod: Produto, direction: -1 | 1) => {
    if (busy) return;
    const siblings = [...produtos]
      .filter((p) => p.ativo !== false && p.categoriaId === prod.categoriaId)
      .sort((a, b) => {
        const oa = Number.isFinite(Number(a.ordemDigital)) ? Number(a.ordemDigital) : 50;
        const ob = Number.isFinite(Number(b.ordemDigital)) ? Number(b.ordemDigital) : 50;
        if (oa !== ob) return oa - ob;
        return a.nome.localeCompare(b.nome, 'pt-BR');
      });

    const curIdx = siblings.findIndex((s) => s.id === prod.id);
    const nextIdx = curIdx + direction;
    if (curIdx === -1 || nextIdx < 0 || nextIdx >= siblings.length) return;

    const [moved] = siblings.splice(curIdx, 1);
    siblings.splice(nextIdx, 0, moved);

    setBusy(true);
    try {
      await apiRequest('/api/cardapio-digital/organizar', {
        method: 'POST',
        body: {
          produtos: siblings.map((p, i) => ({ id: p.id, ordemDigital: i + 1 })),
        },
      });
      notify('success', `Ordem de "${prod.nome}" atualizada`);
    } catch (err) {
      notify('error', 'Erro ao reordenar produto', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePatchProductDigital = async (
    prod: Produto,
    patch: Partial<Pick<Produto, 'visivelDigital' | 'destaqueDigital' | 'seloDigital' | 'fotoUrl'>>
  ) => {
    try {
      await apiRequest(`/api/produtos/${prod.id}`, {
        method: 'PATCH',
        body: patch,
      });
    } catch (err) {
      notify('error', 'Erro ao atualizar produto', err instanceof Error ? err.message : String(err));
    }
  };

  const handleQuickPhotoUpload = async (file?: File | null) => {
    if (!file || !quickPhotoTargetId) return;
    const targetId = quickPhotoTargetId;
    setUploadingProdId(targetId);
    try {
      const optimized = await compressImageFile(file, { maxWidth: 800, maxHeight: 600, quality: 0.82 });
      await apiRequest(`/api/produtos/${targetId}`, {
        method: 'PATCH',
        body: { fotoUrl: optimized },
      });
      notify('success', 'Foto atualizada no Cardápio Digital!');
    } catch (err) {
      notify('error', 'Falha ao enviar foto', err instanceof Error ? err.message : String(err));
    } finally {
      setUploadingProdId(null);
      setQuickPhotoTargetId(null);
      if (quickPhotoInputRef.current) quickPhotoInputRef.current.value = '';
    }
  };

  const handleSaveAppearance = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await apiRequest('/api/cardapio-digital/config', {
        method: 'PATCH',
        body: {
          logoUrl,
          permitirPedidoClienteQr: permitirPedidoQr,
          cardapioDigital: cfg,
        },
      });
      notify('success', 'Cardápio Digital salvo!', 'Aparência, fotos de capa e regras atualizadas em tempo real.');
    } catch (err) {
      notify('error', 'Erro ao salvar configurações', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const publicUrl = `${window.location.origin}/?cardapio-digital=1`;

  // Live preview payload constructed directly from current state
  const livePreviewPayload = useMemo<PublicMenuPayload>(() => {
    const visibleCats = sortedCategorias
      .filter((c) => c.ativa !== false && c.visivelDigital !== false)
      .map((c) => ({ id: c.id, nome: c.nome, descricao: c.descricao || '' }));
    const visibleCatSet = new Set(visibleCats.map((c) => c.id));
    const visibleProds = [...produtos]
      .filter((p) => {
        if (p.ativo === false || p.visivelDigital === false) return false;
        if (!visibleCatSet.has(p.categoriaId)) return false;
        if (cfg.ocultarIndisponiveis && !p.disponivel) return false;
        return true;
      })
      .sort((a, b) => {
        const oa = Number.isFinite(Number(a.ordemDigital)) ? Number(a.ordemDigital) : 50;
        const ob = Number.isFinite(Number(b.ordemDigital)) ? Number(b.ordemDigital) : 50;
        if (oa !== ob) return oa - ob;
        return a.nome.localeCompare(b.nome, 'pt-BR');
      });

    return {
      estabelecimento: {
        nome: estabelecimento?.nome || 'Restaurante',
        endereco: estabelecimento?.endereco,
        telefone: estabelecimento?.telefone,
        horarioFuncionamento: estabelecimento?.horarioFuncionamento,
        logoUrl,
        permitirPedidoClienteQr: permitirPedidoQr,
        cardapioDigital: cfg,
      },
      categorias: visibleCats,
      produtos: visibleProds,
    };
  }, [sortedCategorias, produtos, estabelecimento, logoUrl, permitirPedidoQr, cfg]);

  return (
    <div className="space-y-5">
      {/* Hidden input for 1-click product photo upload */}
      <input
        ref={quickPhotoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => handleQuickPhotoUpload(e.target.files?.[0])}
      />

      {/* Top Header & Metrics */}
      <div className="cp-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold">Estúdio do Cardápio Digital & QR Code</h2>
            <p className="text-xs text-slate-500">
              Organize a ordem das categorias, gerencie fotos e destaques dos pratos e personalize a vitrine digital dos clientes
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onGoToProducts && (
              <button onClick={onGoToProducts} className="cp-btn-secondary text-xs">
                <BookOpen className="h-4 w-4" />
                Cadastro de Produtos
              </button>
            )}
            <button
              onClick={() => {
                navigator.clipboard.writeText(publicUrl);
                notify('success', 'Link copiado!', 'Compartilhe no Instagram, WhatsApp ou QR Code.');
              }}
              className="cp-btn-secondary text-xs"
            >
              <Copy className="h-4 w-4" />
              Copiar Link do Cardápio
            </button>
            <button onClick={() => onOpenPublicPreview('01')} className="cp-btn-primary text-xs">
              <ExternalLink className="h-4 w-4" />
              Ver Cardápio Digital
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
            <p className="text-[11px] font-semibold text-slate-500">Itens Visíveis no Digital</p>
            <p className="mt-0.5 text-lg font-extrabold">
              {stats.visiveis} <span className="text-xs font-normal text-slate-400">/ {stats.total}</span>
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
            <p className="text-[11px] font-semibold text-slate-500">Produtos com Foto</p>
            <p className="mt-0.5 text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
              {stats.comFoto}{' '}
              <span className="text-xs font-normal text-slate-400">
                ({stats.total > 0 ? Math.round((stats.comFoto / stats.total) * 100) : 0}%)
              </span>
            </p>
          </div>
          <div className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
            <p className="text-[11px] font-semibold text-slate-500">Destaques da Casa</p>
            <p className="mt-0.5 text-lg font-extrabold text-amber-600 dark:text-amber-400">{stats.destaques}</p>
          </div>
          <div className="rounded-2xl border border-stone-200/80 bg-stone-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
            <p className="text-[11px] font-semibold text-slate-500">Categorias Visíveis</p>
            <p className="mt-0.5 text-lg font-extrabold">
              {sortedCategorias.filter((c) => c.visivelDigital !== false).length}
            </p>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="no-print mt-4 flex flex-wrap gap-2 border-t border-stone-200 pt-4 dark:border-slate-800">
          {(
            [
              { id: 'organizar' as AdminSubTab, label: '1. Organizar Categorias, Ordem & Fotos', icon: LayoutGrid },
              { id: 'aparencia' as AdminSubTab, label: '2. Aparência, Capa & Regras', icon: Palette },
              { id: 'preview' as AdminSubTab, label: '3. Simulador Celular ao Vivo', icon: Smartphone },
              { id: 'qrcodes' as AdminSubTab, label: `4. QR Codes por Mesa (${mesas.length})`, icon: QrCode },
              { id: 'comandas_qr' as AdminSubTab, label: '5. Cartões de Comanda Individual (QR)', icon: Receipt },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-stone-100 text-slate-700 hover:bg-stone-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          SUB-TAB 1: ORGANIZE CATEGORIES, ORDER, HIGHLIGHTS & PHOTOS
         ===================================================================== */}
      {subTab === 'organizar' && (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Column: Category Order & Visibility */}
          <div className="cp-card p-4 lg:col-span-4">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-extrabold">Ordem das Categorias</h3>
                <p className="text-[11px] text-slate-500">Defina a sequência e visibilidade no celular</p>
              </div>
            </div>

            {/* Special quick filters */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                onClick={() => setSelectedCatId('todas')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                  selectedCatId === 'todas'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-stone-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                Todas ({stats.total})
              </button>
              <button
                onClick={() => setSelectedCatId('__destaques__')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                  selectedCatId === '__destaques__'
                    ? 'bg-amber-600 text-white'
                    : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                }`}
              >
                ★ Destaques ({stats.destaques})
              </button>
              {stats.semFoto > 0 && (
                <button
                  onClick={() => setSelectedCatId('__sem_foto__')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    selectedCatId === '__sem_foto__'
                      ? 'bg-rose-600 text-white'
                      : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                  }`}
                >
                  Sem Foto ({stats.semFoto})
                </button>
              )}
            </div>

            <div className="mt-3 space-y-2">
              {sortedCategorias.map((cat, idx) => {
                const catProds = produtos.filter((p) => p.ativo !== false && p.categoriaId === cat.id);
                const visible = cat.visivelDigital !== false;
                const active = selectedCatId === cat.id;
                return (
                  <div
                    key={cat.id}
                    className={`rounded-xl border p-2.5 transition ${
                      active
                        ? 'border-brand-500 bg-brand-50/50 dark:border-brand-500 dark:bg-brand-950/25'
                        : 'border-stone-200 bg-white dark:border-slate-800 dark:bg-slate-900/40'
                    } ${!visible ? 'opacity-60' : ''}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedCatId(cat.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-xs font-extrabold">
                          {idx + 1}. {cat.nome}
                        </p>
                        <p className="truncate text-[10px] text-slate-500">
                          {catProds.length} itens · {catProds.filter((p) => p.fotoUrl).length} com foto
                          {cat.descricao ? ` · "${cat.descricao}"` : ''}
                        </p>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0 || busy}
                          onClick={() => handleMoveCategory(idx, -1)}
                          className="rounded-lg border border-stone-200 p-1 text-slate-600 hover:bg-stone-100 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300"
                          title="Mover categoria para cima"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sortedCategorias.length - 1 || busy}
                          onClick={() => handleMoveCategory(idx, 1)}
                          className="rounded-lg border border-stone-200 p-1 text-slate-600 hover:bg-stone-100 disabled:opacity-30 dark:border-slate-700 dark:text-slate-300"
                          title="Mover categoria para baixo"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleCategoryVisible(cat)}
                          className={`rounded-lg border p-1 ${
                            visible
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300'
                              : 'border-stone-200 bg-stone-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800'
                          }`}
                          title={visible ? 'Visível no Cardápio Digital' : 'Oculta no Cardápio Digital'}
                        >
                          {visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCat({ ...cat })}
                          className="rounded-lg border border-stone-200 px-2 py-1 text-[10px] font-bold hover:bg-stone-100 dark:border-slate-700"
                        >
                          Texto
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Products Visual Organizer & Instant Photo Manager */}
          <div className="cp-card p-4 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-extrabold">
                  {selectedCatId === 'todas'
                    ? 'Todos os Produtos do Cardápio Digital'
                    : selectedCatId === '__destaques__'
                    ? 'Vitrine: Destaques da Casa'
                    : selectedCatId === '__sem_foto__'
                    ? 'Produtos Aguardando Foto'
                    : `Categoria: ${sortedCategorias.find((c) => c.id === selectedCatId)?.nome || ''}`}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Clique na miniatura de qualquer produto para enviar ou trocar a foto instantaneamente
                </p>
              </div>
              <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {organizedProdutos.length} produto(s)
              </span>
            </div>

            {organizedProdutos.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400">
                Nenhum produto encontrado neste filtro.
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {organizedProdutos.map((prod) => {
                  const visivel = prod.visivelDigital !== false;
                  const catName = sortedCategorias.find((c) => c.id === prod.categoriaId)?.nome || '';
                  const isUploading = uploadingProdId === prod.id;
                  return (
                    <div
                      key={prod.id}
                      className={`flex flex-col justify-between rounded-2xl border p-3 transition ${
                        visivel
                          ? 'border-stone-200 bg-white dark:border-slate-800 dark:bg-slate-900/40'
                          : 'border-dashed border-stone-300 bg-stone-50/70 opacity-65 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex gap-3">
                        {/* Clickable Photo Box */}
                        <button
                          type="button"
                          onClick={() => {
                            setQuickPhotoTargetId(prod.id);
                            quickPhotoInputRef.current?.click();
                          }}
                          className="group relative h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-100 dark:border-slate-700 dark:bg-slate-800"
                          title="Clique para enviar ou substituir a foto deste produto"
                        >
                          {prod.fotoUrl ? (
                            <>
                              <img
                                src={prod.fotoUrl}
                                alt={prod.nome}
                                className="h-full w-full object-cover transition group-hover:scale-105"
                                referrerPolicy="no-referrer"
                              />
                              <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-[10px] font-bold text-white opacity-0 transition group-hover:opacity-100">
                                <Camera className="mr-1 h-3.5 w-3.5" />
                                {isUploading ? 'Enviando...' : 'Trocar Foto'}
                              </span>
                            </>
                          ) : (
                            <span className="flex h-full w-full flex-col items-center justify-center gap-1 p-1 text-center text-[10px] font-bold text-slate-400 group-hover:text-brand-600">
                              <Camera className="h-5 w-5" />
                              {isUploading ? 'Enviando...' : 'Enviar Foto'}
                            </span>
                          )}
                        </button>

                        {/* Product Info */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-1">
                            <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                              {prod.nome}
                            </p>
                            <span className="shrink-0 font-mono text-xs font-extrabold text-brand-600">
                              {formatBRL(prod.preco)}
                            </span>
                          </div>
                          <p className="text-[10px] font-semibold text-slate-400">{catName}</p>
                          {prod.descricao && (
                            <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{prod.descricao}</p>
                          )}
                        </div>
                      </div>

                      {/* Digital Controls Bar */}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5 dark:border-slate-800">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveProductInCategory(prod, -1)}
                            disabled={busy}
                            className="rounded-lg border border-stone-200 p-1 text-slate-600 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-300"
                            title="Subir posição dentro da categoria"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveProductInCategory(prod, 1)}
                            disabled={busy}
                            className="rounded-lg border border-stone-200 p-1 text-slate-600 hover:bg-stone-100 dark:border-slate-700 dark:text-slate-300"
                            title="Descer posição dentro da categoria"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handlePatchProductDigital(prod, { visivelDigital: !visivel })
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold ${
                              visivel
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-300'
                                : 'border-stone-200 bg-stone-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800'
                            }`}
                          >
                            {visivel ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                            {visivel ? 'Visível' : 'Oculto'}
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handlePatchProductDigital(prod, {
                                destaqueDigital: !prod.destaqueDigital,
                                seloDigital: !prod.destaqueDigital
                                  ? prod.seloDigital || 'Sugestão do Chef'
                                  : prod.seloDigital || '',
                              })
                            }
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold ${
                              prod.destaqueDigital
                                ? 'border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
                                : 'border-stone-200 text-slate-500 hover:bg-stone-100 dark:border-slate-700'
                            }`}
                            title="Destacar na seção Destaques da Casa"
                          >
                            <Star className={`h-3 w-3 ${prod.destaqueDigital ? 'fill-current' : ''}`} />
                            Destaque
                          </button>

                          {prod.destaqueDigital && (
                            <select
                              value={prod.seloDigital || ''}
                              onChange={(e) =>
                                handlePatchProductDigital(prod, { seloDigital: e.target.value })
                              }
                              className="rounded-lg border border-amber-300 bg-amber-50 px-1.5 py-1 text-[10px] font-bold text-amber-900 dark:border-amber-800 dark:bg-slate-800 dark:text-amber-300"
                            >
                              {SELO_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt || 'Sem selo'}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 2: APPEARANCE, BANNER, LOGO & DIGITAL RULES
         ===================================================================== */}
      {subTab === 'aparencia' && (
        <div className="mx-auto max-w-4xl space-y-5">
          <div className="cp-card space-y-5 p-5 sm:p-6">
            <div>
              <h3 className="text-base font-extrabold">Identidade Visual & Capa do Cardápio Digital</h3>
              <p className="text-xs text-slate-500">
                Personalize o logotipo, a foto de capa e as mensagens exibidas quando o cliente abre o cardápio pelo celular
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <ImageUploadField
                label="Logotipo do Restaurante"
                value={logoUrl}
                onChange={setLogoUrl}
                onError={(m) => notify('error', 'Logo inválido', m)}
                aspectClass="h-24 w-24"
                helperText="Exibido no cabeçalho do Cardápio Digital e nas placas de QR Code."
                compressOptions={{ maxWidth: 360, maxHeight: 360, quality: 0.85 }}
              />

              <ImageUploadField
                label="Foto de Capa (Banner do Topo)"
                value={cfg.bannerUrl || ''}
                onChange={(bannerUrl) => setCfg({ ...cfg, bannerUrl })}
                onError={(m) => notify('error', 'Banner inválido', m)}
                aspectClass="h-24 w-44"
                helperText="Foto panorâmica do ambiente ou dos pratos principais da casa."
                compressOptions={{ maxWidth: 1100, maxHeight: 500, quality: 0.8 }}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="cp-label">Título de Boas-Vindas</label>
                <input
                  value={cfg.tituloBoasVindas || ''}
                  onChange={(e) => setCfg({ ...cfg, tituloBoasVindas: e.target.value })}
                  placeholder="Ex: Sabores preparados na hora para você"
                  className="cp-input"
                />
              </div>
              <div>
                <label className="cp-label">Aviso ou Promoção do Dia (Faixa de Destaque)</label>
                <input
                  value={cfg.avisoTopo || ''}
                  onChange={(e) => setCfg({ ...cfg, avisoTopo: e.target.value })}
                  placeholder="Ex: Happy Hour das 17h às 20h — Chopp artesanal com desconto!"
                  className="cp-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="cp-label">Subtítulo / Apresentação</label>
                <input
                  value={cfg.subtitulo || ''}
                  onChange={(e) => setCfg({ ...cfg, subtitulo: e.target.value })}
                  placeholder="Ex: Confira nossas fotos reais, ingredientes e opções de preparo."
                  className="cp-input"
                />
              </div>
            </div>

            {/* Color & Layout */}
            <div className="grid gap-5 border-t border-stone-200 pt-5 sm:grid-cols-2 dark:border-slate-800">
              <div>
                <label className="cp-label">Cor de Destaque do Cardápio Digital</label>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {COLOR_PRESETS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setCfg({ ...cfg, corDestaque: c.hex })}
                      className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition ${
                        cfg.corDestaque === c.hex
                          ? 'border-slate-900 ring-2 ring-slate-900/15 dark:border-white'
                          : 'border-stone-200 dark:border-slate-700'
                      }`}
                    >
                      <span className="h-4 w-4 rounded-full" style={{ backgroundColor: c.hex }} />
                      {c.name}
                    </button>
                  ))}
                  <input
                    type="color"
                    value={cfg.corDestaque || '#DC5332'}
                    onChange={(e) => setCfg({ ...cfg, corDestaque: e.target.value })}
                    className="h-8 w-10 cursor-pointer rounded border border-stone-200 bg-white p-0.5"
                    title="Escolher cor personalizada"
                  />
                </div>
              </div>

              <div>
                <label className="cp-label">Formato de Exibição das Fotos</label>
                <div className="mt-2 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCfg({ ...cfg, layoutProdutos: 'grade' })}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs font-bold transition ${
                      (cfg.layoutProdutos || 'grade') === 'grade'
                        ? 'border-brand-600 bg-brand-50/70 text-brand-800 dark:bg-brand-950/30 dark:text-brand-300'
                        : 'border-stone-200 dark:border-slate-700'
                    }`}
                  >
                    <LayoutGrid className="h-5 w-5 shrink-0" />
                    <div>
                      <p>Grade Fotográfica</p>
                      <p className="text-[10px] font-normal text-slate-500">Fotos amplas em destaque</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCfg({ ...cfg, layoutProdutos: 'lista' })}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-xs font-bold transition ${
                      cfg.layoutProdutos === 'lista'
                        ? 'border-brand-600 bg-brand-50/70 text-brand-800 dark:bg-brand-950/30 dark:text-brand-300'
                        : 'border-stone-200 dark:border-slate-700'
                    }`}
                  >
                    <List className="h-5 w-5 shrink-0" />
                    <div>
                      <p>Lista Compacta</p>
                      <p className="text-[10px] font-normal text-slate-500">Texto à esq. e foto à dir.</p>
                    </div>
                  </button>
                </div>
              </div>
            </div>

            {/* Behavior Toggles */}
            <div className="grid gap-3 border-t border-stone-200 pt-5 text-xs sm:grid-cols-2 dark:border-slate-800">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 p-3 font-semibold dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={cfg.exibirFotos}
                  onChange={(e) => setCfg({ ...cfg, exibirFotos: e.target.checked })}
                  className="h-4 w-4 rounded text-brand-600"
                />
                Exibir fotos dos produtos no Cardápio Digital
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 p-3 font-semibold dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={cfg.exibirDestaques}
                  onChange={(e) => setCfg({ ...cfg, exibirDestaques: e.target.checked })}
                  className="h-4 w-4 rounded text-brand-600"
                />
                Exibir vitrine "Destaques da Casa" no topo
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 p-3 font-semibold dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={cfg.exibirTempoPreparo}
                  onChange={(e) => setCfg({ ...cfg, exibirTempoPreparo: e.target.checked })}
                  className="h-4 w-4 rounded text-brand-600"
                />
                Exibir tempo estimado de preparo nos pratos
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 p-3 font-semibold dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={cfg.ocultarIndisponiveis}
                  onChange={(e) => setCfg({ ...cfg, ocultarIndisponiveis: e.target.checked })}
                  className="h-4 w-4 rounded text-brand-600"
                />
                Ocultar automaticamente produtos pausados / esgotados
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 p-3 font-semibold dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={cfg.permitirChamarGarcom}
                  onChange={(e) => setCfg({ ...cfg, permitirChamarGarcom: e.target.checked })}
                  className="h-4 w-4 rounded text-brand-600"
                />
                Habilitar botão "Chamar Garçom" na mesa
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 p-3 font-semibold dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={cfg.permitirPedirConta}
                  onChange={(e) => setCfg({ ...cfg, permitirPedirConta: e.target.checked })}
                  className="h-4 w-4 rounded text-brand-600"
                />
                Habilitar botão "Pedir a Conta" na mesa
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-stone-200 p-3 font-semibold sm:col-span-2 dark:border-slate-800">
                <input
                  type="checkbox"
                  checked={permitirPedidoQr}
                  onChange={(e) => setPermitirPedidoQr(e.target.checked)}
                  className="h-4 w-4 rounded text-brand-600"
                />
                Permitir que o cliente monte uma sacola de pedido direto pelo Cardápio Digital (envia solicitação imediata ao garçom da mesa)
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubTab('preview')}
                className="cp-btn-secondary"
              >
                <Smartphone className="h-4 w-4" />
                Pré-visualizar no Celular
              </button>
              <button
                type="button"
                onClick={handleSaveAppearance}
                disabled={busy}
                className="cp-btn-primary"
              >
                <Save className="h-4 w-4" />
                {busy ? 'Salvando...' : 'Salvar Cardápio Digital'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 3: LIVE MOBILE SIMULATOR PREVIEW
         ===================================================================== */}
      {subTab === 'preview' && (
        <div className="flex flex-col items-center space-y-4">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <span className="text-xs font-semibold text-slate-500">
              Simulação fiel da visão do cliente no celular (Mesa 01)
            </span>
            <button onClick={handleSaveAppearance} disabled={busy} className="cp-btn-primary py-1.5 text-xs">
              <Save className="h-3.5 w-3.5" />
              Salvar Configurações Atuais
            </button>
            <button onClick={() => onOpenPublicPreview('01')} className="cp-btn-secondary py-1.5 text-xs">
              <ExternalLink className="h-3.5 w-3.5" />
              Abrir em Tela Cheia
            </button>
          </div>

          <div className="w-full max-w-[420px] overflow-hidden rounded-[36px] border-[10px] border-slate-900 bg-white shadow-2xl dark:border-slate-800">
            <div className="max-h-[740px] overflow-y-auto">
              <PublicQrMenuPage
                mesaNumero="01"
                embeddedPreviewData={livePreviewPayload}
              />
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 4: PRINTABLE TABLE QR CODES
         ===================================================================== */}
      {subTab === 'qrcodes' && (
        <div className="space-y-4">
          <div className="cp-card no-print flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <h3 className="text-sm font-extrabold">Placas de QR Code Individuais por Mesa</h3>
              <p className="text-xs text-slate-500">
                Cada QR Code identifica automaticamente o número da mesa ao abrir o Cardápio Digital com fotos.
              </p>
            </div>
            <button onClick={() => window.print()} className="cp-btn-primary text-xs">
              <QrCode className="h-4 w-4" />
              Imprimir Placas de QR Code
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {mesas.map((m) => {
              const mesaUrl = `${window.location.origin}/?cardapio-digital=1&mesa=${encodeURIComponent(m.numero)}`;
              return (
                <div key={m.id} className="cp-card flex flex-col items-center p-5 text-center">
                  {logoUrl && (
                    <img
                      src={logoUrl}
                      alt={estabelecimento?.nome || 'Logo'}
                      className="mb-2 h-10 w-10 rounded-xl object-cover"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <p className="text-xs font-bold uppercase tracking-wider text-brand-600">
                    {estabelecimento?.nome || 'Restaurante'}
                  </p>
                  <h3 className="mt-1 text-xl font-extrabold">Mesa {m.numero}</h3>
                  {qrMap[m.id] ? (
                    <img
                      src={qrMap[m.id]}
                      alt={`QR Code Mesa ${m.numero}`}
                      className="my-3 h-44 w-44 rounded-xl border border-stone-200 bg-white p-2"
                    />
                  ) : (
                    <div className="my-3 h-44 w-44 animate-pulse rounded-xl bg-stone-100" />
                  )}
                  <p className="text-[11px] text-slate-500">Aponte a câmera do celular para ver o cardápio com fotos</p>
                  <div className="no-print mt-3 flex w-full gap-2">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(mesaUrl);
                        notify('success', `Link da Mesa ${m.numero} copiado!`);
                      }}
                      className="cp-btn-secondary flex-1 py-1.5 text-xs"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Link
                    </button>
                    <button
                      onClick={() => onOpenPublicPreview(m.numero)}
                      className="cp-btn-secondary flex-1 py-1.5 text-xs"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Abrir
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 5: PRINTABLE PHYSICAL COMANDA INDIVIDUAL QR CARDS
         ===================================================================== */}
      {subTab === 'comandas_qr' && (
        <div className="space-y-4">
          <div className="cp-card no-print flex flex-wrap items-end justify-between gap-4 p-4">
            <div className="max-w-xl">
              <h3 className="text-sm font-extrabold">Cartões Físicos de Comanda Individual (Numéricos + QR Code)</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Imprima cartões plastificados ou em PVC para entregar aos clientes na entrada ou na abertura da mesa. O garçom e o caixa podem digitar o número ou escanear o QR Code com a câmera do celular.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2.5">
              <div>
                <label className="cp-label">Do Nº</label>
                <input
                  type="number"
                  min={1}
                  max={99999}
                  value={comandaRangeIni}
                  onChange={(e) => setComandaRangeIni(Math.max(1, Number(e.target.value) || 1))}
                  className="cp-input w-24 font-bold"
                />
              </div>
              <div>
                <label className="cp-label">Até o Nº (máx. 100/lote)</label>
                <input
                  type="number"
                  min={comandaRangeIni}
                  max={comandaRangeIni + 99}
                  value={comandaRangeFim}
                  onChange={(e) => setComandaRangeFim(Math.max(comandaRangeIni, Number(e.target.value) || comandaRangeIni))}
                  className="cp-input w-28 font-bold"
                />
              </div>
              <button onClick={() => window.print()} className="cp-btn-primary text-xs">
                <QrCode className="h-4 w-4" />
                Imprimir {comandaCardNumbers.length} Cartões de Comanda
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {comandaCardNumbers.map((num) => (
              <div
                key={num}
                className="cp-card flex flex-col items-center border-2 border-stone-300 p-5 text-center dark:border-slate-700"
              >
                {logoUrl && (
                  <img
                    src={logoUrl}
                    alt={estabelecimento?.nome || 'Logo'}
                    className="mb-1.5 h-9 w-9 rounded-xl object-cover"
                    referrerPolicy="no-referrer"
                  />
                )}
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
                  {estabelecimento?.nome || 'Restaurante'}
                </p>
                <span className="mt-1 rounded-full bg-slate-900 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-widest text-white dark:bg-brand-600">
                  Comanda Individual
                </span>
                <h3 className="mt-1.5 font-mono text-3xl font-black tracking-tight text-slate-900 dark:text-white">
                  #{formatComandaNumber(num)}
                </h3>
                {comandaQrMap[num] ? (
                  <img
                    src={comandaQrMap[num]}
                    alt={`QR Comanda #${formatComandaNumber(num)}`}
                    className="my-2.5 h-40 w-40 rounded-xl border border-stone-200 bg-white p-2"
                  />
                ) : (
                  <div className="my-2.5 h-40 w-40 animate-pulse rounded-xl bg-stone-100" />
                )}
                <p className="text-[10px] font-semibold leading-snug text-slate-500">
                  Apresente este cartão ao garçom em cada pedido e ao caixa na saída.
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Category Edit Modal */}
      {editingCat && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">Editar Categoria no Cardápio Digital</h3>
              <button onClick={() => setEditingCat(null)} className="rounded-lg p-1">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="cp-label">Nome da Categoria</label>
                <input
                  value={editingCat.nome}
                  onChange={(e) => setEditingCat({ ...editingCat, nome: e.target.value })}
                  className="cp-input"
                />
              </div>
              <div>
                <label className="cp-label">Descrição / Subtítulo exibido aos clientes</label>
                <input
                  value={editingCat.descricao || ''}
                  onChange={(e) => setEditingCat({ ...editingCat, descricao: e.target.value })}
                  placeholder="Ex: Preparados na brasa com cortes selecionados"
                  className="cp-input"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={editingCat.visivelDigital !== false}
                  onChange={(e) => setEditingCat({ ...editingCat, visivelDigital: e.target.checked })}
                  className="h-4 w-4 rounded text-brand-600"
                />
                Exibir esta categoria no Cardápio Digital
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setEditingCat(null)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button onClick={handleSaveCategoryDetails} disabled={busy} className="cp-btn-primary">
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// PUBLIC CUSTOMER-FACING DIGITAL MENU (WITH PHOTOS, HIGHLIGHTS & DETAILS)
// =========================================================================
export interface PublicMenuProduct {
  id: string;
  nome: string;
  categoriaId: string;
  descricao: string;
  fotoUrl?: string;
  preco: number;
  disponivel: boolean;
  tempoPreparoMin?: number;
  destaqueDigital?: boolean;
  seloDigital?: string;
  ordemDigital?: number;
  variacoes?: Array<{ id: string; nome: string; preco: number }>;
  gruposAdicionais?: Array<{
    id: string;
    nome: string;
    obrigatorio?: boolean;
    opcoes: Array<{ id: string; nome: string; preco: number }>;
  }>;
}

export interface PublicMenuPayload {
  estabelecimento: {
    nome: string;
    endereco?: string;
    telefone?: string;
    horarioFuncionamento?: string;
    logoUrl?: string;
    permitirPedidoClienteQr: boolean;
    cardapioDigital?: CardapioDigitalConfig;
  };
  categorias: Array<{ id: string; nome: string; descricao?: string }>;
  produtos: PublicMenuProduct[];
}

interface QrBasketItem {
  produtoId: string;
  nome: string;
  variacaoNome?: string;
  precoUnitario: number;
  quantidade: number;
  observacoes?: string;
}

export function PublicQrMenuPage({
  mesaNumero,
  onBack,
  embeddedPreviewData,
}: {
  mesaNumero: string;
  onBack?: () => void;
  embeddedPreviewData?: PublicMenuPayload;
}) {
  const [fetchedData, setFetchedData] = useState<PublicMenuPayload | null>(() => {
    if (embeddedPreviewData || typeof window === 'undefined') return null;
    try {
      const cached = localStorage.getItem('comandapro_public_menu_v1');
      if (cached) {
        const parsed = JSON.parse(cached) as PublicMenuPayload;
        if (parsed && Array.isArray(parsed.categorias) && Array.isArray(parsed.produtos)) {
          return parsed;
        }
      }
    } catch {
      // Ignore cache read errors
    }
    return null;
  });
  const [selectedCat, setSelectedCat] = useState('todas');
  const [search, setSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<PublicMenuProduct | null>(null);
  const [selectedVariacao, setSelectedVariacao] = useState<string>('');
  const [itemObs, setItemObs] = useState('');
  const [basket, setBasket] = useState<QrBasketItem[]>([]);
  const [basketOpen, setBasketOpen] = useState(false);

  const [activeMesa, setActiveMesa] = useState<string>(() => (mesaNumero || '').trim());
  const [activeComanda, setActiveComanda] = useState<string>('');
  const [comandaPromptOpen, setComandaPromptOpen] = useState(false);
  const [comandaInputVal, setComandaInputVal] = useState('');
  const [comandaPromptError, setComandaPromptError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<
    { type: 'chamar_garcom' | 'pedir_conta'; customMsg?: string } | { type: 'pedido_qr' } | null
  >(null);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [menuLoading, setMenuLoading] = useState(!embeddedPreviewData && !fetchedData);
  const [menuError, setMenuError] = useState<string | null>(null);

  useEffect(() => {
    setActiveMesa((mesaNumero || '').trim());
  }, [mesaNumero]);

  const loadPublicMenu = () => {
    if (embeddedPreviewData) return;
    if (!fetchedData) setMenuLoading(true);
    setMenuError(null);
    apiRequest<PublicMenuPayload>('/api/public/menu', { publicRoute: true })
      .then((res) => {
        setFetchedData(res);
        try {
          localStorage.setItem('comandapro_public_menu_v1', JSON.stringify(res));
        } catch {
          // Ignore storage quota errors
        }
      })
      .catch((err) => {
        if (!fetchedData) {
          setFetchedData(null);
          setMenuError(err instanceof Error ? err.message : 'Não foi possível carregar o cardápio.');
        }
      })
      .finally(() => setMenuLoading(false));
  };

  useEffect(() => {
    loadPublicMenu();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [embeddedPreviewData]);

  const data = embeddedPreviewData || fetchedData;
  const cfg: CardapioDigitalConfig = {
    ...DEFAULT_DIGITAL_CFG,
    ...(data?.estabelecimento?.cardapioDigital || {}),
  };
  const accent = cfg.corDestaque || '#DC5332';

  const destaques = useMemo(() => {
    if (!cfg.exibirDestaques) return [];
    return (data?.produtos || []).filter((p) => p.destaqueDigital && p.disponivel !== false);
  }, [data, cfg.exibirDestaques]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.produtos || []).filter((p) => {
      if (selectedCat !== 'todas' && p.categoriaId !== selectedCat) return false;
      if (q && !p.nome.toLowerCase().includes(q) && !(p.descricao || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data, selectedCat, search]);

  const groupedSections = useMemo(() => {
    const cats = data?.categorias || [];
    if (selectedCat !== 'todas') {
      const c = cats.find((x) => x.id === selectedCat);
      return c ? [{ categoria: c, itens: filteredProducts }] : [];
    }
    return cats
      .map((categoria) => ({
        categoria,
        itens: filteredProducts.filter((p) => p.categoriaId === categoria.id),
      }))
      .filter((sec) => sec.itens.length > 0);
  }, [data, selectedCat, filteredProducts]);

  const sendCall = async (
    tipo: 'chamar_garcom' | 'pedir_conta',
    customMsg?: string,
    comandaOverride?: string
  ) => {
    const targetComanda = (comandaOverride ?? activeComanda).trim();
    if (embeddedPreviewData) {
      setFeedback(
        tipo === 'pedir_conta'
          ? `[Simulação] Conta solicitada${activeMesa ? ` para a Mesa ${activeMesa}` : ''}!`
          : `[Simulação] Garçom chamado${activeMesa ? ` para a Mesa ${activeMesa}` : ''}!`
      );
      return;
    }
    if (!targetComanda && !activeMesa) {
      setPendingAction({ type: tipo, customMsg });
      setComandaPromptError(null);
      setComandaInputVal('');
      setComandaPromptOpen(true);
      return;
    }
    setSending(true);
    try {
      const res = await apiRequest<{ mesaNumero?: string; comandaNumero?: number; clienteNome?: string }>(
        '/api/public/solicitacao',
        {
          method: 'POST',
          publicRoute: true,
          body: {
            comandaNumero: targetComanda || undefined,
            mesaNumero: activeMesa || undefined,
            tipo,
            mensagem: customMsg || '',
          },
        }
      );
      if (res.mesaNumero) setActiveMesa(res.mesaNumero);
      const localTag = res.comandaNumero
        ? `Comanda #${String(res.comandaNumero).padStart(3, '0')}${res.mesaNumero ? ` (Mesa ${res.mesaNumero})` : ''}`
        : `Mesa ${res.mesaNumero || activeMesa}`;
      setFeedback(
        tipo === 'pedir_conta'
          ? `Solicitação de conta enviada para ${localTag}!`
          : `Garçom chamado para ${localTag}! Aguarde um instante.`
      );
      setComandaPromptOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível enviar o chamado no momento.';
      if (targetComanda) {
        setComandaPromptError(msg);
        setComandaInputVal(targetComanda);
        setActiveComanda('');
        setPendingAction({ type: tipo, customMsg });
        setComandaPromptOpen(true);
      } else {
        setFeedback(msg);
      }
    } finally {
      setSending(false);
    }
  };

  const handleAddToBasket = (prod: PublicMenuProduct) => {
    const variacaoObj = prod.variacoes?.find((v) => v.id === selectedVariacao) || prod.variacoes?.[0];
    const unitPrice = variacaoObj ? variacaoObj.preco : prod.preco;
    setBasket((prev) => [
      ...prev,
      {
        produtoId: prod.id,
        nome: prod.nome,
        variacaoNome: variacaoObj?.nome,
        precoUnitario: unitPrice,
        quantidade: 1,
        observacoes: itemObs.trim(),
      },
    ]);
    setSelectedProduct(null);
    setItemObs('');
    setFeedback(
      activeComanda
        ? `"${prod.nome}" adicionado à sacola da Comanda #${activeComanda.padStart(3, '0')}!`
        : activeMesa
        ? `"${prod.nome}" adicionado à sacola da Mesa ${activeMesa}!`
        : `"${prod.nome}" adicionado à sacola!`
    );
  };

  const handleSendQrBasket = async (comandaOverride?: string) => {
    if (basket.length === 0 || sending) return;
    const targetComanda = (comandaOverride ?? activeComanda).trim();
    const resumo = basket
      .map(
        (b) =>
          `${b.quantidade}x ${b.nome}${b.variacaoNome ? ` (${b.variacaoNome})` : ''}${
            b.observacoes ? ` [${b.observacoes}]` : ''
          }`
      )
      .join('; ');
    if (embeddedPreviewData) {
      setBasket([]);
      setBasketOpen(false);
      setFeedback(`[Simulação] Pedido enviado${activeMesa ? ` da Mesa ${activeMesa}` : ''}: ${resumo}`);
      return;
    }
    if (!targetComanda && !activeMesa) {
      setPendingAction({ type: 'pedido_qr' });
      setComandaPromptError(null);
      setComandaInputVal('');
      setComandaPromptOpen(true);
      return;
    }
    setSending(true);
    try {
      const res = await apiRequest<{ mesaNumero?: string; comandaNumero?: number }>(
        '/api/public/solicitacao',
        {
          method: 'POST',
          publicRoute: true,
          body: {
            comandaNumero: targetComanda || undefined,
            mesaNumero: activeMesa || undefined,
            tipo: 'pedido_qr',
            mensagem: `Pedido QR: ${resumo}`.slice(0, 240),
          },
        }
      );
      if (res.mesaNumero) setActiveMesa(res.mesaNumero);
      setBasket([]);
      setBasketOpen(false);
      setComandaPromptOpen(false);
      const localTag = res.comandaNumero
        ? `Comanda #${String(res.comandaNumero).padStart(3, '0')}${res.mesaNumero ? ` (Mesa ${res.mesaNumero})` : ''}`
        : `Mesa ${res.mesaNumero || activeMesa}`;
      setFeedback(`Pedido enviado para confirmação em ${localTag}!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível enviar o pedido no momento.';
      if (targetComanda) {
        setComandaPromptError(msg);
        setComandaInputVal(targetComanda);
        setActiveComanda('');
        setPendingAction({ type: 'pedido_qr' });
        setComandaPromptOpen(true);
      } else {
        setFeedback(msg);
      }
    } finally {
      setSending(false);
    }
  };

  const confirmComandaChoice = async (chosenRaw: string) => {
    const digits = chosenRaw.replace(/\D/g, '').slice(0, 6);
    if (!digits) return;
    setComandaPromptError(null);
    setActiveComanda(digits);
    const act = pendingAction;
    setPendingAction(null);
    if (!act) {
      setComandaPromptOpen(false);
      return;
    }
    if (act.type === 'pedido_qr') {
      await handleSendQrBasket(digits);
    } else {
      await sendCall(act.type, act.customMsg, digits);
    }
  };

  const basketTotal = basket.reduce((acc, b) => acc + b.precoUnitario * b.quantidade, 0);

  return (
    <div className="min-h-screen bg-[#FAF9F7] pb-28 text-slate-900 dark:bg-[#111315] dark:text-slate-100">
      {/* Hero Banner / Header */}
      <div className="relative">
        {cfg.bannerUrl ? (
          <div className="relative h-44 w-full overflow-hidden sm:h-56">
            <img
              src={cfg.bannerUrl}
              alt={data?.estabelecimento?.nome || 'Capa'}
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/20" />
            {onBack && (
              <button
                onClick={onBack}
                className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-1.5 text-xs font-bold text-slate-900 shadow backdrop-blur hover:bg-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Painel
              </button>
            )}
            <div className="absolute bottom-4 left-4 right-4 mx-auto flex max-w-3xl items-end gap-3.5 text-white">
              {data?.estabelecimento?.logoUrl ? (
                <img
                  src={data.estabelecimento.logoUrl}
                  alt="Logo"
                  className="h-14 w-14 shrink-0 rounded-2xl border-2 border-white/80 bg-white object-cover shadow-lg"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-lg"
                  style={{ backgroundColor: accent }}
                >
                  <UtensilsCrossed className="h-6 w-6" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-lg font-extrabold sm:text-xl">
                    {data?.estabelecimento?.nome || 'Cardápio Digital'}
                  </h1>
                  <button
                    type="button"
                    onClick={() => {
                      if (!embeddedPreviewData) {
                        setPendingAction(null);
                        setComandaPromptError(null);
                        setComandaInputVal(activeComanda);
                        setComandaPromptOpen(true);
                      }
                    }}
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold text-white transition hover:opacity-90"
                    style={{ backgroundColor: accent }}
                    title="Toque para informar ou trocar o número da comanda"
                  >
                    {activeComanda
                      ? `Comanda #${activeComanda.padStart(3, '0')}${activeMesa ? ` · Mesa ${activeMesa}` : ''}`
                      : activeMesa
                      ? `Mesa ${activeMesa}`
                      : 'Informar Comanda'}
                  </button>
                </div>
                {cfg.tituloBoasVindas && (
                  <p className="mt-0.5 truncate text-xs font-semibold text-white/90">{cfg.tituloBoasVindas}</p>
                )}
                {data?.estabelecimento?.horarioFuncionamento && (
                  <p className="truncate text-[11px] text-white/75">{data.estabelecimento.horarioFuncionamento}</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <header className="border-b border-stone-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-[#16191D]">
            <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {data?.estabelecimento?.logoUrl ? (
                  <img
                    src={data.estabelecimento.logoUrl}
                    alt="Logo"
                    className="h-11 w-11 rounded-2xl object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: accent }}
                  >
                    <UtensilsCrossed className="h-5 w-5" />
                  </div>
                )}
                <div>
                  <h1 className="text-base font-extrabold">{data?.estabelecimento?.nome || 'Cardápio Digital'}</h1>
                  <p className="text-xs text-slate-500">
                    <button
                      type="button"
                      onClick={() => {
                        if (!embeddedPreviewData) {
                          setPendingAction(null);
                          setComandaPromptError(null);
                          setComandaInputVal(activeComanda);
                          setComandaPromptOpen(true);
                        }
                      }}
                      className="font-bold underline decoration-dotted hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      {activeComanda
                        ? `Comanda #${activeComanda.padStart(3, '0')}${activeMesa ? ` · Mesa ${activeMesa}` : ''}`
                        : activeMesa
                        ? `Mesa ${activeMesa}`
                        : 'Informar Comanda'}
                    </button>
                    {data?.estabelecimento?.horarioFuncionamento
                      ? ` · ${data.estabelecimento.horarioFuncionamento}`
                      : ''}
                  </p>
                </div>
              </div>
              {onBack && (
                <button onClick={onBack} className="cp-btn-secondary px-3 py-1.5 text-xs">
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Painel
                </button>
              )}
            </div>
          </header>
        )}
      </div>

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-4">
        {/* Subtitle & Promo Banner */}
        {cfg.subtitulo && <p className="text-xs text-slate-600 dark:text-slate-400">{cfg.subtitulo}</p>}

        {cfg.avisoTopo && (
          <div
            className="flex items-center gap-2.5 rounded-2xl px-4 py-3 text-xs font-bold text-white shadow-sm"
            style={{ backgroundColor: accent }}
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>{cfg.avisoTopo}</span>
          </div>
        )}

        {feedback && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {feedback}
            </span>
            <button onClick={() => setFeedback(null)} className="text-emerald-700">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Quick Table Actions */}
        {(cfg.permitirChamarGarcom || cfg.permitirPedirConta) && (
          <div className="grid grid-cols-2 gap-2.5">
            {cfg.permitirChamarGarcom && (
              <button
                disabled={sending}
                onClick={() => sendCall('chamar_garcom')}
                className="flex items-center justify-center gap-2 rounded-2xl py-3 text-xs font-extrabold text-white shadow-sm transition active:scale-[0.99]"
                style={{ backgroundColor: accent }}
              >
                <Bell className="h-4 w-4" />
                Chamar Garçom
              </button>
            )}
            {cfg.permitirPedirConta && (
              <button
                disabled={sending}
                onClick={() => sendCall('pedir_conta')}
                className="cp-btn-secondary py-3 text-xs"
              >
                <Receipt className="h-4 w-4" />
                Pedir a Conta
              </button>
            )}
          </div>
        )}

        {menuLoading && !data && (
          <div className="cp-card flex flex-col items-center justify-center gap-2 py-12 text-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-stone-200 border-t-brand-600" />
            <p className="text-xs font-semibold text-slate-500">Carregando cardápio...</p>
          </div>
        )}

        {!menuLoading && menuError && !data && (
          <div className="cp-card space-y-3 border-red-200 bg-red-50/80 p-5 text-center text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            <p className="font-bold">Não foi possível carregar o cardápio agora.</p>
            <p className="opacity-80">{menuError}</p>
            <button
              type="button"
              onClick={loadPublicMenu}
              className="cp-btn-primary mx-auto text-xs"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {/* Search input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar prato, bebida ou ingrediente..."
            className="cp-input pl-10 text-xs"
          />
        </div>

        {/* Destaques da Casa Showcase */}
        {destaques.length > 0 && selectedCat === 'todas' && !search.trim() && (
          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
              <h2 className="text-sm font-extrabold uppercase tracking-wide">Destaques da Casa</h2>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {destaques.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setSelectedProduct(p);
                    setSelectedVariacao(p.variacoes?.[0]?.id || '');
                  }}
                  className="group w-56 shrink-0 overflow-hidden rounded-2xl border border-stone-200 bg-white text-left shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-[#181B1F]"
                >
                  {cfg.exibirFotos && p.fotoUrl && (
                    <div className="relative h-32 w-full overflow-hidden bg-stone-100">
                      <img
                        src={p.fotoUrl}
                        alt={p.nome}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        referrerPolicy="no-referrer"
                      />
                      {p.seloDigital && (
                        <span
                          className="absolute left-2 top-2 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow"
                          style={{ backgroundColor: accent }}
                        >
                          {p.seloDigital}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="p-3">
                    <p className="truncate text-xs font-extrabold">{p.nome}</p>
                    {p.descricao && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{p.descricao}</p>
                    )}
                    <p className="mt-2 font-mono text-sm font-extrabold" style={{ color: accent }}>
                      {p.variacoes && p.variacoes.length > 0
                        ? `A partir de ${formatBRL(Math.min(...p.variacoes.map((v) => v.preco)))}`
                        : formatBRL(p.preco)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Sticky Categories Bar */}
        <div className="sticky top-0 z-10 -mx-4 bg-[#FAF9F7]/95 px-4 py-2 backdrop-blur dark:bg-[#111315]/95">
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setSelectedCat('todas')}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                selectedCat === 'todas'
                  ? 'text-white shadow-sm'
                  : 'border border-stone-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-[#181B1F] dark:text-slate-300'
              }`}
              style={selectedCat === 'todas' ? { backgroundColor: accent } : undefined}
            >
              Todos
            </button>
            {(data?.categorias || []).map((c) => {
              const active = selectedCat === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedCat(c.id)}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'text-white shadow-sm'
                      : 'border border-stone-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-[#181B1F] dark:text-slate-300'
                  }`}
                  style={active ? { backgroundColor: accent } : undefined}
                >
                  {c.nome}
                </button>
              );
            })}
          </div>
        </div>

        {/* Categorized Product Sections */}
        <div className="space-y-6">
          {groupedSections.map(({ categoria, itens }) => (
            <section key={categoria.id} className="space-y-3">
              <div>
                <h2 className="text-base font-extrabold">{categoria.nome}</h2>
                {categoria.descricao && (
                  <p className="text-xs text-slate-500">{categoria.descricao}</p>
                )}
              </div>

              {cfg.layoutProdutos === 'lista' ? (
                /* Compact List Layout with Side Photo */
                <div className="space-y-2.5">
                  {itens.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedProduct(p);
                        setSelectedVariacao(p.variacoes?.[0]?.id || '');
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-3.5 text-left shadow-xs transition hover:border-stone-300 dark:border-slate-800 dark:bg-[#181B1F]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-extrabold">{p.nome}</h3>
                          {p.seloDigital && (
                            <span
                              className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                              style={{ backgroundColor: accent }}
                            >
                              {p.seloDigital}
                            </span>
                          )}
                        </div>
                        {p.descricao && (
                          <p className="mt-1 line-clamp-2 text-xs text-slate-500">{p.descricao}</p>
                        )}
                        <div className="mt-2 flex items-center gap-3">
                          <span className="font-mono text-sm font-extrabold" style={{ color: accent }}>
                            {p.variacoes && p.variacoes.length > 0
                              ? `A partir de ${formatBRL(Math.min(...p.variacoes.map((v) => v.preco)))}`
                              : formatBRL(p.preco)}
                          </span>
                          {cfg.exibirTempoPreparo && p.tempoPreparoMin && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <Clock className="h-3 w-3" />
                              ~{p.tempoPreparoMin} min
                            </span>
                          )}
                          {!p.disponivel && (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                              Esgotado
                            </span>
                          )}
                        </div>
                      </div>

                      {cfg.exibirFotos && p.fotoUrl && (
                        <img
                          src={p.fotoUrl}
                          alt={p.nome}
                          className="h-20 w-24 shrink-0 rounded-xl object-cover"
                          referrerPolicy="no-referrer"
                          loading="lazy"
                        />
                      )}
                    </button>
                  ))}
                </div>
              ) : (
                /* Photo Grid Layout */
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {itens.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedProduct(p);
                        setSelectedVariacao(p.variacoes?.[0]?.id || '');
                      }}
                      className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-stone-200 bg-white text-left shadow-xs transition hover:shadow-md dark:border-slate-800 dark:bg-[#181B1F]"
                    >
                      <div>
                        {cfg.exibirFotos && p.fotoUrl && (
                          <div className="relative h-44 w-full overflow-hidden bg-stone-100">
                            <img
                              src={p.fotoUrl}
                              alt={p.nome}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                              referrerPolicy="no-referrer"
                              loading="lazy"
                            />
                            {p.seloDigital && (
                              <span
                                className="absolute left-3 top-3 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow"
                                style={{ backgroundColor: accent }}
                              >
                                {p.seloDigital}
                              </span>
                            )}
                            {!p.disponivel && (
                              <span className="absolute right-3 top-3 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                                Indisponível
                              </span>
                            )}
                          </div>
                        )}
                        <div className="p-3.5">
                          <h3 className="text-sm font-extrabold">{p.nome}</h3>
                          {p.descricao && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-500">{p.descricao}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-stone-100 px-3.5 py-2.5 dark:border-slate-800">
                        <span className="font-mono text-sm font-extrabold" style={{ color: accent }}>
                          {p.variacoes && p.variacoes.length > 0
                            ? `A partir de ${formatBRL(Math.min(...p.variacoes.map((v) => v.preco)))}`
                            : formatBRL(p.preco)}
                        </span>
                        {cfg.exibirTempoPreparo && p.tempoPreparoMin && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <Clock className="h-3 w-3" />
                            ~{p.tempoPreparoMin} min
                          </span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      </main>

      {/* Floating Customer QR Basket Button (when permitirPedidoClienteQr is active) */}
      {data?.estabelecimento?.permitirPedidoClienteQr && basket.length > 0 && (
        <div className="fixed bottom-4 left-4 right-4 z-30 mx-auto max-w-md">
          <button
            onClick={() => setBasketOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl px-5 py-3.5 text-sm font-extrabold text-white shadow-2xl"
            style={{ backgroundColor: accent }}
          >
            <span className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" />
              Sacola da Mesa ({basket.reduce((a, b) => a + b.quantidade, 0)})
            </span>
            <span className="font-mono">{formatBRL(basketTotal)}</span>
          </button>
        </div>
      )}

      {/* Product Full Detail Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-[#181B1F]">
            {cfg.exibirFotos && selectedProduct.fotoUrl ? (
              <div className="relative h-60 w-full bg-stone-100">
                <img
                  src={selectedProduct.fotoUrl}
                  alt={selectedProduct.nome}
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <button
                  onClick={() => setSelectedProduct(null)}
                  className="absolute right-3 top-3 rounded-full bg-black/55 p-2 text-white hover:bg-black/75"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-end p-4 pb-0">
                <button onClick={() => setSelectedProduct(null)} className="rounded-lg p-1">
                  <X className="h-5 w-5" />
                </button>
              </div>
            )}

            <div className="space-y-4 p-5">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-extrabold">{selectedProduct.nome}</h3>
                  <span className="shrink-0 font-mono text-lg font-extrabold" style={{ color: accent }}>
                    {formatBRL(
                      selectedProduct.variacoes?.find((v) => v.id === selectedVariacao)?.preco ??
                        selectedProduct.preco
                    )}
                  </span>
                </div>
                {selectedProduct.descricao && (
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {selectedProduct.descricao}
                  </p>
                )}
                {cfg.exibirTempoPreparo && selectedProduct.tempoPreparoMin && (
                  <p className="mt-2 inline-flex items-center gap-1 text-xs text-slate-400">
                    <Clock className="h-3.5 w-3.5" />
                    Tempo médio de preparo: ~{selectedProduct.tempoPreparoMin} minutos
                  </p>
                )}
              </div>

              {/* Variations */}
              {selectedProduct.variacoes && selectedProduct.variacoes.length > 0 && (
                <div>
                  <p className="text-xs font-extrabold uppercase text-slate-500">Opções / Tamanhos</p>
                  <div className="mt-2 space-y-1.5">
                    {selectedProduct.variacoes.map((v) => (
                      <label
                        key={v.id}
                        className="flex cursor-pointer items-center justify-between rounded-xl border border-stone-200 px-3 py-2 text-xs dark:border-slate-800"
                      >
                        <span className="flex items-center gap-2 font-semibold">
                          <input
                            type="radio"
                            name="qr-var"
                            checked={selectedVariacao === v.id}
                            onChange={() => setSelectedVariacao(v.id)}
                          />
                          {v.nome}
                        </span>
                        <span className="font-mono font-bold">{formatBRL(v.preco)}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {/* Add-on groups preview */}
              {selectedProduct.gruposAdicionais && selectedProduct.gruposAdicionais.length > 0 && (
                <div className="space-y-2">
                  {selectedProduct.gruposAdicionais.map((g) => (
                    <div
                      key={g.id}
                      className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40"
                    >
                      <p className="text-xs font-extrabold">{g.nome}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {g.opcoes.map((op) => (
                          <span
                            key={op.id}
                            className="rounded-lg bg-white px-2 py-1 text-[11px] font-medium shadow-2xs dark:bg-slate-800"
                          >
                            {op.nome} {op.preco > 0 ? `(+${formatBRL(op.preco)})` : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {data?.estabelecimento?.permitirPedidoClienteQr && selectedProduct.disponivel && (
                <div className="space-y-3 border-t border-stone-200 pt-3 dark:border-slate-800">
                  <input
                    value={itemObs}
                    onChange={(e) => setItemObs(e.target.value)}
                    placeholder="Alguma observação? (ex: sem cebola, ponto da carne)"
                    className="cp-input text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddToBasket(selectedProduct)}
                    className="w-full rounded-2xl py-3 text-xs font-extrabold text-white shadow"
                    style={{ backgroundColor: accent }}
                  >
                    Adicionar à Sacola da Mesa
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Basket Modal */}
      {basketOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl dark:bg-[#181B1F]">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                {activeMesa ? `Sacola — Mesa ${activeMesa}` : 'Sacola do Pedido'}
              </h3>
              <button onClick={() => setBasketOpen(false)} className="rounded-lg p-1">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5">
              {basket.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between rounded-xl border border-stone-200 p-3 text-xs dark:border-slate-800"
                >
                  <div>
                    <p className="font-bold">
                      {item.nome} {item.variacaoNome ? `(${item.variacaoNome})` : ''}
                    </p>
                    {item.observacoes && <p className="text-[11px] text-slate-500">{item.observacoes}</p>}
                    <p className="font-mono font-bold" style={{ color: accent }}>
                      {formatBRL(item.precoUnitario * item.quantidade)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        setBasket((prev) =>
                          prev
                            .map((x, i) => (i === idx ? { ...x, quantidade: x.quantidade - 1 } : x))
                            .filter((x) => x.quantidade > 0)
                        )
                      }
                      className="rounded-lg border border-stone-200 p-1"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-5 text-center font-bold">{item.quantidade}</span>
                    <button
                      onClick={() =>
                        setBasket((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, quantidade: x.quantidade + 1 } : x))
                        )
                      }
                      className="rounded-lg border border-stone-200 p-1"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-stone-200 pt-3 text-sm font-extrabold dark:border-slate-800">
              <span>Total estimado</span>
              <span className="font-mono" style={{ color: accent }}>
                {formatBRL(basketTotal)}
              </span>
            </div>
            <button
              onClick={() => handleSendQrBasket()}
              disabled={sending}
              className="mt-4 w-full rounded-2xl py-3.5 text-xs font-extrabold text-white shadow"
              style={{ backgroundColor: accent }}
            >
              {sending ? 'Enviando...' : 'Enviar Pedido para Atendimento da Mesa'}
            </button>
          </div>
        </div>
      )}

      {/* Modal: Informe o Nº da sua Comanda (sem botões de mesa) */}
      {comandaPromptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl dark:bg-[#181B1F]">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Qual é o nº da sua comanda?
              </h3>
              <button
                type="button"
                onClick={() => {
                  setComandaPromptOpen(false);
                  setPendingAction(null);
                  setComandaPromptError(null);
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Digite o número da sua comanda para identificarmos você e a sua mesa automaticamente.
            </p>

            {comandaPromptError && (
              <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                {comandaPromptError}
              </p>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                confirmComandaChoice(comandaInputVal);
              }}
              className="mt-4 flex gap-2"
            >
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={comandaInputVal}
                onChange={(e) => setComandaInputVal(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Nº da comanda (ex: 101)"
                className="cp-input flex-1 text-base font-extrabold"
                autoFocus
              />
              <button
                type="submit"
                disabled={!comandaInputVal.trim() || sending}
                className="rounded-xl px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50"
                style={{ backgroundColor: accent }}
              >
                {sending ? 'Enviando...' : 'Confirmar'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
