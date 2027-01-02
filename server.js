import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

import {
  getDefaultPermissionsForRole,
  hasPermission,
  sanitizePermissions,
} from './lib/permissions.js';
import {
  buildCancellationTicket,
  buildPreBillTicket,
  buildProductionTicket,
  buildTestTicket,
} from './lib/escpos.js';
import {
  DEFAULT_CARDAPIO_DIGITAL_CONFIG,
  DEFAULT_ESTAB_ID,
  ensureInitialRestaurantData,
  syncCatalogUpgrades,
} from './lib/seed.js';
import {
  cleanCpf,
  isValidCpf,
  maskCpf,
  parseComandaNumericCode,
} from './lib/cpf.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
);

const adminCredential = applicationDefault();
if (!getApps().length) {
  initializeApp({
    credential: adminCredential,
    projectId: firebaseConfig.projectId,
  });
}

const adminAuth = getAuth();
const db = getFirestore(firebaseConfig.firestoreDatabaseId);

// Garante que o provedor E-mail/Senha esteja habilitado no projeto Firebase Auth
async function ensureEmailPasswordProviderEnabled() {
  try {
    const tokenObj = await adminCredential.getAccessToken();
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/admin/v2/projects/${firebaseConfig.projectId}/config?updateMask=signIn.email`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${tokenObj.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          signIn: {
            email: {
              enabled: true,
              passwordRequired: true,
            },
          },
        }),
      }
    );
    if (!res.ok) {
      const msg = await res.text().catch(() => '');
      console.warn('Email/Password provider config notice:', res.status, msg.slice(0, 200));
    } else {
      console.log('Firebase Auth Email/Password provider enabled.');
    }
  } catch (err) {
    console.warn('Could not verify Email/Password provider config on boot:', err.message);
  }
}
ensureEmailPasswordProviderEnabled();
db.collection('estabelecimentos')
  .doc(DEFAULT_ESTAB_ID)
  .get()
  .then((s) => {
    if (s.exists) return syncCatalogUpgrades(db);
  })
  .catch((err) => console.warn('Catalog upgrade check notice:', err.message));

const app = express();
app.use(cors());
app.use(express.json({ limit: '6mb' }));

const MAX_IMAGE_DATA_LENGTH = 450000;

function validateImageSource(raw, label = 'Imagem') {
  const val = String(raw ?? '').trim();
  if (!val) return '';
  if (val.length > MAX_IMAGE_DATA_LENGTH) {
    throw Object.assign(
      new Error(`${label} excede o tamanho máximo permitido (~330 KB). Utilize o upload automático para comprimir a foto.`),
      { statusCode: 400 }
    );
  }
  if (/^https?:\/\/\S+$/i.test(val)) return val;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(val)) return val;
  throw Object.assign(
    new Error(`${label} inválida. Envie um arquivo de imagem (JPG, PNG, WebP) ou informe uma URL iniciada por https://.`),
    { statusCode: 400 }
  );
}

function sanitizeCardapioDigitalConfig(raw = {}, prev = {}) {
  const base = { ...DEFAULT_CARDAPIO_DIGITAL_CONFIG, ...(prev || {}) };
  const bannerUrl =
    raw.bannerUrl !== undefined ? validateImageSource(raw.bannerUrl, 'Banner do cardápio digital') : base.bannerUrl;
  const cor = String(raw.corDestaque ?? base.corDestaque ?? '#DC5332').trim();
  return {
    ativo: raw.ativo !== undefined ? Boolean(raw.ativo) : Boolean(base.ativo),
    tituloBoasVindas: String(raw.tituloBoasVindas ?? base.tituloBoasVindas ?? '').trim().slice(0, 120),
    subtitulo: String(raw.subtitulo ?? base.subtitulo ?? '').trim().slice(0, 240),
    bannerUrl: bannerUrl || '',
    corDestaque: /^#[0-9A-Fa-f]{6}$/.test(cor) ? cor : '#DC5332',
    layoutProdutos: raw.layoutProdutos === 'lista' ? 'lista' : raw.layoutProdutos === 'grade' ? 'grade' : base.layoutProdutos || 'grade',
    exibirFotos: raw.exibirFotos !== undefined ? Boolean(raw.exibirFotos) : Boolean(base.exibirFotos),
    exibirDestaques: raw.exibirDestaques !== undefined ? Boolean(raw.exibirDestaques) : Boolean(base.exibirDestaques),
    exibirTempoPreparo: raw.exibirTempoPreparo !== undefined ? Boolean(raw.exibirTempoPreparo) : Boolean(base.exibirTempoPreparo),
    ocultarIndisponiveis: raw.ocultarIndisponiveis !== undefined ? Boolean(raw.ocultarIndisponiveis) : Boolean(base.ocultarIndisponiveis),
    avisoTopo: String(raw.avisoTopo ?? base.avisoTopo ?? '').trim().slice(0, 180),
    permitirChamarGarcom: raw.permitirChamarGarcom !== undefined ? Boolean(raw.permitirChamarGarcom) : Boolean(base.permitirChamarGarcom),
    permitirPedirConta: raw.permitirPedirConta !== undefined ? Boolean(raw.permitirPedirConta) : Boolean(base.permitirPedirConta),
  };
}

function nowIso() {
  return new Date().toISOString();
}

function roundMoney(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

async function writeAudit(userDoc, acao, entidade, entidadeId, detalhes) {
  try {
    await db.collection('logs_auditoria').add({
      usuarioId: userDoc?.uid || userDoc?.id || 'sistema',
      usuarioNome: userDoc?.nome || 'Sistema',
      acao,
      entidade,
      entidadeId: entidadeId || null,
      detalhes: String(detalhes || '').slice(0, 600),
      criadoEm: nowIso(),
      estabelecimentoId: DEFAULT_ESTAB_ID,
    });
  } catch (err) {
    console.error('Audit log write error:', err.message);
  }
}

async function nextCounter(tx, fieldName) {
  const ref = db
    .collection('estabelecimentos')
    .doc(DEFAULT_ESTAB_ID)
    .collection('meta')
    .doc('counters');
  const snap = await tx.get(ref);
  const current = snap.exists ? Number(snap.data()[fieldName] || 1) : 1;
  const next = current + 1;
  tx.set(ref, { [fieldName]: next }, { merge: true });
  return next;
}

async function recomputeComandaTotals(comandaId, estab) {
  const comandaRef = db.collection('comandas').doc(comandaId);
  const comandaSnap = await comandaRef.get();
  if (!comandaSnap.exists) return null;
  const comanda = comandaSnap.data();

  const itensSnap = await db
    .collection('itens_pedido')
    .where('comandaId', '==', comandaId)
    .get();

  let subtotal = 0;
  for (const doc of itensSnap.docs) {
    const item = doc.data();
    if (item.statusPreparo !== 'cancelado') {
      subtotal += Number(item.totalItem || 0);
    }
  }
  subtotal = roundMoney(subtotal);

  const taxaPerc = Number(estab?.taxaServicoPercentual ?? 10);
  const taxaServico = comanda.taxaServicoAtiva ? roundMoney((subtotal * taxaPerc) / 100) : 0;
  const desconto = Math.min(roundMoney(comanda.desconto || 0), roundMoney(subtotal + taxaServico));
  const total = Math.max(0, roundMoney(subtotal + taxaServico - desconto));

  await comandaRef.update({ subtotal, taxaServico, desconto, total });
  return { ...comanda, id: comandaId, subtotal, taxaServico, desconto, total };
}

/**
 * Middleware: verifica Firebase ID Token via Admin SDK e carrega perfil do funcionário
 */
async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Token de autenticação não informado.' });
    }
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;

    const userSnap = await db.collection('usuarios').doc(decoded.uid).get();
    if (userSnap.exists) {
      req.staffUser = { id: userSnap.id, ...userSnap.data() };
    } else {
      req.staffUser = null;
    }
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Sessão inválida ou expirada. Faça login novamente.' });
  }
}

function requirePerm(permKey) {
  return (req, res, next) => {
    if (!req.staffUser) {
      return res.status(403).json({ error: 'Perfil de funcionário não encontrado.' });
    }
    if (!req.staffUser.ativo) {
      return res.status(403).json({ error: 'Usuário inativo. Contate o administrador.' });
    }
    if (permKey && !hasPermission(req.staffUser, permKey)) {
      return res.status(403).json({
        error: `Permissão negada: você não possui autorização para "${permKey}".`,
      });
    }
    next();
  };
}

function requireAdmin(req, res, next) {
  if (!req.staffUser) {
    return res.status(403).json({ error: 'Perfil de funcionário não encontrado.' });
  }
  if (!req.staffUser.ativo) {
    return res.status(403).json({ error: 'Usuário inativo. Contate o administrador.' });
  }
  if (req.staffUser.cargo !== 'ADMIN') {
    return res.status(403).json({
      error: 'Ação restrita: apenas o administrador pode excluir registros.',
    });
  }
  next();
}

async function requirePrintAgent(req, res, next) {
  try {
    const token = String(req.headers['x-print-agent-token'] || '').trim();
    if (!token) {
      return res.status(401).json({ error: 'Header X-Print-Agent-Token obrigatório.' });
    }
    const [estabSnap, printCfgSnap] = await Promise.all([
      db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get(),
      db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('print_config').get(),
    ]);
    if (!estabSnap.exists || !printCfgSnap.exists) {
      return res.status(404).json({ error: 'Estabelecimento ainda não inicializado.' });
    }
    if (printCfgSnap.data().printAgentToken !== token) {
      return res.status(403).json({ error: 'Token do agente de impressão inválido.' });
    }
    req.estabelecimento = { id: estabSnap.id, ...estabSnap.data() };
    next();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: nowIso() });
});

// =========================================================================
// 1. BOOTSTRAP & AUTENTICAÇÃO DE FUNCIONÁRIOS (E-MAIL OU CPF)
// =========================================================================
const CPF_AUTH_DOMAIN = '@acesso.comandapro.local';

function buildCpfAuthEmail(cpf11) {
  return `cpf.${cpf11}${CPF_AUTH_DOMAIN}`;
}

function extractCpfFromAuthEmail(email) {
  const m = String(email || '').toLowerCase().match(/^cpf\.(\d{11})@acesso\.comandapro\.local$/);
  return m ? m[1] : '';
}

app.post('/api/public/resolve-login', async (req, res) => {
  try {
    const raw = String(req.body?.identifier || '').trim();
    if (!raw) {
      return res.status(400).json({ error: 'Informe seu e-mail ou CPF.' });
    }
    if (raw.includes('@')) {
      return res.json({ authEmail: raw.toLowerCase(), kind: 'email' });
    }
    const cpf11 = cleanCpf(raw);
    if (!isValidCpf(cpf11)) {
      return res.status(400).json({ error: 'CPF inválido. Confira os 11 dígitos informados.' });
    }
    const snap = await db.collection('usuarios').where('cpf', '==', cpf11).limit(1).get();
    if (!snap.empty) {
      const userData = snap.docs[0].data();
      const resolved = userData.authEmail || userData.email || buildCpfAuthEmail(cpf11);
      return res.json({ authEmail: String(resolved).toLowerCase(), kind: 'cpf' });
    }
    return res.json({ authEmail: buildCpfAuthEmail(cpf11), kind: 'cpf' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/bootstrap', requireAuth, async (req, res) => {
  try {
    const decoded = req.firebaseUser;
    const authEmail = (decoded.email || '').toLowerCase();
    const cpfFromAuth = extractCpfFromAuthEmail(authEmail);
    const cleanRealEmail = cpfFromAuth ? '' : authEmail;
    const displayName = String(
      req.body?.nome || decoded.name || (cpfFromAuth ? `Usuário ${maskCpf(cpfFromAuth)}` : authEmail.split('@')[0]) || 'Funcionário'
    ).trim();
    const photoURL = decoded.picture || '';

    const estab = await ensureInitialRestaurantData(db, decoded.uid);

    const userRef = db.collection('usuarios').doc(decoded.uid);
    const existingSnap = await userRef.get();

    if (existingSnap.exists) {
      const data = existingSnap.data();
      if (!data.ativo) {
        return res.status(403).json({ error: 'Sua conta de funcionário está inativa.' });
      }
      await userRef.update({
        ultimoAcesso: nowIso(),
        fotoUrl: photoURL || data.fotoUrl || '',
      });
      return res.json({
        usuario: { id: decoded.uid, ...data, ultimoAcesso: nowIso() },
        estabelecimento: { id: DEFAULT_ESTAB_ID, ...estab },
      });
    }

    // Verifica se existe pré-cadastro por e-mail ou CPF feito pelo Administrador
    let invitedSnap = cleanRealEmail
      ? await db.collection('usuarios').where('email', '==', cleanRealEmail).limit(1).get()
      : { empty: true, docs: [] };

    if (invitedSnap.empty && cpfFromAuth) {
      invitedSnap = await db.collection('usuarios').where('cpf', '==', cpfFromAuth).limit(1).get();
    }
    if (invitedSnap.empty && authEmail) {
      invitedSnap = await db.collection('usuarios').where('authEmail', '==', authEmail).limit(1).get();
    }

    if (!invitedSnap.empty) {
      const invitedDoc = invitedSnap.docs[0];
      const invitedData = invitedDoc.data();
      const boundUser = {
        ...invitedData,
        uid: decoded.uid,
        nome: invitedData.nome || displayName,
        fotoUrl: photoURL || invitedData.fotoUrl || '',
        ultimoAcesso: nowIso(),
      };
      await userRef.set(boundUser);
      if (invitedDoc.id !== decoded.uid) {
        await invitedDoc.ref.delete();
      }
      await writeAudit(boundUser, 'LOGIN_PRIMEIRO_ACESSO', 'usuarios', decoded.uid, `Funcionário ${boundUser.nome} (${boundUser.cargo}) vinculado.`);
      return res.json({
        usuario: { id: decoded.uid, ...boundUser },
        estabelecimento: { id: DEFAULT_ESTAB_ID, ...estab },
      });
    }

    // Se ainda não existe nenhum usuário ADMIN, o primeiro login se torna ADMIN
    const allUsersSnap = await db.collection('usuarios').limit(1).get();
    const isFirstUser = allUsersSnap.empty || estab.ownerId === decoded.uid;

    if (!isFirstUser) {
      const identLabel = cpfFromAuth ? `CPF ${maskCpf(cpfFromAuth)}` : `E-mail "${authEmail}"`;
      return res.status(403).json({
        error: `${identLabel} não está cadastrado como funcionário. Peça ao Administrador para cadastrá-lo em Equipe & Auditoria.`,
      });
    }

    const adminUser = {
      uid: decoded.uid,
      nome: displayName,
      email: cleanRealEmail,
      cpf: cpfFromAuth || '',
      cpfMascarado: cpfFromAuth ? maskCpf(cpfFromAuth) : '',
      authEmail,
      fotoUrl: photoURL,
      cargo: 'ADMIN',
      ativo: true,
      permissoes: getDefaultPermissionsForRole('ADMIN'),
      ultimoAcesso: nowIso(),
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await userRef.set(adminUser);
    await writeAudit(adminUser, 'ADMIN_INICIALIZADO', 'usuarios', decoded.uid, `Administrador inicial ${adminUser.nome} configurado.`);

    return res.json({
      usuario: { id: decoded.uid, ...adminUser },
      estabelecimento: { id: DEFAULT_ESTAB_ID, ...estab },
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    return res.status(500).json({ error: err.message });
  }
});

// Cadastro e gestão de funcionários com e-mail e/ou CPF, senha e permissões individuais
app.post('/api/users', requireAuth, requirePerm('usuarios_gerenciar'), async (req, res) => {
  try {
    const { nome, email = '', cpf = '', senha, cargo, ativo = true, permissoes, fotoUrl = '' } = req.body;
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cpf11 = cleanCpf(cpf);

    if (!nome || !cargo || (!cleanEmail && !cpf11)) {
      return res.status(400).json({ error: 'Nome, cargo e ao menos E-mail ou CPF são obrigatórios.' });
    }
    if (cleanEmail && !cleanEmail.includes('@')) {
      return res.status(400).json({ error: 'Informe um e-mail válido.' });
    }
    if (cpf11 && !isValidCpf(cpf11)) {
      return res.status(400).json({ error: 'CPF inválido. Confira os 11 dígitos informados.' });
    }

    if (cleanEmail) {
      const existingEmail = await db.collection('usuarios').where('email', '==', cleanEmail).limit(1).get();
      if (!existingEmail.empty) {
        return res.status(409).json({ error: 'Já existe um funcionário cadastrado com este e-mail.' });
      }
    }
    if (cpf11) {
      const existingCpf = await db.collection('usuarios').where('cpf', '==', cpf11).limit(1).get();
      if (!existingCpf.empty) {
        return res.status(409).json({ error: 'Já existe um funcionário cadastrado com este CPF.' });
      }
    }

    const authEmail = cleanEmail || buildCpfAuthEmail(cpf11);

    let createdUid = '';
    if (senha !== undefined && String(senha).trim().length > 0) {
      if (String(senha).length < 6) {
        return res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
      }
      try {
        const authUser = await adminAuth.createUser({
          email: authEmail,
          password: String(senha),
          displayName: String(nome).trim(),
          disabled: !Boolean(ativo),
        });
        createdUid = authUser.uid;
      } catch (authErr) {
        if (authErr.code === 'auth/email-already-exists') {
          const existingAuth = await adminAuth.getUserByEmail(authEmail);
          createdUid = existingAuth.uid;
          await adminAuth.updateUser(createdUid, {
            password: String(senha),
            displayName: String(nome).trim(),
            disabled: !Boolean(ativo),
          });
        } else {
          return res.status(400).json({ error: `Erro ao criar acesso: ${authErr.message}` });
        }
      }
    }

    const docRef = createdUid ? db.collection('usuarios').doc(createdUid) : db.collection('usuarios').doc();
    const payload = {
      uid: createdUid,
      nome: String(nome).trim(),
      email: cleanEmail,
      cpf: cpf11,
      cpfMascarado: cpf11 ? maskCpf(cpf11) : '',
      authEmail,
      fotoUrl: String(fotoUrl || '').trim(),
      cargo,
      ativo: Boolean(ativo),
      primeiroAcesso: true,
      permissoes: sanitizePermissions(cargo, permissoes),
      ultimoAcesso: null,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await docRef.set(payload);
    if (senha !== undefined && String(senha).trim().length > 0) {
      await db
        .collection('estabelecimentos')
        .doc(DEFAULT_ESTAB_ID)
        .collection('meta')
        .doc(`staff_pw_${docRef.id}`)
        .set({ password: String(senha), atualizadoEm: nowIso() });
    }
    await writeAudit(
      req.staffUser,
      'CRIAR_USUARIO',
      'usuarios',
      docRef.id,
      `Cadastrou ${payload.nome} (${payload.cargo}) - ${payload.email || payload.cpfMascarado}`
    );
    return res.status(201).json({ id: docRef.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/users/:id', requireAuth, requirePerm('usuarios_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('usuarios').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Funcionário não encontrado.' });
    const prev = snap.data();

    const cargo = req.body.cargo || prev.cargo;
    const novoAtivo = req.body.ativo !== undefined ? Boolean(req.body.ativo) : prev.ativo;
    if (req.params.id === req.staffUser.id && novoAtivo === false) {
      return res.status(400).json({ error: 'Você não pode desativar sua própria conta.' });
    }

    const nextEmail =
      req.body.email !== undefined ? String(req.body.email || '').trim().toLowerCase() : prev.email || '';
    const nextCpf =
      req.body.cpf !== undefined ? cleanCpf(req.body.cpf) : prev.cpf || '';

    if (!nextEmail && !nextCpf) {
      return res.status(400).json({ error: 'O funcionário precisa ter ao menos E-mail ou CPF.' });
    }
    if (nextEmail && !nextEmail.includes('@')) {
      return res.status(400).json({ error: 'E-mail inválido.' });
    }
    if (nextCpf && !isValidCpf(nextCpf)) {
      return res.status(400).json({ error: 'CPF inválido. Confira os 11 dígitos informados.' });
    }

    if (nextEmail && nextEmail !== (prev.email || '')) {
      const dupEmail = await db.collection('usuarios').where('email', '==', nextEmail).limit(1).get();
      if (!dupEmail.empty && dupEmail.docs[0].id !== ref.id) {
        return res.status(409).json({ error: 'Este e-mail já está em uso por outro funcionário.' });
      }
    }
    if (nextCpf && nextCpf !== (prev.cpf || '')) {
      const dupCpf = await db.collection('usuarios').where('cpf', '==', nextCpf).limit(1).get();
      if (!dupCpf.empty && dupCpf.docs[0].id !== ref.id) {
        return res.status(409).json({ error: 'Este CPF já está em uso por outro funcionário.' });
      }
    }

    const nextAuthEmail = nextEmail || buildCpfAuthEmail(nextCpf);
    const updates = {
      nome: req.body.nome !== undefined ? String(req.body.nome).trim() : prev.nome,
      email: nextEmail,
      cpf: nextCpf,
      cpfMascarado: nextCpf ? maskCpf(nextCpf) : '',
      authEmail: nextAuthEmail,
      cargo,
      ativo: novoAtivo,
      permissoes:
        req.body.permissoes !== undefined
          ? sanitizePermissions(cargo, req.body.permissoes)
          : prev.permissoes,
    };

    const targetUid = prev.uid || ref.id;
    const authPatch = {
      displayName: updates.nome,
      disabled: !novoAtivo,
    };
    if (nextAuthEmail !== (prev.authEmail || prev.email)) {
      authPatch.email = nextAuthEmail;
    }

    if (req.body.novaSenha && String(req.body.novaSenha).length > 0) {
      if (String(req.body.novaSenha).length < 6) {
        return res.status(400).json({ error: 'A nova senha deve ter pelo menos 6 caracteres.' });
      }
      authPatch.password = String(req.body.novaSenha);
      try {
        await adminAuth.updateUser(targetUid, authPatch);
      } catch (authErr) {
        if (authErr.code === 'auth/user-not-found') {
          const authUser = await adminAuth.createUser({
            email: nextAuthEmail,
            password: String(req.body.novaSenha),
            displayName: updates.nome,
            disabled: !novoAtivo,
          });
          updates.uid = authUser.uid;
        } else {
          return res.status(400).json({ error: `Erro ao atualizar acesso: ${authErr.message}` });
        }
      }
      await db
        .collection('estabelecimentos')
        .doc(DEFAULT_ESTAB_ID)
        .collection('meta')
        .doc(`staff_pw_${ref.id}`)
        .set({ password: String(req.body.novaSenha), atualizadoEm: nowIso() });
      if (req.body.exigirTrocaSenha !== undefined) {
        updates.primeiroAcesso = Boolean(req.body.exigirTrocaSenha);
      }
    } else if (prev.uid) {
      await adminAuth.updateUser(prev.uid, authPatch).catch(() => {});
    }

    await ref.update(updates);
    await writeAudit(req.staffUser, 'ATUALIZAR_USUARIO', 'usuarios', ref.id, `Atualizou ${updates.nome} (cargo: ${updates.cargo}, ativo: ${updates.ativo})`);
    return res.json({ id: ref.id, ...prev, ...updates });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Somente o Administrador pode visualizar a senha atual de um funcionário
app.get('/api/users/:id/password', requireAuth, async (req, res) => {
  try {
    if (req.staffUser.cargo !== 'ADMIN') {
      return res.status(403).json({ error: 'Somente o Administrador pode visualizar senhas de funcionários.' });
    }
    const userSnap = await db.collection('usuarios').doc(req.params.id).get();
    if (!userSnap.exists) {
      return res.status(404).json({ error: 'Funcionário não encontrado.' });
    }
    const pwSnap = await db
      .collection('estabelecimentos')
      .doc(DEFAULT_ESTAB_ID)
      .collection('meta')
      .doc(`staff_pw_${req.params.id}`)
      .get();
    if (!pwSnap.exists || !pwSnap.data()?.password) {
      return res.json({ hasPassword: false, password: null });
    }
    await writeAudit(
      req.staffUser,
      'VISUALIZAR_SENHA_USUARIO',
      'usuarios',
      req.params.id,
      `Visualizou a senha de acesso de ${userSnap.data().nome}`
    );
    return res.json({
      hasPassword: true,
      password: pwSnap.data().password,
      atualizadoEm: pwSnap.data().atualizadoEm || null,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Permite ao próprio funcionário alterar a senha no primeiro acesso
app.post('/api/auth/change-first-password', requireAuth, async (req, res) => {
  try {
    const { novaSenha = '', manterAtual = false } = req.body || {};
    const userId = req.staffUser.id;
    const targetUid = req.staffUser.uid || req.staffUser.id;

    if (!manterAtual) {
      const cleanPass = String(novaSenha || '');
      if (cleanPass.length < 6) {
        return res.status(400).json({ error: 'A nova senha deve ter pelo menos 6 caracteres.' });
      }
      await adminAuth.updateUser(targetUid, { password: cleanPass });
      await db
        .collection('estabelecimentos')
        .doc(DEFAULT_ESTAB_ID)
        .collection('meta')
        .doc(`staff_pw_${userId}`)
        .set({ password: cleanPass, atualizadoEm: nowIso() });
    }

    await db.collection('usuarios').doc(userId).update({ primeiroAcesso: false });
    await writeAudit(
      req.staffUser,
      'ALTERAR_SENHA_PRIMEIRO_ACESSO',
      'usuarios',
      userId,
      manterAtual
        ? `${req.staffUser.nome} optou por manter a senha inicial no primeiro acesso`
        : `${req.staffUser.nome} definiu uma nova senha no primeiro acesso`
    );

    return res.json({
      ok: true,
      authEmail: req.staffUser.authEmail || req.staffUser.email || '',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Excluir funcionário (remove acesso no Firebase Auth e registro no Firestore)
app.delete('/api/users/:id', requireAuth, requirePerm('usuarios_gerenciar'), async (req, res) => {
  try {
    const targetId = req.params.id;
    if (targetId === req.staffUser.id) {
      return res.status(400).json({ error: 'Você não pode excluir sua própria conta.' });
    }
    const ref = db.collection('usuarios').doc(targetId);
    const snap = await ref.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Funcionário não encontrado.' });
    }
    const target = snap.data();
    if (target.cargo === 'ADMIN' && req.staffUser.cargo !== 'ADMIN') {
      return res.status(403).json({ error: 'Somente um Administrador pode excluir outro Administrador.' });
    }

    const targetUid = target.uid || targetId;
    if (targetUid) {
      await adminAuth.deleteUser(targetUid).catch(() => {});
    }
    await db
      .collection('estabelecimentos')
      .doc(DEFAULT_ESTAB_ID)
      .collection('meta')
      .doc(`staff_pw_${targetId}`)
      .delete()
      .catch(() => {});
    await ref.delete();

    await writeAudit(
      req.staffUser,
      'EXCLUIR_USUARIO',
      'usuarios',
      targetId,
      `Excluiu o funcionário ${target.nome} (${target.cargo})`
    );
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 2. CONFIGURAÇÕES GERAIS, SETORES E AMBIENTES
// =========================================================================
app.patch('/api/estabelecimento', requireAuth, requirePerm('configuracoes_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID);
    const snap = await ref.get();
    const prev = snap.exists ? snap.data() : {};
    const allowed = [
      'nome',
      'cnpj',
      'endereco',
      'telefone',
      'horarioFuncionamento',
      'taxaServicoPercentual',
      'taxaServicoPadraoAtiva',
      'permitirPedidoClienteQr',
      'alertaAtrasoPadraoMin',
      'estornarEstoqueAoCancelarPreparando',
      'limiteDescontoGerentePercentual',
    ];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (req.body.kdsCozinhaAtivo !== undefined || req.body.kdsBarAtivo !== undefined) {
      if (req.staffUser.cargo !== 'ADMIN') {
        return res.status(403).json({
          error: 'Somente o Administrador pode ativar ou desativar os monitores KDS de Bar e Cozinha.',
        });
      }
      if (req.body.kdsCozinhaAtivo !== undefined) updates.kdsCozinhaAtivo = Boolean(req.body.kdsCozinhaAtivo);
      if (req.body.kdsBarAtivo !== undefined) updates.kdsBarAtivo = Boolean(req.body.kdsBarAtivo);
    }
    if (req.body.logoUrl !== undefined) {
      updates.logoUrl = validateImageSource(req.body.logoUrl, 'Logotipo do restaurante');
    }
    if (req.body.cardapioDigital && typeof req.body.cardapioDigital === 'object') {
      updates.cardapioDigital = sanitizeCardapioDigitalConfig(req.body.cardapioDigital, prev.cardapioDigital);
    }
    if (req.body.rotacionarTokenImpressao) {
      await ref.collection('meta').doc('print_config').set(
        {
          printAgentToken: `cp_agent_${crypto.randomBytes(18).toString('hex')}`,
          atualizadoEm: nowIso(),
        },
        { merge: true }
      );
    }
    if (Object.keys(updates).length > 0) {
      await ref.update(updates);
    }
    await writeAudit(req.staffUser, 'ATUALIZAR_CONFIGURACOES', 'estabelecimentos', DEFAULT_ESTAB_ID, `Campos atualizados: ${Object.keys(updates).join(', ') || 'printAgentToken'}`);
    const updated = await ref.get();
    return res.json({ id: updated.id, ...updated.data() });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Configurar aparência e comportamento do Cardápio Digital (acessível com permissão cardapio_gerenciar)
app.patch('/api/cardapio-digital/config', requireAuth, requirePerm('cardapio_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Estabelecimento não encontrado.' });
    const prev = snap.data();

    const updates = {};
    if (req.body.logoUrl !== undefined) {
      updates.logoUrl = validateImageSource(req.body.logoUrl, 'Logotipo do restaurante');
    }
    if (req.body.permitirPedidoClienteQr !== undefined) {
      updates.permitirPedidoClienteQr = Boolean(req.body.permitirPedidoClienteQr);
    }
    if (req.body.cardapioDigital && typeof req.body.cardapioDigital === 'object') {
      updates.cardapioDigital = sanitizeCardapioDigitalConfig(req.body.cardapioDigital, prev.cardapioDigital);
    }
    if (Object.keys(updates).length > 0) {
      await ref.update(updates);
      await writeAudit(
        req.staffUser,
        'CONFIGURAR_CARDAPIO_DIGITAL',
        'estabelecimentos',
        DEFAULT_ESTAB_ID,
        'Atualizou aparência e regras do Cardápio Digital'
      );
    }
    const updated = await ref.get();
    return res.json({ id: updated.id, ...updated.data() });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

app.get('/api/print-agent/config', requireAuth, requirePerm('impressoras_gerenciar'), async (_req, res) => {
  try {
    const snap = await db
      .collection('estabelecimentos')
      .doc(DEFAULT_ESTAB_ID)
      .collection('meta')
      .doc('print_config')
      .get();
    return res.json({ printAgentToken: snap.exists ? snap.data().printAgentToken : '' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/setores', requireAuth, requirePerm('impressoras_gerenciar'), async (req, res) => {
  try {
    const { nome, codigo, cor = '#DC5332' } = req.body;
    if (!nome) return res.status(400).json({ error: 'Nome do setor é obrigatório.' });
    const ref = db.collection('setores').doc();
    const payload = {
      nome: String(nome).trim(),
      codigo: String(codigo || nome).trim().toUpperCase().replace(/\s+/g, '_'),
      cor,
      ativo: true,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    await writeAudit(req.staffUser, 'CRIAR_SETOR', 'setores', ref.id, `Criou setor ${payload.nome}`);
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/ambientes', requireAuth, requirePerm('mesas_gerenciar'), async (req, res) => {
  try {
    const { nome, ordem = 10 } = req.body;
    if (!nome) return res.status(400).json({ error: 'Nome do ambiente é obrigatório.' });
    const ref = db.collection('ambientes').doc();
    const payload = {
      nome: String(nome).trim(),
      ordem: Number(ordem) || 10,
      ativo: true,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    await writeAudit(req.staffUser, 'CRIAR_AMBIENTE', 'ambientes', ref.id, `Criou ambiente ${payload.nome}`);
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 3. MESAS, RESERVAS E COMANDAS (COM CONTROLE DE CONCORRÊNCIA)
// =========================================================================
app.post('/api/mesas', requireAuth, requirePerm('mesas_gerenciar'), async (req, res) => {
  try {
    const { numero, nome, ambienteId, capacidade = 4, posX = 1, posY = 1 } = req.body;
    if (!numero || !ambienteId) {
      return res.status(400).json({ error: 'Número e ambiente da mesa são obrigatórios.' });
    }
    const ref = db.collection('mesas').doc();
    const payload = {
      numero: String(numero).trim(),
      nome: String(nome || `Mesa ${numero}`).trim(),
      ambienteId,
      capacidade: Number(capacidade) || 4,
      posX: Number(posX) || 1,
      posY: Number(posY) || 1,
      status: 'disponivel',
      comandaId: null,
      garcomId: null,
      garcomNome: null,
      pessoas: 0,
      abertaEm: null,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    await writeAudit(req.staffUser, 'CRIAR_MESA', 'mesas', ref.id, `Criou ${payload.nome}`);
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/mesas/:id', requireAuth, requirePerm('mesas_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('mesas').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Mesa não encontrada.' });
    const mesa = snap.data();

    const updates = {};
    for (const k of ['numero', 'nome', 'ambienteId', 'capacidade', 'posX', 'posY']) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }
    if (req.body.status === 'indisponivel' || req.body.status === 'disponivel') {
      if (mesa.comandaId) {
        return res.status(409).json({ error: 'Mesa possui comanda ativa. Encerre ou transfira antes.' });
      }
      updates.status = req.body.status;
    }
    await ref.update(updates);
    return res.json({ id: ref.id, ...mesa, ...updates });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 3.1 CONSULTA DE CPF (CADASTRO AUTOMÁTICO + INTEGRAÇÃO OPCIONAL RECEITA/BUREAU)
// =========================================================================
async function lookupExternalCpfBureau(cpf11) {
  try {
    const cfgSnap = await db
      .collection('estabelecimentos')
      .doc(DEFAULT_ESTAB_ID)
      .collection('meta')
      .doc('cpf_config')
      .get();
    const cfg = cfgSnap.exists ? cfgSnap.data() : {};
    const apiUrlTemplate = String(cfg.apiUrl || process.env.CPF_API_URL || '').trim();
    if (!apiUrlTemplate) return null;

    const apiToken = String(cfg.apiToken || process.env.CPF_API_TOKEN || '').trim();
    const tokenHeader = String(cfg.apiTokenHeader || 'Authorization').trim();

    let url = apiUrlTemplate.replace(/\{cpf\}/gi, cpf11).replace(/\{token\}/gi, encodeURIComponent(apiToken));
    if (!apiUrlTemplate.includes('{cpf}')) {
      url = `${url.replace(/\/+$/, '')}/${cpf11}`;
    }

    const headers = { Accept: 'application/json' };
    if (apiToken && !apiUrlTemplate.includes('{token}')) {
      headers[tokenHeader] =
        tokenHeader.toLowerCase() === 'authorization' && !apiToken.toLowerCase().startsWith('bearer ')
          ? `Bearer ${apiToken}`
          : apiToken;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3800);
    try {
      const resp = await fetch(url, { method: 'GET', headers, signal: ctrl.signal });
      if (!resp.ok) return null;
      const json = await resp.json().catch(() => null);
      if (!json || typeof json !== 'object') return null;

      const nome = String(
        json.nome ||
          json.name ||
          json.nomeCompleto ||
          json.data?.nome ||
          json.data?.name ||
          json.result?.nome_da_pf ||
          json.result?.nome ||
          json.retorno?.nome ||
          ''
      ).trim();
      if (!nome) return null;

      const dataNascimento = String(
        json.nascimento ||
          json.dataNascimento ||
          json.data?.nascimento ||
          json.data?.data_nascimento ||
          json.result?.data_nascimento ||
          ''
      ).trim();
      const telefone = String(json.telefone || json.celular || json.data?.telefone || '').trim();

      return { nome, dataNascimento, telefone };
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

app.get('/api/cpf/config', requireAuth, requirePerm('configuracoes_gerenciar'), async (_req, res) => {
  try {
    const snap = await db
      .collection('estabelecimentos')
      .doc(DEFAULT_ESTAB_ID)
      .collection('meta')
      .doc('cpf_config')
      .get();
    const cfg = snap.exists ? snap.data() : {};
    return res.json({
      apiUrl: cfg.apiUrl || '',
      apiTokenHeader: cfg.apiTokenHeader || 'Authorization',
      hasToken: Boolean(cfg.apiToken || process.env.CPF_API_TOKEN),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/cpf/config', requireAuth, requirePerm('configuracoes_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('cpf_config');
    const patch = { atualizadoEm: nowIso() };
    if (req.body.apiUrl !== undefined) patch.apiUrl = String(req.body.apiUrl || '').trim().slice(0, 300);
    if (req.body.apiTokenHeader !== undefined) {
      patch.apiTokenHeader = String(req.body.apiTokenHeader || 'Authorization').trim().slice(0, 60);
    }
    if (req.body.apiToken !== undefined && String(req.body.apiToken) !== '__KEEP__') {
      patch.apiToken = String(req.body.apiToken || '').trim().slice(0, 300);
    }
    await ref.set(patch, { merge: true });
    await writeAudit(req.staffUser, 'CONFIGURAR_API_CPF', 'estabelecimentos', DEFAULT_ESTAB_ID, 'Atualizou integração de consulta automática de CPF');
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Consulta rápida por CPF (busca imediata na base de clientes do restaurante + API externa opcional)
app.get('/api/cpf/consultar', requireAuth, async (req, res) => {
  try {
    const canLookup =
      hasPermission(req.staffUser, 'garcom_lancar_pedido') ||
      hasPermission(req.staffUser, 'mesas_gerenciar') ||
      hasPermission(req.staffUser, 'caixa_operar') ||
      hasPermission(req.staffUser, 'clientes_gerenciar');
    if (!canLookup) {
      return res.status(403).json({ error: 'Sem permissão para consultar cadastro de CPF.' });
    }

    const cpf11 = cleanCpf(req.query.cpf);
    if (!isValidCpf(cpf11)) {
      return res.status(400).json({
        valido: false,
        encontrado: false,
        error: 'CPF inválido. Confira os 11 dígitos informados.',
      });
    }

    // 1. Verifica na base própria de clientes do restaurante
    const localSnap = await db.collection('clientes').where('cpf', '==', cpf11).limit(1).get();
    if (!localSnap.empty) {
      const doc = localSnap.docs[0];
      const cli = doc.data();
      return res.json({
        valido: true,
        encontrado: true,
        origem: 'cadastro_restaurante',
        clienteId: doc.id,
        nome: cli.nome || '',
        telefone: cli.telefone || '',
        preferencias: cli.preferencias || '',
        pontosFidelidade: cli.pontosFidelidade || 0,
      });
    }

    // 2. Se houver API externa de CPF configurada, consulta automaticamente
    const ext = await lookupExternalCpfBureau(cpf11);
    if (ext && ext.nome) {
      return res.json({
        valido: true,
        encontrado: true,
        origem: 'api_cpf',
        clienteId: null,
        nome: ext.nome,
        telefone: ext.telefone || '',
        dataNascimento: ext.dataNascimento || '',
      });
    }

    return res.json({
      valido: true,
      encontrado: false,
      origem: null,
      clienteId: null,
      nome: '',
      telefone: '',
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * Cria ou atualiza o cadastro do cliente a partir do CPF válido, retornando os dados prontos para a Comanda Individual.
 */
async function upsertClienteForComanda({ cpf, nome = '', telefone = '' }) {
  const cpf11 = cleanCpf(cpf);
  if (!isValidCpf(cpf11)) {
    throw Object.assign(new Error(`CPF inválido (${cpf || 'vazio'}). Informe um CPF válido com 11 dígitos.`), {
      statusCode: 400,
    });
  }

  let resolvedNome = String(nome || '').trim();
  let resolvedTel = String(telefone || '').trim();
  let resolvedNasc = '';

  const localSnap = await db.collection('clientes').where('cpf', '==', cpf11).limit(1).get();
  if (!localSnap.empty) {
    const cliDoc = localSnap.docs[0];
    const cliData = cliDoc.data();
    const finalNome = resolvedNome || cliData.nome || 'Cliente';
    const finalTel = resolvedTel || cliData.telefone || '';
    const updates = {};
    if (resolvedNome && resolvedNome !== cliData.nome) updates.nome = resolvedNome;
    if (resolvedTel && resolvedTel !== cliData.telefone) updates.telefone = resolvedTel;
    if (Object.keys(updates).length > 0) {
      await cliDoc.ref.update(updates);
    }
    return {
      clienteId: cliDoc.id,
      clienteNome: finalNome,
      clienteTelefone: finalTel,
      clienteCpfMascarado: maskCpf(cpf11),
    };
  }

  // Se o operador não digitou o nome, tenta puxar da API externa de CPF antes de exigir
  if (!resolvedNome) {
    const ext = await lookupExternalCpfBureau(cpf11);
    if (ext?.nome) {
      resolvedNome = ext.nome;
      if (!resolvedTel && ext.telefone) resolvedTel = ext.telefone;
      if (ext.dataNascimento) resolvedNasc = ext.dataNascimento;
    }
  }

  if (!resolvedNome) {
    throw Object.assign(
      new Error('Informe o nome do cliente para concluir o primeiro cadastro deste CPF (nas próximas visitas o preenchimento será automático).'),
      { statusCode: 400 }
    );
  }

  const newCliRef = db.collection('clientes').doc();
  await newCliRef.set({
    cpf: cpf11,
    nome: resolvedNome,
    telefone: resolvedTel,
    email: '',
    dataNascimento: resolvedNasc,
    endereco: '',
    preferencias: '',
    observacoes: 'Cadastrado via Comanda Individual',
    totalGasto: 0,
    totalPedidos: 0,
    pontosFidelidade: 0,
    criadoEm: nowIso(),
    estabelecimentoId: DEFAULT_ESTAB_ID,
  });

  return {
    clienteId: newCliRef.id,
    clienteNome: resolvedNome,
    clienteTelefone: resolvedTel,
    clienteCpfMascarado: maskCpf(cpf11),
  };
}

/**
 * Sincroniza o estado consolidado de uma mesa a partir de todas as Comandas Individuais ativas vinculadas a ela.
 * A mesa permanece ocupada enquanto houver ao menos 1 comanda aberta e só volta a 'disponivel' quando TODAS fecharem.
 */
async function syncMesaStateFromComandas(mesaId) {
  if (!mesaId) return null;
  const mesaRef = db.collection('mesas').doc(mesaId);
  const [mesaSnap, openComsSnap] = await Promise.all([
    mesaRef.get(),
    db.collection('comandas').where('status', 'in', ['aberta', 'aguardando_pagamento']).get(),
  ]);
  if (!mesaSnap.exists) return null;
  const mesa = mesaSnap.data();

  const activeForMesa = openComsSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter(
      (c) =>
        c.tipo === 'salao' &&
        (c.mesaId === mesaId || (Array.isArray(c.mesasVinculadas) && c.mesasVinculadas.includes(mesaId)))
    )
    .sort((a, b) => Number(a.numero || 0) - Number(b.numero || 0));

  if (activeForMesa.length === 0) {
    const patch = {
      status: 'disponivel',
      comandaId: null,
      comandaIds: [],
      comandasNumeros: [],
      garcomId: null,
      garcomNome: null,
      pessoas: 0,
      abertaEm: null,
    };
    await mesaRef.update(patch);
    return { id: mesaId, ...mesa, ...patch };
  }

  const allWaiting = activeForMesa.every((c) => c.status === 'aguardando_pagamento');
  const currentSt = mesa.status;
  const nextStatus = allWaiting
    ? 'aguardando_pagamento'
    : currentSt === 'pedido_andamento'
    ? 'pedido_andamento'
    : 'ocupada';

  const patch = {
    status: nextStatus,
    comandaId: activeForMesa[0].id,
    comandaIds: activeForMesa.map((c) => c.id),
    comandasNumeros: activeForMesa.map((c) => Number(c.numero)),
    garcomId: mesa.garcomId || activeForMesa[0].garcomId,
    garcomNome: mesa.garcomNome || activeForMesa[0].garcomNome,
    pessoas: Math.max(Number(mesa.pessoas || 0), activeForMesa.length),
    abertaEm: mesa.abertaEm || activeForMesa[0].abertaEm,
  };
  await mesaRef.update(patch);
  return { id: mesaId, ...mesa, ...patch };
}

/**
 * Valida e prepara uma lista de Comandas Individuais [{ numero, cpf, nome, telefone }]
 * verificando duplicidade de números ativos e resolvendo o cadastro do cliente por CPF.
 */
async function prepareComandasIndividuaisList(rawList, targetMesaId = null) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw Object.assign(
      new Error('Vincule pelo menos uma Comanda Individual numérica com CPF para abrir ou operar a mesa.'),
      { statusCode: 400 }
    );
  }

  const seenNumbers = new Set();
  const parsedEntries = [];

  for (const raw of rawList) {
    const numero = parseComandaNumericCode(raw?.numero);
    if (!numero || numero < 1 || numero > 999999) {
      throw Object.assign(
        new Error(`Número de comanda inválido ("${raw?.numero ?? ''}"). Digite um número (ex: 101) ou escaneie o QR Code do cartão.`),
        { statusCode: 400 }
      );
    }
    if (seenNumbers.has(numero)) {
      throw Object.assign(
        new Error(`A Comanda #${String(numero).padStart(3, '0')} foi informada mais de uma vez na mesma operação.`),
        { statusCode: 400 }
      );
    }
    seenNumbers.add(numero);
    parsedEntries.push({
      numero,
      cpf: raw?.cpf || '',
      nome: raw?.nome || '',
      telefone: raw?.telefone || '',
    });
  }

  // Consulta comandas atualmente abertas para impedir que dois clientes usem o mesmo cartão físico simultaneamente
  const activeSnap = await db
    .collection('comandas')
    .where('status', 'in', ['aberta', 'aguardando_pagamento'])
    .get();
  const activeByNumero = new Map();
  for (const doc of activeSnap.docs) {
    const c = { id: doc.id, ...doc.data() };
    activeByNumero.set(Number(c.numero), c);
  }

  const prepared = [];
  for (const entry of parsedEntries) {
    const existingActive = activeByNumero.get(entry.numero);
    if (existingActive) {
      // Se for uma comanda individual avulsa (sem mesa) e estamos vinculando a uma mesa, permite anexar a comanda existente!
      if (targetMesaId && !existingActive.mesaId) {
        prepared.push({
          attachExistingId: existingActive.id,
          existingData: existingActive,
          numero: entry.numero,
        });
        continue;
      }
      throw Object.assign(
        new Error(
          `A Comanda #${String(entry.numero).padStart(3, '0')} já está aberta${
            existingActive.mesaNumero ? ` na Mesa ${existingActive.mesaNumero}` : ''
          } (${existingActive.clienteNome || 'Em atendimento'}). Utilize outro número de comanda.`
        ),
        { statusCode: 409 }
      );
    }

    const clienteInfo = await upsertClienteForComanda({
      cpf: entry.cpf,
      nome: entry.nome,
      telefone: entry.telefone,
    });

    prepared.push({
      attachExistingId: null,
      numero: entry.numero,
      ...clienteInfo,
    });
  }

  return prepared;
}

// Buscar comanda ativa pelo número digitado ou QR Code escaneado
app.get('/api/comandas/ativa/:codigo', requireAuth, async (req, res) => {
  try {
    const numero = parseComandaNumericCode(req.params.codigo);
    if (!numero) {
      return res.status(400).json({ error: 'Código ou QR Code de comanda inválido.' });
    }
    const snap = await db
      .collection('comandas')
      .where('numero', '==', numero)
      .where('status', 'in', ['aberta', 'aguardando_pagamento'])
      .limit(1)
      .get();

    if (snap.empty) {
      return res.status(404).json({
        error: `A Comanda #${String(numero).padStart(3, '0')} não está aberta no momento.`,
        numero,
      });
    }

    const comanda = { id: snap.docs[0].id, ...snap.docs[0].data() };
    let mesa = null;
    if (comanda.mesaId) {
      const mSnap = await db.collection('mesas').doc(comanda.mesaId).get();
      if (mSnap.exists) mesa = { id: mSnap.id, ...mSnap.data() };
    }
    return res.json({ comanda, mesa });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Abrir Comanda Individual Avulsa (portaria/balcão) ou já vinculada a uma mesa
app.post('/api/comandas/individual', requireAuth, requirePerm('garcom_lancar_pedido'), async (req, res) => {
  try {
    const { numero, cpf, nome = '', telefone = '', mesaId = null } = req.body || {};
    const preparedList = await prepareComandasIndividuaisList([{ numero, cpf, nome, telefone }], mesaId);
    const item = preparedList[0];

    const estabSnap = await db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get();
    const estab = estabSnap.exists ? estabSnap.data() : { taxaServicoPadraoAtiva: true };

    let mesaNumero = 'AVULSA';
    if (mesaId) {
      const mSnap = await db.collection('mesas').doc(mesaId).get();
      if (!mSnap.exists) return res.status(404).json({ error: 'Mesa informada não encontrada.' });
      if (mSnap.data().status === 'indisponivel') {
        return res.status(409).json({ error: 'Esta mesa está bloqueada/indisponível.' });
      }
      mesaNumero = mSnap.data().numero;
    }

    const abertaEm = nowIso();
    let resultComanda = null;

    if (item.attachExistingId) {
      const ref = db.collection('comandas').doc(item.attachExistingId);
      const patch = {
        mesaId,
        mesaNumero,
        mesasVinculadas: mesaId ? [mesaId] : [],
      };
      await ref.update(patch);
      resultComanda = { ...item.existingData, ...patch };
    } else {
      const ref = db.collection('comandas').doc();
      const comandaData = {
        numero: item.numero,
        comandaIndividual: true,
        mesaId: mesaId || null,
        mesaNumero,
        mesasVinculadas: mesaId ? [mesaId] : [],
        garcomId: req.staffUser.uid || req.staffUser.id,
        garcomNome: req.staffUser.nome,
        clienteId: item.clienteId,
        clienteNome: item.clienteNome,
        clienteCpfMascarado: item.clienteCpfMascarado,
        clienteTelefone: item.clienteTelefone,
        pessoas: 1,
        tipo: 'salao',
        status: 'aberta',
        saidaLiberada: false,
        subtotal: 0,
        taxaServicoAtiva: Boolean(estab.taxaServicoPadraoAtiva),
        taxaServico: 0,
        desconto: 0,
        descontoMotivo: '',
        total: 0,
        valorPago: 0,
        abertaEm,
        fechadaEm: null,
        estabelecimentoId: DEFAULT_ESTAB_ID,
      };
      await ref.set(comandaData);
      resultComanda = { id: ref.id, ...comandaData };
    }

    if (mesaId) {
      await syncMesaStateFromComandas(mesaId);
    }

    await writeAudit(
      req.staffUser,
      'ABRIR_COMANDA_INDIVIDUAL',
      'comandas',
      resultComanda.id,
      `Abriu Comanda Individual #${String(resultComanda.numero).padStart(3, '0')} — ${resultComanda.clienteNome} (${
        mesaId ? `Mesa ${mesaNumero}` : 'Avulsa'
      })`
    );
    return res.status(201).json(resultComanda);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Abrir mesa vinculando obrigatoriamente uma ou mais Comandas Individuais numéricas (com CPF + telefone opcional)
app.post('/api/mesas/:id/abrir', requireAuth, requirePerm('garcom_lancar_pedido'), async (req, res) => {
  try {
    const mesaId = req.params.id;
    const rawComandas = Array.isArray(req.body.comandas) ? req.body.comandas : [];
    const preparedComandas = await prepareComandasIndividuaisList(rawComandas, mesaId);
    const pessoas = Math.max(Number(req.body.pessoas || 0), preparedComandas.length);

    const estabSnap = await db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get();
    const estab = estabSnap.exists ? estabSnap.data() : { taxaServicoPadraoAtiva: true };

    const result = await db.runTransaction(async (tx) => {
      const mesaRef = db.collection('mesas').doc(mesaId);
      const mesaSnap = await tx.get(mesaRef);
      if (!mesaSnap.exists) {
        throw Object.assign(new Error('Mesa não encontrada.'), { statusCode: 404 });
      }
      const mesa = mesaSnap.data();
      if (mesa.status !== 'disponivel' || mesa.comandaId) {
        throw Object.assign(
          new Error(`A Mesa ${mesa.numero} já está ${mesa.status} (atendida por ${mesa.garcomNome || 'outro funcionário'}).`),
          { statusCode: 409 }
        );
      }

      const abertaEm = nowIso();
      const createdOrLinked = [];

      for (const item of preparedComandas) {
        if (item.attachExistingId) {
          const comRef = db.collection('comandas').doc(item.attachExistingId);
          const patch = {
            mesaId,
            mesaNumero: mesa.numero,
            mesasVinculadas: [mesaId],
          };
          tx.update(comRef, patch);
          createdOrLinked.push({ ...item.existingData, id: item.attachExistingId, ...patch });
        } else {
          const comandaRef = db.collection('comandas').doc();
          const comandaData = {
            numero: item.numero,
            comandaIndividual: true,
            mesaId,
            mesaNumero: mesa.numero,
            mesasVinculadas: [mesaId],
            garcomId: req.staffUser.uid || req.staffUser.id,
            garcomNome: req.staffUser.nome,
            clienteId: item.clienteId,
            clienteNome: item.clienteNome,
            clienteCpfMascarado: item.clienteCpfMascarado,
            clienteTelefone: item.clienteTelefone,
            pessoas: 1,
            tipo: 'salao',
            status: 'aberta',
            saidaLiberada: false,
            subtotal: 0,
            taxaServicoAtiva: Boolean(estab.taxaServicoPadraoAtiva),
            taxaServico: 0,
            desconto: 0,
            descontoMotivo: '',
            total: 0,
            valorPago: 0,
            abertaEm,
            fechadaEm: null,
            estabelecimentoId: DEFAULT_ESTAB_ID,
          };
          tx.set(comandaRef, comandaData);
          createdOrLinked.push({ id: comandaRef.id, ...comandaData });
        }
      }

      const comandaIds = createdOrLinked.map((c) => c.id);
      const comandasNumeros = createdOrLinked.map((c) => Number(c.numero));

      tx.update(mesaRef, {
        status: 'ocupada',
        comandaId: comandaIds[0],
        comandaIds,
        comandasNumeros,
        garcomId: req.staffUser.uid || req.staffUser.id,
        garcomNome: req.staffUser.nome,
        pessoas,
        abertaEm,
      });

      return {
        mesaNumero: mesa.numero,
        comandas: createdOrLinked,
        principal: createdOrLinked[0],
      };
    });

    const numsLabel = result.comandas.map((c) => `#${String(c.numero).padStart(3, '0')} (${c.clienteNome})`).join(', ');
    await writeAudit(
      req.staffUser,
      'ABRIR_MESA',
      'mesas',
      mesaId,
      `Abriu Mesa ${result.mesaNumero} com ${result.comandas.length} comanda(s): ${numsLabel}`
    );
    return res.status(201).json({ ...result.principal, comandasCriadas: result.comandas });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Vincular uma ou mais novas Comandas Individuais a uma mesa que JÁ está aberta
app.post('/api/mesas/:id/vincular-comandas', requireAuth, requirePerm('garcom_lancar_pedido'), async (req, res) => {
  try {
    const mesaId = req.params.id;
    const mesaSnap = await db.collection('mesas').doc(mesaId).get();
    if (!mesaSnap.exists) return res.status(404).json({ error: 'Mesa não encontrada.' });
    const mesa = mesaSnap.data();
    if (mesa.status === 'indisponivel') {
      return res.status(409).json({ error: 'Esta mesa está indisponível.' });
    }

    const rawComandas = Array.isArray(req.body.comandas) ? req.body.comandas : [];
    const preparedComandas = await prepareComandasIndividuaisList(rawComandas, mesaId);

    const estabSnap = await db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get();
    const estab = estabSnap.exists ? estabSnap.data() : { taxaServicoPadraoAtiva: true };
    const abertaEm = nowIso();
    const batch = db.batch();
    const added = [];

    for (const item of preparedComandas) {
      if (item.attachExistingId) {
        const ref = db.collection('comandas').doc(item.attachExistingId);
        const patch = {
          mesaId,
          mesaNumero: mesa.numero,
          mesasVinculadas: [mesaId],
        };
        batch.update(ref, patch);
        added.push({ ...item.existingData, id: item.attachExistingId, ...patch });
      } else {
        const ref = db.collection('comandas').doc();
        const comandaData = {
          numero: item.numero,
          comandaIndividual: true,
          mesaId,
          mesaNumero: mesa.numero,
          mesasVinculadas: [mesaId],
          garcomId: req.staffUser.uid || req.staffUser.id,
          garcomNome: req.staffUser.nome,
          clienteId: item.clienteId,
          clienteNome: item.clienteNome,
          clienteCpfMascarado: item.clienteCpfMascarado,
          clienteTelefone: item.clienteTelefone,
          pessoas: 1,
          tipo: 'salao',
          status: 'aberta',
          saidaLiberada: false,
          subtotal: 0,
          taxaServicoAtiva: Boolean(estab.taxaServicoPadraoAtiva),
          taxaServico: 0,
          desconto: 0,
          descontoMotivo: '',
          total: 0,
          valorPago: 0,
          abertaEm,
          fechadaEm: null,
          estabelecimentoId: DEFAULT_ESTAB_ID,
        };
        batch.set(ref, comandaData);
        added.push({ id: ref.id, ...comandaData });
      }
    }

    await batch.commit();
    const updatedMesa = await syncMesaStateFromComandas(mesaId);
    const numsLabel = added.map((c) => `#${String(c.numero).padStart(3, '0')} (${c.clienteNome})`).join(', ');
    await writeAudit(
      req.staffUser,
      'VINCULAR_COMANDA_MESA',
      'mesas',
      mesaId,
      `Vinculou comanda(s) ${numsLabel} à Mesa ${mesa.numero}`
    );
    return res.status(201).json({ mesa: updatedMesa, comandasAdicionadas: added });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Transferir comandas de uma mesa (ou uma comanda individual específica) para outra mesa
app.post('/api/mesas/transferir', requireAuth, requirePerm('mesas_gerenciar'), async (req, res) => {
  try {
    const { origemMesaId, destinoMesaId, comandaId = null } = req.body;
    if (!origemMesaId || !destinoMesaId || origemMesaId === destinoMesaId) {
      return res.status(400).json({ error: 'Informe mesa de origem e destino válidas.' });
    }

    const [origSnap, destSnap] = await Promise.all([
      db.collection('mesas').doc(origemMesaId).get(),
      db.collection('mesas').doc(destinoMesaId).get(),
    ]);
    if (!origSnap.exists || !destSnap.exists) {
      return res.status(404).json({ error: 'Mesa de origem ou destino não encontrada.' });
    }
    const orig = origSnap.data();
    const dest = destSnap.data();
    if (dest.status === 'indisponivel') {
      return res.status(409).json({ error: `Mesa ${dest.numero} está indisponível.` });
    }

    const openSnap = await db
      .collection('comandas')
      .where('status', 'in', ['aberta', 'aguardando_pagamento'])
      .get();
    const toMove = openSnap.docs
      .map((d) => ({ id: d.id, ref: d.ref, ...d.data() }))
      .filter((c) => {
        const onOrigin =
          c.mesaId === origemMesaId || (Array.isArray(c.mesasVinculadas) && c.mesasVinculadas.includes(origemMesaId));
        if (!onOrigin) return false;
        if (comandaId) return c.id === comandaId;
        return true;
      });

    if (toMove.length === 0) {
      return res.status(400).json({ error: 'Nenhuma comanda ativa encontrada na mesa de origem para transferir.' });
    }

    const batch = db.batch();
    for (const c of toMove) {
      const vinculadas = (c.mesasVinculadas || [origemMesaId])
        .filter((id) => id !== origemMesaId)
        .concat(destinoMesaId);
      batch.update(c.ref, {
        mesaId: destinoMesaId,
        mesaNumero: dest.numero,
        mesasVinculadas: Array.from(new Set(vinculadas)),
      });
    }
    await batch.commit();

    // Atualiza referência visual nos itens das comandas transferidas
    for (const c of toMove) {
      const itensSnap = await db.collection('itens_pedido').where('comandaId', '==', c.id).get();
      if (!itensSnap.empty) {
        const b = db.batch();
        for (const d of itensSnap.docs) {
          b.update(d.ref, { mesaId: destinoMesaId, mesaNumero: dest.numero });
        }
        await b.commit();
      }
    }

    await Promise.all([syncMesaStateFromComandas(origemMesaId), syncMesaStateFromComandas(destinoMesaId)]);

    await writeAudit(
      req.staffUser,
      'TRANSFERIR_MESA',
      'mesas',
      destinoMesaId,
      `Transferiu ${toMove.length} comanda(s) da Mesa ${orig.numero} -> Mesa ${dest.numero}`
    );
    return res.json({ movidas: toMove.length, de: orig.numero, para: dest.numero });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Juntar mesas (une todas as comandas individuais na mesa principal)
app.post('/api/mesas/juntar', requireAuth, requirePerm('mesas_gerenciar'), async (req, res) => {
  try {
    const { principalMesaId, secundariaMesaId } = req.body;
    if (!principalMesaId || !secundariaMesaId || principalMesaId === secundariaMesaId) {
      return res.status(400).json({ error: 'Selecione duas mesas diferentes para juntar.' });
    }

    const [m1Snap, m2Snap] = await Promise.all([
      db.collection('mesas').doc(principalMesaId).get(),
      db.collection('mesas').doc(secundariaMesaId).get(),
    ]);
    if (!m1Snap.exists || !m2Snap.exists) {
      return res.status(404).json({ error: 'Mesa não encontrada.' });
    }
    const m1 = m1Snap.data();
    const m2 = m2Snap.data();
    if (!m1.comandaId) {
      return res.status(400).json({ error: 'A mesa principal precisa estar aberta.' });
    }
    if (m2.status === 'indisponivel') {
      return res.status(409).json({ error: 'A mesa secundária está indisponível.' });
    }

    const openSnap = await db
      .collection('comandas')
      .where('status', 'in', ['aberta', 'aguardando_pagamento'])
      .get();
    const affected = openSnap.docs
      .map((d) => ({ id: d.id, ref: d.ref, ...d.data() }))
      .filter(
        (c) =>
          c.mesaId === principalMesaId ||
          c.mesaId === secundariaMesaId ||
          (Array.isArray(c.mesasVinculadas) &&
            (c.mesasVinculadas.includes(principalMesaId) || c.mesasVinculadas.includes(secundariaMesaId)))
      );

    const novoLabel = `${m1.numero}+${m2.numero}`;
    const batch = db.batch();
    for (const c of affected) {
      const novasMesas = Array.from(
        new Set([...(c.mesasVinculadas || []), principalMesaId, secundariaMesaId])
      );
      batch.update(c.ref, {
        mesaId: principalMesaId,
        mesasVinculadas: novasMesas,
        mesaNumero: novoLabel,
      });
    }
    await batch.commit();

    await Promise.all([syncMesaStateFromComandas(principalMesaId), syncMesaStateFromComandas(secundariaMesaId)]);
    await writeAudit(req.staffUser, 'JUNTAR_MESAS', 'mesas', principalMesaId, `Juntou mesas (${novoLabel})`);
    return res.json({ label: novoLabel, comandasUnidas: affected.length });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Dividir/Transferir itens selecionados para outra Comanda Individual existente ou nova
app.post('/api/comandas/:id/dividir', requireAuth, requirePerm('mesas_gerenciar'), async (req, res) => {
  try {
    const origemComandaId = req.params.id;
    const { itemIds = [], destinoComandaNumero = null, cpf = '', clienteNome = '', telefone = '' } = req.body;
    if (!Array.isArray(itemIds) || itemIds.length === 0) {
      return res.status(400).json({ error: 'Selecione pelo menos um item para transferir/separar.' });
    }

    const estabSnap = await db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get();
    const estab = estabSnap.data();

    const origemRef = db.collection('comandas').doc(origemComandaId);
    const origemSnap = await origemRef.get();
    if (!origemSnap.exists) return res.status(404).json({ error: 'Comanda não encontrada.' });
    const origem = origemSnap.data();
    if (origem.status === 'fechada') {
      return res.status(409).json({ error: 'Comanda já está fechada.' });
    }

    let targetComanda = null;
    const parsedDestNum = destinoComandaNumero ? parseComandaNumericCode(destinoComandaNumero) : null;

    if (parsedDestNum) {
      const activeDest = await db
        .collection('comandas')
        .where('numero', '==', parsedDestNum)
        .where('status', 'in', ['aberta', 'aguardando_pagamento'])
        .limit(1)
        .get();
      if (!activeDest.empty) {
        targetComanda = { id: activeDest.docs[0].id, ...activeDest.docs[0].data() };
      } else if (cpf) {
        const cliInfo = await upsertClienteForComanda({ cpf, nome: clienteNome, telefone });
        const novaRef = db.collection('comandas').doc();
        const data = {
          numero: parsedDestNum,
          comandaIndividual: true,
          mesaId: origem.mesaId || null,
          mesaNumero: origem.mesaNumero,
          mesasVinculadas: origem.mesasVinculadas || (origem.mesaId ? [origem.mesaId] : []),
          garcomId: origem.garcomId,
          garcomNome: origem.garcomNome,
          clienteId: cliInfo.clienteId,
          clienteNome: cliInfo.clienteNome,
          clienteCpfMascarado: cliInfo.clienteCpfMascarado,
          clienteTelefone: cliInfo.clienteTelefone,
          pessoas: 1,
          tipo: origem.tipo,
          status: 'aberta',
          saidaLiberada: false,
          subtotal: 0,
          taxaServicoAtiva: origem.taxaServicoAtiva,
          taxaServico: 0,
          desconto: 0,
          descontoMotivo: '',
          total: 0,
          valorPago: 0,
          abertaEm: nowIso(),
          fechadaEm: null,
          estabelecimentoId: DEFAULT_ESTAB_ID,
        };
        await novaRef.set(data);
        targetComanda = { id: novaRef.id, ...data };
      }
    }

    if (!targetComanda) {
      targetComanda = await db.runTransaction(async (tx) => {
        const numero = parsedDestNum || (await nextCounter(tx, 'comandaNumero'));
        const novaRef = db.collection('comandas').doc();
        const data = {
          numero,
          comandaIndividual: true,
          mesaId: origem.mesaId || null,
          mesaNumero: origem.mesaNumero,
          mesasVinculadas: origem.mesasVinculadas || (origem.mesaId ? [origem.mesaId] : []),
          garcomId: origem.garcomId,
          garcomNome: origem.garcomNome,
          clienteId: null,
          clienteNome: clienteNome || `Comanda #${String(numero).padStart(3, '0')}`,
          clienteCpfMascarado: null,
          clienteTelefone: null,
          pessoas: 1,
          tipo: origem.tipo,
          status: 'aberta',
          saidaLiberada: false,
          subtotal: 0,
          taxaServicoAtiva: origem.taxaServicoAtiva,
          taxaServico: 0,
          desconto: 0,
          descontoMotivo: '',
          total: 0,
          valorPago: 0,
          abertaEm: nowIso(),
          fechadaEm: null,
          estabelecimentoId: DEFAULT_ESTAB_ID,
        };
        tx.set(novaRef, data);
        return { id: novaRef.id, ...data };
      });
    }

    const batch = db.batch();
    for (const itemId of itemIds) {
      const ref = db.collection('itens_pedido').doc(itemId);
      const snap = await ref.get();
      if (snap.exists && snap.data().comandaId === origemComandaId && snap.data().statusPreparo !== 'cancelado') {
        batch.update(ref, {
          comandaId: targetComanda.id,
          comandaNumero: targetComanda.numero,
          clienteNome: targetComanda.clienteNome || null,
          mesaNumero: targetComanda.mesaNumero,
        });
      }
    }
    await batch.commit();

    await recomputeComandaTotals(origemComandaId, estab);
    const updatedNova = await recomputeComandaTotals(targetComanda.id, estab);
    if (origem.mesaId) await syncMesaStateFromComandas(origem.mesaId);

    await writeAudit(
      req.staffUser,
      'DIVIDIR_COMANDA',
      'comandas',
      targetComanda.id,
      `Transferiu ${itemIds.length} itens da Comanda #${origem.numero} para Comanda #${targetComanda.numero}`
    );
    return res.status(201).json(updatedNova);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Atualizar comanda (taxa de serviço, desconto autorizado, pessoas, responsável, cliente)
app.patch('/api/comandas/:id', requireAuth, async (req, res) => {
  try {
    const comandaRef = db.collection('comandas').doc(req.params.id);
    const snap = await comandaRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Comanda não encontrada.' });
    const comanda = snap.data();
    if (comanda.status === 'fechada') {
      return res.status(409).json({ error: 'Comanda já encerrada não pode ser alterada.' });
    }

    const estabSnap = await db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get();
    const estab = estabSnap.data();
    const updates = {};

    if (req.body.desconto !== undefined) {
      if (!hasPermission(req.staffUser, 'caixa_desconto')) {
        return res.status(403).json({ error: 'Você não tem permissão para aplicar descontos.' });
      }
      const desc = Math.max(0, roundMoney(req.body.desconto));
      const base = roundMoney(comanda.subtotal + comanda.taxaServico);
      if (req.staffUser.cargo === 'GERENTE' && base > 0) {
        const limite = Number(estab?.limiteDescontoGerentePercentual || 15);
        if ((desc / base) * 100 > limite + 0.01) {
          return res.status(403).json({ error: `Limite de desconto para gerente é de ${limite}%.` });
        }
      }
      updates.desconto = desc;
      updates.descontoMotivo = String(req.body.descontoMotivo || '').trim();
      await writeAudit(req.staffUser, 'APLICAR_DESCONTO', 'comandas', comandaRef.id, `Desconto de R$ ${desc.toFixed(2)} - Motivo: ${updates.descontoMotivo || 'Não informado'}`);
    }

    if (req.body.taxaServicoAtiva !== undefined) {
      updates.taxaServicoAtiva = Boolean(req.body.taxaServicoAtiva);
    }
    if (req.body.pessoas !== undefined) {
      updates.pessoas = Math.max(1, Number(req.body.pessoas));
    }
    if (req.body.clienteId !== undefined) updates.clienteId = req.body.clienteId;
    if (req.body.clienteNome !== undefined) updates.clienteNome = req.body.clienteNome;
    if (req.body.garcomId && req.body.garcomNome && hasPermission(req.staffUser, 'mesas_gerenciar')) {
      updates.garcomId = req.body.garcomId;
      updates.garcomNome = req.body.garcomNome;
    }

    await comandaRef.update(updates);
    const recomputed = await recomputeComandaTotals(comandaRef.id, estab);
    if (comanda.mesaId) await syncMesaStateFromComandas(comanda.mesaId);
    return res.json(recomputed);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Solicitar fechamento da conta / Imprimir pré-conta da Comanda Individual
app.post('/api/comandas/:id/solicitar-conta', requireAuth, async (req, res) => {
  try {
    const comandaId = req.params.id;
    const { imprimirPreConta = true } = req.body || {};

    const estabSnap = await db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get();
    const estab = estabSnap.data();
    const comanda = await recomputeComandaTotals(comandaId, estab);
    if (!comanda) return res.status(404).json({ error: 'Comanda não encontrada.' });
    if (comanda.status === 'fechada') {
      return res.status(409).json({ error: 'Esta comanda já foi fechada.' });
    }

    await db.collection('comandas').doc(comandaId).update({ status: 'aguardando_pagamento' });
    const mesaIds = comanda.mesasVinculadas?.length ? comanda.mesasVinculadas : comanda.mesaId ? [comanda.mesaId] : [];
    for (const mId of mesaIds) {
      await syncMesaStateFromComandas(mId);
    }

    let printJob = null;
    if (imprimirPreConta) {
      const itensSnap = await db.collection('itens_pedido').where('comandaId', '==', comandaId).get();
      const itens = itensSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const impSnap = await db.collection('impressoras').where('setorId', '==', 'setor-caixa').where('ativa', '==', true).limit(1).get();
      const imp = !impSnap.empty ? { id: impSnap.docs[0].id, ...impSnap.docs[0].data() } : null;

      const ticket = buildPreBillTicket({
        estabelecimento: estab,
        comanda,
        itens,
        larguraMm: imp?.larguraMm || 80,
      });

      const jobRef = db.collection('filas_impressao').doc();
      printJob = {
        idempotencyKey: `preconta-${comandaId}-${Date.now()}`,
        tipoJob: 'pre_conta',
        pedidoId: null,
        pedidoNumero: null,
        comandaId,
        mesaNumero: comanda.mesaNumero,
        garcomNome: comanda.garcomNome,
        setorId: 'setor-caixa',
        setorNome: 'Caixa',
        impressoraId: imp?.id || null,
        impressoraNome: imp?.nome || 'Aguardando impressora do Caixa',
        itens: itens
          .filter((i) => i.statusPreparo !== 'cancelado')
          .map((i) => ({
            quantidade: i.quantidade,
            produtoNome: i.produtoNome,
            variacaoNome: i.variacaoNome || null,
            adicionais: (i.adicionais || []).map((a) => a.nome),
            observacoes: '',
          })),
        textoCupom: ticket.textoCupom,
        escposBase64: ticket.escposBase64,
        status: 'aguardando',
        tentativas: 0,
        ultimoErro: null,
        reenviadoPor: null,
        criadoEm: nowIso(),
        impressoEm: null,
        estabelecimentoId: DEFAULT_ESTAB_ID,
      };
      await jobRef.set(printJob);
      printJob.id = jobRef.id;
    }

    await writeAudit(
      req.staffUser,
      'SOLICITAR_CONTA',
      'comandas',
      comandaId,
      `Solicitou pré-conta da Comanda #${String(comanda.numero).padStart(3, '0')} (${comanda.clienteNome || 'Mesa ' + comanda.mesaNumero}) — R$ ${comanda.total.toFixed(2)}`
    );
    return res.json({ comanda: { ...comanda, status: 'aguardando_pagamento' }, printJob });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Reservas
app.post('/api/reservas', requireAuth, requirePerm('mesas_gerenciar'), async (req, res) => {
  try {
    const { mesaId, clienteNome, telefone = '', pessoas = 2, dataHora, observacoes = '' } = req.body;
    if (!mesaId || !clienteNome || !dataHora) {
      return res.status(400).json({ error: 'Mesa, cliente e data/hora são obrigatórios.' });
    }
    const mesaSnap = await db.collection('mesas').doc(mesaId).get();
    if (!mesaSnap.exists) return res.status(404).json({ error: 'Mesa não encontrada.' });

    const ref = db.collection('reservas').doc();
    const payload = {
      mesaId,
      mesaNumero: mesaSnap.data().numero,
      clienteNome: String(clienteNome).trim(),
      telefone: String(telefone).trim(),
      pessoas: Number(pessoas) || 2,
      dataHora,
      status: 'confirmada',
      observacoes: String(observacoes).trim(),
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    await writeAudit(req.staffUser, 'CRIAR_RESERVA', 'reservas', ref.id, `Reserva Mesa ${payload.mesaNumero} para ${payload.clienteNome}`);
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/reservas/:id', requireAuth, requirePerm('mesas_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('reservas').doc(req.params.id);
    await ref.update({ status: req.body.status || 'cancelada' });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 4. CARDÁPIO (CATEGORIAS E PRODUTOS)
// =========================================================================
app.post('/api/categorias', requireAuth, requirePerm('cardapio_gerenciar'), async (req, res) => {
  try {
    const { nome, descricao = '', ordem = 20, icone = 'utensils', visivelDigital = true } = req.body;
    if (!nome) return res.status(400).json({ error: 'Nome da categoria é obrigatório.' });
    const ref = db.collection('categorias').doc();
    const payload = {
      nome: String(nome).trim(),
      descricao: String(descricao || '').trim().slice(0, 200),
      ordem: Number(ordem) || 20,
      icone,
      ativa: true,
      visivelDigital: Boolean(visivelDigital),
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/categorias/:id', requireAuth, requirePerm('cardapio_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('categorias').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Categoria não encontrada.' });

    const updates = {};
    if (req.body.nome !== undefined) updates.nome = String(req.body.nome).trim().slice(0, 60);
    if (req.body.descricao !== undefined) updates.descricao = String(req.body.descricao || '').trim().slice(0, 200);
    if (req.body.ordem !== undefined) updates.ordem = Number(req.body.ordem) || 0;
    if (req.body.icone !== undefined) updates.icone = String(req.body.icone || 'utensils').trim().slice(0, 40);
    if (req.body.ativa !== undefined) updates.ativa = Boolean(req.body.ativa);
    if (req.body.visivelDigital !== undefined) updates.visivelDigital = Boolean(req.body.visivelDigital);

    if (Object.keys(updates).length > 0) {
      await ref.update(updates);
      await writeAudit(
        req.staffUser,
        'ATUALIZAR_CATEGORIA',
        'categorias',
        ref.id,
        `Atualizou categoria ${updates.nome || snap.data().nome}`
      );
    }
    return res.json({ id: ref.id, ...snap.data(), ...updates });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Organizar em lote a ordem/visibilidade de categorias e produtos/destaques no Cardápio Digital
app.post('/api/cardapio-digital/organizar', requireAuth, requirePerm('cardapio_gerenciar'), async (req, res) => {
  try {
    const { categorias = [], produtos = [] } = req.body || {};
    const batch = db.batch();
    let count = 0;

    for (const c of Array.isArray(categorias) ? categorias : []) {
      if (!c?.id) continue;
      const patch = {};
      if (c.ordem !== undefined) patch.ordem = Number(c.ordem) || 0;
      if (c.visivelDigital !== undefined) patch.visivelDigital = Boolean(c.visivelDigital);
      if (c.descricao !== undefined) patch.descricao = String(c.descricao || '').trim().slice(0, 200);
      if (Object.keys(patch).length > 0) {
        batch.update(db.collection('categorias').doc(String(c.id)), patch);
        count++;
      }
    }

    for (const p of Array.isArray(produtos) ? produtos : []) {
      if (!p?.id) continue;
      const patch = {};
      if (p.ordemDigital !== undefined) patch.ordemDigital = Number(p.ordemDigital) || 0;
      if (p.visivelDigital !== undefined) patch.visivelDigital = Boolean(p.visivelDigital);
      if (p.destaqueDigital !== undefined) patch.destaqueDigital = Boolean(p.destaqueDigital);
      if (p.seloDigital !== undefined) patch.seloDigital = String(p.seloDigital || '').trim().slice(0, 40);
      if (Object.keys(patch).length > 0) {
        batch.update(db.collection('produtos').doc(String(p.id)), patch);
        count++;
      }
    }

    if (count > 0) {
      await batch.commit();
      await writeAudit(
        req.staffUser,
        'ORGANIZAR_CARDAPIO_DIGITAL',
        'produtos',
        DEFAULT_ESTAB_ID,
        `Reorganizou ${count} item(ns)/categoria(s) no Cardápio Digital`
      );
    }
    return res.json({ ok: true, updated: count });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

const DRINK_CATEGORY_IDS = new Set([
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

async function isFoodProduct(dbRef, setorId, categoriaId) {
  if (setorId === 'setor-bar' || setorId === 'setor-caixa') return false;
  if (DRINK_CATEGORY_IDS.has(categoriaId)) return false;
  const [setorSnap, catSnap] = await Promise.all([
    setorId ? dbRef.collection('setores').doc(setorId).get() : Promise.resolve(null),
    categoriaId ? dbRef.collection('categorias').doc(categoriaId).get() : Promise.resolve(null),
  ]);
  const setorCodigo = String(setorSnap?.exists ? setorSnap.data().codigo || '' : '').toUpperCase();
  const catNome = String(catSnap?.exists ? catSnap.data().nome || '' : '').toLowerCase();
  if (setorCodigo === 'BAR' || setorCodigo === 'CAIXA') return false;
  if (/\b(bebida|bebidas|cerveja|cervejas|chopp|long neck|refrigerante|refrigerantes|suco|sucos|drink|drinks|vinho|vinhos|alcoólicas|artesanais)\b/.test(catNome)) {
    return false;
  }
  return true;
}

function sanitizeAndValidateFichaTecnica(fichaTecnica) {
  if (!Array.isArray(fichaTecnica)) return [];
  return fichaTecnica
    .filter((ft) => ft && ft.estoqueItemId && Number(ft.quantidade) > 0)
    .map((ft) => ({
      estoqueItemId: String(ft.estoqueItemId).trim(),
      estoqueItemNome: String(ft.estoqueItemNome || 'Insumo').trim(),
      unidade: String(ft.unidade || 'un').trim(),
      quantidade: Number(ft.quantidade),
    }));
}

app.post('/api/produtos', requireAuth, requirePerm('cardapio_gerenciar'), async (req, res) => {
  try {
    const {
      codigo,
      nome,
      categoriaId,
      descricao = '',
      fotoUrl = '',
      preco,
      custo = 0,
      setorId,
      tempoPreparoMin = 10,
      disponivel = true,
      ativo = true,
      visivelDigital = true,
      destaqueDigital = false,
      seloDigital = '',
      ordemDigital = 50,
      tipo = 'simples',
      variacoes = [],
      gruposAdicionais = [],
      fichaTecnica = [],
    } = req.body;

    if (!nome || !categoriaId || !setorId || preco === undefined) {
      return res.status(400).json({ error: 'Nome, categoria, preço e setor de produção são obrigatórios.' });
    }

    const cleanFotoUrl = validateImageSource(fotoUrl, 'Foto do produto');
    const cleanFicha = sanitizeAndValidateFichaTecnica(fichaTecnica);
    const requiresFicha = await isFoodProduct(db, setorId, categoriaId);
    if (requiresFicha && cleanFicha.length === 0) {
      return res.status(400).json({
        error: 'Ficha técnica obrigatória: todo produto de comida precisa ter pelo menos um insumo vinculado na ficha técnica.',
      });
    }

    const cleanVariacoes = [];
    const variacoesCustos = {};
    for (const v of Array.isArray(variacoes) ? variacoes : []) {
      if (v.custo !== undefined) variacoesCustos[v.id] = roundMoney(v.custo);
      const { custo: _vc, ...cleanV } = v;
      cleanVariacoes.push(cleanV);
    }

    const ref = db.collection('produtos').doc();
    const payload = {
      codigo: String(codigo || `P${Date.now().toString().slice(-4)}`).trim(),
      nome: String(nome).trim(),
      categoriaId,
      descricao: String(descricao).trim(),
      fotoUrl: cleanFotoUrl,
      preco: roundMoney(preco),
      setorId,
      tempoPreparoMin: Math.max(1, Number(tempoPreparoMin) || 10),
      disponivel: Boolean(disponivel),
      ativo: Boolean(ativo),
      visivelDigital: Boolean(visivelDigital),
      destaqueDigital: Boolean(destaqueDigital),
      seloDigital: String(seloDigital || '').trim().slice(0, 40),
      ordemDigital: Number.isFinite(Number(ordemDigital)) ? Number(ordemDigital) : 50,
      tipo,
      variacoes: cleanVariacoes,
      gruposAdicionais: Array.isArray(gruposAdicionais) ? gruposAdicionais : [],
      fichaTecnica: cleanFicha,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    await db.collection('produtos_custos').doc(ref.id).set({
      produtoId: ref.id,
      custo: roundMoney(custo),
      variacoesCustos,
      atualizadoEm: nowIso(),
      estabelecimentoId: DEFAULT_ESTAB_ID,
    });
    await writeAudit(req.staffUser, 'CRIAR_PRODUTO', 'produtos', ref.id, `Criou produto ${payload.nome} (R$ ${payload.preco.toFixed(2)}) no setor ${setorId} com ${cleanFicha.length} insumo(s) na ficha técnica`);
    return res.status(201).json({ id: ref.id, ...payload, custo: roundMoney(custo) });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

app.patch('/api/produtos/:id', requireAuth, requirePerm('cardapio_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('produtos').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Produto não encontrado.' });
    const prev = snap.data();

    const allowed = [
      'codigo',
      'nome',
      'categoriaId',
      'descricao',
      'fotoUrl',
      'preco',
      'setorId',
      'tempoPreparoMin',
      'disponivel',
      'ativo',
      'visivelDigital',
      'destaqueDigital',
      'seloDigital',
      'ordemDigital',
      'tipo',
      'variacoes',
      'gruposAdicionais',
      'fichaTecnica',
    ];
    const updates = {};
    let variacoesCustosUpdate = null;
    for (const k of allowed) {
      if (req.body[k] !== undefined) {
        if (k === 'preco') {
          updates[k] = roundMoney(req.body[k]);
        } else if (k === 'fotoUrl') {
          updates.fotoUrl = validateImageSource(req.body.fotoUrl, 'Foto do produto');
        } else if (k === 'visivelDigital' || k === 'destaqueDigital' || k === 'disponivel' || k === 'ativo') {
          updates[k] = Boolean(req.body[k]);
        } else if (k === 'seloDigital') {
          updates.seloDigital = String(req.body.seloDigital || '').trim().slice(0, 40);
        } else if (k === 'ordemDigital') {
          updates.ordemDigital = Number.isFinite(Number(req.body.ordemDigital)) ? Number(req.body.ordemDigital) : 50;
        } else if (k === 'fichaTecnica') {
          updates.fichaTecnica = sanitizeAndValidateFichaTecnica(req.body[k]);
        } else if (k === 'variacoes' && Array.isArray(req.body[k])) {
          variacoesCustosUpdate = {};
          updates.variacoes = req.body[k].map((v) => {
            if (v.custo !== undefined) variacoesCustosUpdate[v.id] = roundMoney(v.custo);
            const { custo: _vc, ...cleanV } = v;
            return cleanV;
          });
        } else {
          updates[k] = req.body[k];
        }
      }
    }

    // Se estiver editando ficha técnica, setor ou categoria (não apenas pausando disponibilidade ou foto/cardápio digital), exige ficha técnica para comidas
    const isStructuralEdit =
      req.body.fichaTecnica !== undefined ||
      req.body.setorId !== undefined ||
      req.body.categoriaId !== undefined ||
      req.body.nome !== undefined;

    if (isStructuralEdit) {
      const targetSetorId = updates.setorId || prev.setorId;
      const targetCatId = updates.categoriaId || prev.categoriaId;
      const targetFicha = updates.fichaTecnica !== undefined ? updates.fichaTecnica : sanitizeAndValidateFichaTecnica(prev.fichaTecnica);
      const requiresFicha = await isFoodProduct(db, targetSetorId, targetCatId);
      if (requiresFicha && targetFicha.length === 0) {
        return res.status(400).json({
          error: 'Ficha técnica obrigatória: todo produto de comida precisa ter pelo menos um insumo vinculado na ficha técnica.',
        });
      }
    }

    if (Object.keys(updates).length > 0) {
      await ref.update(updates);
    }
    if (req.body.custo !== undefined || variacoesCustosUpdate !== null) {
      const costPatch = { produtoId: ref.id, atualizadoEm: nowIso(), estabelecimentoId: DEFAULT_ESTAB_ID };
      if (req.body.custo !== undefined) costPatch.custo = roundMoney(req.body.custo);
      if (variacoesCustosUpdate !== null) costPatch.variacoesCustos = variacoesCustosUpdate;
      await db.collection('produtos_custos').doc(ref.id).set(costPatch, { merge: true });
    }

    const priceChanged = updates.preco !== undefined && updates.preco !== prev.preco;
    await writeAudit(
      req.staffUser,
      priceChanged ? 'ALTERAR_PRECO_PRODUTO' : 'ATUALIZAR_PRODUTO',
      'produtos',
      ref.id,
      priceChanged
        ? `Alterou preço de ${prev.nome}: R$ ${prev.preco.toFixed(2)} -> R$ ${updates.preco.toFixed(2)} (vendas anteriores preservadas)`
        : `Atualizou produto ${updates.nome || prev.nome}`
    );
    return res.json({ id: ref.id, ...prev, ...updates });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// =========================================================================
// 5. PEDIDOS + ROTEAMENTO AUTOMÁTICO POR SETOR + IMPRESSÃO + ESTOQUE
// =========================================================================
app.post('/api/pedidos', requireAuth, async (req, res) => {
  try {
    const {
      idempotencyKey,
      comandaId,
      comandaCodigoConfirmado,
      tipo = 'salao',
      itens = [],
      observacoes = '',
      delivery = null,
    } = req.body;

    const requiredPerm = tipo === 'salao' ? 'garcom_lancar_pedido' : 'delivery_gerenciar';
    if (!hasPermission(req.staffUser, requiredPerm) && !hasPermission(req.staffUser, 'garcom_lancar_pedido')) {
      return res.status(403).json({ error: 'Sem permissão para lançar pedidos.' });
    }

    if (!Array.isArray(itens) || itens.length === 0) {
      return res.status(400).json({ error: 'Adicione pelo menos um produto ao pedido.' });
    }

    let resolvedSalaoComandaId = comandaId;
    let confirmedNumero = null;
    if (tipo === 'salao') {
      confirmedNumero = parseComandaNumericCode(comandaCodigoConfirmado);
      if (!confirmedNumero) {
        return res.status(400).json({
          error: 'Antes de lançar o pedido, digite o número da Comanda Individual ou escaneie o QR Code do cartão.',
        });
      }
      if (!resolvedSalaoComandaId) {
        const byNumSnap = await db
          .collection('comandas')
          .where('numero', '==', confirmedNumero)
          .where('status', 'in', ['aberta', 'aguardando_pagamento'])
          .limit(1)
          .get();
        if (byNumSnap.empty) {
          return res.status(404).json({
            error: `A Comanda #${String(confirmedNumero).padStart(3, '0')} não está aberta no momento.`,
          });
        }
        resolvedSalaoComandaId = byNumSnap.docs[0].id;
      }
    }

    const idemKey = String(idempotencyKey || `ped-${Date.now()}-${crypto.randomUUID()}`).trim();

    // 1. Proteção contra duplicidade (duplo clique / reconexão)
    const dupSnap = await db
      .collection('pedidos')
      .where('idempotencyKey', '==', idemKey)
      .limit(1)
      .get();

    if (!dupSnap.empty) {
      const existingPedido = { id: dupSnap.docs[0].id, ...dupSnap.docs[0].data() };
      const existingJobs = await db.collection('filas_impressao').where('pedidoId', '==', existingPedido.id).get();
      return res.status(200).json({
        duplicadoEvitado: true,
        pedido: existingPedido,
        jobsImpressao: existingJobs.docs.map((d) => ({ id: d.id, ...d.data() })),
      });
    }

    // 2. Carrega estabelecimento, setores, impressoras e catálogo real do banco
    const [estabSnap, setoresSnap, impressorasSnap] = await Promise.all([
      db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get(),
      db.collection('setores').get(),
      db.collection('impressoras').where('ativa', '==', true).get(),
    ]);

    const estab = estabSnap.data();
    const setoresMap = new Map(setoresSnap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
    const impressorasPorSetor = new Map();
    for (const d of impressorasSnap.docs) {
      const imp = { id: d.id, ...d.data() };
      if (!impressorasPorSetor.has(imp.setorId)) impressorasPorSetor.set(imp.setorId, []);
      impressorasPorSetor.get(imp.setorId).push(imp);
    }

    // 3. Valida produtos e monta snapshots imutáveis (preço real do servidor; custo lido de produtos_custos!)
    const resolvedItems = [];
    for (const reqItem of itens) {
      const [prodSnap, prodCostSnap] = await Promise.all([
        db.collection('produtos').doc(reqItem.produtoId).get(),
        db.collection('produtos_custos').doc(reqItem.produtoId).get(),
      ]);
      if (!prodSnap.exists) {
        return res.status(404).json({ error: `Produto não encontrado (${reqItem.produtoId}).` });
      }
      const prod = prodSnap.data();
      const prodCost = prodCostSnap.exists ? prodCostSnap.data() : { custo: 0, variacoesCustos: {} };
      if (!prod.ativo || !prod.disponivel) {
        return res.status(409).json({
          error: `O produto "${prod.nome}" está indisponível no momento e não pode ser vendido.`,
        });
      }
      if (!prod.setorId) {
        return res.status(400).json({
          error: `O produto "${prod.nome}" não possui setor de produção configurado.`,
        });
      }

      const qty = Math.max(1, Math.min(99, Math.floor(Number(reqItem.quantidade) || 1)));

      // Resolve variação (se houver)
      let basePrice = Number(prod.preco);
      let baseCost = Number(prodCost.custo || 0);
      let variacaoNome = null;
      if (reqItem.variacaoId && Array.isArray(prod.variacoes)) {
        const foundVar = prod.variacoes.find((v) => v.id === reqItem.variacaoId);
        if (foundVar) {
          basePrice = Number(foundVar.preco);
          const varCost = prodCost.variacoesCustos?.[foundVar.id];
          baseCost = varCost !== undefined ? Number(varCost) : baseCost;
          variacaoNome = foundVar.nome;
        }
      }

      // Valida grupos de adicionais obrigatórios e limites min/max + soma preços reais do servidor
      const selectedAdicionais = [];
      const selectedIds = new Set(Array.isArray(reqItem.adicionaisIds) ? reqItem.adicionaisIds : []);
      if (Array.isArray(prod.gruposAdicionais)) {
        for (const grupo of prod.gruposAdicionais) {
          const picked = (grupo.opcoes || []).filter((op) => selectedIds.has(op.id));
          if (grupo.obrigatorio && picked.length < Math.max(1, grupo.min || 1)) {
            return res.status(400).json({
              error: `Selecione "${grupo.nome}" para o produto "${prod.nome}".`,
            });
          }
          if (grupo.max > 0 && picked.length > grupo.max) {
            return res.status(400).json({
              error: `Máximo de ${grupo.max} opções em "${grupo.nome}" para "${prod.nome}".`,
            });
          }
          for (const op of picked) {
            selectedAdicionais.push({
              grupoNome: grupo.nome,
              nome: op.nome,
              preco: roundMoney(op.preco),
            });
          }
        }
      }

      const adicionaisUnit = selectedAdicionais.reduce((acc, a) => acc + a.preco, 0);
      const precoUnitario = roundMoney(basePrice + adicionaisUnit);
      const totalItem = roundMoney(precoUnitario * qty);
      const setor = setoresMap.get(prod.setorId) || { id: prod.setorId, nome: 'Geral' };

      resolvedItems.push({
        produtoId: prodSnap.id,
        produtoNome: prod.nome,
        categoriaId: prod.categoriaId,
        setorId: setor.id,
        setorNome: setor.nome,
        quantidade: qty,
        precoUnitario,
        custoUnitario: roundMoney(baseCost),
        variacaoNome,
        adicionais: selectedAdicionais,
        observacoes: String(reqItem.observacoes || '').trim().slice(0, 400),
        totalItem,
        tempoPreparoMin: Number(prod.tempoPreparoMin || 10),
        fichaTecnica: Array.isArray(prod.fichaTecnica) ? prod.fichaTecnica : [],
      });
    }

    const totalPedido = roundMoney(
      resolvedItems.reduce((acc, i) => acc + i.totalItem, 0) +
        (tipo === 'delivery' ? roundMoney(delivery?.taxaEntrega || 0) : 0)
    );

    const createdAt = nowIso();

    // 4. Transação atômica: cria comanda (se delivery/retirada), cria pedido, cria itens,
    //    gera jobs de impressão separados por setor (SOMENTE novos itens!) e baixa estoque
    const txResult = await db.runTransaction(async (tx) => {
      let targetComandaId = resolvedSalaoComandaId;
      let comandaData = null;
      let mesaId = null;
      let mesaNumero = tipo === 'delivery' ? 'DELIVERY' : tipo === 'retirada' ? 'RETIRADA' : '';

      // 1. TODAS AS LEITURAS DA TRANSAÇÃO PRIMEIRO (exigência do Firestore)
      const countersRef = db
        .collection('estabelecimentos')
        .doc(DEFAULT_ESTAB_ID)
        .collection('meta')
        .doc('counters');
      const countersSnap = await tx.get(countersRef);
      const countersData = countersSnap.exists ? countersSnap.data() : {};

      if (tipo === 'salao') {
        if (!targetComandaId) {
          throw Object.assign(new Error('Comanda obrigatória para pedidos de salão.'), { statusCode: 400 });
        }
        const comRef = db.collection('comandas').doc(targetComandaId);
        const comSnap = await tx.get(comRef);
        if (!comSnap.exists) {
          throw Object.assign(new Error('Comanda não encontrada.'), { statusCode: 404 });
        }
        comandaData = comSnap.data();
        if (comandaData.status === 'fechada' || comandaData.status === 'cancelada') {
          throw Object.assign(new Error('Esta comanda já está fechada. Utilize uma comanda aberta.'), { statusCode: 409 });
        }
        if (Number(comandaData.numero) !== Number(confirmedNumero)) {
          throw Object.assign(
            new Error(
              `O número informado (#${String(confirmedNumero).padStart(3, '0')}) não corresponde à Comanda #${String(
                comandaData.numero
              ).padStart(3, '0')} selecionada.`
            ),
            { statusCode: 400 }
          );
        }
        mesaId = comandaData.mesaId || null;
        mesaNumero = comandaData.mesaNumero || 'AVULSA';
      }

      // Lê todos os itens de estoque necessários na ficha técnica ANTES de qualquer escrita na tx
      const stockNeeds = new Map();
      for (const item of resolvedItems) {
        for (const ft of item.fichaTecnica) {
          if (!ft.estoqueItemId) continue;
          const prevNeed = stockNeeds.get(ft.estoqueItemId) || 0;
          stockNeeds.set(ft.estoqueItemId, prevNeed + Number(ft.quantidade || 0) * item.quantidade);
        }
      }
      const stockSnaps = new Map();
      for (const estId of stockNeeds.keys()) {
        const sSnap = await tx.get(db.collection('estoque').doc(estId));
        if (sSnap.exists) stockSnaps.set(estId, sSnap);
      }

      // 2. TODAS AS ESCRITAS DA TRANSAÇÃO A PARTIR DAQUI
      const pedidoNumero = Number(countersData.pedidoNumero || 1) + 1;
      const counterUpdates = { pedidoNumero };

      if (tipo !== 'salao') {
        // Cria comanda automática para Delivery ou Retirada
        const comandaNumero = Number(countersData.comandaNumero || 1) + 1;
        counterUpdates.comandaNumero = comandaNumero;
        const newComRef = db.collection('comandas').doc();
        targetComandaId = newComRef.id;
        mesaNumero = tipo === 'delivery' ? `DEL #${pedidoNumero}` : `RET #${pedidoNumero}`;
        comandaData = {
          numero: comandaNumero,
          mesaId: null,
          mesaNumero,
          mesasVinculadas: [],
          garcomId: req.staffUser.uid || req.staffUser.id,
          garcomNome: req.staffUser.nome,
          clienteId: delivery?.clienteId || null,
          clienteNome: delivery?.clienteNome || 'Cliente Balcão',
          pessoas: 1,
          tipo,
          status: 'aberta',
          subtotal: 0,
          taxaServicoAtiva: false,
          taxaServico: 0,
          desconto: 0,
          descontoMotivo: '',
          total: 0,
          valorPago: 0,
          abertaEm: createdAt,
          fechadaEm: null,
          estabelecimentoId: DEFAULT_ESTAB_ID,
        };
        tx.set(newComRef, comandaData);
      }

      tx.set(countersRef, counterUpdates, { merge: true });

      // Cria o documento do Pedido
      const pedidoRef = db.collection('pedidos').doc();
      const pedidoDoc = {
        numero: pedidoNumero,
        idempotencyKey: idemKey,
        comandaId: targetComandaId,
        comandaNumero: Number(comandaData.numero),
        clienteNome: comandaData.clienteNome || null,
        mesaId,
        mesaNumero,
        garcomId: req.staffUser.uid || req.staffUser.id,
        garcomNome: req.staffUser.nome,
        tipo,
        comandaAberta: true,
        status: 'enviado',
        total: totalPedido,
        observacoes: String(observacoes || '').trim().slice(0, 400),
        delivery:
          tipo !== 'salao'
            ? {
                clienteNome: delivery?.clienteNome || 'Cliente',
                telefone: delivery?.telefone || '',
                endereco: delivery?.endereco || (tipo === 'retirada' ? 'Retirada no balcão' : ''),
                taxaEntrega: roundMoney(delivery?.taxaEntrega || 0),
                entregadorNome: delivery?.entregadorNome || '',
                previsaoMin: Number(delivery?.previsaoMin || 40),
                statusDelivery: 'recebido',
                origem: delivery?.origem || (tipo === 'retirada' ? 'retirada' : 'proprio'),
              }
            : null,
        criadoEm: createdAt,
        estabelecimentoId: DEFAULT_ESTAB_ID,
      };
      tx.set(pedidoRef, pedidoDoc);

      // Cria cada ItemPedido e agrupa por setor para roteamento automático
      const createdItens = [];
      const itemsBySector = new Map();

      for (const item of resolvedItems) {
        const itemRef = db.collection('itens_pedido').doc();
        const itemDoc = {
          pedidoId: pedidoRef.id,
          pedidoNumero,
          comandaId: targetComandaId,
          comandaNumero: Number(comandaData.numero),
          clienteNome: comandaData.clienteNome || null,
          mesaId,
          mesaNumero,
          tipo,
          produtoId: item.produtoId,
          produtoNome: item.produtoNome,
          categoriaId: item.categoriaId,
          setorId: item.setorId,
          setorNome: item.setorNome,
          garcomId: req.staffUser.uid || req.staffUser.id,
          garcomNome: req.staffUser.nome,
          quantidade: item.quantidade,
          precoUnitario: item.precoUnitario,
          variacaoNome: item.variacaoNome,
          adicionais: item.adicionais,
          observacoes: item.observacoes,
          totalItem: item.totalItem,
          comandaAberta: true,
          statusPreparo: 'novo',
          tempoPreparoMin: item.tempoPreparoMin,
          estoqueBaixado: item.fichaTecnica.length > 0,
          faltaInsumo: false,
          esclarecimento: null,
          canceladoPor: null,
          canceladoPorNome: null,
          motivoCancelamento: null,
          criadoEm: createdAt,
          iniciadoEm: null,
          prontoEm: null,
          entregueEm: null,
          estabelecimentoId: DEFAULT_ESTAB_ID,
        };
        tx.set(itemRef, itemDoc);
        tx.set(db.collection('itens_pedido_custos').doc(itemRef.id), {
          itemId: itemRef.id,
          pedidoId: pedidoRef.id,
          comandaId: targetComandaId,
          produtoId: item.produtoId,
          quantidade: item.quantidade,
          custoUnitario: item.custoUnitario,
          criadoEm: createdAt,
          estabelecimentoId: DEFAULT_ESTAB_ID,
        });
        createdItens.push({ id: itemRef.id, ...itemDoc });

        if (!itemsBySector.has(item.setorId)) {
          itemsBySector.set(item.setorId, { setorNome: item.setorNome, itens: [] });
        }
        itemsBySector.get(item.setorId).itens.push(itemDoc);

        // Registra baixa automática de estoque vinculada ao itemPedidoId
        for (const ft of item.fichaTecnica) {
          const sSnap = stockSnaps.get(ft.estoqueItemId);
          if (!sSnap) continue;
          const sData = sSnap.data();
          const qtdBaixa = roundMoney(Number(ft.quantidade || 0) * item.quantidade);
          const movRef = db.collection('movimentacoes_estoque').doc();
          tx.set(movRef, {
            estoqueItemId: ft.estoqueItemId,
            estoqueItemNome: sData.nome,
            tipo: 'saida_venda',
            quantidade: -qtdBaixa,
            custoUnitario: Number(sData.custoUnitario || 0),
            itemPedidoId: itemRef.id,
            motivo: `Venda Pedido #${pedidoNumero} (${item.quantidade}x ${item.produtoNome})`,
            usuarioId: req.staffUser.uid || req.staffUser.id,
            usuarioNome: req.staffUser.nome,
            criadoEm: createdAt,
            estabelecimentoId: DEFAULT_ESTAB_ID,
          });
        }
      }

      // Atualiza saldo consolidado de cada insumo afetado
      for (const [estId, totalNeed] of stockNeeds.entries()) {
        const sSnap = stockSnaps.get(estId);
        if (!sSnap) continue;
        const currentQty = Number(sSnap.data().quantidadeAtual || 0);
        tx.update(db.collection('estoque').doc(estId), {
          quantidadeAtual: roundMoney(currentQty - totalNeed),
        });
      }

      // ROTEAMENTO AUTOMÁTICO POR SETOR -> FILA DE IMPRESSÃO ESC/POS (SOMENTE NOVOS ITENS!)
      const createdJobs = [];
      for (const [setorId, group] of itemsBySector.entries()) {
        const printers = impressorasPorSetor.get(setorId) || [null];
        for (let idx = 0; idx < printers.length; idx++) {
          const printer = printers[idx];
          const ticket = buildProductionTicket({
            estabelecimentoNome: estab?.nome,
            setorNome: group.setorNome,
            mesaNumero,
            comandaNumero: comandaData.numero,
            clienteNome: comandaData.clienteNome || '',
            pedidoNumero,
            garcomNome: req.staffUser.nome,
            tipoPedido: tipo,
            criadoEm: createdAt,
            itens: group.itens,
            larguraMm: printer?.larguraMm || 80,
          });

          const jobRef = db.collection('filas_impressao').doc();
          const jobDoc = {
            idempotencyKey: `${pedidoRef.id}:${setorId}:${printer?.id || 'sem-imp'}:${idx}`,
            tipoJob: 'producao',
            pedidoId: pedidoRef.id,
            pedidoNumero,
            comandaId: targetComandaId,
            mesaNumero,
            garcomNome: req.staffUser.nome,
            setorId,
            setorNome: group.setorNome,
            impressoraId: printer?.id || null,
            impressoraNome: printer?.nome || `Sem impressora configurada (${group.setorNome})`,
            itens: group.itens.map((i) => ({
              quantidade: i.quantidade,
              produtoNome: i.produtoNome,
              variacaoNome: i.variacaoNome || null,
              adicionais: (i.adicionais || []).map((a) => a.nome),
              observacoes: i.observacoes || '',
            })),
            textoCupom: ticket.textoCupom,
            escposBase64: ticket.escposBase64,
            status: 'aguardando',
            tentativas: 0,
            ultimoErro: printer ? null : 'Nenhuma impressora ativa vinculada a este setor. Pedido preservado na fila.',
            reenviadoPor: null,
            criadoEm: createdAt,
            impressoEm: null,
            estabelecimentoId: DEFAULT_ESTAB_ID,
          };
          tx.set(jobRef, jobDoc);
          createdJobs.push({ id: jobRef.id, ...jobDoc });
        }
      }

      // Atualiza status da(s) mesa(s) para pedido_andamento
      if (tipo === 'salao') {
        const mIds = comandaData.mesasVinculadas?.length ? comandaData.mesasVinculadas : mesaId ? [mesaId] : [];
        for (const mId of mIds) {
          tx.update(db.collection('mesas').doc(mId), { status: 'pedido_andamento' });
        }
      }

      return {
        pedido: { id: pedidoRef.id, ...pedidoDoc },
        itens: createdItens,
        jobsImpressao: createdJobs,
        comandaId: targetComandaId,
      };
    });

    const comandaAtualizada = await recomputeComandaTotals(txResult.comandaId, estab);
    const setoresResumo = Array.from(new Set(txResult.jobsImpressao.map((j) => j.setorNome))).join(', ');

    await writeAudit(
      req.staffUser,
      'LANCAR_PEDIDO',
      'pedidos',
      txResult.pedido.id,
      `Pedido #${txResult.pedido.numero} (${txResult.pedido.mesaNumero}) — ${txResult.itens.length} itens roteados para: ${setoresResumo}`
    );

    return res.status(201).json({
      ...txResult,
      comanda: comandaAtualizada,
    });
  } catch (err) {
    console.error('Erro ao lançar pedido:', err);
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// =========================================================================
// 6. KDS (ATUALIZAÇÃO DE STATUS, FALTA, ESCLARECIMENTO E CANCELAMENTO)
// =========================================================================
app.patch('/api/itens-pedido/:id/status', requireAuth, async (req, res) => {
  try {
    const itemRef = db.collection('itens_pedido').doc(req.params.id);
    const snap = await itemRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Item não encontrado.' });
    const item = snap.data();

    if (item.statusPreparo === 'cancelado') {
      return res.status(409).json({ error: 'Item já foi cancelado.' });
    }

    const canOperate =
      hasPermission(req.staffUser, 'kds_cozinha') ||
      hasPermission(req.staffUser, 'kds_bar') ||
      hasPermission(req.staffUser, 'garcom_lancar_pedido');
    if (!canOperate) {
      return res.status(403).json({ error: 'Sem permissão para atualizar status de preparo.' });
    }

    const { statusPreparo, faltaInsumo, esclarecimento } = req.body;
    const validStatuses = ['novo', 'preparando', 'finalizando', 'pronto', 'entregue'];
    const updates = {};

    if (statusPreparo) {
      if (!validStatuses.includes(statusPreparo)) {
        return res.status(400).json({ error: 'Status de preparo inválido.' });
      }
      updates.statusPreparo = statusPreparo;
      if (statusPreparo === 'preparando' && !item.iniciadoEm) updates.iniciadoEm = nowIso();
      if (statusPreparo === 'pronto') updates.prontoEm = nowIso();
      if (statusPreparo === 'entregue') updates.entregueEm = nowIso();
    }
    if (faltaInsumo !== undefined) updates.faltaInsumo = Boolean(faltaInsumo);
    if (esclarecimento !== undefined) updates.esclarecimento = String(esclarecimento || '').trim().slice(0, 300);

    await itemRef.update(updates);

    // Se todos os itens ativos da mesa foram entregues, volta status visual da mesa para ocupada
    if (statusPreparo === 'entregue' && item.mesaId) {
      const restSnap = await db.collection('itens_pedido').where('comandaId', '==', item.comandaId).get();
      const hasInFlight = restSnap.docs.some((d) => {
        const st = d.id === itemRef.id ? 'entregue' : d.data().statusPreparo;
        return st === 'novo' || st === 'preparando' || st === 'finalizando' || st === 'pronto';
      });
      if (!hasInFlight) {
        const comSnap = await db.collection('comandas').doc(item.comandaId).get();
        if (comSnap.exists && comSnap.data().status === 'aberta') {
          await db.collection('mesas').doc(item.mesaId).update({ status: 'ocupada' });
        }
      }
    }

    await writeAudit(
      req.staffUser,
      'ATUALIZAR_KDS',
      'itens_pedido',
      itemRef.id,
      `Item "${item.produtoNome}" (Mesa ${item.mesaNumero}) -> ${updates.statusPreparo || 'alerta atualizado'}`
    );
    return res.json({ id: itemRef.id, ...item, ...updates });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Cancelamento autorizado de item já enviado (mantém histórico, comunica setor e estorna estoque conforme regra)
app.post('/api/itens-pedido/:id/cancelar', requireAuth, requirePerm('pedido_cancelar_enviado'), async (req, res) => {
  try {
    const { motivo } = req.body;
    if (!motivo || String(motivo).trim().length < 3) {
      return res.status(400).json({ error: 'Informe o motivo do cancelamento.' });
    }

    const itemRef = db.collection('itens_pedido').doc(req.params.id);
    const snap = await itemRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Item não encontrado.' });
    const item = snap.data();
    if (item.statusPreparo === 'cancelado') {
      return res.status(409).json({ error: 'Item já foi cancelado.' });
    }

    const estabSnap = await db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get();
    const estab = estabSnap.data();

    const cancelTime = nowIso();
    await itemRef.update({
      statusPreparo: 'cancelado',
      canceladoPor: req.staffUser.uid || req.staffUser.id,
      canceladoPorNome: req.staffUser.nome,
      motivoCancelamento: String(motivo).trim().slice(0, 300),
      canceladoEm: cancelTime,
    });

    // Estorno rastreável de estoque conforme estágio e configuração
    const deveEstornar =
      item.statusPreparo === 'novo' ||
      Boolean(estab?.estornarEstoqueAoCancelarPreparando);

    if (deveEstornar && item.estoqueBaixado) {
      const movsSnap = await db
        .collection('movimentacoes_estoque')
        .where('itemPedidoId', '==', itemRef.id)
        .where('tipo', '==', 'saida_venda')
        .get();

      for (const mDoc of movsSnap.docs) {
        const m = mDoc.data();
        const qtdEstorno = Math.abs(Number(m.quantidade || 0));
        if (qtdEstorno <= 0) continue;
        const estRef = db.collection('estoque').doc(m.estoqueItemId);
        const estSnap = await estRef.get();
        if (estSnap.exists) {
          await estRef.update({
            quantidadeAtual: roundMoney(Number(estSnap.data().quantidadeAtual || 0) + qtdEstorno),
          });
          await db.collection('movimentacoes_estoque').add({
            estoqueItemId: m.estoqueItemId,
            estoqueItemNome: m.estoqueItemNome,
            tipo: 'estorno_cancelamento',
            quantidade: qtdEstorno,
            custoUnitario: m.custoUnitario,
            itemPedidoId: itemRef.id,
            motivo: `Estorno cancelamento: ${motivo}`,
            usuarioId: req.staffUser.uid || req.staffUser.id,
            usuarioNome: req.staffUser.nome,
            criadoEm: cancelTime,
            estabelecimentoId: DEFAULT_ESTAB_ID,
          });
        }
      }
    }

    // Comunica o setor de produção via fila de impressão (ticket de cancelamento)
    const impSnap = await db
      .collection('impressoras')
      .where('setorId', '==', item.setorId)
      .where('ativa', '==', true)
      .limit(1)
      .get();
    const imp = !impSnap.empty ? { id: impSnap.docs[0].id, ...impSnap.docs[0].data() } : null;
    const comSnap = await db.collection('comandas').doc(item.comandaId).get();

    const cancelTicket = buildCancellationTicket({
      estabelecimentoNome: estab?.nome,
      setorNome: item.setorNome,
      mesaNumero: item.mesaNumero,
      comandaNumero: comSnap.exists ? comSnap.data().numero : '-',
      pedidoNumero: item.pedidoNumero,
      item,
      canceladoPorNome: req.staffUser.nome,
      motivo: String(motivo).trim(),
      larguraMm: imp?.larguraMm || 80,
    });

    const jobRef = db.collection('filas_impressao').doc();
    await jobRef.set({
      idempotencyKey: `cancel-${itemRef.id}`,
      tipoJob: 'cancelamento',
      pedidoId: item.pedidoId,
      pedidoNumero: item.pedidoNumero,
      comandaId: item.comandaId,
      mesaNumero: item.mesaNumero,
      garcomNome: item.garcomNome,
      setorId: item.setorId,
      setorNome: item.setorNome,
      impressoraId: imp?.id || null,
      impressoraNome: imp?.nome || `Sem impressora (${item.setorNome})`,
      itens: [
        {
          quantidade: item.quantidade,
          produtoNome: `CANCELADO: ${item.produtoNome}`,
          variacaoNome: item.variacaoNome || null,
          adicionais: [],
          observacoes: String(motivo).trim(),
        },
      ],
      textoCupom: cancelTicket.textoCupom,
      escposBase64: cancelTicket.escposBase64,
      status: 'aguardando',
      tentativas: 0,
      ultimoErro: null,
      reenviadoPor: null,
      criadoEm: cancelTime,
      impressoEm: null,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    });

    const comanda = await recomputeComandaTotals(item.comandaId, estab);
    await writeAudit(
      req.staffUser,
      'CANCELAR_ITEM',
      'itens_pedido',
      itemRef.id,
      `Cancelou ${item.quantidade}x ${item.produtoNome} (Mesa ${item.mesaNumero}) — Motivo: ${motivo}`
    );

    return res.json({ ok: true, comanda, estornoEstoque: deveEstornar, cancelJobId: jobRef.id });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 7. IMPRESSORAS, FILA AUDITÁVEL E AGENTE LOCAL ESC/POS
// =========================================================================
function normalizeConexaoImpressora(conexao) {
  if (conexao === 'wifi') return 'wifi';
  if (conexao === 'usb') return 'usb';
  if (conexao === 'navegador') return 'navegador';
  return 'rede';
}

function isValidPrinterHost(host) {
  const clean = String(host || '').trim();
  if (!clean || clean.length > 120) return false;
  return /^[a-zA-Z0-9._-]+$/.test(clean);
}

function sanitizeDiscoveredUsbPrinters(list) {
  return (Array.isArray(list) ? list : []).slice(0, 64).map((p) => ({
    name: String(p.name || p.devicePath || '').trim().slice(0, 120),
    devicePath: String(p.devicePath || p.name || '').trim().slice(0, 160),
    driverName: String(p.driverName || '').trim().slice(0, 120),
    portName: String(p.portName || '').trim().slice(0, 120),
    platform: String(p.platform || '').trim().slice(0, 32),
    isDefault: Boolean(p.isDefault),
    kind: p.kind === 'usb_dev' ? 'usb_dev' : 'spooler',
  })).filter((p) => p.devicePath);
}

app.post('/api/impressoras', requireAuth, requirePerm('impressoras_gerenciar'), async (req, res) => {
  try {
    const {
      nome,
      setorId,
      modelo = '',
      larguraMm = 80,
      conexao = 'rede',
      ip = '',
      porta = 9100,
      wifiSsid = '',
      ipFixo = true,
      timeoutMs,
      usbDevice = '',
      usbLabel = '',
      usbVendorId = null,
      usbProductId = null,
      usbSerialNumber = '',
      impressoraReservaId = null,
      vias = 1,
      ativa = true,
    } = req.body;

    if (!nome || !setorId) {
      return res.status(400).json({ error: 'Nome e setor da impressora são obrigatórios.' });
    }

    const tipoConexao = normalizeConexaoImpressora(conexao);
    const cleanIp = String(ip || '').trim();
    const cleanUsb = String(usbDevice || '').trim();
    const cleanUsbLabel = String(usbLabel || '').trim().slice(0, 120);
    const numPorta = Number(porta) || 9100;

    if (tipoConexao === 'wifi' || tipoConexao === 'rede') {
      if (!isValidPrinterHost(cleanIp)) {
        return res.status(400).json({
          error: 'Informe um endereço IP válido (ex: 192.168.1.120) ou hostname (ex: impressora-bar.local) para a impressora Wi-Fi/Rede.',
        });
      }
      if (numPorta < 1 || numPorta > 65535) {
        return res.status(400).json({ error: 'A porta TCP deve estar entre 1 e 65535 (padrão ESC/POS: 9100).' });
      }
    } else if (tipoConexao === 'usb' && !cleanUsb) {
      return res.status(400).json({ error: 'Selecione uma impressora USB disponível ou informe a porta/fila USB.' });
    }

    const setorSnap = await db.collection('setores').doc(setorId).get();
    const setorNome = setorSnap.exists ? setorSnap.data().nome : 'Geral';

    const ref = db.collection('impressoras').doc();
    const defaultTimeout = tipoConexao === 'wifi' ? 6000 : 4000;
    const payload = {
      nome: String(nome).trim(),
      setorId,
      setorNome,
      tipo: 'termica',
      modelo: String(modelo || '').trim().slice(0, 80),
      larguraMm: Number(larguraMm) === 58 ? 58 : 80,
      conexao: tipoConexao,
      ip: tipoConexao === 'wifi' || tipoConexao === 'rede' ? cleanIp : '',
      porta: numPorta,
      wifiSsid: tipoConexao === 'wifi' ? String(wifiSsid || '').trim().slice(0, 64) : '',
      ipFixo: Boolean(ipFixo),
      timeoutMs: Math.min(20000, Math.max(1500, Number(timeoutMs) || defaultTimeout)),
      usbDevice: tipoConexao === 'usb' ? cleanUsb : '',
      usbLabel: cleanUsbLabel,
      usbVendorId: Number.isFinite(Number(usbVendorId)) && usbVendorId !== null ? Number(usbVendorId) : null,
      usbProductId: Number.isFinite(Number(usbProductId)) && usbProductId !== null ? Number(usbProductId) : null,
      usbSerialNumber: String(usbSerialNumber || '').trim().slice(0, 80),
      impressoraReservaId: impressoraReservaId || null,
      ativa: Boolean(ativa),
      online: tipoConexao === 'navegador' || cleanUsb.startsWith('webusb:'),
      ultimoHeartbeat: null,
      vias: Math.max(1, Math.min(5, Number(vias) || 1)),
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    const conexaoLabel =
      tipoConexao === 'wifi'
        ? `Wi-Fi ${payload.wifiSsid ? `(${payload.wifiSsid}) ` : ''}${payload.ip}:${payload.porta}`
        : tipoConexao === 'rede'
        ? `Rede LAN ${payload.ip}:${payload.porta}`
        : tipoConexao === 'navegador'
        ? `PC / Navegador (${payload.usbLabel || 'Driver do Sistema'})`
        : `USB ${payload.usbLabel || payload.usbDevice}`;
    await writeAudit(
      req.staffUser,
      'CRIAR_IMPRESSORA',
      'impressoras',
      ref.id,
      `Cadastrou impressora ${payload.nome} (${payload.setorNome}) — ${conexaoLabel}`
    );
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/impressoras/:id', requireAuth, requirePerm('impressoras_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('impressoras').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Impressora não encontrada.' });
    const current = snap.data();

    const updates = {};
    const allowedFields = [
      'nome',
      'setorId',
      'modelo',
      'larguraMm',
      'conexao',
      'ip',
      'porta',
      'wifiSsid',
      'ipFixo',
      'timeoutMs',
      'usbDevice',
      'usbLabel',
      'usbVendorId',
      'usbProductId',
      'usbSerialNumber',
      'impressoraReservaId',
      'ativa',
      'vias',
    ];
    for (const k of allowedFields) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }

    if (updates.nome !== undefined) updates.nome = String(updates.nome).trim();
    if (updates.modelo !== undefined) updates.modelo = String(updates.modelo || '').trim().slice(0, 80);
    if (updates.conexao !== undefined) updates.conexao = normalizeConexaoImpressora(updates.conexao);
    if (updates.larguraMm !== undefined) updates.larguraMm = Number(updates.larguraMm) === 58 ? 58 : 80;
    if (updates.ip !== undefined) updates.ip = String(updates.ip || '').trim();
    if (updates.porta !== undefined) updates.porta = Number(updates.porta) || 9100;
    if (updates.wifiSsid !== undefined) updates.wifiSsid = String(updates.wifiSsid || '').trim().slice(0, 64);
    if (updates.ipFixo !== undefined) updates.ipFixo = Boolean(updates.ipFixo);
    if (updates.usbDevice !== undefined) updates.usbDevice = String(updates.usbDevice || '').trim();
    if (updates.usbLabel !== undefined) updates.usbLabel = String(updates.usbLabel || '').trim().slice(0, 120);
    if (updates.usbSerialNumber !== undefined) updates.usbSerialNumber = String(updates.usbSerialNumber || '').trim().slice(0, 80);
    if (updates.usbVendorId !== undefined) {
      updates.usbVendorId =
        Number.isFinite(Number(updates.usbVendorId)) && updates.usbVendorId !== null
          ? Number(updates.usbVendorId)
          : null;
    }
    if (updates.usbProductId !== undefined) {
      updates.usbProductId =
        Number.isFinite(Number(updates.usbProductId)) && updates.usbProductId !== null
          ? Number(updates.usbProductId)
          : null;
    }
    if (updates.ativa !== undefined) updates.ativa = Boolean(updates.ativa);
    if (updates.vias !== undefined) updates.vias = Math.max(1, Math.min(5, Number(updates.vias) || 1));

    const effectiveConexao = updates.conexao || current.conexao || 'rede';
    const effectiveIp = updates.ip !== undefined ? updates.ip : current.ip;
    const effectivePorta = updates.porta !== undefined ? updates.porta : Number(current.porta || 9100);
    const effectiveUsb = updates.usbDevice !== undefined ? updates.usbDevice : current.usbDevice;

    if (effectiveConexao === 'wifi' || effectiveConexao === 'rede') {
      if (!isValidPrinterHost(effectiveIp)) {
        return res.status(400).json({
          error: 'Informe um endereço IP válido (ex: 192.168.1.120) ou hostname para a impressora Wi-Fi/Rede.',
        });
      }
      if (effectivePorta < 1 || effectivePorta > 65535) {
        return res.status(400).json({ error: 'A porta TCP deve estar entre 1 e 65535.' });
      }
    } else if (effectiveConexao === 'usb' && !effectiveUsb) {
      return res.status(400).json({ error: 'Selecione uma impressora USB disponível ou informe a porta/fila USB.' });
    }

    if (effectiveConexao === 'navegador' || (effectiveConexao === 'usb' && String(effectiveUsb || '').startsWith('webusb:'))) {
      updates.online = true;
    }

    if (updates.timeoutMs !== undefined) {
      const fallbackTimeout = effectiveConexao === 'wifi' ? 6000 : 4000;
      updates.timeoutMs = Math.min(20000, Math.max(1500, Number(updates.timeoutMs) || fallbackTimeout));
    }
    if (effectiveConexao !== 'wifi' && updates.conexao !== undefined) {
      updates.wifiSsid = '';
    }

    if (updates.setorId) {
      const sSnap = await db.collection('setores').doc(updates.setorId).get();
      if (sSnap.exists) updates.setorNome = sSnap.data().nome;
    }
    await ref.update(updates);
    await writeAudit(
      req.staffUser,
      'ATUALIZAR_IMPRESSORA',
      'impressoras',
      ref.id,
      `Atualizou impressora ${updates.nome || current.nome} (${effectiveConexao.toUpperCase()})`
    );
    return res.json({ id: ref.id, ...current, ...updates });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Solicitar varredura de impressoras Wi-Fi, Rede Local e USB ao Agente Local
app.post('/api/impressoras/descobrir-rede', requireAuth, requirePerm('impressoras_gerenciar'), async (req, res) => {
  try {
    const printCfgRef = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('print_config');
    const ts = nowIso();
    await printCfgRef.set(
      {
        scanRequested: true,
        scanRequestedAt: ts,
        scanRequestedBy: req.staffUser.nome,
      },
      { merge: true }
    );
    await writeAudit(
      req.staffUser,
      'BUSCAR_IMPRESSORAS_REDE',
      'impressoras',
      DEFAULT_ESTAB_ID,
      'Solicitou varredura de impressoras térmicas Wi-Fi, Rede Local e USB'
    );
    return res.json({ ok: true, scanRequested: true, scanRequestedAt: ts });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Consultar impressoras Wi-Fi / Rede / USB descobertas pelo Agente Local
app.get('/api/impressoras/descobertas', requireAuth, requirePerm('impressoras_gerenciar'), async (_req, res) => {
  try {
    const printCfgSnap = await db
      .collection('estabelecimentos')
      .doc(DEFAULT_ESTAB_ID)
      .collection('meta')
      .doc('print_config')
      .get();
    const cfg = printCfgSnap.exists ? printCfgSnap.data() : {};
    return res.json({
      scanRequested: Boolean(cfg.scanRequested),
      scanRequestedAt: cfg.scanRequestedAt || null,
      lastScanAt: cfg.lastScanAt || null,
      agentLastSeenAt: cfg.agentLastSeenAt || null,
      subnetsScanned: Array.isArray(cfg.subnetsScanned) ? cfg.subnetsScanned : [],
      discoveredPrinters: Array.isArray(cfg.discoveredPrinters) ? cfg.discoveredPrinters : [],
      discoveredUsbPrinters: Array.isArray(cfg.discoveredUsbPrinters) ? cfg.discoveredUsbPrinters : [],
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Enfileirar teste real de impressão
app.post('/api/impressoras/:id/teste', requireAuth, requirePerm('impressoras_gerenciar'), async (req, res) => {
  try {
    const impSnap = await db.collection('impressoras').doc(req.params.id).get();
    if (!impSnap.exists) return res.status(404).json({ error: 'Impressora não encontrada.' });
    const imp = { id: impSnap.id, ...impSnap.data() };
    const estabSnap = await db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get();

    const ticket = buildTestTicket({
      estabelecimentoNome: estabSnap.data()?.nome,
      impressora: imp,
    });

    const jobRef = db.collection('filas_impressao').doc();
    const job = {
      idempotencyKey: `teste-${imp.id}-${Date.now()}`,
      tipoJob: 'teste',
      pedidoId: null,
      pedidoNumero: null,
      comandaId: null,
      mesaNumero: 'TESTE',
      garcomNome: req.staffUser.nome,
      setorId: imp.setorId,
      setorNome: imp.setorNome,
      impressoraId: imp.id,
      impressoraNome: imp.nome,
      itens: [{ quantidade: 1, produtoNome: 'Teste de Impressão Térmica ESC/POS', adicionais: [], observacoes: '' }],
      textoCupom: ticket.textoCupom,
      escposBase64: ticket.escposBase64,
      status: 'aguardando',
      tentativas: 0,
      ultimoErro: null,
      reenviadoPor: null,
      criadoEm: nowIso(),
      impressoEm: null,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await jobRef.set(job);
    await writeAudit(req.staffUser, 'TESTE_IMPRESSAO', 'impressoras', imp.id, `Enfileirou teste de impressão em ${imp.nome}`);
    return res.status(201).json({ id: jobRef.id, ...job });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Reimpressão manual autorizada (NUNCA baixa estoque novamente!)
app.post('/api/filas-impressao/:id/reenviar', requireAuth, requirePerm('impressao_reimprimir'), async (req, res) => {
  try {
    const jobRef = db.collection('filas_impressao').doc(req.params.id);
    const snap = await jobRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Trabalho de impressão não encontrado.' });
    const job = snap.data();

    const updates = {
      status: 'reenvio_solicitado',
      reenviadoPor: req.staffUser.nome,
      ultimoErro: null,
    };
    if (req.body.impressoraId) {
      const impSnap = await db.collection('impressoras').doc(req.body.impressoraId).get();
      if (impSnap.exists) {
        updates.impressoraId = impSnap.id;
        updates.impressoraNome = impSnap.data().nome;
      }
    }
    await jobRef.update(updates);
    await writeAudit(
      req.staffUser,
      'REIMPRESSAO_AUTORIZADA',
      'filas_impressao',
      jobRef.id,
      `Solicitou reimpressão do job ${jobRef.id} (Setor ${job.setorNome}, Pedido #${job.pedidoNumero || '-'})`
    );
    return res.json({ id: jobRef.id, ...job, ...updates });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Confirmar impressão realizada diretamente pelo navegador (PC / Windows / Mac / WebUSB)
app.post('/api/filas-impressao/:id/confirmar-navegador', requireAuth, async (req, res) => {
  try {
    const allowed =
      hasPermission(req.staffUser, 'impressoras_gerenciar') ||
      hasPermission(req.staffUser, 'caixa_operar') ||
      hasPermission(req.staffUser, 'garcom_lancar_pedido');
    if (!allowed) {
      return res.status(403).json({ error: 'Sem permissão para confirmar impressão no navegador.' });
    }
    const jobRef = db.collection('filas_impressao').doc(req.params.id);
    const snap = await jobRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Trabalho de impressão não encontrado.' });

    const { impressoraUtilizadaNome } = req.body || {};
    const ts = nowIso();
    const updates = {
      status: 'impresso',
      impressoEm: ts,
      ultimoErro: null,
      tentativas: Number(snap.data().tentativas || 0) + 1,
    };
    if (impressoraUtilizadaNome) {
      updates.impressoraNome = String(impressoraUtilizadaNome).trim().slice(0, 120);
    }
    await jobRef.update(updates);
    return res.json({ ok: true, id: jobRef.id, ...snap.data(), ...updates });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Exclusão de impressão da fila (somente ADMIN)
app.delete('/api/filas-impressao/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const jobRef = db.collection('filas_impressao').doc(req.params.id);
    const snap = await jobRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Trabalho de impressão não encontrado.' });
    const job = snap.data();
    await jobRef.delete();
    await writeAudit(
      req.staffUser,
      'EXCLUIR_JOB_IMPRESSAO',
      'filas_impressao',
      jobRef.id,
      `Excluiu impressão da fila (Setor ${job.setorNome || '-'}, Status ${job.status || '-'}, Pedido #${job.pedidoNumero || '-'})`
    );
    return res.json({ ok: true, id: jobRef.id });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Limpeza em lote da fila de impressão com filtros opcionais (somente ADMIN)
app.post('/api/filas-impressao/limpar', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { status = 'todos', setorId = 'todos' } = req.body || {};
    const snap = await db.collection('filas_impressao').get();
    const toDelete = snap.docs.filter((d) => {
      const data = d.data();
      if (status && status !== 'todos' && data.status !== status) return false;
      if (setorId && setorId !== 'todos' && data.setorId !== setorId) return false;
      return true;
    });

    const CHUNK = 400;
    for (let i = 0; i < toDelete.length; i += CHUNK) {
      const batch = db.batch();
      for (const docSnap of toDelete.slice(i, i + CHUNK)) {
        batch.delete(docSnap.ref);
      }
      await batch.commit();
    }

    await writeAudit(
      req.staffUser,
      'LIMPAR_FILA_IMPRESSAO',
      'filas_impressao',
      DEFAULT_ESTAB_ID,
      `Removeu ${toDelete.length} impressão(ões) da fila (filtro status: ${status}, setor: ${setorId})`
    );
    return res.json({ ok: true, deleted: toDelete.length });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ---- Endpoints do Agente Local de Impressão (print-agent/agent.js) ----
app.post('/api/print-agent/heartbeat', requirePrintAgent, async (req, res) => {
  try {
    const { impressorasStatus = {}, discoveredUsbPrinters } = req.body || {};
    const printCfgRef = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('print_config');
    const [impSnap, printCfgSnap] = await Promise.all([db.collection('impressoras').get(), printCfgRef.get()]);
    const ts = nowIso();
    const batch = db.batch();
    const list = [];

    for (const d of impSnap.docs) {
      const imp = { id: d.id, ...d.data() };
      list.push(imp);
      if (typeof impressorasStatus[d.id] === 'boolean') {
        batch.update(d.ref, { online: impressorasStatus[d.id], ultimoHeartbeat: ts });
      }
    }
    const cfgUpdates = { agentLastSeenAt: ts };
    if (Array.isArray(discoveredUsbPrinters)) {
      cfgUpdates.discoveredUsbPrinters = sanitizeDiscoveredUsbPrinters(discoveredUsbPrinters);
    }
    batch.set(printCfgRef, cfgUpdates, { merge: true });
    await batch.commit();
    const scanRequested = Boolean(printCfgSnap.exists && printCfgSnap.data()?.scanRequested);
    return res.json({ ok: true, timestamp: ts, scanRequested, impressoras: list });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/print-agent/report-scan', requirePrintAgent, async (req, res) => {
  try {
    const { discoveredPrinters = [], discoveredUsbPrinters = [], subnetsScanned = [] } = req.body || {};
    const cleanList = (Array.isArray(discoveredPrinters) ? discoveredPrinters : []).slice(0, 64).map((p) => ({
      ip: String(p.ip || '').trim().slice(0, 120),
      porta: Number(p.porta) || 9100,
      hostname: String(p.hostname || '').trim().slice(0, 120),
      latenciaMs: Number(p.latenciaMs) || 0,
      interfaceRede: String(p.interfaceRede || '').trim().slice(0, 60),
    }));
    const cleanUsbList = sanitizeDiscoveredUsbPrinters(discoveredUsbPrinters);
    const cleanSubnets = (Array.isArray(subnetsScanned) ? subnetsScanned : [])
      .slice(0, 12)
      .map((s) => String(s || '').trim().slice(0, 40));

    const ts = nowIso();
    const printCfgRef = db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).collection('meta').doc('print_config');
    await printCfgRef.set(
      {
        discoveredPrinters: cleanList,
        discoveredUsbPrinters: cleanUsbList,
        subnetsScanned: cleanSubnets,
        lastScanAt: ts,
        agentLastSeenAt: ts,
        scanRequested: false,
      },
      { merge: true }
    );
    return res.json({ ok: true, count: cleanList.length, usbCount: cleanUsbList.length, timestamp: ts });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/print-agent/claim', requirePrintAgent, async (req, res) => {
  try {
    const { impressoraIds = null } = req.body || {};
    const snap = await db
      .collection('filas_impressao')
      .where('status', 'in', ['aguardando', 'reenvio_solicitado'])
      .limit(20)
      .get();

    if (snap.empty) return res.json({ job: null });

    const candidates = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((j) => {
        if (!j.impressoraId) return false;
        if (Array.isArray(impressoraIds) && impressoraIds.length > 0) {
          return impressoraIds.includes(j.impressoraId);
        }
        return true;
      })
      .sort((a, b) => String(a.criadoEm).localeCompare(String(b.criadoEm)));

    for (const candidate of candidates) {
      const claimed = await db.runTransaction(async (tx) => {
        const ref = db.collection('filas_impressao').doc(candidate.id);
        const curSnap = await tx.get(ref);
        if (!curSnap.exists) return null;
        const cur = curSnap.data();
        if (cur.status !== 'aguardando' && cur.status !== 'reenvio_solicitado') {
          return null;
        }
        const impSnap = await tx.get(db.collection('impressoras').doc(cur.impressoraId));
        if (!impSnap.exists) return null;
        const imp = { id: impSnap.id, ...impSnap.data() };
        const usbDev = String(imp.usbDevice || '');
        if (imp.conexao === 'navegador' || usbDev.startsWith('webusb:') || usbDev.startsWith('serial:')) {
          return null;
        }

        let reserva = null;
        if (imp.impressoraReservaId) {
          const rSnap = await tx.get(db.collection('impressoras').doc(imp.impressoraReservaId));
          if (rSnap.exists) reserva = { id: rSnap.id, ...rSnap.data() };
        }

        const tentativas = Number(cur.tentativas || 0) + 1;
        tx.update(ref, { status: 'enviando', tentativas, ultimoEnvioEm: nowIso() });
        return { job: { id: ref.id, ...cur, tentativas }, impressora: imp, impressoraReserva: reserva };
      });
      if (claimed) return res.json(claimed);
    }

    return res.json({ job: null });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/print-agent/ack', requirePrintAgent, async (req, res) => {
  try {
    const { jobId, impressoraUtilizadaNome } = req.body;
    if (!jobId) return res.status(400).json({ error: 'jobId obrigatório.' });
    const ref = db.collection('filas_impressao').doc(jobId);
    const updates = {
      status: 'impresso',
      impressoEm: nowIso(),
      ultimoErro: null,
    };
    if (impressoraUtilizadaNome) updates.impressoraNome = impressoraUtilizadaNome;
    await ref.update(updates);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/print-agent/fail', requirePrintAgent, async (req, res) => {
  try {
    const { jobId, erro, retentar = true } = req.body;
    if (!jobId) return res.status(400).json({ error: 'jobId obrigatório.' });
    const ref = db.collection('filas_impressao').doc(jobId);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Job não encontrado.' });
    const cur = snap.data();

    // Mantém em aguardando se ainda houver retentativas automáticas ou marca falha para alerta
    const status = retentar && Number(cur.tentativas || 0) < 5 ? 'aguardando' : 'falha';
    await ref.update({
      status,
      ultimoErro: String(erro || 'Falha de comunicação com impressora').slice(0, 400),
    });
    return res.json({ ok: true, status });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 8. PDV / CAIXA E PAGAMENTOS COMBINADOS / DIVIDIDOS
// =========================================================================
app.post('/api/caixas/abrir', requireAuth, requirePerm('caixa_operar'), async (req, res) => {
  try {
    const uid = req.staffUser.uid || req.staffUser.id;
    const openSnap = await db
      .collection('caixas')
      .where('usuarioId', '==', uid)
      .where('status', '==', 'aberto')
      .limit(1)
      .get();

    if (!openSnap.empty) {
      return res.status(409).json({ error: 'Você já possui um turno de caixa aberto.' });
    }

    const valorInicial = Math.max(0, roundMoney(req.body.valorInicial || 0));
    const observacoesAbertura = String(req.body.observacoes || '').trim();
    const abertoEm = nowIso();

    const ref = db.collection('caixas').doc();
    const caixa = {
      usuarioId: uid,
      usuarioNome: req.staffUser.nome,
      status: 'aberto',
      valorInicial,
      observacoesAbertura,
      abertoEm,
      fechadoEm: null,
      totaisSistema: {},
      totaisInformados: {},
      divergencia: 0,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(caixa);

    await db.collection('movimentacoes_caixa').add({
      caixaId: ref.id,
      tipo: 'abertura',
      valor: valorInicial,
      motivo: observacoesAbertura || 'Abertura de turno de caixa',
      usuarioId: uid,
      usuarioNome: req.staffUser.nome,
      criadoEm: abertoEm,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    });

    await writeAudit(req.staffUser, 'ABRIR_CAIXA', 'caixas', ref.id, `Abriu caixa com fundo inicial R$ ${valorInicial.toFixed(2)}`);
    return res.status(201).json({ id: ref.id, ...caixa });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/caixas/:id/movimentacao', requireAuth, requirePerm('caixa_sangria'), async (req, res) => {
  try {
    const { tipo, valor, motivo } = req.body;
    const valid = ['sangria', 'suprimento', 'reforco', 'retirada'];
    if (!valid.includes(tipo) || !valor || Number(valor) <= 0) {
      return res.status(400).json({ error: 'Tipo válido e valor positivo são obrigatórios.' });
    }
    const caixaSnap = await db.collection('caixas').doc(req.params.id).get();
    if (!caixaSnap.exists || caixaSnap.data().status !== 'aberto') {
      return res.status(409).json({ error: 'Caixa não encontrado ou já fechado.' });
    }

    const ref = db.collection('movimentacoes_caixa').doc();
    const payload = {
      caixaId: req.params.id,
      tipo,
      valor: roundMoney(valor),
      motivo: String(motivo || tipo).trim(),
      usuarioId: req.staffUser.uid || req.staffUser.id,
      usuarioNome: req.staffUser.nome,
      criadoEm: nowIso(),
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    await writeAudit(req.staffUser, `CAIXA_${tipo.toUpperCase()}`, 'movimentacoes_caixa', ref.id, `${tipo} R$ ${payload.valor.toFixed(2)} — ${payload.motivo}`);
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/caixas/:id/fechar', requireAuth, requirePerm('caixa_operar'), async (req, res) => {
  try {
    const caixaRef = db.collection('caixas').doc(req.params.id);
    const snap = await caixaRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Caixa não encontrado.' });
    const caixa = snap.data();
    if (caixa.status === 'fechado') return res.status(409).json({ error: 'Caixa já está fechado.' });

    const [pagsSnap, movsSnap] = await Promise.all([
      db.collection('pagamentos').where('caixaId', '==', caixaRef.id).get(),
      db.collection('movimentacoes_caixa').where('caixaId', '==', caixaRef.id).get(),
    ]);

    const totaisSistema = {
      dinheiro: Number(caixa.valorInicial || 0),
      pix: 0,
      debito: 0,
      credito: 0,
      voucher: 0,
      outro: 0,
    };

    for (const d of pagsSnap.docs) {
      const p = d.data();
      totaisSistema[p.formaPagamento] = roundMoney((totaisSistema[p.formaPagamento] || 0) + Number(p.valor || 0));
    }
    for (const d of movsSnap.docs) {
      const m = d.data();
      if (m.tipo === 'suprimento' || m.tipo === 'reforco') {
        totaisSistema.dinheiro = roundMoney(totaisSistema.dinheiro + Number(m.valor || 0));
      } else if (m.tipo === 'sangria' || m.tipo === 'retirada') {
        totaisSistema.dinheiro = roundMoney(totaisSistema.dinheiro - Number(m.valor || 0));
      }
    }

    const totaisInformados = req.body.totaisInformados || totaisSistema;
    const sumSis = Object.values(totaisSistema).reduce((a, b) => a + Number(b || 0), 0);
    const sumInf = Object.values(totaisInformados).reduce((a, b) => a + Number(b || 0), 0);
    const divergencia = roundMoney(sumInf - sumSis);
    const fechadoEm = nowIso();

    await caixaRef.update({
      status: 'fechado',
      fechadoEm,
      totaisSistema,
      totaisInformados,
      divergencia,
      conferidoPor: req.staffUser.nome,
    });

    await db.collection('movimentacoes_caixa').add({
      caixaId: caixaRef.id,
      tipo: 'fechamento',
      valor: roundMoney(sumInf),
      motivo: `Fechamento de turno (Divergência: R$ ${divergencia.toFixed(2)})`,
      usuarioId: req.staffUser.uid || req.staffUser.id,
      usuarioNome: req.staffUser.nome,
      criadoEm: fechadoEm,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    });

    await writeAudit(req.staffUser, 'FECHAR_CAIXA', 'caixas', caixaRef.id, `Fechou caixa. Sistema: R$ ${sumSis.toFixed(2)}, Informado: R$ ${sumInf.toFixed(2)}, Divergência: R$ ${divergencia.toFixed(2)}`);
    return res.json({ id: caixaRef.id, status: 'fechado', totaisSistema, totaisInformados, divergencia });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Registrar pagamentos combinados/divididos e encerrar conta transacionalmente
app.post('/api/comandas/:id/pagamentos', requireAuth, requirePerm('caixa_operar'), async (req, res) => {
  try {
    const comandaId = req.params.id;
    const { caixaId, pagamentos = [] } = req.body;
    if (!caixaId || !Array.isArray(pagamentos) || pagamentos.length === 0) {
      return res.status(400).json({ error: 'Informe um caixa aberto e pelo menos uma forma de pagamento.' });
    }

    const estabSnap = await db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get();
    const estab = estabSnap.data();
    await recomputeComandaTotals(comandaId, estab);

    const result = await db.runTransaction(async (tx) => {
      const caixaSnap = await tx.get(db.collection('caixas').doc(caixaId));
      if (!caixaSnap.exists || caixaSnap.data().status !== 'aberto') {
        throw Object.assign(new Error('É necessário ter um turno de caixa aberto para receber pagamentos.'), { statusCode: 409 });
      }

      const comRef = db.collection('comandas').doc(comandaId);
      const comSnap = await tx.get(comRef);
      if (!comSnap.exists) {
        throw Object.assign(new Error('Comanda não encontrada.'), { statusCode: 404 });
      }
      const comanda = comSnap.data();
      if (comanda.status === 'fechada') {
        throw Object.assign(new Error('Esta conta já foi fechada. Cobrança duplicada bloqueada.'), { statusCode: 409 });
      }

      let somaNovos = 0;
      const createdPags = [];
      const ts = nowIso();

      for (const p of pagamentos) {
        const valor = roundMoney(p.valor);
        if (valor <= 0) continue;
        const valorRecebido = roundMoney(p.valorRecebido || valor);
        const troco = p.formaPagamento === 'dinheiro' ? Math.max(0, roundMoney(valorRecebido - valor)) : 0;

        somaNovos = roundMoney(somaNovos + valor);
        const pagRef = db.collection('pagamentos').doc();
        const pagDoc = {
          comandaId,
          caixaId,
          formaPagamento: p.formaPagamento || 'pix',
          valor,
          valorRecebido,
          troco,
          pagadorLabel: String(p.pagadorLabel || 'Cliente').trim(),
          usuarioId: req.staffUser.uid || req.staffUser.id,
          usuarioNome: req.staffUser.nome,
          criadoEm: ts,
          estabelecimentoId: DEFAULT_ESTAB_ID,
        };
        tx.set(pagRef, pagDoc);
        createdPags.push({ id: pagRef.id, ...pagDoc });
      }

      if (somaNovos <= 0) {
        throw Object.assign(new Error('Informe valores de pagamento maiores que zero.'), { statusCode: 400 });
      }

      const novoValorPago = roundMoney(Number(comanda.valorPago || 0) + somaNovos);
      const quitada = novoValorPago >= roundMoney(comanda.total) - 0.01;
      const mesaIds = comanda.mesasVinculadas?.length ? comanda.mesasVinculadas : comanda.mesaId ? [comanda.mesaId] : [];

      let cliSnap = null;
      let cliRef = null;
      if (quitada && comanda.clienteId) {
        cliRef = db.collection('clientes').doc(comanda.clienteId);
        cliSnap = await tx.get(cliRef);
      }

      const comUpdatePayload = {
        valorPago: novoValorPago,
        status: quitada ? 'fechada' : comanda.status,
        saidaLiberada: quitada ? true : Boolean(comanda.saidaLiberada),
        fechadaEm: quitada ? ts : null,
      };
      if (quitada && comanda.fechamentoGarcom && comanda.fechamentoGarcom.statusConferencia === 'pendente') {
        comUpdatePayload.fechamentoGarcom = {
          ...comanda.fechamentoGarcom,
          statusConferencia: 'confirmado',
          conferidoPor: req.staffUser.nome,
          conferidoEm: ts,
        };
      }
      tx.update(comRef, comUpdatePayload);

      if (quitada && cliRef && cliSnap && cliSnap.exists) {
        const c = cliSnap.data();
        tx.update(cliRef, {
          totalGasto: roundMoney(Number(c.totalGasto || 0) + comanda.total),
          totalPedidos: Number(c.totalPedidos || 0) + 1,
          pontosFidelidade: Number(c.pontosFidelidade || 0) + Math.floor(comanda.total),
        });
      }

      return {
        comandaId,
        numero: comanda.numero,
        clienteNome: comanda.clienteNome || null,
        clienteCpfMascarado: comanda.clienteCpfMascarado || null,
        mesaIds,
        mesaNumero: comanda.mesaNumero,
        total: comanda.total,
        valorPago: novoValorPago,
        saldoPendente: Math.max(0, roundMoney(comanda.total - novoValorPago)),
        quitada,
        saidaLiberada: quitada,
        pagamentos: createdPags,
      };
    });

    if (result.quitada) {
      const [closedItensSnap, closedPedsSnap] = await Promise.all([
        db.collection('itens_pedido').where('comandaId', '==', comandaId).get(),
        db.collection('pedidos').where('comandaId', '==', comandaId).get(),
      ]);
      if (!closedItensSnap.empty || !closedPedsSnap.empty) {
        const b = db.batch();
        for (const d of closedItensSnap.docs) {
          b.update(d.ref, { comandaAberta: false });
        }
        for (const d of closedPedsSnap.docs) {
          b.update(d.ref, { comandaAberta: false });
        }
        await b.commit();
      }
      // Sincroniza todas as mesas vinculadas: se houver outras comandas abertas na mesma mesa, a mesa continua ocupada!
      for (const mId of result.mesaIds || []) {
        await syncMesaStateFromComandas(mId);
      }
    }

    await writeAudit(
      req.staffUser,
      result.quitada ? 'FECHAR_CONTA' : 'PAGAMENTO_PARCIAL',
      'comandas',
      comandaId,
      `Comanda #${result.numero} (${result.mesaNumero}): recebeu ${result.pagamentos.map((p) => `${p.formaPagamento} R$ ${p.valor.toFixed(2)}`).join(' + ')}. Quitada: ${result.quitada ? 'SIM' : 'NÃO'}`
    );

    return res.status(201).json(result);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Garçom fecha comanda ou mesa inteira informando pagamento recebido (vai para conferência no Caixa)
app.post('/api/garcom/fechar-conta', requireAuth, requirePerm('garcom_lancar_pedido'), async (req, res) => {
  try {
    const {
      comandaIds = [],
      escopo = 'comanda',
      pagamentos = [],
      observacao = '',
    } = req.body || {};

    const cleanIds = Array.from(new Set((Array.isArray(comandaIds) ? comandaIds : []).filter(Boolean)));
    if (cleanIds.length === 0) {
      return res.status(400).json({ error: 'Selecione ao menos uma comanda ou mesa para fechar.' });
    }

    const cleanPags = (Array.isArray(pagamentos) ? pagamentos : [])
      .map((p, idx) => {
        const valor = roundMoney(p.valor);
        const forma = String(p.formaPagamento || 'pix');
        const valorRecebido = roundMoney(p.valorRecebido || valor);
        const troco = forma === 'dinheiro' ? Math.max(0, roundMoney(valorRecebido - valor)) : 0;
        const pagadorLabel = String(p.pagadorLabel || `Pessoa ${idx + 1}`).trim().slice(0, 60);
        return { formaPagamento: forma, valor, valorRecebido, troco, pagadorLabel };
      })
      .filter((p) => p.valor > 0);

    if (cleanPags.length === 0) {
      return res.status(400).json({ error: 'Informe pelo menos uma forma de pagamento com valor maior que zero.' });
    }

    const estabSnap = await db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get();
    const estab = estabSnap.data();

    const comandasData = [];
    for (const cId of cleanIds) {
      await recomputeComandaTotals(cId, estab);
      const cSnap = await db.collection('comandas').doc(cId).get();
      if (!cSnap.exists) {
        return res.status(404).json({ error: `Comanda ${cId} não encontrada.` });
      }
      const c = cSnap.data();
      if (c.status === 'fechada' || c.status === 'cancelada') {
        return res.status(409).json({ error: `Comanda #${c.numero} já está ${c.status}.` });
      }
      comandasData.push({ id: cSnap.id, ref: cSnap.ref, ...c });
    }

    const totalGeral = roundMoney(
      comandasData.reduce((acc, c) => acc + Math.max(0, roundMoney((c.total || 0) - (c.valorPago || 0))), 0)
    );
    const totalInformado = roundMoney(cleanPags.reduce((acc, p) => acc + p.valor, 0));
    const ts = nowIso();
    const mesaIdsToSync = new Set();
    const cleanObs = String(observacao || '').trim().slice(0, 240);

    const batch = db.batch();
    for (const c of comandasData) {
      const saldoComanda = Math.max(0, roundMoney((c.total || 0) - (c.valorPago || 0)));
      // Se for fechamento de comanda única, usa exatamente as linhas informadas; se for mesa inteira com várias comandas, distribui proporcionalmente
      let pagsDaComanda = cleanPags;
      if (comandasData.length > 1 && totalGeral > 0) {
        const ratio = saldoComanda / totalGeral;
        let alocado = 0;
        pagsDaComanda = cleanPags.map((p, idx) => {
          const val =
            idx === cleanPags.length - 1
              ? Math.max(0, roundMoney(saldoComanda - alocado))
              : roundMoney(p.valor * ratio);
          alocado = roundMoney(alocado + val);
          return {
            formaPagamento: p.formaPagamento,
            valor: val,
            valorRecebido: idx === cleanPags.length - 1 && p.formaPagamento === 'dinheiro' && p.troco > 0
              ? roundMoney(val + p.troco)
              : val,
            troco: idx === cleanPags.length - 1 ? p.troco : 0,
          };
        }).filter((p) => p.valor > 0);
        if (pagsDaComanda.length === 0 && saldoComanda > 0) {
          pagsDaComanda = [{
            formaPagamento: cleanPags[0].formaPagamento,
            valor: saldoComanda,
            valorRecebido: saldoComanda,
            troco: 0,
          }];
        }
      }

      batch.update(c.ref, {
        status: 'aguardando_pagamento',
        fechamentoGarcom: {
          escopo: escopo === 'mesa' ? 'mesa' : 'comanda',
          garcomId: req.staffUser.uid || req.staffUser.id,
          garcomNome: req.staffUser.nome,
          fechadoEm: ts,
          valorTotal: comandasData.length > 1 ? saldoComanda : totalInformado,
          observacao: cleanObs,
          pagamentosInformados: pagsDaComanda,
          statusConferencia: 'pendente',
        },
      });

      const linked = c.mesasVinculadas?.length ? c.mesasVinculadas : c.mesaId ? [c.mesaId] : [];
      for (const mId of linked) mesaIdsToSync.add(mId);
    }

    await batch.commit();

    for (const mId of mesaIdsToSync) {
      await syncMesaStateFromComandas(mId);
    }

    await writeAudit(
      req.staffUser,
      'GARCOM_FECHOU_CONTA',
      'comandas',
      cleanIds[0],
      `Garçom ${req.staffUser.nome} fechou ${escopo === 'mesa' ? 'Mesa' : 'Comanda'} (${comandasData.map((c) => `#${c.numero}`).join(', ')}) — Informado ${cleanPags.map((p) => `${p.formaPagamento} R$ ${p.valor.toFixed(2)}`).join(' + ')} (aguardando conferência no Caixa)`
    );

    return res.json({
      ok: true,
      escopo,
      comandaIds: cleanIds,
      totalGeral,
      totalInformado,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Caixa rejeita / devolve fechamento do garçom para correção
app.post('/api/comandas/:id/rejeitar-fechamento', requireAuth, requirePerm('caixa_operar'), async (req, res) => {
  try {
    const comRef = db.collection('comandas').doc(req.params.id);
    const snap = await comRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Comanda não encontrada.' });
    const comanda = snap.data();
    if (comanda.status === 'fechada') {
      return res.status(409).json({ error: 'Esta comanda já foi quitada no caixa.' });
    }
    const motivo = String(req.body?.motivo || 'Divergência de valor ou forma de pagamento').trim().slice(0, 200);
    const ts = nowIso();

    await comRef.update({
      status: 'aberta',
      fechamentoGarcom: comanda.fechamentoGarcom
        ? {
            ...comanda.fechamentoGarcom,
            statusConferencia: 'rejeitado',
            conferidoPor: req.staffUser.nome,
            conferidoEm: ts,
            motivoRejeicao: motivo,
          }
        : null,
    });

    const linked = comanda.mesasVinculadas?.length ? comanda.mesasVinculadas : comanda.mesaId ? [comanda.mesaId] : [];
    for (const mId of linked) {
      await syncMesaStateFromComandas(mId);
    }

    await writeAudit(
      req.staffUser,
      'CAIXA_REJEITOU_FECHAMENTO',
      'comandas',
      comRef.id,
      `Caixa ${req.staffUser.nome} devolveu fechamento da Comanda #${comanda.numero}: ${motivo}`
    );

    return res.json({ ok: true, id: comRef.id });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 9. ESTOQUE, FORNECEDORES, COMPRAS E DESPESAS
// =========================================================================
function roundUnitCost(n) {
  const num = Number(n);
  return Number.isFinite(num) ? Math.round(num * 10000) / 10000 : 0;
}

function getCompraConversion(unidadeCompra, fallbackRecipeUnit = 'un') {
  const u = String(unidadeCompra || fallbackRecipeUnit || 'un').trim();
  if (u === 'kg') return { unidadeCompra: 'kg', unidadeReceita: 'g', factor: 1000 };
  if (u === 'L' || u === 'l') return { unidadeCompra: 'L', unidadeReceita: 'ml', factor: 1000 };
  return { unidadeCompra: u, unidadeReceita: u, factor: 1 };
}

async function recomputeLinkedProductsCosts(estoqueItemId) {
  try {
    const [prodsSnap, estSnap] = await Promise.all([
      db.collection('produtos').get(),
      db.collection('estoque').get(),
    ]);
    const stockCostMap = new Map(estSnap.docs.map((d) => [d.id, Number(d.data().custoUnitario || 0)]));
    const ts = nowIso();
    const batch = db.batch();
    let updatedCount = 0;

    for (const pDoc of prodsSnap.docs) {
      const pData = pDoc.data();
      const ft = Array.isArray(pData.fichaTecnica) ? pData.fichaTecnica : [];
      if (!ft.some((item) => item.estoqueItemId === estoqueItemId)) continue;

      const calcCost = ft.reduce(
        (acc, item) => acc + (stockCostMap.get(item.estoqueItemId) || 0) * Number(item.quantidade || 0),
        0
      );
      batch.set(
        db.collection('produtos_custos').doc(pDoc.id),
        {
          produtoId: pDoc.id,
          custo: roundMoney(calcCost),
          atualizadoEm: ts,
          estabelecimentoId: DEFAULT_ESTAB_ID,
        },
        { merge: true }
      );
      updatedCount++;
    }

    if (updatedCount > 0) {
      await batch.commit();
    }
    return updatedCount;
  } catch (err) {
    console.error('recomputeLinkedProductsCosts error:', err.message);
    return 0;
  }
}

app.post('/api/estoque', requireAuth, requirePerm('estoque_gerenciar'), async (req, res) => {
  try {
    const {
      nome,
      tipo = 'ingrediente',
      unidade = 'g',
      quantidadeAtual = 0,
      estoqueMinimo = 5,
      custoUnitario = 0,
      ultimoValorPago,
      quantidadeEmbalagemCompra,
      unidadeCompra,
      fatorAproveitamento = 100,
      dataUltimaCompra,
      fornecedorId = null,
    } = req.body;

    if (!nome) return res.status(400).json({ error: 'Nome do insumo é obrigatório.' });

    const ts = nowIso();
    const refDate = String(dataUltimaCompra || ts.slice(0, 10)).slice(0, 10);
    const cleanUnidade = String(unidade).trim() || 'un';
    const unitCost = roundUnitCost(custoUnitario);
    const valorPagoNum = Number(ultimoValorPago || 0);
    const qtdEmbNum = Number(quantidadeEmbalagemCompra || 0);
    const aproveitNum = Math.max(1, Math.min(100, Number(fatorAproveitamento || 100)));

    const historicoCustos = [];
    if (valorPagoNum > 0 && qtdEmbNum > 0) {
      historicoCustos.push({
        id: `hc-${Date.now()}`,
        data: refDate,
        valorPago: roundMoney(valorPagoNum),
        quantidadeEmbalagem: qtdEmbNum,
        unidadeCompra: String(unidadeCompra || cleanUnidade),
        unidadeReceita: cleanUnidade,
        fatorAproveitamento: aproveitNum,
        custoUnitario: unitCost,
        registradoPor: req.staffUser.nome,
        criadoEm: ts,
      });
    }

    const ref = db.collection('estoque').doc();
    const payload = {
      nome: String(nome).trim(),
      tipo,
      unidade: cleanUnidade,
      quantidadeAtual: roundMoney(quantidadeAtual),
      estoqueMinimo: roundMoney(estoqueMinimo),
      custoUnitario: unitCost,
      ultimoValorPago: valorPagoNum > 0 ? roundMoney(valorPagoNum) : 0,
      quantidadeEmbalagemCompra: qtdEmbNum > 0 ? qtdEmbNum : 1,
      unidadeCompra: String(unidadeCompra || cleanUnidade),
      fatorAproveitamento: aproveitNum,
      dataUltimaCompra: refDate,
      historicoCustos,
      fornecedorId,
      ativo: true,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    await writeAudit(
      req.staffUser,
      'CRIAR_INSUMO',
      'estoque',
      ref.id,
      `Cadastrou insumo ${payload.nome} (${payload.quantidadeAtual} ${payload.unidade} · R$ ${unitCost}/${payload.unidade})`
    );
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/estoque/:id', requireAuth, requirePerm('estoque_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('estoque').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Insumo não encontrado.' });
    const prev = snap.data();

    const {
      nome,
      tipo,
      unidade,
      estoqueMinimo,
      custoUnitario,
      ultimoValorPago,
      quantidadeEmbalagemCompra,
      unidadeCompra,
      fatorAproveitamento,
      dataUltimaCompra,
      ativo,
    } = req.body || {};

    const updates = {};
    if (nome !== undefined) {
      const cleanNome = String(nome).trim();
      if (!cleanNome) return res.status(400).json({ error: 'Nome do insumo não pode ficar vazio.' });
      updates.nome = cleanNome;
    }
    if (tipo !== undefined) updates.tipo = String(tipo).trim();
    if (unidade !== undefined) updates.unidade = String(unidade).trim() || prev.unidade;
    if (estoqueMinimo !== undefined) updates.estoqueMinimo = roundMoney(estoqueMinimo);
    if (custoUnitario !== undefined) updates.custoUnitario = roundUnitCost(custoUnitario);
    if (ultimoValorPago !== undefined) updates.ultimoValorPago = roundMoney(ultimoValorPago);
    if (quantidadeEmbalagemCompra !== undefined) {
      updates.quantidadeEmbalagemCompra = Number(quantidadeEmbalagemCompra) || 1;
    }
    if (unidadeCompra !== undefined) updates.unidadeCompra = String(unidadeCompra);
    if (fatorAproveitamento !== undefined) {
      updates.fatorAproveitamento = Math.max(1, Math.min(100, Number(fatorAproveitamento) || 100));
    }
    if (dataUltimaCompra !== undefined) {
      updates.dataUltimaCompra = String(dataUltimaCompra).slice(0, 10);
    }
    if (ativo !== undefined) updates.ativo = Boolean(ativo);

    // Se houve atualização de custo ou valor pago, registra no histórico datado
    const nextUnitCost = updates.custoUnitario ?? Number(prev.custoUnitario || 0);
    const costChanged = updates.custoUnitario !== undefined && updates.custoUnitario !== Number(prev.custoUnitario || 0);
    if (
      updates.ultimoValorPago > 0 &&
      (costChanged ||
        updates.ultimoValorPago !== Number(prev.ultimoValorPago || 0) ||
        updates.dataUltimaCompra !== prev.dataUltimaCompra)
    ) {
      const prevHist = Array.isArray(prev.historicoCustos) ? prev.historicoCustos : [];
      const ts = nowIso();
      updates.historicoCustos = [
        {
          id: `hc-${Date.now()}`,
          data: updates.dataUltimaCompra || ts.slice(0, 10),
          valorPago: updates.ultimoValorPago,
          quantidadeEmbalagem: updates.quantidadeEmbalagemCompra || prev.quantidadeEmbalagemCompra || 1,
          unidadeCompra: updates.unidadeCompra || prev.unidadeCompra || updates.unidade || prev.unidade,
          unidadeReceita: updates.unidade || prev.unidade,
          fatorAproveitamento: updates.fatorAproveitamento || prev.fatorAproveitamento || 100,
          custoUnitario: nextUnitCost,
          registradoPor: req.staffUser.nome,
          criadoEm: ts,
        },
        ...prevHist,
      ].slice(0, 40);
    }

    await ref.update(updates);
    if (costChanged) {
      await recomputeLinkedProductsCosts(ref.id);
    }
    await writeAudit(req.staffUser, 'ATUALIZAR_INSUMO', 'estoque', ref.id, `Atualizou insumo ${updates.nome || prev.nome}`);
    return res.json({ id: ref.id, ...prev, ...updates });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/estoque/:id/registrar-preco', requireAuth, requirePerm('estoque_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('estoque').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Insumo não encontrado.' });
    const prev = snap.data();

    const {
      valorPago,
      quantidadeEmbalagem,
      unidadeCompra,
      fatorAproveitamento = 100,
      dataCompra,
      numeroEmbalagens = 1,
      somarAoEstoque = true,
      observacao = '',
    } = req.body || {};

    const vPago = Number(valorPago);
    const qEmb = Number(quantidadeEmbalagem);
    if (!Number.isFinite(vPago) || vPago <= 0 || !Number.isFinite(qEmb) || qEmb <= 0) {
      return res.status(400).json({ error: 'Informe o valor pago e o peso/quantidade da embalagem.' });
    }

    const conv = getCompraConversion(unidadeCompra, prev.unidade);
    const aproveit = Math.max(1, Math.min(100, Number(fatorAproveitamento || 100)));
    const usableQtyPerPkg = Math.round(qEmb * conv.factor * (aproveit / 100) * 100) / 100;
    const newUnitCost = roundUnitCost(vPago / usableQtyPerPkg);
    const ts = nowIso();
    const refDate = String(dataCompra || ts.slice(0, 10)).slice(0, 10);

    const numEmbs = Math.max(0, Number(numeroEmbalagens || 0));
    const estoqueDelta = somarAoEstoque && numEmbs > 0 ? roundMoney(usableQtyPerPkg * numEmbs) : 0;
    const novoSaldo = roundMoney(Number(prev.quantidadeAtual || 0) + estoqueDelta);

    const entry = {
      id: `hc-${Date.now()}`,
      data: refDate,
      valorPago: roundMoney(vPago),
      quantidadeEmbalagem: qEmb,
      unidadeCompra: conv.unidadeCompra,
      unidadeReceita: conv.unidadeReceita,
      fatorAproveitamento: aproveit,
      custoUnitario: newUnitCost,
      observacao: String(observacao || '').trim().slice(0, 160),
      registradoPor: req.staffUser.nome,
      criadoEm: ts,
    };

    const prevHist = Array.isArray(prev.historicoCustos) ? prev.historicoCustos : [];
    const updates = {
      unidade: conv.unidadeReceita,
      custoUnitario: newUnitCost,
      ultimoValorPago: roundMoney(vPago),
      quantidadeEmbalagemCompra: qEmb,
      unidadeCompra: conv.unidadeCompra,
      fatorAproveitamento: aproveit,
      dataUltimaCompra: refDate,
      quantidadeAtual: novoSaldo,
      historicoCustos: [entry, ...prevHist].slice(0, 40),
    };

    await ref.update(updates);

    if (estoqueDelta > 0) {
      await db.collection('movimentacoes_estoque').add({
        estoqueItemId: ref.id,
        estoqueItemNome: prev.nome,
        tipo: 'entrada',
        quantidade: estoqueDelta,
        custoUnitario: newUnitCost,
        itemPedidoId: null,
        motivo: `Compra ${numEmbs}x ${qEmb}${conv.unidadeCompra} (${refDate}) — R$ ${vPago.toFixed(2)}/emb`,
        usuarioId: req.staffUser.uid || req.staffUser.id,
        usuarioNome: req.staffUser.nome,
        criadoEm: ts,
        estabelecimentoId: DEFAULT_ESTAB_ID,
      });
    }

    const updatedProds = await recomputeLinkedProductsCosts(ref.id);
    await writeAudit(
      req.staffUser,
      'ATUALIZAR_PRECO_INSUMO',
      'estoque',
      ref.id,
      `${prev.nome}: R$ ${vPago.toFixed(2)} / ${qEmb}${conv.unidadeCompra} -> R$ ${newUnitCost}/${conv.unidadeReceita} em ${refDate}`
    );

    return res.json({ id: ref.id, ...prev, ...updates, updatedProductsCount: updatedProds });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/estoque/:id', requireAuth, requirePerm('estoque_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('estoque').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Insumo não encontrado.' });
    const prev = snap.data();

    // Impede excluir insumo se ainda estiver vinculado à ficha técnica de algum produto
    const prodsSnap = await db.collection('produtos').get();
    const usedBy = [];
    for (const p of prodsSnap.docs) {
      const ft = p.data().fichaTecnica;
      if (Array.isArray(ft) && ft.some((item) => item.estoqueItemId === ref.id)) {
        usedBy.push(p.data().nome);
      }
    }
    if (usedBy.length > 0) {
      return res.status(409).json({
        error: `Este insumo está em uso na ficha técnica de ${usedBy.length} produto(s) (${usedBy.slice(0, 3).join(', ')}). Desvincule antes de excluir.`,
      });
    }

    await ref.delete();
    await writeAudit(req.staffUser, 'EXCLUIR_INSUMO', 'estoque', ref.id, `Excluiu insumo ${prev.nome}`);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/estoque/:id/movimentacao', requireAuth, requirePerm('estoque_gerenciar'), async (req, res) => {
  try {
    const { tipo, quantidade, custoUnitario, motivo = '' } = req.body;
    const estRef = db.collection('estoque').doc(req.params.id);
    const snap = await estRef.get();
    if (!snap.exists) return res.status(404).json({ error: 'Item de estoque não encontrado.' });
    const item = snap.data();

    const qty = Number(quantidade);
    if (!Number.isFinite(qty) || qty === 0) {
      return res.status(400).json({ error: 'Quantidade inválida.' });
    }

    let delta = qty;
    let novoSaldo = roundMoney(Number(item.quantidadeAtual || 0) + qty);
    if (tipo === 'saida_manual' || tipo === 'perda' || tipo === 'desperdicio') {
      delta = -Math.abs(qty);
      novoSaldo = roundMoney(Number(item.quantidadeAtual || 0) + delta);
    } else if (tipo === 'entrada') {
      delta = Math.abs(qty);
      novoSaldo = roundMoney(Number(item.quantidadeAtual || 0) + delta);
    } else if (tipo === 'inventario') {
      novoSaldo = roundMoney(Math.max(0, qty));
      delta = roundMoney(novoSaldo - Number(item.quantidadeAtual || 0));
    }

    const updates = { quantidadeAtual: novoSaldo };
    if (custoUnitario !== undefined && Number(custoUnitario) >= 0) {
      updates.custoUnitario = roundUnitCost(custoUnitario);
    }
    await estRef.update(updates);

    const movRef = db.collection('movimentacoes_estoque').doc();
    const mov = {
      estoqueItemId: estRef.id,
      estoqueItemNome: item.nome,
      tipo,
      quantidade: delta,
      custoUnitario: updates.custoUnitario ?? Number(item.custoUnitario || 0),
      itemPedidoId: null,
      motivo: String(motivo || tipo).trim(),
      usuarioId: req.staffUser.uid || req.staffUser.id,
      usuarioNome: req.staffUser.nome,
      criadoEm: nowIso(),
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await movRef.set(mov);
    await writeAudit(req.staffUser, `ESTOQUE_${tipo.toUpperCase()}`, 'estoque', estRef.id, `${item.nome}: ${delta > 0 ? '+' : ''}${delta} ${item.unidade} (Saldo: ${novoSaldo})`);
    return res.status(201).json({ id: movRef.id, ...mov, novoSaldo });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/fornecedores', requireAuth, requirePerm('estoque_gerenciar'), async (req, res) => {
  try {
    const { nome, cnpj = '', telefone = '', email = '' } = req.body;
    if (!nome) return res.status(400).json({ error: 'Nome do fornecedor é obrigatório.' });
    const ref = db.collection('fornecedores').doc();
    const payload = { nome: String(nome).trim(), cnpj, telefone, email, estabelecimentoId: DEFAULT_ESTAB_ID };
    await ref.set(payload);
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/fornecedores/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const ref = db.collection('fornecedores').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Fornecedor não encontrado.' });
    const forn = snap.data();
    await ref.delete();
    await writeAudit(
      req.staffUser,
      'EXCLUIR_FORNECEDOR',
      'fornecedores',
      ref.id,
      `Excluiu fornecedor ${forn.nome || ref.id}`
    );
    return res.json({ ok: true, id: ref.id });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/compras', requireAuth, requirePerm('estoque_gerenciar'), async (req, res) => {
  try {
    const { fornecedorId = null, fornecedorNome, notaFiscal = '', itens = [] } = req.body;
    if (!fornecedorNome || !Array.isArray(itens) || itens.length === 0) {
      return res.status(400).json({ error: 'Fornecedor e itens da compra são obrigatórios.' });
    }
    const ts = nowIso();
    let total = 0;

    for (const it of itens) {
      const qty = Math.abs(Number(it.quantidade || 0));
      const custo = roundUnitCost(it.custoUnitario || 0);
      total = roundMoney(total + qty * custo);

      const estRef = db.collection('estoque').doc(it.estoqueItemId);
      const estSnap = await estRef.get();
      if (estSnap.exists) {
        await estRef.update({
          quantidadeAtual: roundMoney(Number(estSnap.data().quantidadeAtual || 0) + qty),
          custoUnitario: custo > 0 ? custo : estSnap.data().custoUnitario,
          dataUltimaCompra: ts.slice(0, 10),
        });
        await db.collection('movimentacoes_estoque').add({
          estoqueItemId: it.estoqueItemId,
          estoqueItemNome: estSnap.data().nome,
          tipo: 'entrada',
          quantidade: qty,
          custoUnitario: custo,
          itemPedidoId: null,
          motivo: `Compra NF ${notaFiscal || 'S/N'} - ${fornecedorNome}`,
          usuarioId: req.staffUser.uid || req.staffUser.id,
          usuarioNome: req.staffUser.nome,
          criadoEm: ts,
          estabelecimentoId: DEFAULT_ESTAB_ID,
        });
      }
    }

    const ref = db.collection('compras').doc();
    const payload = {
      fornecedorId,
      fornecedorNome,
      notaFiscal,
      itens,
      total,
      criadoEm: ts,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    await writeAudit(req.staffUser, 'REGISTRAR_COMPRA', 'compras', ref.id, `Compra ${fornecedorNome} — R$ ${total.toFixed(2)}`);
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/despesas', requireAuth, requirePerm('relatorios_ver'), async (req, res) => {
  try {
    const { descricao, categoria = 'Operacional', valor, dataVencimento, pago = false } = req.body;
    if (!descricao || !valor) return res.status(400).json({ error: 'Descrição e valor são obrigatórios.' });
    const ref = db.collection('despesas').doc();
    const payload = {
      descricao: String(descricao).trim(),
      categoria,
      valor: roundMoney(valor),
      dataVencimento: dataVencimento || nowIso().slice(0, 10),
      pago: Boolean(pago),
      criadoEm: nowIso(),
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    await writeAudit(req.staffUser, 'CRIAR_DESPESA', 'despesas', ref.id, `Despesa ${payload.descricao} — R$ ${payload.valor.toFixed(2)}`);
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/despesas/:id', requireAuth, requirePerm('relatorios_ver'), async (req, res) => {
  try {
    await db.collection('despesas').doc(req.params.id).update({ pago: Boolean(req.body.pago) });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 9B. FLUXO DE CAIXA COMPLETO (ENTRADAS E SAÍDAS MANUAIS + CONSOLIDAÇÃO)
// =========================================================================
app.get('/api/fluxo-caixa', requireAuth, async (req, res) => {
  try {
    const canView =
      hasPermission(req.staffUser, 'relatorios_ver') ||
      hasPermission(req.staffUser, 'dashboard_ver');
    if (!canView) {
      return res.status(403).json({ error: 'Sem permissão para acessar o Fluxo de Caixa.' });
    }
    const snap = await db
      .collection('fluxo_caixa')
      .where('estabelecimentoId', '==', DEFAULT_ESTAB_ID)
      .get();
    const list = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => String(b.dataMovimento || '').localeCompare(String(a.dataMovimento || '')));
    return res.json({ lancamentos: list });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/fluxo-caixa', requireAuth, requirePerm('relatorios_ver'), async (req, res) => {
  try {
    const {
      tipo,
      descricao,
      categoria,
      valor,
      dataMovimento,
      formaPagamento = 'pix',
      conta = 'Conta Bancária',
      status = 'realizado',
      observacoes = '',
    } = req.body || {};

    if (tipo !== 'entrada' && tipo !== 'saida') {
      return res.status(400).json({ error: 'Tipo inválido. Use entrada ou saida.' });
    }
    const descTrim = String(descricao || '').trim();
    if (!descTrim) {
      return res.status(400).json({ error: 'Informe a descrição do lançamento.' });
    }
    const numVal = roundMoney(valor);
    if (!Number.isFinite(numVal) || numVal <= 0) {
      return res.status(400).json({ error: 'Informe um valor maior que zero.' });
    }

    const ref = db.collection('fluxo_caixa').doc();
    const payload = {
      tipo,
      descricao: descTrim.slice(0, 160),
      categoria: String(categoria || (tipo === 'entrada' ? 'Outras Entradas' : 'Outras Saídas')).trim().slice(0, 80),
      valor: numVal,
      dataMovimento: String(dataMovimento || nowIso().slice(0, 10)).slice(0, 10),
      formaPagamento: String(formaPagamento || 'pix').slice(0, 40),
      conta: String(conta || 'Conta Bancária').slice(0, 60),
      status: status === 'previsto' ? 'previsto' : 'realizado',
      observacoes: String(observacoes || '').trim().slice(0, 400),
      usuarioId: req.staffUser.uid || req.staffUser.id,
      usuarioNome: req.staffUser.nome,
      criadoEm: nowIso(),
      atualizadoEm: nowIso(),
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };

    await ref.set(payload);
    await writeAudit(
      req.staffUser,
      tipo === 'entrada' ? 'FLUXO_CAIXA_ENTRADA' : 'FLUXO_CAIXA_SAIDA',
      'fluxo_caixa',
      ref.id,
      `${tipo.toUpperCase()} (${payload.status}): ${payload.descricao} — R$ ${payload.valor.toFixed(2)}`
    );
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/fluxo-caixa/:id', requireAuth, requirePerm('relatorios_ver'), async (req, res) => {
  try {
    const ref = db.collection('fluxo_caixa').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Lançamento não encontrado.' });

    const patch = { atualizadoEm: nowIso() };
    const { tipo, descricao, categoria, valor, dataMovimento, formaPagamento, conta, status, observacoes } =
      req.body || {};

    if (tipo === 'entrada' || tipo === 'saida') patch.tipo = tipo;
    if (descricao !== undefined) {
      const d = String(descricao).trim();
      if (!d) return res.status(400).json({ error: 'Descrição não pode ficar vazia.' });
      patch.descricao = d.slice(0, 160);
    }
    if (categoria !== undefined) patch.categoria = String(categoria).trim().slice(0, 80);
    if (valor !== undefined) {
      const v = roundMoney(valor);
      if (!Number.isFinite(v) || v <= 0) return res.status(400).json({ error: 'Valor inválido.' });
      patch.valor = v;
    }
    if (dataMovimento !== undefined) patch.dataMovimento = String(dataMovimento).slice(0, 10);
    if (formaPagamento !== undefined) patch.formaPagamento = String(formaPagamento).slice(0, 40);
    if (conta !== undefined) patch.conta = String(conta).slice(0, 60);
    if (status === 'realizado' || status === 'previsto') patch.status = status;
    if (observacoes !== undefined) patch.observacoes = String(observacoes).trim().slice(0, 400);

    await ref.update(patch);
    await writeAudit(
      req.staffUser,
      'FLUXO_CAIXA_EDITAR',
      'fluxo_caixa',
      ref.id,
      `Atualizado lançamento ${patch.descricao || snap.data().descricao}`
    );
    return res.json({ id: ref.id, ...snap.data(), ...patch });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/fluxo-caixa/:id', requireAuth, requirePerm('relatorios_ver'), async (req, res) => {
  try {
    const ref = db.collection('fluxo_caixa').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Lançamento não encontrado.' });
    const prev = snap.data();
    await ref.delete();
    await writeAudit(
      req.staffUser,
      'FLUXO_CAIXA_EXCLUIR',
      'fluxo_caixa',
      ref.id,
      `Excluído lançamento ${prev.descricao} (R$ ${Number(prev.valor || 0).toFixed(2)})`
    );
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// 10. DELIVERY, CLIENTES E CARDÁPIO DIGITAL QR CODE
// =========================================================================
app.patch('/api/pedidos/:id/delivery', requireAuth, requirePerm('delivery_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('pedidos').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Pedido não encontrado.' });
    const prev = snap.data().delivery || {};
    const updatedDelivery = {
      ...prev,
      statusDelivery: req.body.statusDelivery || prev.statusDelivery,
      entregadorNome: req.body.entregadorNome !== undefined ? req.body.entregadorNome : prev.entregadorNome,
      previsaoMin: req.body.previsaoMin !== undefined ? Number(req.body.previsaoMin) : prev.previsaoMin,
    };
    await ref.update({ delivery: updatedDelivery });
    await writeAudit(req.staffUser, 'ATUALIZAR_DELIVERY', 'pedidos', ref.id, `Status delivery -> ${updatedDelivery.statusDelivery} (Entregador: ${updatedDelivery.entregadorNome || '-'})`);
    return res.json({ id: ref.id, delivery: updatedDelivery });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/clientes', requireAuth, requirePerm('clientes_gerenciar'), async (req, res) => {
  try {
    const {
      cpf = '',
      nome,
      telefone = '',
      email = '',
      dataNascimento = '',
      endereco = '',
      preferencias = '',
      observacoes = '',
    } = req.body;
    if (!nome) return res.status(400).json({ error: 'Nome do cliente é obrigatório.' });
    const cpf11 = cleanCpf(cpf);
    if (cpf && !isValidCpf(cpf11)) {
      return res.status(400).json({ error: 'CPF inválido.' });
    }
    if (!cpf11 && !String(telefone || '').trim()) {
      return res.status(400).json({ error: 'Informe o CPF ou o telefone do cliente.' });
    }

    if (cpf11) {
      const dup = await db.collection('clientes').where('cpf', '==', cpf11).limit(1).get();
      if (!dup.empty) {
        return res.status(409).json({ error: 'Já existe um cliente cadastrado com este CPF.' });
      }
    }

    const ref = db.collection('clientes').doc();
    const payload = {
      cpf: cpf11,
      nome: String(nome).trim(),
      telefone: String(telefone || '').trim(),
      email,
      dataNascimento,
      endereco,
      preferencias,
      observacoes,
      totalGasto: 0,
      totalPedidos: 0,
      pontosFidelidade: 0,
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/clientes/:id', requireAuth, requirePerm('clientes_gerenciar'), async (req, res) => {
  try {
    const allowed = ['nome', 'telefone', 'email', 'dataNascimento', 'endereco', 'preferencias', 'observacoes'];
    const updates = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }
    if (req.body.cpf !== undefined) {
      const cpf11 = cleanCpf(req.body.cpf);
      if (req.body.cpf && !isValidCpf(cpf11)) {
        return res.status(400).json({ error: 'CPF inválido.' });
      }
      updates.cpf = cpf11;
    }
    await db.collection('clientes').doc(req.params.id).update(updates);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/clientes/:id', requireAuth, requirePerm('clientes_gerenciar'), async (req, res) => {
  try {
    const ref = db.collection('clientes').doc(req.params.id);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Cliente não encontrado.' });
    const prev = snap.data();
    await ref.delete();
    await writeAudit(
      req.staffUser,
      'EXCLUIR_CLIENTE',
      'clientes',
      ref.id,
      `Removeu cliente ${prev.nome || ref.id}`
    );
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Cache em memória curto para o Cardápio Digital (reduz leituras repetidas ao Firestore)
let publicMenuCache = { payload: null, expiresAt: 0 };

// Rotas públicas do Cardápio Digital QR Code (somente leitura de cardápio + solicitação de mesa)
app.get('/api/public/menu', async (_req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    if (publicMenuCache.payload && Date.now() < publicMenuCache.expiresAt) {
      return res.json(publicMenuCache.payload);
    }

    const [estabSnap, catsSnap, prodsSnap] = await Promise.all([
      db.collection('estabelecimentos').doc(DEFAULT_ESTAB_ID).get(),
      db.collection('categorias').where('ativa', '==', true).get(),
      db.collection('produtos').where('ativo', '==', true).get(),
    ]);

    const estab = estabSnap.exists ? estabSnap.data() : { nome: 'Restaurante' };
    const cardapioDigital = {
      ...DEFAULT_CARDAPIO_DIGITAL_CONFIG,
      ...(estab.cardapioDigital || {}),
    };

    const categoriasVisiveis = catsSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((c) => c.visivelDigital !== false)
      .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
      .map((c) => ({
        id: c.id,
        nome: c.nome,
        descricao: c.descricao || '',
        ordem: c.ordem || 0,
        icone: c.icone || 'utensils',
      }));

    const catIdsVisiveis = new Set(categoriasVisiveis.map((c) => c.id));

    const produtosVisiveis = prodsSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((p) => {
        if (p.visivelDigital === false) return false;
        if (!catIdsVisiveis.has(p.categoriaId)) return false;
        if (cardapioDigital.ocultarIndisponiveis && !p.disponivel) return false;
        return true;
      })
      .sort((a, b) => {
        const oa = Number.isFinite(Number(a.ordemDigital)) ? Number(a.ordemDigital) : 50;
        const ob = Number.isFinite(Number(b.ordemDigital)) ? Number(b.ordemDigital) : 50;
        if (oa !== ob) return oa - ob;
        return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR');
      })
      .map((p) => ({
        id: p.id,
        nome: p.nome,
        categoriaId: p.categoriaId,
        descricao: p.descricao,
        fotoUrl: p.fotoUrl || '',
        preco: p.preco,
        disponivel: p.disponivel,
        tempoPreparoMin: p.tempoPreparoMin,
        destaqueDigital: Boolean(p.destaqueDigital),
        seloDigital: p.seloDigital || '',
        ordemDigital: p.ordemDigital ?? 50,
        variacoes: p.variacoes || [],
        gruposAdicionais: p.gruposAdicionais || [],
      }));

    const payload = {
      estabelecimento: {
        nome: estab.nome,
        endereco: estab.endereco,
        telefone: estab.telefone,
        horarioFuncionamento: estab.horarioFuncionamento,
        logoUrl: estab.logoUrl || '',
        permitirPedidoClienteQr: Boolean(estab.permitirPedidoClienteQr),
        cardapioDigital,
      },
      categorias: categoriasVisiveis,
      produtos: produtosVisiveis,
    };

    publicMenuCache = { payload, expiresAt: Date.now() + 15000 };
    return res.json(payload);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/public/solicitacao', async (req, res) => {
  try {
    const { mesaNumero, comandaNumero, tipo = 'chamar_garcom', mensagem = '' } = req.body || {};
    const allowed = ['chamar_garcom', 'pedir_conta', 'pedido_qr'];
    if (!allowed.includes(tipo)) return res.status(400).json({ error: 'Tipo inválido.' });

    const comDigits = String(comandaNumero || '').replace(/\D/g, '');
    const comNum = comDigits ? Number.parseInt(comDigits, 10) : 0;

    let resolvedMesaId = null;
    let resolvedMesaNumero = String(mesaNumero || '').trim().slice(0, 20);
    let resolvedComandaId = null;
    let resolvedComandaNumero = comNum > 0 ? comNum : null;
    let resolvedClienteNome = '';
    let defaultMsg =
      tipo === 'pedir_conta'
        ? 'Cliente solicitou a conta via QR Code'
        : 'Cliente chamou o garçom via QR Code';

    if (comNum > 0) {
      const comSnap = await db
        .collection('comandas')
        .where('numero', '==', comNum)
        .where('status', 'in', ['aberta', 'aguardando_pagamento'])
        .limit(1)
        .get();

      if (comSnap.empty) {
        return res.status(404).json({
          error: `Comanda #${String(comNum).padStart(3, '0')} não encontrada ou já fechada. Confira o número informado.`,
        });
      }

      const comDoc = comSnap.docs[0];
      const comData = comDoc.data();
      resolvedComandaId = comDoc.id;
      resolvedMesaId = comData.mesaId || null;
      resolvedMesaNumero = comData.mesaNumero || resolvedMesaNumero || 'AVULSA';
      resolvedClienteNome = comData.clienteNome || '';

      const comTag = `#${String(comNum).padStart(3, '0')}${
        resolvedClienteNome ? ` (${resolvedClienteNome})` : ''
      }`;
      defaultMsg =
        tipo === 'pedir_conta'
          ? `Comanda ${comTag} solicitou a conta`
          : `Comanda ${comTag} chamou o garçom`;
    } else if (!resolvedMesaNumero) {
      return res.status(400).json({ error: 'Informe o número da sua comanda.' });
    }

    const finalMsg = mensagem
      ? comNum > 0
        ? `Comanda #${String(comNum).padStart(3, '0')}${
            resolvedClienteNome ? ` (${resolvedClienteNome})` : ''
          } · ${mensagem}`
        : String(mensagem)
      : defaultMsg;

    const ref = db.collection('solicitacoes_mesa').doc();
    const payload = {
      mesaId: resolvedMesaId,
      mesaNumero: resolvedMesaNumero,
      comandaId: resolvedComandaId,
      comandaNumero: resolvedComandaNumero,
      clienteNome: resolvedClienteNome || null,
      tipo,
      mensagem: String(finalMsg).slice(0, 240),
      status: 'pendente',
      criadoEm: nowIso(),
      estabelecimentoId: DEFAULT_ESTAB_ID,
    };
    await ref.set(payload);
    return res.status(201).json({ id: ref.id, ...payload });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/solicitacoes/:id/atender', requireAuth, async (req, res) => {
  try {
    await db.collection('solicitacoes_mesa').doc(req.params.id).update({ status: 'atendida' });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// =========================================================================
// SERVE FRONTEND COMPILADO (PRODUÇÃO / CLOUD RUN)
// =========================================================================
const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(PORT, HOST, () => {
  console.log(`ComandaPro server listening on http://localhost:${PORT}`);
  if (process.env.K_SERVICE) {
    db.collection('estabelecimentos')
      .doc('principal')
      .get()
      .then((snap) => {
        if (snap.exists) return syncCatalogUpgrades(db);
      })
      .catch((err) => console.error('Startup catalog sync error:', err.message));
  }
});
