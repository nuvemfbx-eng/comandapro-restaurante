import crypto from 'node:crypto';

export const DEFAULT_ESTAB_ID = 'principal';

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
  const ambientes = [
    { id: 'amb-salao', nome: 'Salão Interno', ordem: 1, ativo: true },
    { id: 'amb-externa', nome: 'Área Externa', ordem: 2, ativo: true },
    { id: 'amb-varanda', nome: 'Varanda', ordem: 3, ativo: true },
    { id: 'amb-vip', nome: 'Área VIP', ordem: 4, ativo: true },
  ];
  for (const a of ambientes) {
    batch.set(db.collection('ambientes').doc(a.id), { ...a, estabelecimentoId: DEFAULT_ESTAB_ID });
  }

  // Mesas iniciais (12 mesas distribuídas nos 4 ambientes)
  const mesas = [
    { id: 'mesa-01', numero: '01', nome: 'Mesa 01', ambienteId: 'amb-salao', capacidade: 4, posX: 1, posY: 1 },
    { id: 'mesa-02', numero: '02', nome: 'Mesa 02', ambienteId: 'amb-salao', capacidade: 4, posX: 2, posY: 1 },
    { id: 'mesa-03', numero: '03', nome: 'Mesa 03', ambienteId: 'amb-salao', capacidade: 2, posX: 3, posY: 1 },
    { id: 'mesa-04', numero: '04', nome: 'Mesa 04', ambienteId: 'amb-salao', capacidade: 6, posX: 4, posY: 1 },
    { id: 'mesa-05', numero: '05', nome: 'Mesa 05', ambienteId: 'amb-salao', capacidade: 4, posX: 1, posY: 2 },
    { id: 'mesa-06', numero: '06', nome: 'Mesa 06', ambienteId: 'amb-salao', capacidade: 4, posX: 2, posY: 2 },
    { id: 'mesa-07', numero: '07', nome: 'Mesa 07', ambienteId: 'amb-externa', capacidade: 4, posX: 1, posY: 1 },
    { id: 'mesa-08', numero: '08', nome: 'Mesa 08', ambienteId: 'amb-externa', capacidade: 6, posX: 2, posY: 1 },
    { id: 'mesa-09', numero: '09', nome: 'Mesa 09', ambienteId: 'amb-varanda', capacidade: 2, posX: 1, posY: 1 },
    { id: 'mesa-10', numero: '10', nome: 'Mesa 10', ambienteId: 'amb-varanda', capacidade: 4, posX: 2, posY: 1 },
    { id: 'mesa-11', numero: '11', nome: 'Mesa VIP 01', ambienteId: 'amb-vip', capacidade: 8, posX: 1, posY: 1 },
    { id: 'mesa-12', numero: '12', nome: 'Mesa VIP 02', ambienteId: 'amb-vip', capacidade: 10, posX: 2, posY: 1 },
  ];
  for (const m of mesas) {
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

  // Categorias do cardápio
  const categorias = [
    { id: 'cat-cervejas', nome: 'Cervejas', ordem: 1, icone: 'beer', ativa: true },
    { id: 'cat-refrigerantes', nome: 'Refrigerantes', ordem: 2, icone: 'cup-soda', ativa: true },
    { id: 'cat-sucos', nome: 'Sucos', ordem: 3, icone: 'citrus', ativa: true },
    { id: 'cat-drinks', nome: 'Drinks', ordem: 4, icone: 'wine', ativa: true },
    { id: 'cat-bebidas', nome: 'Bebidas', ordem: 5, icone: 'glass-water', ativa: true },
    { id: 'cat-entradas', nome: 'Entradas', ordem: 6, icone: 'salad', ativa: true },
    { id: 'cat-porcoes', nome: 'Porções & Petiscos', ordem: 7, icone: 'utensils', ativa: true },
    { id: 'cat-japones', nome: 'Japonês & Sushi', ordem: 8, icone: 'fish', ativa: true },
    { id: 'cat-pratos', nome: 'Pratos Principais', ordem: 9, icone: 'chef-hat', ativa: true },
    { id: 'cat-carnes', nome: 'Carnes', ordem: 10, icone: 'flame', ativa: true },
    { id: 'cat-massas', nome: 'Massas', ordem: 11, icone: 'soup', ativa: true },
    { id: 'cat-sobremesas', nome: 'Sobremesas', ordem: 12, icone: 'cake', ativa: true },
    { id: 'cat-outros', nome: 'Outros', ordem: 13, icone: 'package', ativa: true },
  ];
  for (const c of categorias) {
    batch.set(db.collection('categorias').doc(c.id), { ...c, estabelecimentoId: DEFAULT_ESTAB_ID });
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

  // Estoque integrado à ficha técnica
  for (const e of INITIAL_ESTOQUE_ITENS) {
    batch.set(db.collection('estoque').doc(e.id), { ...e, estabelecimentoId: DEFAULT_ESTAB_ID });
  }

  // Cardápio completo — TODAS as comidas possuem ficha técnica vinculada ao estoque
  const produtos = [
    {
      id: 'prod-heineken-600',
      codigo: 'BAR001',
      nome: 'Cerveja Heineken 600ml',
      categoriaId: 'cat-cervejas',
      descricao: 'Cerveja pilsen garrafa 600ml servida estupidamente gelada com copos.',
      preco: 19.9,
      custo: 9.5,
      setorId: 'setor-bar',
      tempoPreparoMin: 3,
      disponivel: true,
      ativo: true,
      tipo: 'simples',
      variacoes: [],
      gruposAdicionais: [
        {
          id: 'grp-copos',
          nome: 'Preferência de serviço',
          obrigatorio: false,
          min: 0,
          max: 2,
          opcoes: [
            { id: 'op-copo-gelado', nome: 'Copo congelado', preco: 0 },
            { id: 'op-balde-gelo', nome: 'Balde com gelo', preco: 0 },
          ],
        },
      ],
      fichaTecnica: [{ estoqueItemId: 'est-cerveja-600', estoqueItemNome: 'Cerveja Heineken 600ml', unidade: 'un', quantidade: 1 }],
    },
    {
      id: 'prod-chopp',
      codigo: 'BAR002',
      nome: 'Chopp Pilsen Artesanal',
      categoriaId: 'cat-cervejas',
      descricao: 'Chopp pilsen cremoso tirado na hora.',
      preco: 14.5,
      custo: 4.9,
      setorId: 'setor-bar',
      tempoPreparoMin: 3,
      disponivel: true,
      ativo: true,
      tipo: 'variacao',
      variacoes: [
        { id: 'var-chopp-300', nome: 'Caneca 300ml', preco: 12.9, custo: 4.2 },
        { id: 'var-chopp-500', nome: 'Caneca 500ml', preco: 18.9, custo: 7.0 },
      ],
      gruposAdicionais: [],
      fichaTecnica: [{ estoqueItemId: 'est-chopp', estoqueItemNome: 'Barril Chopp Pilsen', unidade: 'ml', quantidade: 350 }],
    },
    {
      id: 'prod-refri',
      codigo: 'BAR003',
      nome: 'Refrigerante Lata 350ml',
      categoriaId: 'cat-refrigerantes',
      descricao: 'Coca-Cola, Coca Zero, Guaraná Antarctica ou Sprite.',
      preco: 8.5,
      custo: 3.1,
      setorId: 'setor-bar',
      tempoPreparoMin: 2,
      disponivel: true,
      ativo: true,
      tipo: 'simples',
      variacoes: [],
      gruposAdicionais: [
        {
          id: 'grp-sabor-refri',
          nome: 'Escolha o sabor',
          obrigatorio: true,
          min: 1,
          max: 1,
          opcoes: [
            { id: 'op-coca', nome: 'Coca-Cola Original', preco: 0 },
            { id: 'op-coca-zero', nome: 'Coca-Cola Zero', preco: 0 },
            { id: 'op-guarana', nome: 'Guaraná Antarctica', preco: 0 },
            { id: 'op-sprite', nome: 'Sprite', preco: 0 },
          ],
        },
        {
          id: 'grp-gelo-limao',
          nome: 'Acompanhamentos',
          obrigatorio: false,
          min: 0,
          max: 2,
          opcoes: [
            { id: 'op-gelo', nome: 'Copo com gelo', preco: 0 },
            { id: 'op-limao', nome: 'Rodelas de limão', preco: 0 },
          ],
        },
      ],
      fichaTecnica: [{ estoqueItemId: 'est-refri-lata', estoqueItemNome: 'Refrigerante Lata 350ml', unidade: 'un', quantidade: 1 }],
    },
    {
      id: 'prod-suco-laranja',
      codigo: 'BAR004',
      nome: 'Suco Natural de Laranja 400ml',
      categoriaId: 'cat-sucos',
      descricao: 'Suco fresco espremido na hora.',
      preco: 13.0,
      custo: 3.8,
      setorId: 'setor-bar',
      tempoPreparoMin: 4,
      disponivel: true,
      ativo: true,
      tipo: 'simples',
      variacoes: [],
      gruposAdicionais: [
        {
          id: 'grp-acucar',
          nome: 'Açúcar / Gelo',
          obrigatorio: false,
          min: 0,
          max: 2,
          opcoes: [
            { id: 'op-sem-acucar', nome: 'Sem açúcar', preco: 0 },
            { id: 'op-pouco-gelo', nome: 'Pouco gelo', preco: 0 },
          ],
        },
      ],
      fichaTecnica: [],
    },
    {
      id: 'prod-caipirinha',
      codigo: 'BAR005',
      nome: 'Caipirinha Clássica de Limão',
      categoriaId: 'cat-drinks',
      descricao: 'Limão tahiti macerado com açúcar e cachaça artesanal.',
      preco: 26.0,
      custo: 6.5,
      setorId: 'setor-bar',
      tempoPreparoMin: 5,
      disponivel: true,
      ativo: true,
      tipo: 'simples',
      variacoes: [],
      gruposAdicionais: [
        {
          id: 'grp-destilado',
          nome: 'Upgrade de destilado',
          obrigatorio: false,
          min: 0,
          max: 1,
          opcoes: [
            { id: 'op-vodka', nome: 'Trocar por Vodka Importada', preco: 8.0 },
            { id: 'op-saque', nome: 'Trocar por Saquê', preco: 4.0 },
          ],
        },
      ],
      fichaTecnica: [{ estoqueItemId: 'est-cachaca', estoqueItemNome: 'Cachaça Artesanal', unidade: 'ml', quantidade: 60 }],
    },
    {
      id: 'prod-agua',
      codigo: 'BAR006',
      nome: 'Água Mineral 500ml',
      categoriaId: 'cat-bebidas',
      descricao: 'Água mineral sem gás ou com gás.',
      preco: 6.5,
      custo: 1.5,
      setorId: 'setor-bar',
      tempoPreparoMin: 2,
      disponivel: true,
      ativo: true,
      tipo: 'variacao',
      variacoes: [
        { id: 'var-sem-gas', nome: 'Sem Gás', preco: 6.5, custo: 1.5 },
        { id: 'var-com-gas', nome: 'Com Gás', preco: 7.5, custo: 1.7 },
      ],
      gruposAdicionais: [],
      fichaTecnica: [{ estoqueItemId: 'est-agua', estoqueItemNome: 'Água Mineral 500ml', unidade: 'un', quantidade: 1 }],
    },
    {
      id: 'prod-burger',
      codigo: 'COZ001',
      nome: 'Hambúrguer Artesanal da Casa',
      categoriaId: 'cat-pratos',
      descricao: 'Pão brioche selado na manteiga, blend bovino 150g, 2 fatias de cheddar e molho artesanal.',
      preco: 36.9,
      custo: 13.8,
      setorId: 'setor-cozinha',
      tempoPreparoMin: 15,
      disponivel: true,
      ativo: true,
      tipo: 'simples',
      variacoes: [],
      gruposAdicionais: [
        {
          id: 'grp-ponto',
          nome: 'Ponto da Carne',
          obrigatorio: true,
          min: 1,
          max: 1,
          opcoes: [
            { id: 'op-mal', nome: 'Mal passado', preco: 0 },
            { id: 'op-ponto', nome: 'Ao ponto', preco: 0 },
            { id: 'op-bem', nome: 'Bem passado', preco: 0 },
          ],
        },
        {
          id: 'grp-adicionais-burger',
          nome: 'Adicionais',
          obrigatorio: false,
          min: 0,
          max: 5,
          opcoes: [
            { id: 'op-bacon', nome: 'Bacon crocante', preco: 5.0 },
            { id: 'op-cheddar', nome: 'Cheddar extra', preco: 4.0 },
            { id: 'op-ovo', nome: 'Ovo caipira', preco: 3.0 },
            { id: 'op-carne-extra', nome: 'Hambúrguer extra 150g', preco: 12.0 },
          ],
        },
        {
          id: 'grp-remocoes-burger',
          nome: 'Preferências e Remoções',
          obrigatorio: false,
          min: 0,
          max: 4,
          opcoes: [
            { id: 'op-sem-cebola', nome: 'Sem cebola', preco: 0 },
            { id: 'op-molho-parte', nome: 'Molho à parte', preco: 0 },
            { id: 'op-sem-picles', nome: 'Sem picles', preco: 0 },
          ],
        },
      ],
      fichaTecnica: DEFAULT_FOOD_RECIPES['prod-burger'],
    },
    {
      id: 'prod-picanha',
      codigo: 'COZ002',
      nome: 'Picanha na Chapa',
      categoriaId: 'cat-carnes',
      descricao: 'Picanha maturada fatiada na chapa com arroz biro-biro, farofa crocante e vinagrete.',
      preco: 98.0,
      custo: 38.0,
      setorId: 'setor-churrasqueira',
      tempoPreparoMin: 22,
      disponivel: true,
      ativo: true,
      tipo: 'variacao',
      variacoes: [
        { id: 'var-pic-400', nome: 'Individual / 2 pessoas (400g)', preco: 98.0, custo: 38.0 },
        { id: 'var-pic-800', nome: 'Família / 4 pessoas (800g)', preco: 179.0, custo: 74.0 },
      ],
      gruposAdicionais: [
        {
          id: 'grp-ponto-picanha',
          nome: 'Ponto da Picanha',
          obrigatorio: true,
          min: 1,
          max: 1,
          opcoes: [
            { id: 'op-pic-mal', nome: 'Mal passada', preco: 0 },
            { id: 'op-pic-ponto', nome: 'Ao ponto', preco: 0 },
            { id: 'op-pic-bem', nome: 'Bem passada', preco: 0 },
          ],
        },
        {
          id: 'grp-extras-pic',
          nome: 'Complementos',
          obrigatorio: false,
          min: 0,
          max: 3,
          opcoes: [
            { id: 'op-alho', nome: 'Alho frito crocante', preco: 6.0 },
            { id: 'op-queijo-coalho', nome: 'Queijo coalho grelhado', preco: 14.0 },
          ],
        },
      ],
      fichaTecnica: DEFAULT_FOOD_RECIPES['prod-picanha'],
    },
    {
      id: 'prod-batata',
      codigo: 'PET001',
      nome: 'Batata Frita Crocante',
      categoriaId: 'cat-porcoes',
      descricao: 'Porção generosa de 450g de batatas crocantes com páprica e maionese verde.',
      preco: 32.0,
      custo: 9.2,
      setorId: 'setor-petiscos',
      tempoPreparoMin: 12,
      disponivel: true,
      ativo: true,
      tipo: 'simples',
      variacoes: [],
      gruposAdicionais: [
        {
          id: 'grp-cobertura-batata',
          nome: 'Coberturas',
          obrigatorio: false,
          min: 0,
          max: 3,
          opcoes: [
            { id: 'op-bat-cheddar', nome: 'Cheddar cremoso', preco: 8.0 },
            { id: 'op-bat-bacon', nome: 'Bacon em cubos', preco: 9.0 },
            { id: 'op-bat-parmesao', nome: 'Parmesão ralado', preco: 6.0 },
          ],
        },
      ],
      fichaTecnica: DEFAULT_FOOD_RECIPES['prod-batata'],
    },
    {
      id: 'prod-bruschetta',
      codigo: 'PET002',
      nome: 'Bruschetta Italiana (4 un)',
      categoriaId: 'cat-entradas',
      descricao: 'Pão italiano tostado com tomates confit, manjericão fresco e azeite extravirgem.',
      preco: 29.0,
      custo: 8.7,
      setorId: 'setor-petiscos',
      tempoPreparoMin: 10,
      disponivel: true,
      ativo: true,
      tipo: 'simples',
      variacoes: [],
      gruposAdicionais: [],
      fichaTecnica: DEFAULT_FOOD_RECIPES['prod-bruschetta'],
    },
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
            { id: 'op-tare', nome: 'Molho tarê extra', preco: 3.0 },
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
    {
      id: 'prod-pizza',
      codigo: 'COZ005',
      nome: 'Pizza Artesanal Calabresa & Mussarela',
      categoriaId: 'cat-massas',
      descricao: 'Massa de fermentação natural 48h, molho de tomate pelati, mussarela e calabresa defumada.',
      preco: 58.0,
      custo: 21.8,
      setorId: 'setor-cozinha',
      tempoPreparoMin: 18,
      disponivel: true,
      ativo: true,
      tipo: 'variacao',
      variacoes: [
        { id: 'var-pz-p', nome: 'Pequena (4 fatias)', preco: 42.0, custo: 15.0 },
        { id: 'var-pz-m', nome: 'Média (6 fatias)', preco: 58.0, custo: 21.8 },
        { id: 'var-pz-g', nome: 'Grande (8 fatias)', preco: 74.0, custo: 27.5 },
      ],
      gruposAdicionais: [
        {
          id: 'grp-ad-pizza',
          nome: 'Adicionais',
          obrigatorio: false,
          min: 0,
          max: 3,
          opcoes: [
            { id: 'op-pz-queijo', nome: 'Queijo extra', preco: 8.0 },
            { id: 'op-pz-bacon', nome: 'Bacon', preco: 9.0 },
            { id: 'op-pz-catupiry', nome: 'Catupiry original', preco: 10.0 },
          ],
        },
      ],
      fichaTecnica: DEFAULT_FOOD_RECIPES['prod-pizza'],
    },
    {
      id: 'prod-penne',
      codigo: 'COZ006',
      nome: 'Penne ao Molho Quatro Queijos',
      categoriaId: 'cat-massas',
      descricao: 'Massa grano duro envolvida em molho cremoso de gorgonzola, parmesão, provolone e mussarela.',
      preco: 48.0,
      custo: 13.2,
      setorId: 'setor-cozinha',
      tempoPreparoMin: 16,
      disponivel: true,
      ativo: true,
      tipo: 'simples',
      variacoes: [],
      gruposAdicionais: [
        {
          id: 'grp-prot-penne',
          nome: 'Adicionar Proteína',
          obrigatorio: false,
          min: 0,
          max: 1,
          opcoes: [
            { id: 'op-tiras-mignon', nome: 'Tiras de Filé Mignon', preco: 22.0 },
            { id: 'op-frango-grelhado', nome: 'Peito de Frango Grelhado', preco: 14.0 },
          ],
        },
      ],
      fichaTecnica: DEFAULT_FOOD_RECIPES['prod-penne'],
    },
    {
      id: 'prod-pudim',
      codigo: 'SOB001',
      nome: 'Pudim de Leite Condensado',
      categoriaId: 'cat-sobremesas',
      descricao: 'Fatia generosa de pudim cremoso com calda de caramelo artesanal.',
      preco: 18.0,
      custo: 4.5,
      setorId: 'setor-sobremesas',
      tempoPreparoMin: 5,
      disponivel: true,
      ativo: true,
      tipo: 'simples',
      variacoes: [],
      gruposAdicionais: [],
      fichaTecnica: DEFAULT_FOOD_RECIPES['prod-pudim'],
    },
    {
      id: 'prod-petit',
      codigo: 'SOB002',
      nome: 'Petit Gâteau com Sorvete de Creme',
      categoriaId: 'cat-sobremesas',
      descricao: 'Bolinho quente de chocolate meio amargo com bola de sorvete artesanal.',
      preco: 27.0,
      custo: 7.8,
      setorId: 'setor-sobremesas',
      tempoPreparoMin: 10,
      disponivel: true,
      ativo: true,
      tipo: 'simples',
      variacoes: [],
      gruposAdicionais: [],
      fichaTecnica: DEFAULT_FOOD_RECIPES['prod-petit'],
    },
  ];

  for (const p of produtos) {
    const { custo = 0, variacoes = [], ...publicProd } = p;
    const variacoesCustos = {};
    const cleanVariacoes = variacoes.map((v) => {
      if (v.custo !== undefined) variacoesCustos[v.id] = v.custo;
      const { custo: _vc, ...cleanVar } = v;
      return cleanVar;
    });
    batch.set(db.collection('produtos').doc(p.id), {
      ...publicProd,
      variacoes: cleanVariacoes,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    });
    batch.set(db.collection('produtos_custos').doc(p.id), {
      produtoId: p.id,
      custo,
      variacoesCustos,
      atualizadoEm: now,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    });
  }

  // Cliente exemplo
  batch.set(db.collection('clientes').doc('cli-exemplo-1'), {
    nome: 'Mariana Oliveira',
    telefone: '(11) 99123-4567',
    email: 'mariana.oliveira@exemplo.com',
    dataNascimento: '1992-05-14',
    endereco: 'Rua Augusta, 2100 - Apt 42',
    preferencias: 'Carne ao ponto, sem cebola',
    observacoes: 'Cliente frequente de sexta-feira',
    totalGasto: 0,
    totalPedidos: 0,
    pontosFidelidade: 0,
    estabelecimentoId: DEFAULT_ESTAB_ID,
  });

  // Contadores sequenciais e flag de migração
  batch.set(db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('counters'), {
    comandaNumero: 100,
    pedidoNumero: 1000,
  });
  batch.set(db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('migrations'), {
    japonesPetiscosFichaV1: true,
    atualizadoEm: now,
  });

  await batch.commit();
  return estabData;
}
