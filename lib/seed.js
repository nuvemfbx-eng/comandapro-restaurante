import crypto from 'node:crypto';
import {
  PONTO_CATEGORIAS,
  PONTO_ESTOQUE_ITENS,
  buildPontoDaAreiaProducts,
} from './ponto-da-areia-menu.js';

export const DEFAULT_ESTAB_ID = 'principal';

async function commitOpsInChunks(db, ops, chunkSize = 350) {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = db.batch();
    const slice = ops.slice(i, i + chunkSize);
    for (const op of slice) {
      if (op.type === 'set') {
        batch.set(op.ref, op.data, op.options || {});
      } else if (op.type === 'update') {
        batch.update(op.ref, op.data);
      } else if (op.type === 'delete') {
        batch.delete(op.ref);
      }
    }
    await batch.commit();
  }
}

const INITIAL_SETORES = [
  { id: 'setor-bar', nome: 'Bar', codigo: 'BAR', cor: '#0284C7', ativo: true },
  { id: 'setor-cozinha', nome: 'Cozinha', codigo: 'COZINHA', cor: '#DC5332', ativo: true },
  { id: 'setor-japones', nome: 'Japonês', codigo: 'JAPONES', cor: '#E11D48', ativo: true },
  { id: 'setor-petiscos', nome: 'Petiscos', codigo: 'PETISCOS', cor: '#0D9488', ativo: true },
  { id: 'setor-sobremesas', nome: 'Sobremesas', codigo: 'SOBREMESAS', cor: '#D97706', ativo: true },
  { id: 'setor-churrasqueira', nome: 'Churrasqueira', codigo: 'CHURRASQUEIRA', cor: '#B91C1C', ativo: true },
  { id: 'setor-caixa', nome: 'Caixa', codigo: 'CAIXA', cor: '#475569', ativo: true },
];

const INITIAL_ESTOQUE_ITENS = [
  { id: 'est-pao', nome: 'Pão Brioche Artesanal', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 80, estoqueMinimo: 20, custoUnitario: 2.2, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-carne-burger', nome: 'Blend Bovino 150g', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 12000, estoqueMinimo: 3000, custoUnitario: 0.055, fornecedorId: 'forn-carnes', ativo: true },
  { id: 'est-queijo', nome: 'Queijo Cheddar Fatiado', tipo: 'ingrediente', unidade: 'fatia', quantidadeAtual: 200, estoqueMinimo: 40, custoUnitario: 0.9, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-molho', nome: 'Molho Especial da Casa', tipo: 'insumo', unidade: 'g', quantidadeAtual: 4000, estoqueMinimo: 800, custoUnitario: 0.03, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-picanha', nome: 'Picanha Bovina Maturada', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 18000, estoqueMinimo: 4000, custoUnitario: 0.095, fornecedorId: 'forn-carnes', ativo: true },
  { id: 'est-batata', nome: 'Batata Palito Pré-Frita', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 15000, estoqueMinimo: 3000, custoUnitario: 0.018, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-pao-italiano', nome: 'Pão Italiano Fatiado', tipo: 'ingrediente', unidade: 'fatia', quantidadeAtual: 120, estoqueMinimo: 24, custoUnitario: 0.95, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-tomate-confit', nome: 'Tomate Confit & Manjericão', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 5000, estoqueMinimo: 1000, custoUnitario: 0.035, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-massa-pizza', nome: 'Disco Massa Fermentação Natural', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 60, estoqueMinimo: 15, custoUnitario: 4.5, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-mussarela', nome: 'Queijo Mussarela Ralado', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 14000, estoqueMinimo: 3000, custoUnitario: 0.042, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-calabresa', nome: 'Linguiça Calabresa Defumada', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 9000, estoqueMinimo: 2000, custoUnitario: 0.038, fornecedorId: 'forn-carnes', ativo: true },
  { id: 'est-massa-penne', nome: 'Massa Grano Duro Penne', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 10000, estoqueMinimo: 2000, custoUnitario: 0.022, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-molho-queijos', nome: 'Base Cremosa Quatro Queijos', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 6000, estoqueMinimo: 1200, custoUnitario: 0.052, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-pudim-base', nome: 'Porção Pudim de Leite Artesanal', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 45, estoqueMinimo: 10, custoUnitario: 4.5, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-petit-bolo', nome: 'Bolinho Petit Gâteau Chocolate', tipo: 'ingrediente', unidade: 'un', quantidadeAtual: 40, estoqueMinimo: 10, custoUnitario: 5.2, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-sorvete-creme', nome: 'Sorvete Artesanal de Creme', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 5000, estoqueMinimo: 1000, custoUnitario: 0.032, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-salmao', nome: 'Salmão Fresco Limpo', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 10000, estoqueMinimo: 2500, custoUnitario: 0.115, fornecedorId: 'forn-carnes', ativo: true },
  { id: 'est-arroz-shari', nome: 'Arroz Japonês Shari Temperado', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 12000, estoqueMinimo: 2500, custoUnitario: 0.018, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-nori', nome: 'Alga Marinha Nori', tipo: 'ingrediente', unidade: 'folha', quantidadeAtual: 200, estoqueMinimo: 40, custoUnitario: 0.85, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-cream-cheese', nome: 'Cream Cheese Culinário', tipo: 'ingrediente', unidade: 'g', quantidadeAtual: 5000, estoqueMinimo: 1000, custoUnitario: 0.045, fornecedorId: 'forn-horti', ativo: true },
  { id: 'est-cerveja-600', nome: 'Cerveja Heineken 600ml', tipo: 'bebida', unidade: 'un', quantidadeAtual: 96, estoqueMinimo: 24, custoUnitario: 9.5, fornecedorId: 'forn-bebidas', ativo: true },
  { id: 'est-chopp', nome: 'Barril Chopp Pilsen', tipo: 'bebida', unidade: 'ml', quantidadeAtual: 50000, estoqueMinimo: 10000, custoUnitario: 0.014, fornecedorId: 'forn-bebidas', ativo: true },
  { id: 'est-refri-lata', nome: 'Refrigerante Lata 350ml', tipo: 'bebida', unidade: 'un', quantidadeAtual: 120, estoqueMinimo: 30, custoUnitario: 3.1, fornecedorId: 'forn-bebidas', ativo: true },
  { id: 'est-agua', nome: 'Água Mineral 500ml', tipo: 'bebida', unidade: 'un', quantidadeAtual: 90, estoqueMinimo: 20, custoUnitario: 1.5, fornecedorId: 'forn-bebidas', ativo: true },
  { id: 'est-cachaca', nome: 'Cachaça Artesanal', tipo: 'bebida', unidade: 'ml', quantidadeAtual: 6000, estoqueMinimo: 1500, custoUnitario: 0.04, fornecedorId: 'forn-bebidas', ativo: true },
  { id: 'est-embalagem', nome: 'Embalagem Térmica Delivery', tipo: 'embalagem', unidade: 'un', quantidadeAtual: 150, estoqueMinimo: 30, custoUnitario: 1.8, fornecedorId: 'forn-horti', ativo: true },
];

const DEFAULT_FOOD_RECIPES = {
  'prod-burger': [
    { estoqueItemId: 'est-pao', estoqueItemNome: 'Pão Brioche Artesanal', unidade: 'un', quantidade: 1 },
    { estoqueItemId: 'est-carne-burger', estoqueItemNome: 'Blend Bovino 150g', unidade: 'g', quantidade: 150 },
    { estoqueItemId: 'est-queijo', estoqueItemNome: 'Queijo Cheddar Fatiado', unidade: 'fatia', quantidade: 2 },
    { estoqueItemId: 'est-molho', estoqueItemNome: 'Molho Especial da Casa', unidade: 'g', quantidade: 20 },
  ],
  'prod-picanha': [
    { estoqueItemId: 'est-picanha', estoqueItemNome: 'Picanha Bovina Maturada', unidade: 'g', quantidade: 400 },
  ],
  'prod-batata': [
    { estoqueItemId: 'est-batata', estoqueItemNome: 'Batata Palito Pré-Frita', unidade: 'g', quantidade: 450 },
    { estoqueItemId: 'est-molho', estoqueItemNome: 'Molho Especial da Casa', unidade: 'g', quantidade: 40 },
  ],
  'prod-bruschetta': [
    { estoqueItemId: 'est-pao-italiano', estoqueItemNome: 'Pão Italiano Fatiado', unidade: 'fatia', quantidade: 4 },
    { estoqueItemId: 'est-tomate-confit', estoqueItemNome: 'Tomate Confit & Manjericão', unidade: 'g', quantidade: 140 },
  ],
  'prod-pizza': [
    { estoqueItemId: 'est-massa-pizza', estoqueItemNome: 'Disco Massa Fermentação Natural', unidade: 'un', quantidade: 1 },
    { estoqueItemId: 'est-mussarela', estoqueItemNome: 'Queijo Mussarela Ralado', unidade: 'g', quantidade: 250 },
    { estoqueItemId: 'est-calabresa', estoqueItemNome: 'Linguiça Calabresa Defumada', unidade: 'g', quantidade: 180 },
  ],
  'prod-penne': [
    { estoqueItemId: 'est-massa-penne', estoqueItemNome: 'Massa Grano Duro Penne', unidade: 'g', quantidade: 220 },
    { estoqueItemId: 'est-molho-queijos', estoqueItemNome: 'Base Cremosa Quatro Queijos', unidade: 'g', quantidade: 160 },
  ],
  'prod-pudim': [
    { estoqueItemId: 'est-pudim-base', estoqueItemNome: 'Porção Pudim de Leite Artesanal', unidade: 'un', quantidade: 1 },
  ],
  'prod-petit': [
    { estoqueItemId: 'est-petit-bolo', estoqueItemNome: 'Bolinho Petit Gâteau Chocolate', unidade: 'un', quantidade: 1 },
    { estoqueItemId: 'est-sorvete-creme', estoqueItemNome: 'Sorvete Artesanal de Creme', unidade: 'g', quantidade: 80 },
  ],
  'prod-combinado-sushi': [
    { estoqueItemId: 'est-salmao', estoqueItemNome: 'Salmão Fresco Limpo', unidade: 'g', quantidade: 220 },
    { estoqueItemId: 'est-arroz-shari', estoqueItemNome: 'Arroz Japonês Shari Temperado', unidade: 'g', quantidade: 180 },
    { estoqueItemId: 'est-nori', estoqueItemNome: 'Alga Marinha Nori', unidade: 'folha', quantidade: 2 },
  ],
  'prod-temaki-salmao': [
    { estoqueItemId: 'est-salmao', estoqueItemNome: 'Salmão Fresco Limpo', unidade: 'g', quantidade: 110 },
    { estoqueItemId: 'est-arroz-shari', estoqueItemNome: 'Arroz Japonês Shari Temperado', unidade: 'g', quantidade: 90 },
    { estoqueItemId: 'est-nori', estoqueItemNome: 'Alga Marinha Nori', unidade: 'folha', quantidade: 1 },
    { estoqueItemId: 'est-cream-cheese', estoqueItemNome: 'Cream Cheese Culinário', unidade: 'g', quantidade: 30 },
  ],
};

/**
 * Aplica migrações idempotentes em estabelecimentos já existentes:
 * 1) Substitui setor Copa por Petiscos e adiciona o setor Japonês na cozinha (com impressora dedicada)
 * 2) Adiciona categoria Culinária Japonesa e novos insumos de estoque
 * 3) Garante que todas as comidas cadastradas tenham ficha técnica preenchida
 */
export async function syncCatalogUpgrades(db) {
  const now = new Date().toISOString();
  const migRef = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('migrations');
  const migSnap = await migRef.get();
  if (migSnap.exists && migSnap.data()?.japonesPetiscosFichaV1) {
    await syncDigitalMenuPhotosUpgrade(db);
    await syncPontoDaAreiaCatalogV1(db);
    await removeTestClienteV1(db);
    await resetTestDataAndMesasLayoutV1(db);
    return;
  }

  const batch = db.batch();

  // 1. Troca Copa -> Petiscos (atualiza setor-copa caso exista e cria/garante setor-petiscos e setor-japones)
  const copaSnap = await db.collection('setores').doc('setor-copa').get();
  if (copaSnap.exists) {
    batch.update(copaSnap.ref, {
      nome: 'Petiscos',
      codigo: 'PETISCOS',
      cor: '#0D9488',
      ativo: true,
    });
  } else {
    batch.set(
      db.collection('setores').doc('setor-petiscos'),
      {
        id: 'setor-petiscos',
        nome: 'Petiscos',
        codigo: 'PETISCOS',
        cor: '#0D9488',
        ativo: true,
        estabelecimentoId: DEFAULT_ESTAB_ID,
      },
      { merge: true }
    );
  }

  const petiscosSectorId = copaSnap.exists ? 'setor-copa' : 'setor-petiscos';

  batch.set(
    db.collection('setores').doc('setor-japones'),
    {
      id: 'setor-japones',
      nome: 'Japonês',
      codigo: 'JAPONES',
      cor: '#E11D48',
      ativo: true,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    },
    { merge: true }
  );

  // Impressoras para Japonês e Petiscos (se não existirem)
  const [impJapSnap, impPetSnap] = await Promise.all([
    db.collection('impressoras').doc('imp-japones').get(),
    db.collection('impressoras').doc('imp-petiscos').get(),
  ]);
  if (!impJapSnap.exists) {
    batch.set(db.collection('impressoras').doc('imp-japones'), {
      id: 'imp-japones',
      nome: 'Impressora Cozinha Japonesa',
      setorId: 'setor-japones',
      setorNome: 'Japonês',
      tipo: 'termica',
      larguraMm: 80,
      conexao: 'rede',
      ip: '192.168.1.105',
      porta: 9100,
      usbDevice: '',
      impressoraReservaId: 'imp-cozinha',
      ativa: true,
      online: false,
      ultimoHeartbeat: null,
      vias: 1,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    });
  }
  if (!impPetSnap.exists) {
    batch.set(db.collection('impressoras').doc('imp-petiscos'), {
      id: 'imp-petiscos',
      nome: 'Impressora de Petiscos',
      setorId: petiscosSectorId,
      setorNome: 'Petiscos',
      tipo: 'termica',
      larguraMm: 80,
      conexao: 'rede',
      ip: '192.168.1.106',
      porta: 9100,
      usbDevice: '',
      impressoraReservaId: 'imp-cozinha',
      ativa: true,
      online: false,
      ultimoHeartbeat: null,
      vias: 1,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    });
  }

  // Categoria Japonês
  batch.set(
    db.collection('categorias').doc('cat-japones'),
    {
      id: 'cat-japones',
      nome: 'Japonês & Sushi',
      ordem: 8,
      icone: 'fish',
      ativa: true,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    },
    { merge: true }
  );

  // Garante novos insumos no estoque sem sobrescrever saldos já existentes
  const existingStockSnap = await db.collection('estoque').get();
  const existingStockIds = new Set(existingStockSnap.docs.map((d) => d.id));
  for (const estItem of INITIAL_ESTOQUE_ITENS) {
    if (!existingStockIds.has(estItem.id)) {
      batch.set(db.collection('estoque').doc(estItem.id), {
        ...estItem,
        estabelecimentoId: DEFAULT_ESTAB_ID,
      });
    }
  }

  // Adiciona pratos japoneses exemplo se ainda não existirem
  const japProducts = [
    {
      id: 'prod-combinado-sushi',
      codigo: 'JAP001',
      nome: 'Combinado Salmão Premium (16 peças)',
      categoriaId: 'cat-japones',
      descricao: '6 sashimis de salmão, 4 niguiris, 4 uramakis philadelphia e 2 jyos.',
      preco: 74.0,
      custo: 28.5,
      setorId: 'setor-japones',
      tempoPreparoMin: 16,
      disponivel: true,
      ativo: true,
      tipo: 'simples',
      variacoes: [],
      gruposAdicionais: [
        {
          id: 'grp-jap-acomp',
          nome: 'Acompanhamentos',
          obrigatorio: false,
          min: 0,
          max: 3,
          opcoes: [
            { id: 'op-wasabi', nome: 'Wasabi e gengibre', preco: 0 },
            { id: 'op-tarê', nome: 'Molho tarê extra', preco: 3.0 },
            { id: 'op-cream', nome: 'Cream cheese extra', preco: 5.0 },
          ],
        },
      ],
      fichaTecnica: DEFAULT_FOOD_RECIPES['prod-combinado-sushi'],
    },
    {
      id: 'prod-temaki-salmao',
      codigo: 'JAP002',
      nome: 'Temaki Salmão Completo',
      categoriaId: 'cat-japones',
      descricao: 'Cone crocante de alga nori recheado com salmão fresco em cubos, arroz shari, cream cheese e cebolinha.',
      preco: 34.0,
      custo: 14.2,
      setorId: 'setor-japones',
      tempoPreparoMin: 10,
      disponivel: true,
      ativo: true,
      tipo: 'simples',
      variacoes: [],
      gruposAdicionais: [],
      fichaTecnica: DEFAULT_FOOD_RECIPES['prod-temaki-salmao'],
    },
  ];

  const existingProdsSnap = await db.collection('produtos').get();
  const existingProdMap = new Map(existingProdsSnap.docs.map((d) => [d.id, d]));

  for (const jp of japProducts) {
    if (!existingProdMap.has(jp.id)) {
      const { custo, ...pub } = jp;
      batch.set(db.collection('produtos').doc(jp.id), { ...pub, estabelecimentoId: DEFAULT_ESTAB_ID });
      batch.set(db.collection('produtos_custos').doc(jp.id), {
        produtoId: jp.id,
        custo,
        variacoesCustos: {},
        atualizadoEm: now,
        estabelecimentoId: DEFAULT_ESTAB_ID,
      });
    }
  }

  // Garante ficha técnica em todos os produtos de comida existentes e move Batata/Bruschetta para Petiscos
  for (const [prodId, docSnap] of existingProdMap.entries()) {
    const data = docSnap.data();
    const isDrink = data.setorId === 'setor-bar';
    const currentFt = Array.isArray(data.fichaTecnica) ? data.fichaTecnica : [];
    const patch = {};

    if (prodId === 'prod-batata' || prodId === 'prod-bruschetta') {
      if (data.setorId === 'setor-cozinha' || data.setorId === 'setor-copa') {
        patch.setorId = petiscosSectorId;
      }
    }

    if (!isDrink && currentFt.length === 0) {
      patch.fichaTecnica = DEFAULT_FOOD_RECIPES[prodId] || [
        {
          estoqueItemId: 'est-molho',
          estoqueItemNome: 'Molho Especial da Casa',
          unidade: 'g',
          quantidade: 30,
        },
      ];
    }

    if (Object.keys(patch).length > 0) {
      batch.update(docSnap.ref, patch);
    }
  }

  batch.set(migRef, { japonesPetiscosFichaV1: true, atualizadoEm: now }, { merge: true });
  await batch.commit();
  await syncDigitalMenuPhotosUpgrade(db);
  await syncPontoDaAreiaCatalogV1(db);
}

/**
 * Remove os produtos/categorias de teste iniciais e cadastra integralmente os 7 cardápios do Ponto da Areia.
 * Executa apenas uma vez (idempotente via meta/migrations.pontoDaAreiaMenuV1).
 */
export async function syncPontoDaAreiaCatalogV1(db) {
  const migRef = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('migrations');
  const migSnap = await migRef.get();
  if (migSnap.exists && migSnap.data()?.pontoDaAreiaMenuV1) {
    return;
  }

  const now = new Date().toISOString();
  const ops = [];

  // 1. Resolve setores reais existentes no banco (ou cria os faltantes)
  const setoresSnap = await db.collection('setores').get();
  const setorDocs = setoresSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const findSetorId = (matchFn, fallbackObj) => {
    const found = setorDocs.find(matchFn);
    if (found) return found.id;
    ops.push({
      type: 'set',
      ref: db.collection('setores').doc(fallbackObj.id),
      data: { ...fallbackObj, estabelecimentoId: DEFAULT_ESTAB_ID },
      options: { merge: true },
    });
    return fallbackObj.id;
  };

  const barSetorId = findSetorId(
    (s) => s.id === 'setor-bar' || String(s.codigo || '').toUpperCase() === 'BAR',
    { id: 'setor-bar', nome: 'Bar', codigo: 'BAR', cor: '#0284C7', ativo: true }
  );
  const cozinhaSetorId = findSetorId(
    (s) => s.id === 'setor-cozinha' || String(s.codigo || '').toUpperCase() === 'COZINHA',
    { id: 'setor-cozinha', nome: 'Cozinha', codigo: 'COZINHA', cor: '#DC5332', ativo: true }
  );
  const japonesSetorId = findSetorId(
    (s) => s.id === 'setor-japones' || String(s.codigo || '').toUpperCase() === 'JAPONES',
    { id: 'setor-japones', nome: 'Japonês', codigo: 'JAPONES', cor: '#E11D48', ativo: true }
  );
  const petiscosSetorId = findSetorId(
    (s) =>
      s.id === 'setor-petiscos' ||
      s.id === 'setor-copa' ||
      String(s.codigo || '').toUpperCase() === 'PETISCOS',
    { id: 'setor-petiscos', nome: 'Petiscos', codigo: 'PETISCOS', cor: '#0D9488', ativo: true }
  );
  const churrasqueiraSetorId = findSetorId(
    (s) => s.id === 'setor-churrasqueira' || String(s.codigo || '').toUpperCase() === 'CHURRASQUEIRA',
    { id: 'setor-churrasqueira', nome: 'Churrasqueira', codigo: 'CHURRASQUEIRA', cor: '#B91C1C', ativo: true }
  );

  // 2. Garante os insumos do cardápio Ponto da Areia no estoque sem sobrescrever saldos atuais
  const existingStockSnap = await db.collection('estoque').get();
  const existingStockIds = new Set(existingStockSnap.docs.map((d) => d.id));
  for (const estItem of PONTO_ESTOQUE_ITENS) {
    if (!existingStockIds.has(estItem.id)) {
      ops.push({
        type: 'set',
        ref: db.collection('estoque').doc(estItem.id),
        data: { ...estItem, fornecedorId: 'forn-horti', ativo: true, estabelecimentoId: DEFAULT_ESTAB_ID },
      });
    }
  }

  // 3. Remove todos os produtos, custos e categorias de teste existentes
  const [oldProdsSnap, oldCustosSnap, oldCatsSnap] = await Promise.all([
    db.collection('produtos').get(),
    db.collection('produtos_custos').get(),
    db.collection('categorias').get(),
  ]);
  for (const d of oldProdsSnap.docs) {
    ops.push({ type: 'delete', ref: d.ref });
  }
  for (const d of oldCustosSnap.docs) {
    ops.push({ type: 'delete', ref: d.ref });
  }
  for (const d of oldCatsSnap.docs) {
    ops.push({ type: 'delete', ref: d.ref });
  }

  // 4. Insere as novas categorias organizadas pelos 7 cardápios
  for (const c of PONTO_CATEGORIAS) {
    ops.push({
      type: 'set',
      ref: db.collection('categorias').doc(c.id),
      data: { ...c, estabelecimentoId: DEFAULT_ESTAB_ID },
    });
  }

  // 5. Insere todos os produtos dos 7 cardápios
  const produtos = buildPontoDaAreiaProducts({
    barSetorId,
    cozinhaSetorId,
    japonesSetorId,
    petiscosSetorId,
    churrasqueiraSetorId,
  });

  for (const p of produtos) {
    const { custo = 0, variacoes = [], ...publicProd } = p;
    const variacoesCustos = {};
    const cleanVariacoes = variacoes.map((v) => {
      if (v.custo !== undefined) variacoesCustos[v.id] = v.custo;
      const { custo: _vc, ...cleanVar } = v;
      return cleanVar;
    });

    ops.push({
      type: 'set',
      ref: db.collection('produtos').doc(p.id),
      data: {
        ...publicProd,
        variacoes: cleanVariacoes,
        estabelecimentoId: DEFAULT_ESTAB_ID,
      },
    });
    ops.push({
      type: 'set',
      ref: db.collection('produtos_custos').doc(p.id),
      data: {
        produtoId: p.id,
        custo,
        variacoesCustos,
        atualizadoEm: now,
        estabelecimentoId: DEFAULT_ESTAB_ID,
      },
    });
  }

  ops.push({
    type: 'set',
    ref: migRef,
    data: { pontoDaAreiaMenuV1: true, pontoDaAreiaCount: produtos.length, atualizadoEm: now },
    options: { merge: true },
  });

  await commitOpsInChunks(db, ops);
  console.log(`[Catalog Migration] Ponto da Areia menu synced: ${produtos.length} products, ${PONTO_CATEGORIAS.length} categories.`);
}

export async function removeTestClienteV1(db) {
  const migRef = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('migrations');
  const migSnap = await migRef.get();
  if (migSnap.exists && migSnap.data()?.removeTestClienteV1) {
    return;
  }
  const testDoc = await db.collection('clientes').doc('cli-exemplo-1').get();
  if (testDoc.exists) {
    await testDoc.ref.delete();
  }
  const byEmailSnap = await db.collection('clientes').where('email', '==', 'mariana.oliveira@exemplo.com').get();
  for (const d of byEmailSnap.docs) {
    await d.ref.delete();
  }
  await migRef.set({ removeTestClienteV1: true, atualizadoEm: new Date().toISOString() }, { merge: true });
}

export const DEFAULT_AMBIENTES = [
  { id: 'amb-salao', nome: 'Salão Interno', ordem: 1, ativo: true },
  { id: 'amb-externa', nome: 'Área Externa', ordem: 2, ativo: true },
  { id: 'amb-bistro', nome: 'Bistrô', ordem: 3, ativo: true },
];

export function buildDefaultMesas() {
  const mesas = [];
  // 15 mesas internas (01 a 15)
  for (let i = 1; i <= 15; i++) {
    const numero = String(i).padStart(2, '0');
    mesas.push({
      id: `mesa-${numero}`,
      numero,
      nome: `Mesa ${numero}`,
      ambienteId: 'amb-salao',
      capacidade: 4,
      posX: ((i - 1) % 5) + 1,
      posY: Math.floor((i - 1) / 5) + 1,
    });
  }
  // 15 mesas externas (16 a 30)
  for (let i = 16; i <= 30; i++) {
    const numero = String(i).padStart(2, '0');
    const idx = i - 16;
    mesas.push({
      id: `mesa-${numero}`,
      numero,
      nome: `Mesa ${numero}`,
      ambienteId: 'amb-externa',
      capacidade: 4,
      posX: (idx % 5) + 1,
      posY: Math.floor(idx / 5) + 1,
    });
  }
  // 10 mesas Bistrô (31 a 40)
  for (let i = 31; i <= 40; i++) {
    const numero = String(i).padStart(2, '0');
    const idx = i - 31;
    mesas.push({
      id: `mesa-${numero}`,
      numero,
      nome: `Mesa ${numero}`,
      ambienteId: 'amb-bistro',
      capacidade: 2,
      posX: (idx % 5) + 1,
      posY: Math.floor(idx / 5) + 1,
    });
  }
  return mesas;
}

async function deleteAllDocsInCollection(db, collectionName) {
  const snap = await db.collection(collectionName).get();
  if (snap.empty) return;
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 400) {
    const batch = db.batch();
    for (const d of docs.slice(i, i + 400)) {
      batch.delete(d.ref);
    }
    await batch.commit();
  }
}

export async function resetTestDataAndMesasLayoutV1(db) {
  const migRef = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('migrations');
  const migSnap = await migRef.get();
  if (migSnap.exists && migSnap.data()?.resetTestDataAndMesasLayoutV1) {
    return;
  }

  // 1. Limpar dados operacionais/de teste acumulados
  const testCollections = [
    'comandas',
    'pedidos',
    'itens_pedido',
    'itens_pedido_custos',
    'pagamentos',
    'caixas',
    'movimentacoes_caixa',
    'fluxo_caixa',
    'filas_impressao',
    'solicitacoes_mesa',
    'reservas',
    'movimentacoes_estoque',
    'compras',
    'despesas',
    'logs_auditoria',
    'clientes',
  ];
  for (const col of testCollections) {
    await deleteAllDocsInCollection(db, col);
  }

  // 2. Recriar ambientes padrão (Salão Interno, Área Externa, Bistrô — sem VIP e sem Varanda)
  await deleteAllDocsInCollection(db, 'ambientes');
  {
    const batch = db.batch();
    for (const a of DEFAULT_AMBIENTES) {
      batch.set(db.collection('ambientes').doc(a.id), { ...a, estabelecimentoId: DEFAULT_ESTAB_ID });
    }
    await batch.commit();
  }

  // 3. Fechar todas as mesas e recriar layout padrão (15 internas, 15 externas, 10 Bistrô)
  await deleteAllDocsInCollection(db, 'mesas');
  {
    const batch = db.batch();
    for (const m of buildDefaultMesas()) {
      batch.set(db.collection('mesas').doc(m.id), {
        ...m,
        status: 'disponivel',
        comandaId: null,
        garcomId: null,
        garcomNome: null,
        pessoas: 0,
        abertaEm: null,
        estabelecimentoId: DEFAULT_ESTAB_ID,
      });
    }
    await batch.commit();
  }

  // 4. Zerar contadores sequenciais de comanda e pedido
  await db
    .collection('estabelecimentos')
    .doc(DEFAULT_ESTAB_ID)
    .collection('meta')
    .doc('counters')
    .set({ comandaNumero: 0, pedidoNumero: 0 });

  await migRef.set(
    { resetTestDataAndMesasLayoutV1: true, atualizadoEm: new Date().toISOString() },
    { merge: true }
  );
}

export const DEFAULT_CARDAPIO_DIGITAL_CONFIG = {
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

const DEFAULT_PRODUCT_MEDIA = {
  'prod-heineken-600': {
    fotoUrl: 'https://images.unsplash.com/photo-1608270586620-248524c67de9?auto=format&fit=crop&w=700&q=80',
    ordemDigital: 1,
  },
  'prod-chopp': {
    fotoUrl: 'https://images.unsplash.com/photo-1535958636474-b021ee887b13?auto=format&fit=crop&w=700&q=80',
    destaqueDigital: true,
    seloDigital: 'Mais Pedido',
    ordemDigital: 2,
  },
  'prod-refri': {
    fotoUrl: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=700&q=80',
    ordemDigital: 1,
  },
  'prod-suco-laranja': {
    fotoUrl: 'https://images.unsplash.com/photo-1613478223719-2ab802602423?auto=format&fit=crop&w=700&q=80',
    ordemDigital: 1,
  },
  'prod-caipirinha': {
    fotoUrl: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=700&q=80',
    destaqueDigital: true,
    seloDigital: 'Clássico da Casa',
    ordemDigital: 1,
  },
  'prod-agua': {
    fotoUrl: 'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=700&q=80',
    ordemDigital: 1,
  },
  'prod-burger': {
    fotoUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=700&q=80',
    destaqueDigital: true,
    seloDigital: 'Sugestão do Chef',
    ordemDigital: 1,
  },
  'prod-picanha': {
    fotoUrl: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=700&q=80',
    destaqueDigital: true,
    seloDigital: 'Especial na Brasa',
    ordemDigital: 1,
  },
  'prod-batata': {
    fotoUrl: 'https://images.unsplash.com/photo-1576107232684-1279f390859f?auto=format&fit=crop&w=700&q=80',
    ordemDigital: 1,
  },
  'prod-bruschetta': {
    fotoUrl: 'https://images.unsplash.com/photo-1572695157366-5e585ab2b69f?auto=format&fit=crop&w=700&q=80',
    ordemDigital: 1,
  },
  'prod-combinado-sushi': {
    fotoUrl: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?auto=format&fit=crop&w=700&q=80',
    destaqueDigital: true,
    seloDigital: 'Sushi Bar',
    ordemDigital: 1,
  },
  'prod-temaki-salmao': {
    fotoUrl: 'https://images.unsplash.com/photo-1617196034796-73dfa7b1fd56?auto=format&fit=crop&w=700&q=80',
    ordemDigital: 2,
  },
  'prod-pizza': {
    fotoUrl: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=700&q=80',
    ordemDigital: 1,
  },
  'prod-penne': {
    fotoUrl: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?auto=format&fit=crop&w=700&q=80',
    ordemDigital: 2,
  },
  'prod-pudim': {
    fotoUrl: 'https://images.unsplash.com/photo-1551024506-0bccd828d307?auto=format&fit=crop&w=700&q=80',
    ordemDigital: 1,
  },
  'prod-petit': {
    fotoUrl: 'https://images.unsplash.com/photo-1624353365286-3f8d62daad51?auto=format&fit=crop&w=700&q=80',
    ordemDigital: 2,
  },
};

export async function syncDigitalMenuPhotosUpgrade(db) {
  const now = new Date().toISOString();
  const migRef = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('migrations');
  const migSnap = await migRef.get();
  if (migSnap.exists && migSnap.data()?.fotosCardapioDigitalV1) {
    return;
  }

  const batch = db.batch();
  const estabRef = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID);
  const estabSnap = await estabRef.get();
  if (estabSnap.exists && !estabSnap.data()?.cardapioDigital) {
    batch.update(estabRef, { cardapioDigital: DEFAULT_CARDAPIO_DIGITAL_CONFIG });
  }

  const catsSnap = await db.collection('categorias').get();
  for (const cDoc of catsSnap.docs) {
    if (cDoc.data().visivelDigital === undefined) {
      batch.update(cDoc.ref, { visivelDigital: true });
    }
  }

  const prodsSnap = await db.collection('produtos').get();
  for (const pDoc of prodsSnap.docs) {
    const pData = pDoc.data();
    const media = DEFAULT_PRODUCT_MEDIA[pDoc.id];
    const patch = {};
    if (!pData.fotoUrl && media?.fotoUrl) patch.fotoUrl = media.fotoUrl;
    if (pData.visivelDigital === undefined) patch.visivelDigital = true;
    if (pData.destaqueDigital === undefined) patch.destaqueDigital = Boolean(media?.destaqueDigital);
    if (pData.seloDigital === undefined && media?.seloDigital) patch.seloDigital = media.seloDigital;
    if (pData.ordemDigital === undefined) patch.ordemDigital = media?.ordemDigital || 50;
    if (Object.keys(patch).length > 0) {
      batch.update(pDoc.ref, patch);
    }
  }

  batch.set(migRef, { fotosCardapioDigitalV1: true, atualizadoEm: now }, { merge: true });
  await batch.commit();
}

export async function ensureInitialRestaurantData(db, ownerUid) {
  const estabRef = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID);
  const snap = await estabRef.get();
  if (snap.exists) {
    await syncCatalogUpgrades(db);
    await syncDigitalMenuPhotosUpgrade(db);
    return snap.data();
  }

  const now = new Date().toISOString();
  const printAgentToken = `cp_agent_${crypto.randomBytes(18).toString('hex')}`;

  const estabData = {
    nome: 'Bistrô Sabor & Brasa',
    cnpj: '12.345.678/0001-90',
    endereco: 'Av. Paulista, 1450 - Bela Vista, São Paulo - SP',
    telefone: '(11) 3456-7890',
    horarioFuncionamento: 'Terça a Domingo, das 11:30 às 23:30',
    logoUrl: '',
    taxaServicoPercentual: 10,
    taxaServicoPadraoAtiva: true,
    permitirPedidoClienteQr: false,
    alertaAtrasoPadraoMin: 15,
    estornarEstoqueAoCancelarPreparando: false,
    limiteDescontoGerentePercentual: 15,
    ownerId: ownerUid,
    criadoEm: now,
  };

  const batch = db.batch();
  batch.set(estabRef, estabData);
  batch.set(estabRef.collection('meta').doc('print_config'), {
    printAgentToken,
    atualizadoEm: now,
  });

  // Setores de produção (com Japonês na cozinha e Petiscos no lugar de Copa)
  for (const s of INITIAL_SETORES) {
    batch.set(db.collection('setores').doc(s.id), { ...s, estabelecimentoId: DEFAULT_ESTAB_ID });
  }

  // Impressoras térmicas configuradas por setor
  const impressoras = [
    {
      id: 'imp-bar',
      nome: 'Impressora do Bar',
      setorId: 'setor-bar',
      setorNome: 'Bar',
      tipo: 'termica',
      larguraMm: 80,
      conexao: 'rede',
      ip: '192.168.1.101',
      porta: 9100,
      usbDevice: '',
      impressoraReservaId: 'imp-caixa',
      ativa: true,
      online: false,
      ultimoHeartbeat: null,
      vias: 1,
    },
    {
      id: 'imp-cozinha',
      nome: 'Impressora da Cozinha',
      setorId: 'setor-cozinha',
      setorNome: 'Cozinha',
      tipo: 'termica',
      larguraMm: 80,
      conexao: 'rede',
      ip: '192.168.1.102',
      porta: 9100,
      usbDevice: '',
      impressoraReservaId: 'imp-caixa',
      ativa: true,
      online: false,
      ultimoHeartbeat: null,
      vias: 1,
    },
    {
      id: 'imp-japones',
      nome: 'Impressora Cozinha Japonesa',
      setorId: 'setor-japones',
      setorNome: 'Japonês',
      tipo: 'termica',
      larguraMm: 80,
      conexao: 'rede',
      ip: '192.168.1.105',
      porta: 9100,
      usbDevice: '',
      impressoraReservaId: 'imp-cozinha',
      ativa: true,
      online: false,
      ultimoHeartbeat: null,
      vias: 1,
    },
    {
      id: 'imp-petiscos',
      nome: 'Impressora de Petiscos',
      setorId: 'setor-petiscos',
      setorNome: 'Petiscos',
      tipo: 'termica',
      larguraMm: 80,
      conexao: 'rede',
      ip: '192.168.1.106',
      porta: 9100,
      usbDevice: '',
      impressoraReservaId: 'imp-cozinha',
      ativa: true,
      online: false,
      ultimoHeartbeat: null,
      vias: 1,
    },
    {
      id: 'imp-churrasqueira',
      nome: 'Impressora da Churrasqueira',
      setorId: 'setor-churrasqueira',
      setorNome: 'Churrasqueira',
      tipo: 'termica',
      larguraMm: 80,
      conexao: 'rede',
      ip: '192.168.1.104',
      porta: 9100,
      usbDevice: '',
      impressoraReservaId: 'imp-cozinha',
      ativa: true,
      online: false,
      ultimoHeartbeat: null,
      vias: 1,
    },
    {
      id: 'imp-caixa',
      nome: 'Impressora do Caixa',
      setorId: 'setor-caixa',
      setorNome: 'Caixa',
      tipo: 'termica',
      larguraMm: 80,
      conexao: 'rede',
      ip: '192.168.1.103',
      porta: 9100,
      usbDevice: '',
      impressoraReservaId: null,
      ativa: true,
      online: false,
      ultimoHeartbeat: null,
      vias: 1,
    },
  ];
  for (const imp of impressoras) {
    batch.set(db.collection('impressoras').doc(imp.id), { ...imp, estabelecimentoId: DEFAULT_ESTAB_ID });
  }

  // Ambientes do salão
  for (const a of DEFAULT_AMBIENTES) {
    batch.set(db.collection('ambientes').doc(a.id), { ...a, estabelecimentoId: DEFAULT_ESTAB_ID });
  }

  // Mesas iniciais (15 internas, 15 externas, 10 Bistrô)
  for (const m of buildDefaultMesas()) {
    batch.set(db.collection('mesas').doc(m.id), {
      ...m,
      status: 'disponivel',
      comandaId: null,
      garcomId: null,
      garcomNome: null,
      pessoas: 0,
      abertaEm: null,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    });
  }

  // Fornecedores
  const fornecedores = [
    { id: 'forn-bebidas', nome: 'Distribuidora Paulista de Bebidas', cnpj: '23.456.789/0001-10', telefone: '(11) 98765-4321', email: 'vendas@paulistabebidas.com.br' },
    { id: 'forn-carnes', nome: 'Frigorífico Prime Cortes & Pescados', cnpj: '34.567.890/0001-22', telefone: '(11) 97654-3210', email: 'pedidos@primecortes.com.br' },
    { id: 'forn-horti', nome: 'Hortifruti & Empório Central', cnpj: '45.678.901/0001-33', telefone: '(11) 96543-2109', email: 'comercial@emporiocentral.com.br' },
  ];
  for (const f of fornecedores) {
    batch.set(db.collection('fornecedores').doc(f.id), { ...f, estabelecimentoId: DEFAULT_ESTAB_ID });
  }

  // Contadores sequenciais e flag de migração
  batch.set(db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('counters'), {
    comandaNumero: 0,
    pedidoNumero: 0,
  });
  batch.set(db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('migrations'), {
    japonesPetiscosFichaV1: true,
    fotosCardapioDigitalV1: true,
    removeTestClienteV1: true,
    resetTestDataAndMesasLayoutV1: true,
    atualizadoEm: now,
  });

  await batch.commit();
  await syncPontoDaAreiaCatalogV1(db);
  return estabData;
}
