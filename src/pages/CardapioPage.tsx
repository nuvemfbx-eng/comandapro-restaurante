import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  CheckCircle2,
  PauseCircle,
  Camera,
  Star,
  QrCode,
  EyeOff,
  X,
  Package,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { apiRequest } from '../lib/api';
import { ImageUploadField } from '../components/ImageUploadField';
import {
  EstoqueItem,
  FichaTecnicaItem,
  GrupoAdicional,
  Produto,
  ProdutoVariacao,
  formatBRL,
} from '../types/domain';

const SELO_PRESETS = ['Sugestão do Chef', 'Mais Pedido', 'Novo', 'Especial da Casa', 'Promoção'];

export function CardapioPage({
  onOpenDigitalMenu,
  onOpenInsumos,
}: {
  onOpenDigitalMenu?: () => void;
  onOpenInsumos?: () => void;
}) {
  const { produtos, categorias, setores, estoque, can, notify } = useRestaurant();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('todas');
  const [fotoFilter, setFotoFilter] = useState<'todas' | 'com_foto' | 'sem_foto'>('todas');
  const [catModal, setCatModal] = useState(false);
  const [newCatNome, setNewCatNome] = useState('');
  const [newCatDescricao, setNewCatDescricao] = useState('');

  const [editing, setEditing] = useState<Partial<Produto> | null>(null);
  const [busy, setBusy] = useState(false);

  const [quickInsumoModal, setQuickInsumoModal] = useState(false);
  const [quickInsumoBusy, setQuickInsumoBusy] = useState(false);
  const [quickInsumoForm, setQuickInsumoForm] = useState({
    nome: '',
    tipo: 'ingrediente',
    unidade: 'g',
    quantidadeAtual: 1000,
    estoqueMinimo: 200,
    custoUnitario: 0,
  });

  const setoresObjMap = useMemo(() => new Map(setores.map((s) => [s.id, s])), [setores]);
  const setoresMap = useMemo(() => new Map(setores.map((s) => [s.id, s.nome])), [setores]);
  const catsMap = useMemo(() => new Map(categorias.map((c) => [c.id, c.nome])), [categorias]);

  const isFoodProductForm = (prod?: Partial<Produto> | null) => {
    if (!prod) return false;
    const setor = prod.setorId ? setoresObjMap.get(prod.setorId) : undefined;
    const setorCod = (setor?.codigo || '').toUpperCase();
    if (prod.setorId === 'setor-bar' || prod.setorId === 'setor-caixa' || setorCod === 'BAR' || setorCod === 'CAIXA') {
      return false;
    }
    const drinkCats = new Set([
      'cat-cervejas',
      'cat-cervejas-600',
      'cat-chopp',
      'cat-long-neck',
      'cat-especiais-bebidas',
      'cat-artesanais',
      'cat-nao-alcoolicas',
      'cat-refrigerantes',
      'cat-sucos',
      'cat-drinks',
      'cat-bebidas',
      'cat-combos-bebidas',
    ]);
    if (prod.categoriaId && drinkCats.has(prod.categoriaId)) return false;
    const catName = (prod.categoriaId ? catsMap.get(prod.categoriaId) || '' : '').toLowerCase();
    if (/\b(bebida|bebidas|cerveja|cervejas|chopp|long neck|refrigerante|refrigerantes|suco|sucos|drink|drinks|vinho|vinhos|alcoólicas|artesanais)\b/.test(catName)) {
      return false;
    }
    return true;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return produtos.filter((p) => {
      if (catFilter !== 'todas' && p.categoriaId !== catFilter) return false;
      if (fotoFilter === 'com_foto' && !p.fotoUrl) return false;
      if (fotoFilter === 'sem_foto' && p.fotoUrl) return false;
      if (q && !p.nome.toLowerCase().includes(q) && !p.codigo.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [produtos, catFilter, fotoFilter, search]);

  const statsFotos = useMemo(() => {
    const comFoto = produtos.filter((p) => Boolean(p.fotoUrl)).length;
    return { total: produtos.length, comFoto, semFoto: Math.max(0, produtos.length - comFoto) };
  }, [produtos]);

  const toggleDisponivel = async (p: Produto) => {
    try {
      await apiRequest(`/api/produtos/${p.id}`, {
        method: 'PATCH',
        body: { disponivel: !p.disponivel },
      });
      notify('info', p.disponivel ? `"${p.nome}" pausado` : `"${p.nome}" disponível novamente`);
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveProduct = async () => {
    if (!editing?.nome || !editing?.categoriaId || !editing?.setorId || busy) {
      notify('warning', 'Preencha os campos obrigatórios', 'Informe nome, categoria e setor de produção.');
      return;
    }
    const validFicha = (editing.fichaTecnica || []).filter((ft) => ft.estoqueItemId && Number(ft.quantidade) > 0);
    if (isFoodProductForm(editing) && validFicha.length === 0) {
      notify(
        'warning',
        'Ficha técnica obrigatória',
        'Produtos de comida precisam ter pelo menos um insumo vinculado na ficha técnica.'
      );
      return;
    }

    setBusy(true);
    try {
      const payload = { ...editing, fichaTecnica: validFicha };
      if (editing.id) {
        await apiRequest(`/api/produtos/${editing.id}`, { method: 'PATCH', body: payload });
        notify('success', 'Produto atualizado', 'Foto, dados e cardápio digital atualizados com sucesso.');
      } else {
        await apiRequest('/api/produtos', { method: 'POST', body: payload });
        notify('success', 'Produto cadastrado no cardápio!');
      }
      setEditing(null);
    } catch (err) {
      notify('error', 'Erro ao salvar produto', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCategory = async () => {
    if (!newCatNome.trim()) return;
    setBusy(true);
    try {
      await apiRequest('/api/categorias', {
        method: 'POST',
        body: { nome: newCatNome.trim(), descricao: newCatDescricao.trim() },
      });
      notify('success', 'Categoria criada');
      setNewCatNome('');
      setNewCatDescricao('');
      setCatModal(false);
    } catch (err) {
      notify('error', 'Erro', err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar produto ou código..."
              className="cp-input pl-9 text-xs"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="cp-input w-44 text-xs"
          >
            <option value="todas">Todas categorias</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
          <select
            value={fotoFilter}
            onChange={(e) => setFotoFilter(e.target.value as 'todas' | 'com_foto' | 'sem_foto')}
            className="cp-input w-44 text-xs"
          >
            <option value="todas">Fotos: Todos ({statsFotos.total})</option>
            <option value="com_foto">Com foto ({statsFotos.comFoto})</option>
            <option value="sem_foto">Sem foto ({statsFotos.semFoto})</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {onOpenInsumos && can('estoque_gerenciar') && (
            <button onClick={onOpenInsumos} className="cp-btn-secondary text-xs">
              <Package className="h-4 w-4 text-emerald-600" />
              Insumos da Ficha Técnica ({estoque.length})
            </button>
          )}
          {onOpenDigitalMenu && (
            <button onClick={onOpenDigitalMenu} className="cp-btn-secondary text-xs">
              <QrCode className="h-4 w-4 text-brand-600" />
              Configurar Cardápio Digital
            </button>
          )}
          <button onClick={() => setCatModal(true)} className="cp-btn-secondary text-xs">
            <Plus className="h-4 w-4" />
            Nova Categoria
          </button>
          <button
            onClick={() => {
              const defaultFoodCat =
                categorias.find(
                  (c) =>
                    ![
                      'cat-cervejas',
                      'cat-cervejas-600',
                      'cat-chopp',
                      'cat-long-neck',
                      'cat-especiais-bebidas',
                      'cat-artesanais',
                      'cat-nao-alcoolicas',
                      'cat-refrigerantes',
                      'cat-sucos',
                      'cat-drinks',
                      'cat-bebidas',
                      'cat-combos-bebidas',
                    ].includes(c.id)
                ) || categorias[0];
              const defaultKitchenSetor =
                setores.find((s) => s.id === 'setor-cozinha') ||
                setores.find((s) => s.id !== 'setor-bar' && s.id !== 'setor-caixa') ||
                setores[0];
              const firstIngredient = estoque.find((e) => e.tipo === 'ingrediente') || estoque[0];
              setEditing({
                codigo: '',
                nome: '',
                categoriaId: defaultFoodCat?.id || '',
                descricao: '',
                fotoUrl: '',
                preco: 0,
                custo: firstIngredient ? firstIngredient.custoUnitario : 0,
                setorId: defaultKitchenSetor?.id || 'setor-cozinha',
                tempoPreparoMin: 12,
                disponivel: true,
                ativo: true,
                visivelDigital: true,
                destaqueDigital: false,
                seloDigital: '',
                ordemDigital: 50,
                tipo: 'simples',
                variacoes: [],
                gruposAdicionais: [],
                fichaTecnica: firstIngredient
                  ? [
                      {
                        estoqueItemId: firstIngredient.id,
                        estoqueItemNome: firstIngredient.nome,
                        unidade: firstIngredient.unidade,
                        quantidade: 1,
                      },
                    ]
                  : [],
              });
            }}
            className="cp-btn-primary text-xs"
          >
            <Plus className="h-4 w-4" />
            Novo Produto
          </button>
        </div>
      </div>

      {/* Product Table */}
      <div className="cp-card overflow-x-auto p-4">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-stone-200 text-slate-500 dark:border-slate-800">
              <th className="py-2.5 pr-3">Foto / Produto</th>
              <th className="py-2.5 pr-3">Categoria</th>
              <th className="py-2.5 pr-3">Setor Produção</th>
              <th className="py-2.5 pr-3">Preço / Custo</th>
              <th className="py-2.5 pr-3">Cardápio Digital & Ficha</th>
              <th className="py-2.5 pr-3">Disponibilidade</th>
              <th className="py-2.5 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 dark:divide-slate-800/80">
            {filtered.map((p) => (
              <tr key={p.id}>
                <td className="py-3 pr-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setEditing(JSON.parse(JSON.stringify(p)))}
                      className="group relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-100 dark:border-slate-700 dark:bg-slate-800"
                      title={p.fotoUrl ? 'Clique para editar foto ou produto' : 'Clique para adicionar foto'}
                    >
                      {p.fotoUrl ? (
                        <img
                          src={p.fotoUrl}
                          alt={p.nome}
                          className="h-full w-full object-cover transition group-hover:scale-105"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <span className="flex h-full w-full flex-col items-center justify-center text-[9px] font-bold text-slate-400 group-hover:text-brand-600">
                          <Camera className="h-4 w-4" />
                          + Foto
                        </span>
                      )}
                    </button>
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{p.nome}</p>
                      <p className="font-mono text-[11px] text-slate-400">
                        {p.codigo} · {p.tempoPreparoMin} min
                      </p>
                    </div>
                  </div>
                </td>
                <td className="py-3 pr-3">{catsMap.get(p.categoriaId) || '-'}</td>
                <td className="py-3 pr-3">
                  <span className="rounded-md bg-stone-100 px-2 py-0.5 font-bold dark:bg-slate-800">
                    {setoresMap.get(p.setorId) || p.setorId}
                  </span>
                </td>
                <td className="py-3 pr-3 font-mono">
                  <p className="font-bold text-brand-600">{formatBRL(p.preco)}</p>
                  <p className="text-[11px] text-slate-400">Custo: {formatBRL(p.custo)}</p>
                </td>
                <td className="py-3 pr-3 text-[11px] text-slate-500">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {p.visivelDigital === false ? (
                      <span className="inline-flex items-center gap-1 rounded bg-stone-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                        <EyeOff className="h-3 w-3" />
                        Oculto no Digital
                      </span>
                    ) : p.destaqueDigital ? (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                        <Star className="h-3 w-3 fill-current" />
                        {p.seloDigital || 'Destaque'}
                      </span>
                    ) : null}
                    {p.variacoes?.length > 0 && <span>{p.variacoes.length} var.</span>}
                    {p.gruposAdicionais?.length > 0 && <span>{p.gruposAdicionais.length} grp adic.</span>}
                    {p.fichaTecnica?.length > 0 ? (
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {p.fichaTecnica.length} insumos
                      </span>
                    ) : isFoodProductForm(p) ? (
                      <span className="font-semibold text-amber-600 dark:text-amber-400">Sem ficha téc.</span>
                    ) : null}
                  </div>
                </td>
                <td className="py-3 pr-3">
                  <button
                    onClick={() => toggleDisponivel(p)}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-bold ${
                      p.disponivel
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                    }`}
                  >
                    {p.disponivel ? <CheckCircle2 className="h-3.5 w-3.5" /> : <PauseCircle className="h-3.5 w-3.5" />}
                    {p.disponivel ? 'Disponível' : 'Pausado'}
                  </button>
                </td>
                <td className="py-3 text-right">
                  <button
                    onClick={() => setEditing(JSON.parse(JSON.stringify(p)))}
                    className="cp-btn-secondary px-2.5 py-1 text-xs"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Editar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Product Editor Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">
                {editing.id ? `Editar: ${editing.nome}` : 'Cadastrar Novo Produto'}
              </h3>
              <button onClick={() => setEditing(null)} className="rounded-lg p-1 hover:bg-stone-100 dark:hover:bg-slate-800">
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Product Photo Upload / URL */}
            <div className="mt-4">
              <ImageUploadField
                label="Foto do Produto (exibida no Cardápio Digital e no App do Garçom)"
                value={editing.fotoUrl || ''}
                onChange={(fotoUrl) => setEditing({ ...editing, fotoUrl })}
                onError={(msg) => notify('error', 'Foto inválida', msg)}
                aspectClass="h-28 w-40"
                compressOptions={{ maxWidth: 800, maxHeight: 600, quality: 0.82 }}
              />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="cp-label">Nome do Produto</label>
                <input
                  value={editing.nome || ''}
                  onChange={(e) => setEditing({ ...editing, nome: e.target.value })}
                  placeholder="Ex: Combinado Salmão Premium (16 peças)"
                  className="cp-input"
                />
              </div>
              <div>
                <label className="cp-label">Código Interno</label>
                <input
                  value={editing.codigo || ''}
                  onChange={(e) => setEditing({ ...editing, codigo: e.target.value })}
                  placeholder="Ex: COZ010"
                  className="cp-input"
                />
              </div>
              <div>
                <label className="cp-label">Tipo</label>
                <select
                  value={editing.tipo || 'simples'}
                  onChange={(e) => setEditing({ ...editing, tipo: e.target.value as Produto['tipo'] })}
                  className="cp-input"
                >
                  <option value="simples">Produto Simples</option>
                  <option value="variacao">Com Variações / Tamanhos</option>
                  <option value="combo">Combo</option>
                </select>
              </div>
              <div>
                <label className="cp-label">Categoria</label>
                <select
                  value={editing.categoriaId || ''}
                  onChange={(e) => setEditing({ ...editing, categoriaId: e.target.value })}
                  className="cp-input"
                >
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="cp-label">Setor de Produção (Obrigatório)</label>
                <select
                  value={editing.setorId || ''}
                  onChange={(e) => setEditing({ ...editing, setorId: e.target.value })}
                  className="cp-input"
                >
                  {setores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="cp-label">Preço de Venda (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.preco ?? 0}
                  onChange={(e) => setEditing({ ...editing, preco: Number(e.target.value) })}
                  className="cp-input font-mono"
                />
              </div>
              <div>
                <label className="cp-label">Custo Estimado (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  value={editing.custo ?? 0}
                  onChange={(e) => setEditing({ ...editing, custo: Number(e.target.value) })}
                  className="cp-input font-mono"
                />
              </div>
              <div>
                <label className="cp-label">Tempo Estimado Preparo (min)</label>
                <input
                  type="number"
                  min={1}
                  value={editing.tempoPreparoMin ?? 10}
                  onChange={(e) => setEditing({ ...editing, tempoPreparoMin: Number(e.target.value) })}
                  className="cp-input"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="cp-label">Descrição (Ingredientes e apresentação no Cardápio Digital)</label>
                <textarea
                  rows={2}
                  value={editing.descricao || ''}
                  onChange={(e) => setEditing({ ...editing, descricao: e.target.value })}
                  placeholder="Descreva os ingredientes, acompanhamento e modo de preparo..."
                  className="cp-input"
                />
              </div>
            </div>

            {/* Digital Menu Visibility & Highlight Settings */}
            <div className="mt-5 rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
              <p className="text-xs font-extrabold uppercase text-slate-700 dark:text-slate-200">
                Exibição no Cardápio Digital
              </p>
              <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={editing.visivelDigital !== false}
                    onChange={(e) => setEditing({ ...editing, visivelDigital: e.target.checked })}
                    className="h-4 w-4 rounded border-stone-300 text-brand-600"
                  />
                  Mostrar este produto no Cardápio Digital
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={Boolean(editing.destaqueDigital)}
                    onChange={(e) => setEditing({ ...editing, destaqueDigital: e.target.checked })}
                    className="h-4 w-4 rounded border-stone-300 text-brand-600"
                  />
                  Destacar na vitrine "Destaques da Casa"
                </label>
              </div>
              {editing.destaqueDigital && (
                <div className="mt-3">
                  <label className="cp-label">Selo de Destaque (Opcional)</label>
                  <input
                    value={editing.seloDigital || ''}
                    onChange={(e) => setEditing({ ...editing, seloDigital: e.target.value })}
                    placeholder="Ex: Sugestão do Chef, Mais Pedido, Novo"
                    className="cp-input py-1.5 text-xs"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {SELO_PRESETS.map((selo) => (
                      <button
                        key={selo}
                        type="button"
                        onClick={() => setEditing({ ...editing, seloDigital: selo })}
                        className="rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 hover:bg-amber-200 dark:bg-amber-900/40 dark:text-amber-300"
                      >
                        {selo}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Variations Builder */}
            <div className="mt-5 border-t border-stone-200 pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold uppercase">Variações / Tamanhos (Ex: P, M, G)</p>
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      variacoes: [
                        ...(editing.variacoes || []),
                        { id: `var-${Date.now()}`, nome: 'Nova variação', preco: editing.preco || 0 },
                      ],
                    })
                  }
                  className="text-xs font-bold text-brand-600 hover:underline"
                >
                  + Adicionar Variação
                </button>
              </div>
              <div className="mt-2 space-y-2">
                {(editing.variacoes || []).map((v: ProdutoVariacao, idx: number) => (
                  <div key={v.id} className="flex items-center gap-2">
                    <input
                      value={v.nome}
                      onChange={(e) => {
                        const list = [...(editing.variacoes || [])];
                        list[idx] = { ...v, nome: e.target.value };
                        setEditing({ ...editing, variacoes: list });
                      }}
                      className="cp-input py-1.5 text-xs"
                      placeholder="Nome (ex: Grande)"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={v.preco}
                      onChange={(e) => {
                        const list = [...(editing.variacoes || [])];
                        list[idx] = { ...v, preco: Number(e.target.value) };
                        setEditing({ ...editing, variacoes: list });
                      }}
                      className="cp-input w-28 py-1.5 font-mono text-xs"
                    />
                    <button
                      onClick={() =>
                        setEditing({
                          ...editing,
                          variacoes: (editing.variacoes || []).filter((_, i) => i !== idx),
                        })
                      }
                      className="text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Additions Builder */}
            <div className="mt-5 border-t border-stone-200 pt-4 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold uppercase">Grupos de Adicionais / Complementos</p>
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      gruposAdicionais: [
                        ...(editing.gruposAdicionais || []),
                        {
                          id: `grp-${Date.now()}`,
                          nome: 'Adicionais',
                          obrigatorio: false,
                          min: 0,
                          max: 3,
                          opcoes: [{ id: `op-${Date.now()}`, nome: 'Extra', preco: 5 }],
                        },
                      ],
                    })
                  }
                  className="text-xs font-bold text-brand-600 hover:underline"
                >
                  + Adicionar Grupo
                </button>
              </div>
              <div className="mt-2 space-y-3">
                {(editing.gruposAdicionais || []).map((grp: GrupoAdicional, gIdx: number) => (
                  <div key={grp.id} className="rounded-xl border border-stone-200 p-3 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={grp.nome}
                        onChange={(e) => {
                          const list = [...(editing.gruposAdicionais || [])];
                          list[gIdx] = { ...grp, nome: e.target.value };
                          setEditing({ ...editing, gruposAdicionais: list });
                        }}
                        className="cp-input flex-1 py-1 text-xs"
                      />
                      <label className="flex items-center gap-1 text-xs">
                        <input
                          type="checkbox"
                          checked={grp.obrigatorio}
                          onChange={(e) => {
                            const list = [...(editing.gruposAdicionais || [])];
                            list[gIdx] = { ...grp, obrigatorio: e.target.checked, min: e.target.checked ? 1 : 0 };
                            setEditing({ ...editing, gruposAdicionais: list });
                          }}
                        />
                        Obrig.
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={grp.max}
                        onChange={(e) => {
                          const list = [...(editing.gruposAdicionais || [])];
                          list[gIdx] = { ...grp, max: Number(e.target.value) };
                          setEditing({ ...editing, gruposAdicionais: list });
                        }}
                        className="cp-input w-16 py-1 text-xs"
                        title="Máximo"
                      />
                      <button
                        onClick={() =>
                          setEditing({
                            ...editing,
                            gruposAdicionais: (editing.gruposAdicionais || []).filter((_, i) => i !== gIdx),
                          })
                        }
                        className="text-red-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-2 space-y-1.5 pl-2">
                      {grp.opcoes.map((op, oIdx) => (
                        <div key={op.id} className="flex items-center gap-2">
                          <input
                            value={op.nome}
                            onChange={(e) => {
                              const list = [...(editing.gruposAdicionais || [])];
                              const ops = [...grp.opcoes];
                              ops[oIdx] = { ...op, nome: e.target.value };
                              list[gIdx] = { ...grp, opcoes: ops };
                              setEditing({ ...editing, gruposAdicionais: list });
                            }}
                            className="cp-input py-1 text-xs"
                            placeholder="Opção (ex: Bacon)"
                          />
                          <input
                            type="number"
                            step="0.01"
                            value={op.preco}
                            onChange={(e) => {
                              const list = [...(editing.gruposAdicionais || [])];
                              const ops = [...grp.opcoes];
                              ops[oIdx] = { ...op, preco: Number(e.target.value) };
                              list[gIdx] = { ...grp, opcoes: ops };
                              setEditing({ ...editing, gruposAdicionais: list });
                            }}
                            className="cp-input w-24 py-1 font-mono text-xs"
                          />
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          const list = [...(editing.gruposAdicionais || [])];
                          list[gIdx] = {
                            ...grp,
                            opcoes: [...grp.opcoes, { id: `op-${Date.now()}`, nome: '', preco: 0 }],
                          };
                          setEditing({ ...editing, gruposAdicionais: list });
                        }}
                        className="text-[11px] font-bold text-brand-600"
                      >
                        + Opção
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Technical Sheet (Ficha Técnica) linked to Stock */}
            <div className="mt-5 border-t border-stone-200 pt-4 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-extrabold uppercase">
                    Ficha Técnica (Baixa Automática de Estoque)
                  </p>
                  {isFoodProductForm(editing) ? (
                    <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-brand-700 dark:bg-brand-900/40 dark:text-brand-300">
                      Obrigatória para comida
                    </span>
                  ) : (
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800">
                      Opcional para bebida
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {can('estoque_gerenciar') && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickInsumoForm({
                          nome: '',
                          tipo: 'ingrediente',
                          unidade: 'g',
                          quantidadeAtual: 1000,
                          estoqueMinimo: 200,
                          custoUnitario: 0,
                        });
                        setQuickInsumoModal(true);
                      }}
                      className="text-xs font-bold text-brand-600 hover:underline"
                    >
                      + Cadastrar Novo Insumo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const first = estoque.find((e) => e.tipo === 'ingrediente') || estoque[0];
                      if (!first) {
                        notify('warning', 'Cadastre um insumo clicando em "+ Cadastrar Novo Insumo" ou na aba Insumos & Estoque.');
                        return;
                      }
                      setEditing({
                        ...editing,
                        fichaTecnica: [
                          ...(editing.fichaTecnica || []),
                          {
                            estoqueItemId: first.id,
                            estoqueItemNome: first.nome,
                            unidade: first.unidade,
                            quantidade: 1,
                          },
                        ],
                      });
                    }}
                    className="text-xs font-bold text-emerald-600 hover:underline"
                  >
                    + Vincular Insumo
                  </button>
                </div>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Os insumos listados abaixo ficam cadastrados em <strong>Gestão → Insumos & Estoque</strong> (você também pode criar um novo insumo direto por aqui).
              </p>

              {isFoodProductForm(editing) && (editing.fichaTecnica || []).length === 0 && (
                <p className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                  Vincule pelo menos um ingrediente/insumo para salvar este prato ou porção.
                </p>
              )}

              <div className="mt-2 space-y-2">
                {(editing.fichaTecnica || []).map((ft: FichaTecnicaItem, idx: number) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={ft.estoqueItemId}
                      onChange={(e) => {
                        const found = estoque.find((x) => x.id === e.target.value);
                        if (!found) return;
                        const list = [...(editing.fichaTecnica || [])];
                        list[idx] = {
                          estoqueItemId: found.id,
                          estoqueItemNome: found.nome,
                          unidade: found.unidade,
                          quantidade: ft.quantidade,
                        };
                        setEditing({ ...editing, fichaTecnica: list });
                      }}
                      className="cp-input py-1.5 text-xs"
                    >
                      {estoque.map((es) => (
                        <option key={es.id} value={es.id}>
                          {es.nome} ({es.unidade}) — {formatBRL(es.custoUnitario)}/{es.unidade}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={ft.quantidade}
                      onChange={(e) => {
                        const list = [...(editing.fichaTecnica || [])];
                        list[idx] = { ...ft, quantidade: Number(e.target.value) };
                        setEditing({ ...editing, fichaTecnica: list });
                      }}
                      className="cp-input w-24 py-1.5 font-mono text-xs"
                    />
                    <span className="w-10 text-xs text-slate-400">{ft.unidade}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          fichaTecnica: (editing.fichaTecnica || []).filter((_, i) => i !== idx),
                        })
                      }
                      className="text-red-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {(editing.fichaTecnica || []).length > 0 && (
                <div className="mt-2.5 flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-xs dark:bg-slate-900">
                  <span className="text-slate-500">
                    Custo calculado pela ficha técnica:{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {formatBRL(
                        (editing.fichaTecnica || []).reduce((acc, ft) => {
                          const est = estoque.find((e) => e.id === ft.estoqueItemId);
                          return acc + (est?.custoUnitario || 0) * (Number(ft.quantidade) || 0);
                        }, 0)
                      )}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const calc = (editing.fichaTecnica || []).reduce((acc, ft) => {
                        const est = estoque.find((e) => e.id === ft.estoqueItemId);
                        return acc + (est?.custoUnitario || 0) * (Number(ft.quantidade) || 0);
                      }, 0);
                      setEditing({ ...editing, custo: Math.round(calc * 100) / 100 });
                    }}
                    className="font-bold text-brand-600 hover:underline"
                  >
                    Aplicar no custo do produto
                  </button>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setEditing(null)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button onClick={handleSaveProduct} disabled={busy} className="cp-btn-primary">
                {busy ? 'Salvando...' : 'Salvar Produto'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Category Modal */}
      {catModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-lg font-extrabold">Nova Categoria do Cardápio</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="cp-label">Nome da Categoria</label>
                <input
                  value={newCatNome}
                  onChange={(e) => setNewCatNome(e.target.value)}
                  placeholder="Ex: Especiais do Chef"
                  className="cp-input"
                />
              </div>
              <div>
                <label className="cp-label">Subtítulo no Cardápio Digital (Opcional)</label>
                <input
                  value={newCatDescricao}
                  onChange={(e) => setNewCatDescricao(e.target.value)}
                  placeholder="Ex: Pratos exclusivos servidos no jantar"
                  className="cp-input"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setCatModal(false)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button onClick={handleCreateCategory} disabled={busy} className="cp-btn-primary">
                Criar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Create Insumo Modal (directly from Ficha Técnica) */}
      {quickInsumoModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#181B1F]">
            <h3 className="text-lg font-extrabold">Novo Insumo da Ficha Técnica</h3>
            <p className="mt-1 text-xs text-slate-500">
              Será salvo em <strong>Gestão → Insumos & Estoque</strong> e já vinculado a este prato.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="cp-label">Nome do Insumo *</label>
                <input
                  value={quickInsumoForm.nome}
                  onChange={(e) => setQuickInsumoForm({ ...quickInsumoForm, nome: e.target.value })}
                  placeholder="Ex: Queijo Brie, Picanha, Azeite Trufado..."
                  className="cp-input"
                />
              </div>
              <div>
                <label className="cp-label">Tipo</label>
                <select
                  value={quickInsumoForm.tipo}
                  onChange={(e) => setQuickInsumoForm({ ...quickInsumoForm, tipo: e.target.value })}
                  className="cp-input"
                >
                  <option value="ingrediente">Ingrediente (Ficha Téc.)</option>
                  <option value="insumo">Insumo / Molho</option>
                  <option value="bebida">Bebida</option>
                  <option value="embalagem">Embalagem</option>
                </select>
              </div>
              <div>
                <label className="cp-label">Unidade da Receita</label>
                <select
                  value={quickInsumoForm.unidade}
                  onChange={(e) => setQuickInsumoForm({ ...quickInsumoForm, unidade: e.target.value })}
                  className="cp-input"
                >
                  {['g', 'kg', 'ml', 'L', 'un', 'fatia', 'folha', 'porção'].map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="cp-label">Saldo Inicial ({quickInsumoForm.unidade})</label>
                <input
                  type="number"
                  step="0.01"
                  value={quickInsumoForm.quantidadeAtual}
                  onChange={(e) =>
                    setQuickInsumoForm({ ...quickInsumoForm, quantidadeAtual: Number(e.target.value) })
                  }
                  className="cp-input font-mono"
                />
              </div>
              <div>
                <label className="cp-label">Custo por {quickInsumoForm.unidade} (R$)</label>
                <input
                  type="number"
                  step="0.001"
                  value={quickInsumoForm.custoUnitario}
                  onChange={(e) =>
                    setQuickInsumoForm({ ...quickInsumoForm, custoUnitario: Number(e.target.value) })
                  }
                  className="cp-input font-mono"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setQuickInsumoModal(false)} className="cp-btn-secondary">
                Cancelar
              </button>
              <button
                type="button"
                disabled={quickInsumoBusy || !quickInsumoForm.nome.trim()}
                onClick={async () => {
                  setQuickInsumoBusy(true);
                  try {
                    const created = await apiRequest<EstoqueItem>('/api/estoque', {
                      method: 'POST',
                      body: quickInsumoForm,
                    });
                    if (editing) {
                      setEditing({
                        ...editing,
                        fichaTecnica: [
                          ...(editing.fichaTecnica || []),
                          {
                            estoqueItemId: created.id,
                            estoqueItemNome: created.nome,
                            unidade: created.unidade,
                            quantidade: 1,
                          },
                        ],
                      });
                    }
                    notify('success', `Insumo "${created.nome}" cadastrado e vinculado!`);
                    setQuickInsumoModal(false);
                  } catch (err) {
                    notify(
                      'error',
                      'Erro ao cadastrar insumo',
                      err instanceof Error ? err.message : String(err)
                    );
                  } finally {
                    setQuickInsumoBusy(false);
                  }
                }}
                className="cp-btn-primary"
              >
                {quickInsumoBusy ? 'Salvando...' : 'Salvar e Vincular'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
