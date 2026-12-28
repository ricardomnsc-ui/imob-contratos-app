require("dotenv").config();
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const session = require("express-session");
const FileStore = require("session-file-store")(session);
const bcrypt = require("bcryptjs");
const multer = require("multer");
const { nanoid } = require("nanoid");
const { gerarContrato, extrairTextoDocx, checklistEmTexto, rubricasDoSalvo } = require("./lib/generator");
const { docxParaHtml } = require("./lib/previa");
const { convertDocxToPdf } = require("./lib/pdf");
const store = require("./lib/store");
const { PLANOS, limitesDoPlano, precoDoPlano, mesAtual, contratosUsadosNoMes, LIMITE_IA_MENSAL, iaUsadaNoMes, planoEfetivo, emTeste, fimDoTeste, DIAS_TOLERANCIA_ATRASO, acessoAvulsoVigente, estenderAcesso, MESES_PLANO_ANUAL, PERIODOS_AVISTA, periodoAvista, precoAvistaCentavos } = require("./lib/planos");
const stripe = require("./lib/stripe");
const ai = require("./lib/ai");
// `mailer` e nao `email`: varias rotas desestruturam `const { email } = req.body`,
// o que sombrearia o modulo dentro do handler e so quebraria quando alguem
// tentasse enviar um e-mail ali dentro.
const mailer = require("./lib/email");

const app = express();
const PORT = process.env.PORT || 4173;
const IS_PROD = process.env.NODE_ENV === "production";

// Plataformas como Railway/Render ficam atrás de um proxy HTTPS — sem isso,
// o cookie "secure" nunca seria enviado de volta pelo navegador.
if (IS_PROD) app.set("trust proxy", 1);

// Cabeçalhos de segurança (proteção contra clickjacking, sniffing de MIME,
// vazamento de referrer e HSTS em produção). O Content-Security-Policy fica
// desligado por ora porque as páginas usam scripts/estilos inline e recursos
// externos (Google Fonts e gtag); um CSP restritivo exigiria refatorar isso.
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));

// Limita tentativas de login/cadastro por IP — barra ataques de força bruta
// contra senhas e criação de contas em massa por robôs.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." },
});

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
// Por padrão, uploads fica dentro de DATA_DIR — assim um único volume
// persistente montado em DATA_DIR cobre tudo (sessões e logos; contas e
// imobiliárias vão para o Postgres quando DATABASE_URL está definido).
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(DATA_DIR, "uploads");
const SESSIONS_DIR = path.join(DATA_DIR, "sessions");
const SECRET_FILE = path.join(DATA_DIR, "session-secret.txt");
[DATA_DIR, UPLOAD_DIR, SESSIONS_DIR].forEach(d => fs.mkdirSync(d, { recursive: true }));
if (!fs.existsSync(SECRET_FILE)) fs.writeFileSync(SECRET_FILE, crypto.randomBytes(32).toString("hex"));
const SESSION_SECRET = process.env.SESSION_SECRET || fs.readFileSync(SECRET_FILE, "utf8").trim();

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, `${nanoid()}${path.extname(file.originalname) || ".png"}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!/^image\/(png|jpe?g)$/.test(file.mimetype)) return cb(new Error("Envie um arquivo PNG ou JPG"));
    cb(null, true);
  },
});

// Documentos de identificação (CNH/RG) são processados só em memória, nunca gravados em
// disco — é dado pessoal sensível e não deve ser persistido além do necessário pra extração.
const uploadDocumento = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!/^(application\/pdf|image\/(png|jpe?g))$/.test(file.mimetype)) return cb(new Error("Envie um arquivo PDF, PNG ou JPG"));
    cb(null, true);
  },
});

// ================= ESTADO DA ASSINATURA =================
// O acesso aos planos pagos depende do que o Stripe diz, não só do campo
// `plano` gravado na conta. Ver planoEfetivo() em lib/planos.js.

async function tenantPorAssinatura(subId) {
  if (!subId) return null;
  const tenants = await store.getAllTenants();
  return tenants.find(t => t.stripeSubscriptionId === subId) || null;
}

// Grava na conta o estado atual da assinatura. `assinaturaAtrasadaDesde` marca
// quando o atraso começou, pra tolerância ser contada a partir dali e não se
// renovar a cada evento novo do Stripe.
async function gravarEstadoAssinatura(tenantId, tenant, sub) {
  const atrasada = sub.status === "past_due";
  const atrasadaDesde = atrasada ? (tenant.assinaturaAtrasadaDesde || new Date().toISOString()) : null;
  const novoEstado = {
    ...tenant,
    assinaturaStatus: sub.status,
    assinaturaAtrasadaDesde: atrasadaDesde,
    assinaturaVerificadaEm: new Date().toISOString(),
    // Regularizou: zera o controle do aviso, pra um atraso futuro voltar a avisar.
    avisoAtrasoEnviadoPara: atrasada ? tenant.avisoAtrasoEnviadoPara : null,
  };
  await store.setTenant(tenantId, novoEstado);

  // Aviso de cobrança recusada. Até aqui o alerta só existia dentro do app: quem
  // não abrisse o Minutei nos 3 dias de tolerância perdia o acesso sem nunca ter
  // sido avisado — e o corte chegava como surpresa no meio de um contrato.
  //
  // O Stripe reenvia invoice.payment_failed a cada retentativa. Guardar PARA QUAL
  // atraso o aviso saiu (e não um simples "já avisei") faz o e-mail sair uma vez
  // por episódio: repetido enquanto for o mesmo atraso, novo se houver outro.
  if (atrasada && novoEstado.avisoAtrasoEnviadoPara !== atrasadaDesde) {
    const para = tenant.email || "";
    if (para) {
      const envio = await mailer.cobrancaFalhou({
        para,
        nome: tenant.nome,
        url: `${PUBLIC_BASE_URL || "https://www.minutei.app.br"}/app.html`,
        dias: DIAS_TOLERANCIA_ATRASO,
      });
      if (envio.ok) {
        await store.setTenant(tenantId, { ...novoEstado, avisoAtrasoEnviadoPara: atrasadaDesde });
      }
    }
  }
}

// Rede de segurança: webhook que não chega é normal (endpoint fora do ar,
// evento não configurado no painel, falha de entrega). Sem isto, um único
// webhook perdido deixa acesso liberado pra sempre — foi assim que uma conta
// sem pagamento continuou funcionando. Aqui o estado é reconferido direto na
// fonte, no máximo uma vez a cada 6h por conta pra não pesar.
const INTERVALO_RECONFERIR_MS = 6 * 60 * 60 * 1000;

async function assinaturaAtualizada(tenantId, tenant) {
  if (!stripe || !tenant || !tenant.stripeSubscriptionId) return tenant;
  const ultima = tenant.assinaturaVerificadaEm ? new Date(tenant.assinaturaVerificadaEm).getTime() : 0;
  if (Date.now() - ultima < INTERVALO_RECONFERIR_MS) return tenant;

  try {
    const sub = await stripe.subscriptions.retrieve(tenant.stripeSubscriptionId);
    await gravarEstadoAssinatura(tenantId, tenant, sub);
    return (await store.getTenant(tenantId)) || tenant;
  } catch (err) {
    // Assinatura sumiu do Stripe: não existe mais, então não dá acesso.
    if (err && err.code === "resource_missing") {
      const zerado = {
        ...tenant, plano: "gratis", stripeSubscriptionId: null,
        assinaturaStatus: "canceled", assinaturaAtrasadaDesde: null,
        assinaturaVerificadaEm: new Date().toISOString(),
      };
      await store.setTenant(tenantId, zerado);
      return zerado;
    }
    // Stripe fora do ar: mantém o que está gravado em vez de cortar quem paga.
    console.error("Falha ao reconferir assinatura no Stripe:", err.message);
    return tenant;
  }
}

// Precisa vir antes do express.json() — o Stripe exige o corpo bruto (não
// parseado) da requisição para validar a assinatura do webhook.
app.post("/api/billing/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  if (!stripe) return res.status(503).send("Stripe não configurado");
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error("Webhook Stripe: assinatura inválida:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        // Compra avulsa de e-book: não tem tenant nem plano, tem produto.
        if (session.mode === "payment" && session.metadata && session.metadata.ebook) {
          await registrarCompraDaSessao(session.id);
          break;
        }
        // Período de plano pago à vista.
        if (session.mode === "payment" && session.metadata && session.metadata.planoAvista) {
          await creditarAcessoAvista(session);
          break;
        }
        const tenantId = session.metadata && session.metadata.tenantId;
        const planoId = session.metadata && session.metadata.plano;
        if (tenantId && planoId) {
          const tenant = await store.getTenant(tenantId);
          if (tenant) {
            // O status real da assinatura, e não só o plano escolhido. No
            // cartão ela já nasce `active`; no boleto nasce `incomplete` e só
            // vira `active` quando o boleto compensa, dias depois. Sem gravar
            // isso, planoDaAssinatura() não acharia status nenhum, trataria
            // como assinatura antiga e liberaria o plano — ou seja, bastava
            // escolher boleto e nunca pagar.
            let assinaturaStatus = tenant.assinaturaStatus;
            if (session.subscription) {
              try {
                const sub = await stripe.subscriptions.retrieve(session.subscription);
                assinaturaStatus = sub.status;
              } catch (err) {
                console.error("Não foi possível ler o status da assinatura recém-criada:", err.message);
              }
            }
            await store.setTenant(tenantId, {
              ...tenant,
              plano: planoId,
              assinaturaStatus,
              stripeCustomerId: session.customer,
              stripeSubscriptionId: session.subscription,
            });
          }
        }
        break;
      }
      // PIX e boleto só confirmam aqui. O `completed` acima dispara com o
      // pagamento ainda em processamento, então é este evento — e não aquele —
      // que libera o download de quem não pagou no cartão.
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object;
        const meta = session.metadata || {};
        if (session.mode !== "payment") break;
        if (meta.ebook) await registrarCompraDaSessao(session.id);
        else if (meta.planoAvista) await creditarAcessoAvista(session);
        break;
      }
      case "checkout.session.async_payment_failed": {
        const session = event.data.object;
        console.warn(`Pagamento assíncrono falhou na sessão ${session.id} (e-book: ${(session.metadata || {}).ebook || "-"}).`);
        break;
      }
      // Mudança de status da assinatura — inclusive a ida pra past_due/unpaid
      // quando o pagamento falha. Sem tratar isto, uma assinatura que parou de
      // ser paga continuava dando acesso: o "deleted" abaixo só dispara se o
      // Stripe chegar a CANCELAR a assinatura, e na configuração que deixa em
      // "unpaid" no fim das retentativas ele nunca dispara.
      case "customer.subscription.updated": {
        const sub = event.data.object;
        const tenant = await tenantPorAssinatura(sub.id);
        if (tenant) await gravarEstadoAssinatura(tenant.id, tenant, sub);
        break;
      }

      case "invoice.payment_failed": {
        const inv = event.data.object;
        const subId = inv.subscription || (inv.parent && inv.parent.subscription_details && inv.parent.subscription_details.subscription);
        const tenant = subId ? await tenantPorAssinatura(subId) : null;
        if (tenant && stripe) {
          try {
            const sub = await stripe.subscriptions.retrieve(subId);
            await gravarEstadoAssinatura(tenant.id, tenant, sub);
          } catch (err) {
            console.error("Falha ao ler assinatura após pagamento recusado:", err.message);
          }
        }
        break;
      }

      case "customer.subscription.deleted": {
        const sub = event.data.object;
        const tenant = await tenantPorAssinatura(sub.id);
        if (tenant) {
          await store.setTenant(tenant.id, {
            ...tenant,
            plano: "gratis",
            stripeSubscriptionId: null,
            assinaturaStatus: "canceled",
            assinaturaAtrasadaDesde: null,
            assinaturaVerificadaEm: new Date().toISOString(),
          });
        }
        break;
      }
      default:
        break;
    }
    res.json({ received: true });
  } catch (err) {
    console.error("Erro processando webhook Stripe:", err);
    res.status(500).json({ error: "Erro ao processar webhook" });
  }
});

app.use(express.json({ limit: "2mb" }));
app.use(session({
  store: new FileStore({ path: SESSIONS_DIR, logFn: () => {} }),
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, maxAge: 30 * 24 * 60 * 60 * 1000, sameSite: "lax", secure: IS_PROD },
}));
// ================= SAÚDE =================
// Existe por um motivo concreto: hoje um deploy falhou e outro subiu, e não
// havia como saber de fora qual versão estava rodando — a diferença era só de
// dependências, invisível no HTML. Daqui pra frente, `curl /healthz` responde.
//
// Serve também de healthcheck de verdade pro Railway e pra qualquer monitor
// externo: confere o banco, não só se o processo subiu. Processo de pé com
// banco fora é exatamente a falha que passa despercebida.
//
// Público de propósito (monitor não faz login), então devolve só o que não é
// sensível: versão, commit, tempo de pé e se o banco responde.
// Identifica a versão que está rodando. São três fontes porque nenhuma
// sozinha cobre os dois caminhos de deploy:
//
//   - deploy a partir do GitHub: o Railway injeta o SHA do commit;
//   - deploy pelo CLI (`railway up`): não injeta nada, e o `.git` nem sobe
//     junto — foi assim que a primeira versão disto respondeu "desconhecido";
//   - em qualquer um dos dois existe o ID do deploy, que não é o commit mas
//     responde a pergunta que importa: "é este o deploy que eu acabei de
//     fazer?". Basta comparar com `railway deployment list`.
const VERSAO_DO_CODIGO = (() => {
  if (process.env.RAILWAY_GIT_COMMIT_SHA) {
    return { tipo: "commit", valor: process.env.RAILWAY_GIT_COMMIT_SHA.slice(0, 7) };
  }
  try {
    const head = fs.readFileSync(path.join(__dirname, ".git", "HEAD"), "utf8").trim();
    const ref = head.startsWith("ref:") ? head.slice(5).trim() : null;
    const sha = ref ? fs.readFileSync(path.join(__dirname, ".git", ref), "utf8").trim() : head;
    return { tipo: "commit", valor: sha.slice(0, 7) };
  } catch { /* sem .git: deploy pelo CLI ou imagem sem o repositório */ }
  if (process.env.RAILWAY_DEPLOYMENT_ID) {
    return { tipo: "deploy", valor: process.env.RAILWAY_DEPLOYMENT_ID.slice(0, 8) };
  }
  return { tipo: "desconhecido", valor: "desconhecido" };
})();

const SUBIU_EM = new Date();

app.get("/healthz", async (req, res) => {
  let banco = "ok";
  try {
    await store.ping();
  } catch (err) {
    banco = "falhou";
    console.error("Healthcheck: banco não respondeu:", err.message);
  }
  const corpo = {
    status: banco === "ok" ? "ok" : "degradado",
    versao: require("./package.json").version,
    // `origem` diz o que o campo ao lado significa: commit do git ou id do
    // deploy. Sem isso, "a1b2c3d4" não diz com o que comparar.
    origem: VERSAO_DO_CODIGO.tipo,
    commit: VERSAO_DO_CODIGO.valor,
    banco,
    desde: SUBIU_EM.toISOString(),
    segundosDePe: Math.round((Date.now() - SUBIU_EM.getTime()) / 1000),
  };
  // 503 quando o banco caiu: é o que faz um monitor externo (e o próprio
  // Railway) tratar como fora do ar, em vez de "respondeu 200, está tudo bem".
  res.status(banco === "ok" ? 200 : 503).json(corpo);
});

// ================= CAMINHOS DOS PRODUTOS =================
// Desde 25/11/2026 a home vende o Minutei CRM (o produto completo) e o
// gerador de contratos mora em /contratos/. A antiga /crm/ era a página de
// pré-lançamento do CRM — hoje é o mesmo conteúdo da home, então redireciona
// pra raiz e fica uma URL canônica só.
app.get(["/crm", "/crm/"], (req, res) => res.redirect(301, "/imob/"));
// /contratos sem barra: o express.static já redireciona para /contratos/.
// (Uma rota aqui casaria também com /contratos/ — o Express ignora a barra
// final por padrão — e viraria laço de redirecionamento.)

// ================= INTERESSADOS (página de vendas) =================
// "Prefere que a gente te mostre?" — a pessoa deixa o contato e o Ricardo
// liga. Sem conta, sem login: por isso o limite por IP e o campo-isca
// (robô preenche tudo, gente não vê o campo "site").
const interesseLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Recebemos vários pedidos deste endereço. Tente de novo em uma hora." },
});
const corta = (v, n) => String(v === undefined || v === null ? "" : v).trim().slice(0, n);

app.post("/api/interesse", interesseLimiter, async (req, res) => {
  const b = req.body || {};
  if (corta(b.site, 200)) return res.json({ ok: true }); // isca: finge sucesso para o robô
  const dados = {
    nome: corta(b.nome, 120),
    imobiliaria: corta(b.imobiliaria, 160),
    whatsapp: corta(b.whatsapp, 30),
    email: corta(b.email, 160).toLowerCase(),
    pessoas: corta(b.pessoas, 40),
    sistema: corta(b.sistema, 80),
    produto: corta(b.produto, 40),
    origem: corta(b.origem, 80),
  };
  const digitos = dados.whatsapp.replace(/\D/g, "");
  if (dados.nome.length < 2) return res.status(400).json({ error: "Diga seu nome para a gente saber com quem falar." });
  if (digitos.length < 10 || digitos.length > 13) return res.status(400).json({ error: "Confira o WhatsApp: use DDD e número, como 11 99999-9999." });
  if (dados.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(dados.email)) return res.status(400).json({ error: "Confira o e-mail ou deixe em branco." });
  try {
    await store.addInteressado(crypto.randomUUID(), dados);
  } catch (err) {
    console.error("Falha ao gravar interessado:", err.message);
    return res.status(500).json({ error: "Não conseguimos registrar agora. Tente de novo em instantes." });
  }
  // O aviso por e-mail é bônus: o contato já está gravado e aparece em
  // /interessados.html mesmo que o e-mail não esteja configurado.
  const para = process.env.EMAIL_INTERESSADOS || process.env.EMAIL_SUPORTE || "contato@minutei.app.br";
  mailer.novoInteressado({ para, ...dados }).catch(() => {});
  res.json({ ok: true });
});

app.get("/api/interesse/admin", requireAuth, async (req, res) => {
  const admin = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (!admin || req.user.email.toLowerCase() !== admin) return res.status(404).json({ error: "Não encontrado" });
  res.json({ interessados: await store.getInteressados() });
});

app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(UPLOAD_DIR));

async function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Não autenticado" });
  const user = await store.getUser(req.session.userId);
  if (!user) { req.session.destroy(() => {}); return res.status(401).json({ error: "Sessão inválida" }); }
  req.user = user;
  next();
}

function publicUser(user) {
  return { id: user.id, email: user.email, nome: user.nome, tenantId: user.tenantId, role: user.role };
}

// ================= AUTH =================
app.post("/api/auth/signup", authLimiter, async (req, res) => {
  try {
    const { email, password, nome, imobiliariaNome } = req.body || {};
    if (!email || !password || !imobiliariaNome) {
      return res.status(400).json({ error: "E-mail, senha e nome da imobiliária são obrigatórios" });
    }
    if (String(password).length < 8) {
      return res.status(400).json({ error: "A senha precisa ter pelo menos 8 caracteres" });
    }
    const emailNorm = String(email).trim().toLowerCase();
    if (await store.getUserByEmail(emailNorm)) {
      return res.status(409).json({ error: "Já existe uma conta com esse e-mail" });
    }

    const tenantId = nanoid(8);
    await store.setTenant(tenantId, {
      nome: imobiliariaNome,
      creci: "", cnpj: "", email: emailNorm, endereco: "",
      cidade: "", foroPadrao: "", corPrimaria: "0D1B2A", logoPath: null,
      plano: "gratis", testeAte: fimDoTeste(), usoMensal: {}, usoIaMensal: {},
    });

    const userId = nanoid(10);
    const passwordHash = await bcrypt.hash(password, 10);
    const user = { id: userId, email: emailNorm, passwordHash, nome: nome || "", tenantId, role: "owner" };
    await store.setUser(userId, user);

    req.session.userId = userId;
    res.json({ user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao criar conta" });
  }
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const emailNorm = String(email || "").trim().toLowerCase();
    const user = await store.getUserByEmail(emailNorm);
    if (!user) return res.status(401).json({ error: "E-mail ou senha inválidos" });
    const ok = await bcrypt.compare(String(password || ""), user.passwordHash);
    if (!ok) return res.status(401).json({ error: "E-mail ou senha inválidos" });
    req.session.userId = user.id;
    res.json({ user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao entrar" });
  }
});

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

// ================= RECUPERAÇÃO DE SENHA =================
// Sem isto, quem esquecia a senha perdia a conta: só dava pra voltar mexendo no
// banco na mão.
//
// O token vai por e-mail em texto puro, mas no banco fica só o HASH dele —
// mesmo padrão da senha. Assim, um vazamento do banco não entrega a chave de
// redefinição de ninguém. Vale uma hora, uma vez só.
const VALIDADE_RESET_MIN = 60;

// Limite próprio, mais apertado que o de login: aqui cada requisição dispara um
// e-mail para terceiro, então repetir vira ferramenta de importunar alguém.
const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  // Configurável porque o limite é um palpite: se um cliente legítimo travar
  // (escritório inteiro atrás do mesmo IP, por exemplo), dá pra afrouxar sem
  // mexer no código.
  max: Number(process.env.LIMITE_RESET_SENHA || 5),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." },
});

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

app.post("/api/auth/esqueci", resetLimiter, async (req, res) => {
  const emailNorm = String((req.body && req.body.email) || "").trim().toLowerCase();
  // Resposta idêntica exista ou não a conta. Responder "e-mail não encontrado"
  // transformaria a tela num verificador de quem tem conta aqui.
  const resposta = { ok: true, mensagem: "Se existir uma conta com esse e-mail, o link de redefinição foi enviado." };
  if (!emailNorm) return res.json(resposta);

  // A checagem do provedor vem ANTES de procurar a conta, e não depois: se o
  // 503 só aparecesse quando o e-mail existe, a diferença entre 503 e 200 diria
  // exatamente quem tem conta aqui — o vazamento que a resposta única evita.
  // Sem provedor, a resposta é a mesma para todo mundo.
  if (!mailer.disponivel) {
    return res.status(503).json({ error: "O envio de e-mail ainda não está configurado. Fale com o suporte para redefinir sua senha." });
  }

  try {
    const user = await store.getUserByEmail(emailNorm);
    if (!user) return res.json(resposta);

    const token = crypto.randomBytes(32).toString("hex");
    await store.setUser(user.id, {
      ...user,
      resetTokenHash: hashToken(token),
      resetExpiraEm: new Date(Date.now() + VALIDADE_RESET_MIN * 60 * 1000).toISOString(),
    });

    const url = `${baseUrl(req)}/app.html?redefinir=${token}`;
    const envio = await mailer.recuperacaoSenha({ para: user.email, nome: user.nome, url, minutos: VALIDADE_RESET_MIN });
    // Falha pontual do provedor fica no log. Devolver o erro aqui também
    // revelaria que a conta existe — quem não tem conta nunca chega a esta linha.
    if (!envio.ok) console.error("Recuperação de senha: e-mail não enviado —", envio.motivo);
    res.json(resposta);
  } catch (err) {
    console.error("Erro na recuperação de senha:", err);
    res.json(resposta);
  }
});

app.post("/api/auth/redefinir", resetLimiter, async (req, res) => {
  const { token, password } = req.body || {};
  if (!token || !password) return res.status(400).json({ error: "Link inválido ou senha não informada." });
  if (String(password).length < 8) return res.status(400).json({ error: "A senha precisa ter pelo menos 8 caracteres" });

  try {
    const alvo = hashToken(token);
    const usuarios = await store.getAllUsers();
    const lista = Array.isArray(usuarios) ? usuarios : Object.values(usuarios || {});
    const user = lista.find(u => u && u.resetTokenHash === alvo);
    if (!user) return res.status(400).json({ error: "Link inválido ou já utilizado. Peça um novo." });
    if (!user.resetExpiraEm || new Date(user.resetExpiraEm) <= new Date()) {
      return res.status(400).json({ error: "Este link expirou. Peça um novo." });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    // O token sai do registro no mesmo gravar da senha: é o que garante uso único.
    const atualizado = { ...user, passwordHash, resetTokenHash: null, resetExpiraEm: null };
    await store.setUser(user.id, atualizado);

    // Avisa no e-mail que a senha mudou. Se a redefinição não partiu do dono, é
    // por aqui que ele fica sabendo.
    mailer.senhaAlterada({ para: user.email, nome: user.nome }).catch(() => {});

    req.session.userId = user.id;
    res.json({ user: publicUser(atualizado) });
  } catch (err) {
    console.error("Erro ao redefinir senha:", err);
    res.status(500).json({ error: "Erro ao redefinir a senha" });
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.delete("/api/auth/me", requireAuth, async (req, res) => {
  const { password } = req.body || {};
  const ok = await bcrypt.compare(String(password || ""), req.user.passwordHash);
  if (!ok) return res.status(401).json({ error: "Senha incorreta" });

  const allUsers = await store.getAllUsers();
  const teammates = allUsers.filter(u => u.tenantId === req.user.tenantId && u.id !== req.user.id);

  if (req.user.role === "owner" && teammates.length > 0) {
    return res.status(400).json({ error: "Remova ou promova os demais membros da equipe antes de excluir a conta do dono." });
  }

  await store.deleteUser(req.user.id);

  // Dono era o último usuário do tenant: apaga a imobiliária e os uploads junto.
  if (req.user.role === "owner") {
    const tenant = await store.getTenant(req.user.tenantId);
    if (tenant && tenant.logoPath) {
      const logoFile = path.join(UPLOAD_DIR, path.basename(tenant.logoPath));
      fs.rm(logoFile, { force: true }, () => {});
    }
    await store.deleteTenant(req.user.tenantId);
  }

  req.session.destroy(() => res.json({ ok: true }));
});

// ================= EQUIPE (usuários do mesmo tenant) =================
app.get("/api/team", requireAuth, async (req, res) => {
  const allUsers = await store.getAllUsers();
  const team = allUsers.filter(u => u.tenantId === req.user.tenantId).map(publicUser);
  res.json(team);
});

app.post("/api/team/invite", requireAuth, async (req, res) => {
  if (req.user.role !== "owner") return res.status(403).json({ error: "Só o dono da conta pode convidar corretores" });
  const { email, password, nome } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: "E-mail e senha são obrigatórios" });
  if (String(password).length < 8) return res.status(400).json({ error: "A senha precisa ter pelo menos 8 caracteres" });

  const tenant = await store.getTenant(req.user.tenantId);
  const limites = limitesDoPlano(planoEfetivo(tenant));
  const allUsers = await store.getAllUsers();
  const tamanhoEquipe = allUsers.filter(u => u.tenantId === req.user.tenantId).length;
  if (tamanhoEquipe >= limites.maxUsuarios) {
    return res.status(402).json({ error: `Seu plano (${limites.nome}) permite até ${limites.maxUsuarios} usuário(s). Faça upgrade para convidar mais gente.` });
  }

  const emailNorm = String(email).trim().toLowerCase();
  if (await store.getUserByEmail(emailNorm)) {
    return res.status(409).json({ error: "Já existe uma conta com esse e-mail" });
  }
  const userId = nanoid(10);
  const passwordHash = await bcrypt.hash(password, 10);
  const user = { id: userId, email: emailNorm, passwordHash, nome: nome || "", tenantId: req.user.tenantId, role: "corretor" };
  await store.setUser(userId, user);
  res.json(publicUser(user));
});

app.delete("/api/team/:id", requireAuth, async (req, res) => {
  if (req.user.role !== "owner") return res.status(403).json({ error: "Só o dono da conta pode remover corretores" });
  const target = await store.getUser(req.params.id);
  if (!target || target.tenantId !== req.user.tenantId) return res.status(404).json({ error: "Usuário não encontrado" });
  if (target.role === "owner") return res.status(400).json({ error: "Não é possível remover o dono da conta" });
  await store.deleteUser(req.params.id);
  res.json({ ok: true });
});

// ================= TENANT (marca da própria imobiliária) =================
app.get("/api/tenant", requireAuth, async (req, res) => {
  let tenant = await store.getTenant(req.user.tenantId);
  if (!tenant) return res.json(null);
  tenant = await assinaturaAtualizada(req.user.tenantId, tenant);
  const limites = limitesDoPlano(planoEfetivo(tenant));
  const ehDono = req.user.role === "owner";

  const corpo = {
    ...tenant,
    // O que vale agora, e não a cópia do Stripe: com o campo cru, a tela
    // trancava a IA e os visuais de quem está no teste ou pagou à vista.
    // O contratado segue em `planoContratado`.
    plano: planoEfetivo(tenant),
    emTeste: emTeste(tenant),
    usoContratosNoMes: contratosUsadosNoMes(tenant),
    limiteContratosPorMes: limites.contratosPorMes === Infinity ? null : limites.contratosPorMes,
    usoIaNoMes: iaUsadaNoMes(tenant),
    limiteIaPorMes: LIMITE_IA_MENSAL,
    limiteUsuarios: limites.maxUsuarios === Infinity ? null : limites.maxUsuarios,
    temAssinaturaAtiva: !!tenant.stripeCustomerId,
    ehDono,
  };

  if (ehDono) {
    // Estado do pagamento, pra tela avisar antes/depois do corte. Sem isso o
    // dono perde acesso sem entender o motivo.
    corpo.assinaturaStatus = tenant.assinaturaStatus || null;
    corpo.planoContratado = tenant.plano || "gratis";
    corpo.pagamentoEmAtraso = !!tenant.assinaturaAtrasadaDesde;
    corpo.diasDeTolerancia = DIAS_TOLERANCIA_ATRASO;
  } else {
    // O `...tenant` acima derrama o registro inteiro. Pro corretor isso
    // incluía IDs do Stripe, o histórico de compras com valores e a data em
    // que a conta entrou em atraso. Ele precisa da marca da imobiliária, que
    // vai no documento — não da vida financeira dela.
    for (const campo of ["stripeCustomerId", "stripeSubscriptionId", "assinaturaStatus",
      "assinaturaAtrasadaDesde", "assinaturaVerificadaEm", "acessoAvulso", "testeAte", "emTeste", "usoMensal", "usoIaMensal",
      // Conta que recebe a comissão. O contrato gerado mostra esses dados — e
      // é o servidor que os coloca lá, então o corretor não precisa deles no
      // navegador pra trabalhar.
      "pixChave", "bancoNome", "bancoAgencia", "bancoConta", "bancoTipoConta", "bancoTitular"]) {
      delete corpo[campo];
    }
    // Só o suficiente pra ele entender por que um recurso parou de funcionar,
    // sem saber quanto a imobiliária paga nem se está devendo.
    corpo.acessoReduzido = planoEfetivo(tenant) === "gratis" && (tenant.plano || "gratis") !== "gratis";
  }

  res.json(corpo);
});

// Campos que o formulário da imobiliária pode gravar. O resto do tenant —
// estado da assinatura, uso mensal, ids do Stripe — é preservado por cima do
// registro existente.
//
// Antes esta rota REMONTAVA o tenant do zero a partir de uma lista fixa, e todo
// campo fora dela era apagado ao salvar. Isso derrubava `assinaturaStatus` e
// `assinaturaAtrasadaDesde`; como planoEfetivo() libera o plano quando não há
// status ("assinatura anterior à checagem"), salvar os dados da imobiliária
// devolvia acesso a uma conta inadimplente até a próxima reconferência. Partir
// do existente resolve a classe inteira do problema, não só esses dois campos.
const CAMPOS_IMOBILIARIA = [
  "nome", "creci", "cnpj", "email", "endereco", "cidade", "foroPadrao",
  "corPrimaria", "tipoConta",
  // Conta para receber a comissão — entra no contrato, na cláusula de
  // corretagem, pra ninguém precisar passar dado bancário por WhatsApp.
  "pixChave", "bancoNome", "bancoAgencia", "bancoConta", "bancoTipoConta", "bancoTitular",
];

// Cidade e foro não têm padrão: um padrão fixo punha a comarca errada no
// contrato de quem não é dessa cidade. Em branco, o contrato mostra
// "(a confirmar)" e a prévia aponta o que falta preencher.
const PADRAO_IMOBILIARIA = { corPrimaria: "0D1B2A", tipoConta: "imobiliaria" };

app.post("/api/tenant", requireAuth, upload.single("logo"), async (req, res) => {
  // Aqui moram PIX, banco, agência e conta da imobiliária — a conta que entra
  // na cláusula de corretagem de todo contrato de venda. Qualquer corretor da
  // equipe podia trocá-la, o que derruba a própria razão de ela existir: o
  // campo foi criado pra evitar o golpe da conta trocada, e deixá-lo aberto
  // transformava o sistema no caminho mais fácil pro golpe.
  if (req.user.role !== "owner") {
    return res.status(403).json({ error: "Só o dono da conta altera o cadastro da imobiliária." });
  }
  const existing = (await store.getTenant(req.user.tenantId)) || {};
  const branding = { ...existing };

  for (const campo of CAMPOS_IMOBILIARIA) {
    // String vazia é apagamento deliberado (limpar a agência, por exemplo); só
    // campo ausente no envio mantém o valor antigo. Sem essa distinção não dá
    // pra remover um dado bancário errado depois de gravado.
    if (req.body[campo] !== undefined) branding[campo] = String(req.body[campo]).trim();
    else if (branding[campo] === undefined) branding[campo] = PADRAO_IMOBILIARIA[campo] || "";
  }
  if (req.file) branding.logoPath = `/uploads/${req.file.filename}`;
  else if (branding.logoPath === undefined) branding.logoPath = null;

  branding.plano = existing.plano || "gratis";
  branding.usoMensal = existing.usoMensal || {};
  branding.usoIaMensal = existing.usoIaMensal || {};

  await store.setTenant(req.user.tenantId, branding);
  res.json({ ...branding, plano: planoEfetivo(branding), planoContratado: branding.plano, emTeste: emTeste(branding), ehDono: true });
});

// ================= BILLING (Stripe) =================
// Preços vêm do Stripe, não de constante no código — é lá que eles mudam.
// Cache curto porque a tela de conta consulta a cada abertura e preço de plano
// quase nunca muda.
const cachePrecos = new Map();
async function precoStripe(priceId) {
  if (!priceId || !stripe) return null;
  const cacheado = cachePrecos.get(priceId);
  if (cacheado && Date.now() - cacheado.em < 10 * 60 * 1000) return cacheado.valor;
  try {
    const p = await stripe.prices.retrieve(priceId);
    const valor = { centavos: p.unit_amount, moeda: p.currency, intervalo: p.recurring ? p.recurring.interval : null };
    cachePrecos.set(priceId, { valor, em: Date.now() });
    return valor;
  } catch (err) {
    console.error("Falha ao buscar preço no Stripe:", err.message);
    return null;
  }
}

/**
 * Preço de um período pago adiantado.
 *
 * Base: o preço MENSAL do Stripe, multiplicado pelos meses e com o desconto do
 * período. Exceção: havendo um preço anual cadastrado no Stripe, ele vence nos
 * 12 meses — cadastro à mão é decisão explícita e deve prevalecer sobre a
 * conta automática.
 */
async function precoAvistaDoPlano(plano, periodo) {
  if (periodo.meses === MESES_PLANO_ANUAL && plano.stripePriceIdAnual) {
    const anual = await precoStripe(plano.stripePriceIdAnual);
    if (anual && anual.centavos) return { centavos: anual.centavos, moeda: anual.moeda, origem: "stripe" };
  }
  const mensal = await precoStripe(plano.stripePriceId);
  if (!mensal || !mensal.centavos) return null;
  return {
    centavos: precoAvistaCentavos(mensal.centavos, periodo.meses, periodo.desconto),
    cheioCentavos: mensal.centavos * periodo.meses,
    moeda: mensal.moeda,
    origem: "calculado",
  };
}

// A data de renovação mudou de lugar entre versões da API do Stripe: era campo
// da assinatura e passou a viver no item. Lê dos dois.
function fimDoPeriodo(sub) {
  if (sub.current_period_end) return sub.current_period_end;
  const item = sub.items && sub.items.data && sub.items.data[0];
  return item && item.current_period_end ? item.current_period_end : null;
}

app.get("/api/billing/assinatura", requireAuth, async (req, res) => {
  // As rotas que MUDAM o plano já exigiam dono; a que LÊ não exigia nada, e
  // entregava a qualquer corretor da equipe o valor pago, o status e a data da
  // próxima cobrança. Dinheiro da imobiliária não é assunto de quem usa.
  if (req.user.role !== "owner") {
    return res.status(403).json({ error: "Só o dono da conta vê o plano e a cobrança." });
  }
  const tenant = await store.getTenant(req.user.tenantId);
  if (!tenant) return res.status(404).json({ error: "Imobiliária não encontrada" });

  const planoAtual = planoEfetivo(tenant);
  const limites = limitesDoPlano(planoAtual);

  const planos = [];
  for (const id of ["gratis", "autonomo", "imobiliaria"]) {
    const p = PLANOS[id];
    planos.push({
      id,
      nome: p.nome,
      // No teste nenhum plano é "o atual": senão o cartão do Imobiliária
      // esconderia o botão de assinar justamente de quem está testando.
      atual: id === planoAtual && !emTeste(tenant),
      contratosPorMes: p.contratosPorMes === Infinity ? null : p.contratosPorMes,
      maxUsuarios: p.maxUsuarios === Infinity ? null : p.maxUsuarios,
      mensal: await precoStripe(p.stripePriceId),
      anual: await precoStripe(p.stripePriceIdAnual),
      // Opções de pagamento adiantado, já com desconto aplicado e com a
      // economia calculada — a tela só exibe, não faz conta de dinheiro.
      avista: p.stripePriceId
        ? (await Promise.all(PERIODOS_AVISTA.map(async (periodo) => {
            const preco = await precoAvistaDoPlano(p, periodo);
            if (!preco || !preco.centavos) return null;
            return {
              meses: periodo.meses,
              nome: periodo.nome,
              desconto: periodo.desconto,
              centavos: preco.centavos,
              moeda: preco.moeda,
              cheioCentavos: preco.cheioCentavos || null,
              economiaCentavos: preco.cheioCentavos ? preco.cheioCentavos - preco.centavos : null,
            };
          }))).filter(Boolean)
        : [],
    });
  }

  let assinatura = null;
  if (stripe && tenant.stripeSubscriptionId) {
    try {
      const sub = await stripe.subscriptions.retrieve(tenant.stripeSubscriptionId);
      const item = sub.items && sub.items.data && sub.items.data[0];
      const fim = fimDoPeriodo(sub);
      assinatura = {
        status: sub.status,
        cancelaNoFim: !!sub.cancel_at_period_end,
        proximoVencimento: fim ? new Date(fim * 1000).toISOString() : null,
        ciclo: item && item.price && item.price.recurring ? item.price.recurring.interval : null,
        valor: item && item.price ? { centavos: item.price.unit_amount, moeda: item.price.currency } : null,
      };
    } catch (err) {
      // Assinatura pode ter sido apagada no Stripe; a tela segue mostrando o plano.
      console.error("Falha ao consultar assinatura no Stripe:", err.message);
    }
  }

  res.json({
    planoAtual,
    planoNome: limites.nome,
    usoContratosNoMes: contratosUsadosNoMes(tenant),
    limiteContratosPorMes: limites.contratosPorMes === Infinity ? null : limites.contratosPorMes,
    usoIaNoMes: iaUsadaNoMes(tenant),
    limiteIaPorMes: LIMITE_IA_MENSAL,
    ehDono: req.user.role === "owner",
    pagamentoDisponivel: !!stripe,
    testeAte: emTeste(tenant) ? tenant.testeAte : null,
    assinatura,
    // Período pago à vista, quando houver. É o que a tela usa pra mostrar até
    // quando vale e pra avisar que isso NÃO renova sozinho.
    acessoAvulso: tenant.acessoAvulso && tenant.acessoAvulso.ate ? {
      plano: tenant.acessoAvulso.plano,
      ate: tenant.acessoAvulso.ate,
      vigente: !!acessoAvulsoVigente(tenant),
    } : null,
    planos,
  });
});

// Troca de plano de quem JÁ assina. Não pode passar pelo checkout: ele criaria
// uma segunda assinatura e o cliente seria cobrado duas vezes. Aqui a
// assinatura existente é alterada, com o Stripe calculando o proporcional.
app.post("/api/billing/mudar-plano", requireAuth, async (req, res) => {
  if (!stripe) return res.status(503).json({ error: "Pagamento indisponível no momento" });
  if (req.user.role !== "owner") return res.status(403).json({ error: "Só o dono da conta pode alterar o plano" });

  const tenant = await store.getTenant(req.user.tenantId);
  if (!tenant) return res.status(404).json({ error: "Imobiliária não encontrada" });
  if (!tenant.stripeSubscriptionId) {
    return res.status(409).json({ error: "Você ainda não tem assinatura ativa. Use a opção de assinar." });
  }

  const cicloNorm = req.body.ciclo === "anual" ? "anual" : "mensal";
  const priceId = precoDoPlano(req.body.plano, cicloNorm);
  if (!priceId) return res.status(400).json({ error: "Plano inválido" });

  try {
    const sub = await stripe.subscriptions.retrieve(tenant.stripeSubscriptionId);
    const item = sub.items.data[0];
    if (item.price.id === priceId) {
      return res.status(409).json({ error: "Você já está nesse plano e ciclo." });
    }
    await stripe.subscriptions.update(tenant.stripeSubscriptionId, {
      items: [{ id: item.id, price: priceId }],
      proration_behavior: "create_prorations",
      cancel_at_period_end: false,
      metadata: { tenantId: req.user.tenantId, plano: req.body.plano, ciclo: cicloNorm },
    });
    // O webhook também atualiza, mas gravar aqui evita a tela mostrar o plano
    // antigo enquanto o evento não chega.
    await store.setTenant(req.user.tenantId, { ...tenant, plano: req.body.plano });
    res.json({ ok: true, plano: req.body.plano });
  } catch (err) {
    console.error("Erro ao mudar plano no Stripe:", err);
    res.status(500).json({ error: "Não foi possível mudar o plano agora. Tente pelo botão de gerenciar assinatura." });
  }
});

app.post("/api/billing/checkout", requireAuth, async (req, res) => {
  if (!stripe) return res.status(503).json({ error: "Pagamento indisponível no momento" });
  if (req.user.role !== "owner") return res.status(403).json({ error: "Só o dono da conta pode alterar o plano" });

  const { plano: planoId, ciclo } = req.body || {};
  const cicloNorm = ciclo === "anual" ? "anual" : "mensal";
  const priceId = precoDoPlano(planoId, cicloNorm);
  if (!priceId) {
    return res.status(400).json({ error: "Plano inválido para checkout" });
  }

  const tenant = await store.getTenant(req.user.tenantId);
  if (!tenant) return res.status(404).json({ error: "Imobiliária não encontrada" });

  // Quem já assina não pode passar por aqui: o checkout abriria uma segunda
  // assinatura e a cobrança viria dobrada. Troca de plano vai por /mudar-plano.
  if (tenant.stripeSubscriptionId) {
    try {
      const atual = await stripe.subscriptions.retrieve(tenant.stripeSubscriptionId);
      if (["active", "trialing", "past_due", "unpaid"].includes(atual.status)) {
        return res.status(409).json({
          error: "Você já tem uma assinatura ativa. Use 'Minha conta' para trocar de plano — assim não vira cobrança dupla.",
        });
      }
    } catch (err) {
      // Assinatura não existe mais no Stripe: seguir com o checkout é o certo.
      console.error("Assinatura anterior não encontrada, seguindo com checkout:", err.message);
    }
  }

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      // Explícito de propósito. Com métodos automáticos, quem manda é a
      // configuração de métodos do painel — e esta conta tem DUAS chamadas
      // "Default", ambas marcadas como padrão, que discordam sobre boleto.
      // Quando a que vale é a de boleto desligado, a opção some do checkout
      // sem ninguém ter mexido em nada, e o cliente que ia pagar no boleto vai
      // embora. Para assinatura esses dois são o conjunto completo: PIX não
      // entra em `mode: subscription`.
      payment_method_types: ["card", "boleto"],
      line_items: [{ price: priceId, quantity: 1 }],
      customer: tenant.stripeCustomerId || undefined,
      customer_email: tenant.stripeCustomerId ? undefined : req.user.email,
      client_reference_id: req.user.tenantId,
      metadata: { tenantId: req.user.tenantId, plano: planoId, ciclo: cicloNorm },
      subscription_data: { metadata: { tenantId: req.user.tenantId, plano: planoId, ciclo: cicloNorm } },
      success_url: `${req.protocol}://${req.get("host")}/app.html?upgrade=sucesso`,
      cancel_url: `${req.protocol}://${req.get("host")}/app.html?upgrade=cancelado`,
    });
    res.json({ url: session.url });
  } catch (err) {
    console.error("Erro ao criar checkout do Stripe:", err);
    res.status(500).json({ error: "Não foi possível iniciar o pagamento agora" });
  }
});

// Período fechado pago de uma vez. Existe porque PIX não entra em assinatura:
// o Stripe recusa `pix` em `mode: subscription`. Aqui é `mode: payment`, onde
// ele funciona — e o acesso vale por 12 meses sem renovar sozinho.
//
// Os métodos oferecidos saem da configuração do painel do Stripe, não daqui:
// enquanto o PIX estiver desligado lá, esta tela cobra no cartão e passa a
// oferecer PIX no dia em que ele for ligado, sem tocar no código.
app.post("/api/billing/avista", requireAuth, async (req, res) => {
  if (!stripe) return res.status(503).json({ error: "Pagamento indisponível no momento" });
  if (req.user.role !== "owner") return res.status(403).json({ error: "Só o dono da conta pode alterar o plano" });

  const planoId = (req.body || {}).plano;
  const plano = PLANOS[planoId];
  if (!plano || !plano.stripePriceId) {
    return res.status(400).json({ error: "Esse plano não tem pagamento à vista disponível" });
  }
  const periodo = periodoAvista((req.body || {}).meses);
  if (!periodo) {
    return res.status(400).json({ error: "Período inválido para pagamento adiantado" });
  }

  const tenant = await store.getTenant(req.user.tenantId);
  if (!tenant) return res.status(404).json({ error: "Imobiliária não encontrada" });

  // Quem já paga no cartão pagaria duas vezes pelo mesmo período — a menos
  // que esteja MIGRANDO, que é pedido explícito e tem tratamento próprio: a
  // assinatura é cancelada no fim do período já pago, e o período comprado
  // começa a contar de lá, sem sobreposição e sem buraco.
  const querMigrar = !!(req.body || {}).migrar;
  let assinaturaParaMigrar = null;
  if (tenant.stripeSubscriptionId) {
    try {
      const atual = await stripe.subscriptions.retrieve(tenant.stripeSubscriptionId);
      if (["active", "trialing", "past_due", "unpaid"].includes(atual.status)) {
        if (!querMigrar) {
          return res.status(409).json({
            error: "Você já tem uma assinatura no cartão. Cancele em 'Minha conta' antes de pagar adiantado — senão vira cobrança dupla.",
          });
        }
        assinaturaParaMigrar = atual.id;
      }
    } catch (err) {
      console.error("Assinatura anterior não encontrada, seguindo com o à vista:", err.message);
    }
  }

  // O preço-base continua vindo do Stripe — é lá que ele muda. O que o código
  // faz é multiplicar pelos meses e aplicar o desconto, porque `mode: payment`
  // não aceita um price com recorrência de qualquer forma.
  //
  // Se existir um preço anual cadastrado no Stripe, ele vence nos 12 meses:
  // preço cadastrado à mão é decisão explícita e deve mandar no cálculo.
  const preco = await precoAvistaDoPlano(plano, periodo);
  if (!preco || !preco.centavos) {
    return res.status(503).json({ error: "Não foi possível consultar o preço agora. Tente de novo." });
  }

  try {
    const base = `${req.protocol}://${req.get("host")}`;
    const sessao = await stripe.checkout.sessions.create({
      mode: "payment",
      locale: "pt-BR",
      customer: tenant.stripeCustomerId || undefined,
      customer_email: tenant.stripeCustomerId ? undefined : req.user.email,
      client_reference_id: req.user.tenantId,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: preco.moeda,
          unit_amount: preco.centavos,
          product_data: {
            name: `Minutei ${plano.nome} — ${periodo.nome}`,
            description: `Acesso por ${periodo.nome} pago de uma vez. Não renova automaticamente.`,
          },
        },
      }],
      metadata: {
        tenantId: req.user.tenantId,
        planoAvista: planoId,
        meses: String(periodo.meses),
        // Só cancela a assinatura DEPOIS que o pagamento confirmar. Cancelar
        // antes deixaria quem desiste no meio do caminho sem assinatura e sem
        // o período comprado.
        ...(assinaturaParaMigrar ? { migrarDeAssinatura: assinaturaParaMigrar } : {}),
      },
      success_url: `${base}/app.html?avista=sucesso`,
      cancel_url: `${base}/app.html?avista=cancelado`,
    });
    res.json({ url: sessao.url });
  } catch (err) {
    console.error("Erro ao criar checkout à vista:", err.message);
    res.status(500).json({ error: "Não foi possível iniciar o pagamento agora" });
  }
});

app.post("/api/billing/portal", requireAuth, async (req, res) => {
  if (!stripe) return res.status(503).json({ error: "Pagamento indisponível no momento" });
  if (req.user.role !== "owner") return res.status(403).json({ error: "Só o dono da conta pode gerenciar a assinatura" });

  const tenant = await store.getTenant(req.user.tenantId);
  if (!tenant || !tenant.stripeCustomerId) {
    return res.status(400).json({ error: "Nenhuma assinatura ativa encontrada para essa conta" });
  }

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: tenant.stripeCustomerId,
      return_url: `${req.protocol}://${req.get("host")}/app.html`,
    });
    res.json({ url: session.url });
  } catch (err) {
    console.error("Erro ao abrir portal do Stripe:", err);
    res.status(500).json({ error: "Não foi possível abrir o portal de assinatura agora" });
  }
});

// Extrai um resumo do contrato (pro histórico/dashboard) a partir do JSON
// que já foi usado pra montar o documento — não depende do arquivo gerado.
// Monta o branding que o gerador usa (dados da imobiliária + logo em buffer).
function brandingDoTenant(tenant) {
  const branding = { ...tenant };
  if (tenant.logoPath) {
    const logoFile = path.join(UPLOAD_DIR, path.basename(tenant.logoPath));
    if (fs.existsSync(logoFile)) branding.logoBuffer = fs.readFileSync(logoFile);
  }
  return branding;
}

// Nome legível de cada documento — usado na página pública de revisão, onde
// quem lê é o cliente e não conhece os identificadores internos.
const TITULOS_DOC = {
  compra_venda: "Contrato de Compra e Venda",
  locacao_caucao: "Contrato de Locação",
  locacao_fiador: "Contrato de Locação",
  locacao_seguro_fianca: "Contrato de Locação",
  locacao_sem_garantia: "Contrato de Locação",
  ficha_locacao: "Ficha de Locação",
  proposta_compra: "Proposta de Compra",
  proposta_aluguel: "Proposta de Locação",
  ficha_visita: "Ficha de Visita",
  autorizacao_venda: "Autorização de Venda",
  contrato_exclusividade: "Contrato de Exclusividade",
  termo_entrega_chaves: "Termo de Entrega de Chaves",
  distrato_locacao: "Distrato de Locação",
  checklist_documentos: "Checklist de Documentos",
};

// Validade do link de revisão. Passado esse prazo o link para de funcionar e o
// PDF é apagado — o documento definitivo é o que as partes assinam, não o link.
const SHARE_VALIDADE_DIAS = 60;

// Endereço canônico usado nos links que saem do sistema (revisão do cliente).
// Não dá pra confiar só no host da requisição: hoje o domínio sem "www"
// redireciona apenas a raiz, então um link montado sobre "minutei.app.br"
// chegaria no cliente como 404. Com PUBLIC_BASE_URL definido, todo link
// compartilhado nasce no domínio que funciona.
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || "").replace(/\/+$/, "");
function baseUrl(req) {
  return PUBLIC_BASE_URL || `${req.protocol}://${req.get("host")}`;
}

// Um contrato é "o mesmo" quando os dados que o originaram são idênticos.
// Serve pra reconhecer regeração (mesmo documento, outro formato) e não cobrar
// cota de novo por isso.
const JANELA_REGERACAO_MS = 24 * 60 * 60 * 1000;
function hashDados(dados) {
  return crypto.createHash("sha256").update(JSON.stringify(dados)).digest("hex").slice(0, 32);
}

// ---- Identificação de quem abre o link de revisão ----
const soDigitos = (s) => String(s || "").replace(/\D/g, "");

// Valida os dígitos verificadores. Serve pra barrar erro de digitação e
// preenchimento aleatório — não prova identidade, só que o número é bem formado.
function cpfValido(cpf) {
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const dv = (base, pesoInicial) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (pesoInicial - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(cpf.slice(0, 9), 10) === Number(cpf[9]) && dv(cpf.slice(0, 10), 11) === Number(cpf[10]);
}

function cnpjValido(cnpj) {
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;
  const dv = (base) => {
    let peso = base.length - 7, soma = 0;
    for (let i = 0; i < base.length; i++) {
      soma += Number(base[i]) * peso--;
      if (peso < 2) peso = 9;
    }
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(cnpj.slice(0, 12)) === Number(cnpj[12]) && dv(cnpj.slice(0, 13)) === Number(cnpj[13]);
}

const documentoValido = (d) => (d.length === 14 ? cnpjValido(d) : cpfValido(d));

// Guardamos só o hash do CPF/CNPJ das partes do contrato, nunca o número. Serve
// pra dizer ao corretor se quem abriu o link é mesmo uma das partes, sem
// persistir documento de ninguém.
const hashDocumento = (d) => crypto.createHash("sha256").update(soDigitos(d)).digest("hex");

// Monta a lista de partes (rótulo + hash do documento) a partir dos dados do
// contrato, pra permitir a conferência na hora que alguém se identifica.
function partesDoContrato(dados) {
  const grupos = [
    ["locadores", "Locador(a)"], ["locatarios", "Locatário(a)"], ["fiadores", "Fiador(a)"],
    ["vendedores", "Vendedor(a)"], ["compradores", "Comprador(a)"], ["anuentes", "Anuente"],
  ];
  const partes = [];
  for (const [chave, rotulo] of grupos) {
    for (const p of (dados[chave] || [])) {
      const doc = soDigitos(p.cpf || p.cnpj);
      if (doc) partes.push({ rotulo, nome: p.nome || "", hash: hashDocumento(doc) });
    }
  }
  return partes;
}

function resumoContrato(dados) {
  const isLocacao = dados.tipo === "locacao_caucao" || dados.tipo === "locacao_fiador"
    || dados.tipo === "locacao_seguro_fianca" || dados.tipo === "locacao_sem_garantia";
  let valor = 0;
  let comissaoValor = 0;
  if (isLocacao) {
    valor = Number((dados.aluguel && dados.aluguel.valor) || 0);
  } else {
    const parcelas = (dados.pagamento && dados.pagamento.parcelas) || [];
    valor = Number((dados.valor && dados.valor.total) || parcelas.reduce((a, p) => a + Number(p.valor || 0), 0));
    const percentual = Number((dados.corretagem && dados.corretagem.percentual) || 5);
    comissaoValor = (dados.corretagem && dados.corretagem.valor !== undefined)
      ? Number(dados.corretagem.valor)
      : valor * (percentual / 100);
  }
  return {
    tipo: dados.tipo || "compra_venda",
    data: dados.data || null,
    endereco: (dados.imovel && dados.imovel.endereco) || "",
    bairro: (dados.imovel && dados.imovel.bairro) || "",
    tipoUso: (dados.imovel && dados.imovel.tipoUso) || dados.uso || "residencial",
    // Qual garantia foi usada. Não é dado pessoal, então pode ir em listagem —
    // e é o que permite a lista distinguir "Locação (Caução)" de "Locação (Sem
    // garantia)", que compartilham o mesmo `tipo`.
    garantiaTipo: dados.garantiaTipo || null,
    valor,
    comissaoValor,
    hash: hashDados(dados),
    // Payload completo que originou o contrato. Guardar isso é o que permite
    // reabrir e reeditar o documento depois — inclui dados pessoais das partes
    // (CPF/RG), então nunca vai em listagem: só sai pelas rotas que pedem um
    // contrato específico, e some quando o contrato é excluído no painel.
    dados,
  };
}

// ================= GERAÇÃO DE CONTRATO =================
// Prévia ao vivo do formulário de contrato. Gera o mesmo .docx do download e
// devolve em HTML: o corretor confere o texto real, com a concordância e as
// cláusulas condicionais já aplicadas, antes de gastar a cota do mês.
// Não grava nada, não entra no dashboard e não consome cota.
const previaLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 300, // ~1 por segundo de digitação contínua; o app espera a pessoa parar
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Muitas atualizações seguidas da prévia. Aguarde um instante." },
});
const TIPOS_COM_PREVIA = new Set(["compra_venda", "locacao_caucao", "locacao_fiador", "locacao_seguro_fianca", "locacao_sem_garantia"]);

app.post("/api/previa", requireAuth, previaLimiter, async (req, res) => {
  try {
    const { dados } = req.body || {};
    if (!dados || !TIPOS_COM_PREVIA.has(dados.tipo)) return res.status(400).json({ error: "Tipo de contrato sem prévia." });
    const tenant = await store.getTenant(req.user.tenantId);
    if (!tenant) return res.status(404).json({ error: "Imobiliária não encontrada" });

    // A prévia mostra o contrato inteiro. No plano Grátis com a cota do mês
    // usada, ela viraria um jeito de copiar o texto sem gerar — então para
    // junto com a geração.
    const plano = planoEfetivo(tenant);
    const limites = limitesDoPlano(plano);
    if (contratosUsadosNoMes(tenant) >= limites.contratosPorMes) {
      return res.status(402).json({ error: `A prévia volta junto com a cota de contratos do seu plano (${limites.nome}).` });
    }
    const payload = { ...dados };
    if (plano === "gratis" && payload.layout !== "padrao") payload.layout = "padrao";

    const buffer = await gerarContrato(payload, brandingDoTenant(tenant));
    const { html, pendencias } = await docxParaHtml(buffer);
    res.json({ html, pendencias, layout: payload.layout || "padrao" });
  } catch (err) {
    console.error("Falha na prévia:", err.message);
    res.status(500).json({ error: "Não foi possível montar a prévia agora." });
  }
});

app.post("/api/gerar", requireAuth, async (req, res) => {
  try {
    const { dados, formato, destinatario } = req.body;
    if (!dados) return res.status(400).json({ error: "dados são obrigatórios" });

    // Rateio da corretagem que passa de 100% produziria um contrato assinado
    // prometendo mais comissão do que existe — uma dívida que o vendedor nunca
    // aceitou. Recusar é melhor que gerar o documento errado, e a checagem fica
    // aqui e não só no formulário porque é o servidor que emite o documento.
    const parceirosCorret = (dados.corretagem && dados.corretagem.parceiros) || [];
    if (parceirosCorret.length) {
      const soma = parceirosCorret.reduce((a, x) => a + (Number(x && x.percentual) || 0), 0);
      if (soma > 100.0001) {
        return res.status(400).json({ error: `A soma das participações dos parceiros é ${String(Math.round(soma * 100) / 100).replace(".", ",")}% da comissão, acima de 100%. Ajuste as porcentagens antes de gerar.` });
      }
      const invalido = parceirosCorret.find(x => x && String(x.nome || "").trim() && !(Number(x.percentual) > 0));
      if (invalido) {
        return res.status(400).json({ error: `Informe a participação de ${String(invalido.nome).trim()} na comissão (maior que zero).` });
      }
    }
    // "link" gera o mesmo documento, mas em vez de devolver o arquivo guarda o
    // PDF e devolve uma URL pública de revisão. Consome a cota igual às outras
    // saídas — é o mesmo contrato, só entregue de outro jeito.
    const querLink = formato === "link";
    const querPdf = formato === "pdf" || querLink;
    let tenant = await store.getTenant(req.user.tenantId);
    if (!tenant) return res.status(404).json({ error: "Imobiliária não encontrada" });
    // Gerar contrato é a ação que o plano paga libera: reconfere a assinatura
    // aqui também, não só quando o app carrega.
    tenant = await assinaturaAtualizada(req.user.tenantId, tenant);

    // Documentos auxiliares (fichas, propostas, autorizações) são mais leves,
    // liberados em todos os planos: não consomem a cota mensal de contratos
    // nem entram no dashboard de contratos.
    const DOCS_AUXILIARES = {
      ficha_locacao: "Ficha-de-Locacao",
      proposta_compra: "Proposta-de-Compra",
      proposta_aluguel: "Proposta-de-Locacao",
      ficha_visita: "Ficha-de-Visita",
      autorizacao_venda: "Autorizacao-de-Venda",
      contrato_exclusividade: "Contrato-de-Exclusividade",
      termo_entrega_chaves: "Termo-de-Entrega-de-Chaves",
      distrato_locacao: "Distrato-de-Locacao",
      checklist_documentos: "Checklist-de-Documentos",
    };
    const ehAuxiliar = !!DOCS_AUXILIARES[dados.tipo];

    // Regeração do MESMO documento (outro formato, ou link de revisão depois do
    // download) não é contrato novo: não passa pela cota nem duplica o
    // histórico. Sem isso, quem baixa o PDF e depois manda pro cliente revisar
    // pagaria dois contratos pelo mesmo negócio — e no plano Grátis, que
    // permite um por mês, o segundo clique simplesmente não funcionaria.
    const jaGerado = ehAuxiliar
      ? null
      : await store.findRecentContractByHash(
          req.user.tenantId,
          hashDados(dados),
          new Date(Date.now() - JANELA_REGERACAO_MS)
        ).catch(() => null);

    const limites = limitesDoPlano(planoEfetivo(tenant));
    if (!ehAuxiliar && !jaGerado) {
      const usados = contratosUsadosNoMes(tenant);
      if (usados >= limites.contratosPorMes) {
        return res.status(402).json({
          error: `Seu plano (${limites.nome}) permite ${limites.contratosPorMes} contrato(s) por mês e você já usou todos. Faça upgrade para continuar gerando.`,
        });
      }
    }

    const LAYOUTS_PAGOS = new Set(["profissional", "elegante"]);
    if (planoEfetivo(tenant) === "gratis" && LAYOUTS_PAGOS.has(dados.layout)) {
      return res.status(402).json({
        error: `O layout "${dados.layout === "profissional" ? "Profissional" : "Elegante"}" é exclusivo dos planos pagos. Faça upgrade para usar esse visual.`,
      });
    }

    const branding = brandingDoTenant(tenant);

    let buffer = await gerarContrato(dados, branding);

    // O texto sai do .docx, antes de ele virar PDF. É o que alimenta o robô de
    // perguntas na página de revisão: as dúvidas do cliente são sobre a
    // redação das cláusulas, que não está nos campos do formulário.
    let textoContrato = "";
    if (querLink) {
      try {
        textoContrato = await extrairTextoDocx(buffer);
      } catch (err) {
        console.error("Falha ao extrair texto do contrato:", err.message);
      }
    }
    const prefixo = DOCS_AUXILIARES[dados.tipo] || `Contrato_${(dados.tipo || "contrato").replace(/_/g, "-")}`;
    const nomeBase = `${prefixo}_${(dados.imovel && dados.imovel.endereco || "").slice(0, 20).replace(/[^a-zA-Z0-9]+/g, "")}` || "documento";

    if (querPdf) {
      try {
        buffer = await convertDocxToPdf(buffer);
      } catch (err) {
        console.error("Falha ao converter para PDF:", err);
        return res.status(502).json({
          error: querLink
            ? "Não foi possível preparar o link de revisão agora. Tente novamente ou baixe em .docx."
            : "Não foi possível gerar o PDF agora. Tente novamente ou baixe em .docx.",
        });
      }
      if (!querLink) {
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${nomeBase}.pdf"`);
      }
    } else {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", `attachment; filename="${nomeBase}.docx"`);
    }

    // Só conta a cota e salva o histórico depois que o documento final está
    // pronto pra entrega. Documentos auxiliares não contam cota nem histórico.
    const contratoId = jaGerado || nanoid(12);
    if (!ehAuxiliar && !jaGerado) {
      const mes = mesAtual();
      const usoMensal = { ...(tenant.usoMensal || {}) };
      usoMensal[mes] = (usoMensal[mes] || 0) + 1;
      store.setTenant(req.user.tenantId, { ...tenant, usoMensal }).catch(err => console.error("Falha ao registrar uso do contrato:", err));
      store.addContract(contratoId, req.user.tenantId, resumoContrato(dados)).catch(err => console.error("Falha ao salvar histórico do contrato:", err));
    }

    if (querLink) {
      const token = nanoid(24);
      const expiraEm = new Date(Date.now() + SHARE_VALIDADE_DIAS * 24 * 60 * 60 * 1000);
      await store.addShare(token, req.user.tenantId, {
        titulo: TITULOS_DOC[dados.tipo] || "Documento",
        endereco: (dados.imovel && dados.imovel.endereco) || "",
        imobiliaria: tenant.nome || "",
        destinatario: String(destinatario || "").trim().slice(0, 120),
        contratoId: ehAuxiliar ? null : contratoId,
        partes: partesDoContrato(dados),
        acessos: [],
        situacao: "em_revisao",
        situacaoManual: false,
        observacao: "",
        // Texto usado só pra responder perguntas do cliente sobre este
        // documento. Nunca sai em listagem e some junto com o link.
        texto: textoContrato,
        perguntas: [],
        status: "pendente",
        comentario: "",
        respondidoEm: null,
        respondidoPor: null,
      }, buffer, expiraEm);
      return res.json({
        token,
        url: `${baseUrl(req)}/r/${token}`,
        expiraEm: expiraEm.toISOString(),
      });
    }

    res.send(buffer);
  } catch (err) {
    console.error(err);
    // Não expõe detalhes internos do erro ao cliente em produção.
    res.status(500).json({ error: IS_PROD ? "Não foi possível gerar o contrato agora. Tente novamente." : err.message });
  }
});

// ================= AJUDANTE IA DE CLÁUSULAS =================
// Mensagem única quando a conta atinge o teto mensal de IA.
const ERRO_LIMITE_IA = `Você atingiu o limite de ${LIMITE_IA_MENSAL} usos de IA neste mês (extração de CNH/RG + Ajudante de cláusulas, somados). O contador zera no início do próximo mês.`;

// Registra +1 no contador mensal de IA da conta. Só é chamado DEPOIS que a
// chamada à IA teve sucesso, para não descontar cota em falhas de rede/parsing.
async function registrarUsoIa(tenantId, tenant) {
  const mes = mesAtual();
  const usoIaMensal = { ...(tenant.usoIaMensal || {}) };
  usoIaMensal[mes] = (usoIaMensal[mes] || 0) + 1;
  await store.setTenant(tenantId, { ...tenant, usoIaMensal });
}

app.post("/api/ia/clausula", requireAuth, async (req, res) => {
  try {
    const tenant = await store.getTenant(req.user.tenantId);
    if (!tenant || planoEfetivo(tenant) === "gratis") {
      return res.status(402).json({ error: "O Assistente de IA de cláusulas é exclusivo dos planos pagos. Faça upgrade para usar essa ferramenta." });
    }
    if (iaUsadaNoMes(tenant) >= LIMITE_IA_MENSAL) {
      return res.status(429).json({ error: ERRO_LIMITE_IA });
    }
    const { tipoContrato, clausulaAtual, pedido } = req.body || {};
    const resultado = await ai.avaliarClausula({ tipoContrato, clausulaAtual, pedido });
    await registrarUsoIa(req.user.tenantId, tenant);
    res.json(resultado);
  } catch (err) {
    const indisponivel = /indispon[íi]vel/i.test(err.message || "");
    res.status(indisponivel ? 503 : 400).json({ error: err.message });
  }
});

app.post("/api/ia/extrair-documento", requireAuth, uploadDocumento.single("documento"), async (req, res) => {
  try {
    const tenant = await store.getTenant(req.user.tenantId);
    if (!tenant || planoEfetivo(tenant) === "gratis") {
      return res.status(402).json({ error: "O preenchimento automático por CNH/RG é exclusivo dos planos pagos. Faça upgrade para usar essa ferramenta." });
    }
    if (iaUsadaNoMes(tenant) >= LIMITE_IA_MENSAL) {
      return res.status(429).json({ error: ERRO_LIMITE_IA });
    }
    if (!req.file) return res.status(400).json({ error: "Envie um arquivo (PDF, JPG ou PNG)." });
    // "cnpj" lê o Cartão CNPJ (empresa); qualquer outro valor lê CNH/RG (pessoa física).
    const resultado = String(req.body.tipoDocumento || "") === "cnpj"
      ? await ai.extrairDadosCnpj(req.file.buffer, req.file.mimetype)
      : await ai.extrairDadosDocumento(req.file.buffer, req.file.mimetype);
    await registrarUsoIa(req.user.tenantId, tenant);
    res.json(resultado);
  } catch (err) {
    const indisponivel = /indispon[íi]vel/i.test(err.message || "");
    res.status(indisponivel ? 503 : 400).json({ error: err.message });
  }
});

// ================= DASHBOARD =================
app.get("/api/dashboard", requireAuth, async (req, res) => {
  const contratos = await store.getContractsByTenant(req.user.tenantId);

  // Em que pé está cada contrato. A situação vive no link de revisão, então
  // contrato que foi mandado por WhatsApp em .pdf não tem link e não tem
  // situação — e é exatamente esse que some do acompanhamento hoje. Em vez de
  // escondê-lo, ele aparece como "não enviado para revisão", que é a verdade.
  const shares = await store.getSharesByTenant(req.user.tenantId);
  const porContrato = {};
  for (const sh of shares) {
    if (!sh.contratoId) continue;
    const atual = porContrato[sh.contratoId];
    // Mais de um link pro mesmo contrato: vale o mais recente.
    if (!atual || new Date(sh.criadoEm) > new Date(atual.criadoEm)) {
      porContrato[sh.contratoId] = {
        criadoEm: sh.criadoEm,
        situacao: sh.situacao || "em_revisao",
        token: sh.id,
        partes: andamentoDasPartes(sh),
      };
    }
  }

  const vendas = contratos.filter(c => c.tipo === "compra_venda" && c.valor > 0);
  const locacoes = contratos.filter(c => c.tipo !== "compra_venda" && c.valor > 0);
  const comercial = contratos.filter(c => c.tipoUso === "comercial").length;
  const residencial = contratos.filter(c => c.tipoUso !== "comercial").length;

  const media = (arr, campo) => arr.length ? arr.reduce((a, c) => a + Number(c[campo] || 0), 0) / arr.length : 0;
  const soma = (arr, campo) => arr.reduce((a, c) => a + Number(c[campo] || 0), 0);

  const bairros = {};
  contratos.forEach(c => {
    const b = (c.bairro || "").trim();
    if (!b) return;
    bairros[b] = (bairros[b] || 0) + 1;
  });
  const bairroRanking = Object.entries(bairros)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([bairro, total]) => ({ bairro, total }));

  const hoje = new Date();
  const mesAtualStr = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
  const mesPassado = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1);
  const mesPassadoStr = `${mesPassado.getFullYear()}-${String(mesPassado.getMonth() + 1).padStart(2, "0")}`;
  const contarNoMes = (mesStr) => contratos.filter(c => c.criadoEm && String(c.criadoEm).slice(0, 7) === mesStr).length;

  // Série dos últimos 12 meses, sempre com os 12 meses presentes — inclusive os
  // zerados. Montar a série só com os meses que tiveram contrato produziria um
  // gráfico que esconde justamente o que interessa ver: o mês em que não saiu
  // nada. Vem do `criadoEm`, que todo contrato tem; `data` é a data que o
  // corretor digitou no documento e pode ser retroativa.
  const serieMensal = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    const chave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const doMes = contratos.filter(c => c.criadoEm && String(c.criadoEm).slice(0, 7) === chave);
    serieMensal.push({
      mes: chave,
      vendas: doMes.filter(c => c.tipo === "compra_venda").length,
      locacoes: doMes.filter(c => c.tipo !== "compra_venda").length,
      comissao: doMes.reduce((a, c) => a + Number(c.comissaoValor || 0), 0),
    });
  }

  res.json({
    totalContratos: contratos.length,
    porTipo: {
      compra_venda: contratos.filter(c => c.tipo === "compra_venda").length,
      locacao_caucao: contratos.filter(c => c.tipo === "locacao_caucao").length,
      locacao_seguro_fianca: contratos.filter(c => c.tipo === "locacao_seguro_fianca").length,
      locacao_sem_garantia: contratos.filter(c => c.tipo === "locacao_sem_garantia").length,
      locacao_fiador: contratos.filter(c => c.tipo === "locacao_fiador").length,
    },
    valorMedioVenda: media(vendas, "valor"),
    ticketMedioLocacao: media(locacoes, "valor"),
    comissaoTotalRecebida: soma(vendas, "comissaoValor"),
    comercialVsResidencial: { comercial, residencial },
    bairroRanking,
    contratosEsteMes: contarNoMes(mesAtualStr),
    contratosMesPassado: contarNoMes(mesPassadoStr),
    serieMensal,
    // Quantos contratos estão em cada etapa — o número que responde "quantos
    // estão parados esperando alguém".
    porSituacao: contratos.reduce((acc, c) => {
      const chave = (porContrato[c.id] && porContrato[c.id].situacao) || "sem_link";
      acc[chave] = (acc[chave] || 0) + 1;
      return acc;
    }, {}),
    ultimosContratos: contratos.slice(0, 10).map(c => ({
      id: c.id, tipo: c.tipo, garantiaTipo: c.garantiaTipo || null, endereco: c.endereco, bairro: c.bairro, valor: c.valor, data: c.data, criadoEm: c.criadoEm,
      // null = nunca foi mandado pra revisão.
      acompanhamento: porContrato[c.id] || null,
      // Só os gerados depois da mudança guardam os dados e podem ser reabertos.
      // Nunca mandamos o payload em si aqui — ele tem CPF/RG das partes.
      temDados: !!c.dados,
    })),
  });
});

// Devolve o payload original pra reabrir o formulário preenchido e editar.
// Esta é a única rota que expõe dados pessoais das partes (CPF/RG), então é
// sempre pelo id do contrato e com o dono conferido pelo store.
app.get("/api/dashboard/contratos/:id/dados", requireAuth, async (req, res) => {
  const contrato = await store.getContract(req.params.id, req.user.tenantId);
  if (!contrato) return res.status(404).json({ error: "Contrato não encontrado" });
  if (!contrato.dados) {
    return res.status(409).json({
      error: "Este contrato foi gerado antes de o sistema passar a guardar os dados, então não dá para editar. Gere um novo.",
    });
  }
  res.json({ id: contrato.id, criadoEm: contrato.criadoEm, dados: rubricasDoSalvo(contrato.dados, contrato.criadoEm) });
});

// Reabre um contrato do histórico. Em vez de guardar o arquivo, guardamos os
// dados que o originaram e regeramos aqui: ocupa menos, sai sempre no template
// atual e é o mesmo dado que a edição usa. Não consome cota — o contrato já foi
// contado quando foi criado.
app.get("/api/dashboard/contratos/:id/documento", requireAuth, async (req, res) => {
  try {
    const contrato = await store.getContract(req.params.id, req.user.tenantId);
    if (!contrato) return res.status(404).json({ error: "Contrato não encontrado" });
    if (!contrato.dados) {
      return res.status(409).json({
        error: "Este contrato foi gerado antes de o sistema passar a guardar os dados, então não dá para reabrir. Contratos gerados de agora em diante ficam disponíveis aqui.",
      });
    }

    const tenant = await store.getTenant(req.user.tenantId);
    if (!tenant) return res.status(404).json({ error: "Imobiliária não encontrada" });

    let buffer = await gerarContrato(rubricasDoSalvo(contrato.dados, contrato.criadoEm), brandingDoTenant(tenant));
    const querPdf = req.query.formato === "pdf";
    // Content-Disposition não aceita acento: "Contrato de Locação" viraria
    // "Contrato de Loca??o" no nome do arquivo baixado.
    const semAcento = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "");
    const titulo = semAcento(TITULOS_DOC[contrato.tipo] || "Documento").replace(/[^a-zA-Z0-9]+/g, "-");
    const endereco = semAcento(contrato.endereco).slice(0, 20).replace(/[^a-zA-Z0-9]+/g, "");
    const nomeBase = endereco ? `${titulo}_${endereco}` : titulo;

    if (querPdf) {
      try {
        buffer = await convertDocxToPdf(buffer);
      } catch (err) {
        console.error("Falha ao converter para PDF:", err);
        return res.status(502).json({ error: "Não foi possível gerar o PDF agora. Tente baixar em .docx." });
      }
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${nomeBase}.pdf"`);
    } else {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      res.setHeader("Content-Disposition", `attachment; filename="${nomeBase}.docx"`);
    }
    res.send(buffer);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: IS_PROD ? "Não foi possível reabrir o contrato agora." : err.message });
  }
});

app.delete("/api/dashboard/contratos/:id", requireAuth, async (req, res) => {
  const contrato = await store.getContract(req.params.id, req.user.tenantId);
  if (!contrato) return res.status(404).json({ error: "Contrato não encontrado" });

  await store.deleteContract(req.params.id, req.user.tenantId);

  // Devolve a cota do mês em que o contrato foi gerado, já que ele deixou de existir.
  const tenant = await store.getTenant(req.user.tenantId);
  if (tenant && contrato.criadoEm) {
    const mes = String(contrato.criadoEm).slice(0, 7);
    const usoMensal = { ...(tenant.usoMensal || {}) };
    if (usoMensal[mes]) {
      usoMensal[mes] = Math.max(0, usoMensal[mes] - 1);
      await store.setTenant(req.user.tenantId, { ...tenant, usoMensal });
    }
  }

  res.json({ ok: true });
});

// ================= REVISÃO POR LINK PÚBLICO =================
// O corretor gera o documento com formato "link" e manda a URL pro cliente
// (normalmente por WhatsApp). O cliente abre no navegador, lê o PDF e responde
// aprovando ou pedindo ajuste. Não há login do lado do cliente: o segredo é o
// próprio token, por isso ele é longo e o link expira.

// Quem responde é o cliente, sem conta e sem sessão — limita por IP pra que o
// endereço do link não vire alvo de força bruta ou de flood de respostas.
const revisaoLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Muitas requisições. Aguarde alguns minutos e tente novamente." },
});

// Teto de perguntas por link. O endereço é público e quem paga a IA é a conta
// do corretor: sem isso, um cliente curioso esvaziaria a cota mensal dele.
const LIMITE_PERGUNTAS_POR_LINK = 10;

// Situação do negócio, controlada pelo corretor. É diferente do "status", que
// é a resposta do cliente (pendente/aprovado/ajuste) e vem da própria página de
// revisão. Separar os dois evita um sobrescrever o outro: o cliente aprovar não
// significa que já assinou, e o corretor marcar "assinado" não apaga o registro
// de que o cliente havia pedido ajuste.
const SITUACOES = ["em_revisao", "em_correcao", "aguardando_assinatura", "assinado", "perdido"];

// Quando o cliente responde, a situação anda sozinha — mas só enquanto o
// corretor não tiver mexido nela. Depois disso ela é dele, e o sistema não
// desfaz o que ele marcou.
function situacaoAposResposta(share, respostas) {
  if (share.situacaoManual) return null;

  // A regra olha o conjunto, não a última resposta. Antes, o fiador aprovando
  // depois de o locatário pedir ajuste mandava o contrato pra "aguardando
  // assinatura" — com um pedido de correção em aberto.
  if (respostas.some(r => r.acao === "ajuste")) return "em_correcao";

  const partes = (share.partes || []).length;
  // Sem partes cadastradas não há placar: vale a resposta que veio.
  if (!partes) return "aguardando_assinatura";

  const responderam = new Set(respostas.map(r => r.quem)).size;
  // Faltando alguém, o documento segue em revisão: dizer "aguardando
  // assinatura" com duas partes ainda sem ler é promessa que não se cumpre.
  return responderam >= partes ? "aguardando_assinatura" : "em_revisao";
}

app.get("/r/:token", revisaoLimiter, (req, res) => {
  res.sendFile(path.join(__dirname, "public", "revisao.html"));
});

// Dados que a página de revisão mostra. Devolve só o que o cliente precisa ver
// — nada da conta do corretor além do nome que assina o documento.
app.get("/api/revisao/:token", revisaoLimiter, async (req, res) => {
  const share = await store.getShare(req.params.token);
  if (!share) return res.status(404).json({ error: "Este link não existe mais ou expirou." });
  const acesso = acessoValido(share, req.query.acesso);
  res.json({
    titulo: share.titulo,
    imobiliaria: share.imobiliaria,
    status: share.status,
    criadoEm: share.criadoEm,
    expiraEm: share.expiraEm,
    identificado: !!acesso,
    identificadoComo: acesso ? { nome: acesso.nome, confere: acesso.confere, parte: acesso.parteRotulo } : null,
    // Endereço do imóvel, comentário e autoria da resposta só depois da
    // identificação — antes disso a página mostra apenas o necessário pra
    // pessoa entender o que está sendo pedido.
    endereco: acesso ? share.endereco : null,
    destinatario: acesso ? share.destinatario : null,
    comentario: acesso ? share.comentario : null,
    respondidoEm: acesso ? share.respondidoEm : null,
    respondidoPor: acesso ? share.respondidoPor : null,
    assistente: acesso && ai.disponivel && !!share.texto,
    perguntas: acesso ? (share.perguntas || []).map(p => ({ pergunta: p.pergunta, resposta: p.resposta, por: p.por, em: p.em })) : [],
    perguntasRestantes: acesso ? Math.max(0, LIMITE_PERGUNTAS_POR_LINK - (share.perguntas || []).length) : 0,
  });
});

// Quem abre o link se identifica antes de ver o documento. Isso não restringe
// o acesso — quem tem o endereço pode digitar qualquer nome —, mas registra
// quem leu e quem aprovou, e confere o documento informado contra as partes do
// contrato pra que o corretor saiba se foi mesmo o locatário que respondeu.
app.post("/api/revisao/:token/identificar", revisaoLimiter, async (req, res) => {
  const share = await store.getShare(req.params.token);
  if (!share) return res.status(404).json({ error: "Este link não existe mais ou expirou." });

  const nome = String(req.body.nome || "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (nome.length < 3 || !nome.includes(" ")) {
    return res.status(400).json({ error: "Informe seu nome completo." });
  }
  const doc = soDigitos(req.body.documento);
  if (!documentoValido(doc)) {
    return res.status(400).json({ error: "CPF ou CNPJ inválido. Confira os números." });
  }

  const hash = hashDocumento(doc);
  const parte = (share.partes || []).find(p => p.hash === hash) || null;

  // Só dá pra conferir contra o que existe. Quando nenhuma das partes do
  // contrato teve CPF/CNPJ preenchido, `partes` vem vazia e não há com o que
  // comparar — aí o link volta a valer por si, como antes. Travar nesse caso
  // trancaria o cliente fora do próprio contrato por um campo que o corretor
  // deixou em branco.
  const podeConferir = (share.partes || []).length > 0;
  const autorizado = !podeConferir || !!parte;

  const acesso = {
    id: nanoid(10),
    nome,
    // Guarda só os últimos dígitos pra identificar sem manter o documento
    // inteiro; a conferência de verdade é pelo hash, acima.
    documentoFinal: doc.slice(-4),
    ehCpf: doc.length === 11,
    parteRotulo: parte ? parte.rotulo : null,
    parteNome: parte ? parte.nome : null,
    // O hash identifica a parte sem ambiguidade — dois locadores podem ter o
    // mesmo rótulo, e comparar por nome quebra com um acento diferente.
    parteHash: parte ? parte.hash : null,
    confere: !!parte,
    autorizado,
    em: new Date().toISOString(),
  };
  // A tentativa recusada também fica registrada, de propósito: é assim que o
  // corretor enxerga que alguém tentou abrir o contrato com um documento que
  // não é de nenhuma das partes.
  const acessos = [...(share.acessos || []), acesso].slice(-30);
  await store.updateShareMeta(req.params.token, { acessos });

  if (!autorizado) {
    return res.status(403).json({
      error: "Esses dados não conferem com nenhuma das partes do contrato. Confira o CPF/CNPJ digitado, ou fale com quem enviou o link.",
    });
  }

  res.json({ acesso: acesso.id, nome: acesso.nome, confere: acesso.confere, parte: acesso.parteRotulo });
});

// Confere se o portador do link já se identificou E se a identificação foi
// aceita. Ponto único de controle: as três rotas que entregam o documento,
// recebem a resposta e respondem dúvidas passam todas por aqui.
//
// Antes esta função só perguntava se a identificação existia, nunca se ela
// batia — então qualquer CPF válido em formato abria o PDF com CPF, RG e
// endereço das duas partes.
function acessoValido(share, id) {
  if (!id) return null;
  const acesso = (share.acessos || []).find(a => a.id === id);
  if (!acesso) return null;
  // `autorizado` ausente é acesso criado antes desta checagem existir: quem
  // está no meio de uma revisão não pode ser expulso por causa do deploy.
  return acesso.autorizado === false ? null : acesso;
}

app.get("/api/revisao/:token/documento.pdf", revisaoLimiter, async (req, res) => {
  const share = await store.getShare(req.params.token);
  if (!share) return res.status(404).send("Este link não existe mais ou expirou.");
  if (!acessoValido(share, req.query.acesso)) {
    return res.status(403).send("Identifique-se para abrir o documento.");
  }
  const pdf = await store.getSharePdf(req.params.token);
  if (!pdf) return res.status(404).send("Documento indisponível.");
  res.setHeader("Content-Type", "application/pdf");
  // inline: o cliente lê na própria aba; o navegador ainda oferece baixar.
  res.setHeader("Content-Disposition", `inline; filename="${share.titulo.replace(/[^\w]+/g, "-")}.pdf"`);
  res.send(pdf);
});

app.post("/api/revisao/:token/resposta", revisaoLimiter, async (req, res) => {
  const share = await store.getShare(req.params.token);
  if (!share) return res.status(404).json({ error: "Este link não existe mais ou expirou." });
  const acesso = acessoValido(share, req.body.acesso);
  if (!acesso) return res.status(403).json({ error: "Identifique-se para responder." });

  // A trava era por DOCUMENTO: assim que uma parte respondia, o `status` saía
  // de "pendente" e todas as outras levavam 409. Quem respondia primeiro
  // fechava a porta — o locatário não conseguia pedir ajuste depois de o
  // locador aprovar, e ninguém via por quê.
  //
  // Agora é por PARTE. Cada uma responde a sua; responder de novo substitui a
  // própria resposta, que é mudar de ideia, e não mexe na dos outros.
  // Documento antigo, de antes das respostas por parte: mantém a trava velha,
  // senão a resposta única que existe lá seria sobrescrita sem registro.
  const modeloAntigo = !share.respostas && share.status !== "pendente";
  if (modeloAntigo) {
    return res.status(409).json({ error: "Este documento já foi respondido." });
  }

  const acao = String(req.body.acao || "");
  if (acao !== "aprovar" && acao !== "ajuste") {
    return res.status(400).json({ error: "Ação inválida." });
  }
  const comentario = String(req.body.comentario || "").trim().slice(0, 2000);
  if (acao === "ajuste" && !comentario) {
    return res.status(400).json({ error: "Descreva o que precisa ser ajustado." });
  }
  const agora = new Date().toISOString();

  // Uma resposta POR PARTE. Antes havia só um campo, sobrescrito: o locador
  // aprovava, o locatário respondia depois e a aprovação do primeiro sumia —
  // não dava pra saber quem já tinha analisado e quem faltava.
  //
  // A mesma parte respondendo de novo substitui a resposta dela, não a dos
  // outros: é mudança de opinião, não resposta nova.
  const quem = acesso.parteHash || `anonimo:${acesso.id}`;
  const respostas = [...(share.respostas || []).filter(r => r.quem !== quem), {
    quem,
    parteRotulo: acesso.parteRotulo,
    nome: acesso.nome,
    documentoFinal: acesso.documentoFinal,
    acao,
    comentario,
    em: agora,
  }];

  const novaSituacao = situacaoAposResposta(share, respostas);

  const patch = {
    respostas,
    // `status`, `comentario` e `respondidoPor` seguem refletindo a ÚLTIMA
    // resposta: é o que as telas antigas leem, e tirar isso quebraria elas.
    status: acao === "aprovar" ? "aprovado" : "ajuste",
    ...(novaSituacao ? { situacao: novaSituacao } : {}),
    comentario,
    respondidoEm: agora,
    respondidoPor: {
      nome: acesso.nome,
      documentoFinal: acesso.documentoFinal,
      ehCpf: acesso.ehCpf,
      confere: acesso.confere,
      parteRotulo: acesso.parteRotulo,
    },
  };
  await store.updateShareMeta(req.params.token, patch);
  res.json({ ok: true, ...patch });
});

app.post("/api/revisao/:token/perguntar", revisaoLimiter, async (req, res) => {
  const share = await store.getShare(req.params.token);
  if (!share) return res.status(404).json({ error: "Este link não existe mais ou expirou." });
  const acesso = acessoValido(share, req.body.acesso);
  if (!acesso) return res.status(403).json({ error: "Identifique-se para perguntar." });
  if (!ai.disponivel) return res.status(503).json({ error: "Assistente indisponível no momento." });
  if (!share.texto) {
    return res.status(409).json({ error: "Este documento não tem texto disponível para consulta. Fale com quem enviou." });
  }

  const perguntas = share.perguntas || [];
  if (perguntas.length >= LIMITE_PERGUNTAS_POR_LINK) {
    return res.status(429).json({
      error: `Este documento já recebeu ${LIMITE_PERGUNTAS_POR_LINK} perguntas. Para continuar, fale direto com quem enviou.`,
    });
  }

  // Quem paga a IA é a conta que gerou o contrato, então a cota é a dela.
  const tenant = await store.getTenant(share.tenantId);
  if (!tenant) return res.status(404).json({ error: "Assistente indisponível para este documento." });
  if (iaUsadaNoMes(tenant) >= LIMITE_IA_MENSAL) {
    return res.status(429).json({ error: "O assistente atingiu o limite deste mês. Fale direto com quem enviou o documento." });
  }

  try {
    const resposta = await ai.responderSobreContrato({
      textoContrato: share.texto,
      pergunta: req.body.pergunta,
    });
    await registrarUsoIa(share.tenantId, tenant);

    const registro = {
      pergunta: String(req.body.pergunta).trim().slice(0, 500),
      resposta,
      por: acesso.nome,
      em: new Date().toISOString(),
    };
    await store.updateShareMeta(req.params.token, { perguntas: [...perguntas, registro] });

    res.json({ ...registro, restantes: LIMITE_PERGUNTAS_POR_LINK - perguntas.length - 1 });
  } catch (err) {
    console.error("Erro ao responder pergunta do cliente:", err.message);
    res.status(502).json({ error: "Não consegui responder agora. Tente de novo ou fale com quem enviou o documento." });
  }
});

// ---- lado do corretor: acompanhar o que foi enviado ----
/**
 * Em que pé está cada parte do documento: abriu? respondeu? o quê?
 *
 * Responde à pergunta que o corretor faz de verdade — "falta quem?" — e que
 * antes não tinha resposta, porque só existia uma resposta guardada para o
 * documento inteiro.
 *
 * Derivado aqui no servidor de propósito: o cruzamento usa o hash do CPF das
 * partes, que não precisa sair daqui.
 */
function andamentoDasPartes(share) {
  const acessos = (share.acessos || []).filter(a => a.autorizado !== false);
  const respostas = share.respostas || [];

  // Acesso antigo não tem `parteHash`; aí casa por rótulo + nome, que é o que
  // havia. Imperfeito com dois homônimos, e é o melhor possível pro histórico.
  const casa = (a, parte) => (a.parteHash ? a.parteHash === parte.hash
    : a.parteRotulo === parte.rotulo && a.parteNome === parte.nome);

  return (share.partes || []).map(parte => {
    const aberturas = acessos.filter(a => casa(a, parte));
    const resposta = respostas.find(r => r.quem === parte.hash)
      // Resposta anterior à mudança: não tem `quem`, só o rótulo.
      || respostas.find(r => !r.quem && r.parteRotulo === parte.rotulo)
      || null;
    return {
      rotulo: parte.rotulo,
      nome: parte.nome,
      abriuEm: aberturas.length ? aberturas[0].em : null,
      vezesQueAbriu: aberturas.length,
      acao: resposta ? resposta.acao : null,
      respondidoEm: resposta ? resposta.em : null,
      comentario: resposta ? resposta.comentario : "",
    };
  });
}

app.get("/api/compartilhamentos", requireAuth, async (req, res) => {
  const shares = await store.getSharesByTenant(req.user.tenantId);
  const base = baseUrl(req);
  res.json(shares.map(s => ({
    token: s.id,
    url: `${base}/r/${s.id}`,
    titulo: s.titulo,
    endereco: s.endereco,
    destinatario: s.destinatario,
    status: s.status,
    // Envios antigos não têm situação: entram como "em revisão".
    situacao: s.situacao || "em_revisao",
    observacao: s.observacao || "",
    // Liga a revisão ao contrato de origem, pra dar pra editar direto do
    // pedido de ajuste. É só o id — os dados ficam atrás da rota própria.
    contratoId: s.contratoId || null,
    comentario: s.comentario,
    respondidoEm: s.respondidoEm,
    respondidoPor: s.respondidoPor || null,
    acessos: s.acessos || [],
    // O andamento parte a parte: é daqui que a tela monta "falta o fiador".
    partes: andamentoDasPartes(s),
    // O que o cliente perguntou ao assistente. É o retorno mais útil aqui:
    // mostra a dúvida que teria virado ligação pro corretor.
    perguntas: s.perguntas || [],
    criadoEm: s.criadoEm,
    expiraEm: s.expiraEm,
  })));
});

// Corretor marca onde o negócio está. A partir da primeira vez que ele mexe,
// o avanço automático para de agir — a situação passa a ser dele.
app.patch("/api/compartilhamentos/:token/situacao", requireAuth, async (req, res) => {
  const share = await store.getShare(req.params.token);
  if (!share || share.tenantId !== req.user.tenantId) {
    return res.status(404).json({ error: "Envio não encontrado" });
  }
  const situacao = String(req.body.situacao || "");
  if (!SITUACOES.includes(situacao)) return res.status(400).json({ error: "Situação inválida" });

  const patch = { situacao, situacaoManual: true };
  if (req.body.observacao !== undefined) {
    patch.observacao = String(req.body.observacao).trim().slice(0, 500);
  }
  await store.updateShareMeta(req.params.token, patch);
  res.json({ ok: true, ...patch });
});

app.delete("/api/compartilhamentos/:token", requireAuth, async (req, res) => {
  await store.deleteShare(req.params.token, req.user.tenantId);
  res.json({ ok: true });
});

// Checklist em texto puro, pra colar no WhatsApp ou no e-mail do cliente.
// Vem do servidor, e não montado no navegador, porque a lista é a mesma que o
// documento imprime — duas cópias divergiriam no primeiro item que mudasse.
app.post("/api/checklist/texto", requireAuth, async (req, res) => {
  const dados = (req.body && req.body.dados) || {};
  const tenant = await store.getTenant(req.user.tenantId);
  res.json({ texto: checklistEmTexto(dados, {
    imobiliaria: (tenant && tenant.nome) || "",
    destinatario: (req.body && req.body.destinatario) || "",
  }) });
});

// ================= LOJA DE E-BOOKS =================
// Venda avulsa, fora da assinatura. O preço baixo é proposital: não é a receita
// que importa e sim o filtro — quem paga por um guia de contrato é corretor com
// a dor, e o Stripe entrega o e-mail dessa pessoa junto com o pagamento.
//
// O PDF mora FORA de public/ de propósito. Em public/ ele seria servido pelo
// express.static a quem descobrisse a URL, e aí a venda seria decorativa.
const EBOOKS_DIR = path.join(__dirname, "arquivos", "ebooks");

// Preço em centavos. Sai daqui, nunca do que o navegador manda: preço enviado
// pelo cliente é preço que o cliente escolhe.
const EBOOK_PRECO_CENTAVOS = Number(process.env.EBOOK_PRECO_CENTAVOS || 499);
// Preço depois da promoção e data em que ela acaba. Só existe urgência quando
// as DUAS estão configuradas — sem isso a página não promete prazo nenhum, em
// vez de exibir uma contagem que não muda nada quando zera.
const EBOOK_PRECO_APOS_CENTAVOS = Number(process.env.EBOOK_PRECO_APOS_CENTAVOS || 0);
const EBOOK_PROMO_ATE = process.env.EBOOK_PROMO_ATE || "";

const EBOOKS = {
  "compra-e-venda": {
    slug: "compra-e-venda",
    titulo: "O contrato que custa sua comissão",
    subtitulo: "Guia prático de compra e venda de imóveis · 21 páginas",
    arquivo: "o-contrato-que-custa-sua-comissao.pdf",
  },
};

function promoVigente() {
  if (!EBOOK_PROMO_ATE || !EBOOK_PRECO_APOS_CENTAVOS) return false;
  const fim = new Date(EBOOK_PROMO_ATE);
  if (Number.isNaN(fim.getTime())) return false;
  return Date.now() < fim.getTime();
}

// Quanto custa AGORA. Passada a data da promoção, passa a valer o preço cheio —
// é o que torna o prazo verdadeiro em vez de enfeite.
function precoEbook() {
  if (EBOOK_PRECO_APOS_CENTAVOS && EBOOK_PROMO_ATE && !promoVigente()) return EBOOK_PRECO_APOS_CENTAVOS;
  return EBOOK_PRECO_CENTAVOS;
}

function arquivoDoEbook(ebook) {
  return path.join(EBOOKS_DIR, ebook.arquivo);
}

function ebookDisponivel(ebook) {
  return fs.existsSync(arquivoDoEbook(ebook));
}

// Estado da vitrine: preço vigente, prazo e se o arquivo já está no servidor.
// A página usa `disponivel` pra decidir entre vender e avisar que está saindo —
// assim o botão de compra nunca aparece antes de existir o que entregar.
app.get("/api/ebook/:slug", (req, res) => {
  const ebook = EBOOKS[req.params.slug];
  if (!ebook) return res.status(404).json({ error: "E-book não encontrado" });
  res.json({
    slug: ebook.slug,
    titulo: ebook.titulo,
    subtitulo: ebook.subtitulo,
    disponivel: ebookDisponivel(ebook),
    precoCentavos: precoEbook(),
    promo: promoVigente() ? { ate: EBOOK_PROMO_ATE, precoAposCentavos: EBOOK_PRECO_APOS_CENTAVOS } : null,
    pagamentoConfigurado: !!stripe,
  });
});

app.post("/api/ebook/:slug/checkout", async (req, res) => {
  const ebook = EBOOKS[req.params.slug];
  if (!ebook) return res.status(404).json({ error: "E-book não encontrado" });
  if (!stripe) return res.status(503).json({ error: "Pagamento indisponível no momento." });
  if (!ebookDisponivel(ebook)) return res.status(409).json({ error: "Este guia ainda não está disponível." });

  try {
    const base = baseUrl(req);
    const sessao = await stripe.checkout.sessions.create({
      mode: "payment",
      locale: "pt-BR",
      line_items: [{
        quantity: 1,
        price_data: {
          currency: "brl",
          unit_amount: precoEbook(),
          product_data: { name: ebook.titulo, description: ebook.subtitulo },
        },
      }],
      metadata: { ebook: ebook.slug },
      success_url: `${base}/educacional/obrigado.html?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/educacional/`,
    });
    res.json({ url: sessao.url });
  } catch (err) {
    console.error("Falha ao criar checkout do e-book:", err.message);
    res.status(502).json({ error: "Não foi possível abrir o pagamento. Tente de novo." });
  }
});

// Troca a sessão do Stripe pelo link de download.
//
// Consulta o Stripe em vez de confiar na volta do navegador: quem chegar aqui
// com um session_id inventado não recebe nada, porque quem diz se foi pago é o
// Stripe. E cria a compra se o webhook ainda não tiver chegado — a página de
// obrigado abre segundos depois do pagamento, às vezes na frente do webhook, e
// o comprador não pode ficar sem o arquivo por causa dessa corrida.
// Credita o período comprado à vista. Chamada pelos dois eventos que podem
// trazer o dinheiro: `completed` (cartão, que confirma na hora) e
// `async_payment_succeeded` (PIX e boleto, que confirmam depois).
async function creditarAcessoAvista(session) {
  // PIX pendente cai aqui com `unpaid`: não credita agora, o
  // async_payment_succeeded chega quando compensar.
  if (session.payment_status !== "paid") return;

  const tenantId = session.metadata && session.metadata.tenantId;
  const planoId = session.metadata && session.metadata.planoAvista;
  const meses = Number((session.metadata && session.metadata.meses) || MESES_PLANO_ANUAL);
  if (!tenantId || !PLANOS[planoId]) return;

  const tenant = await store.getTenant(tenantId);
  if (!tenant) return;

  const avulso = tenant.acessoAvulso || {};
  const compras = avulso.compras || [];
  // O Stripe reenvia webhook, e os dois eventos podem chegar pela mesma compra.
  // Sem esta guarda, 12 meses pagos viravam 24 creditados.
  if (compras.some(c => c.sessionId === session.id)) return;

  // Migrando de assinatura: o período comprado começa a contar do FIM do que
  // já foi pago no cartão, não de hoje. Sem isso o cliente pagaria de novo os
  // dias que já tinha — e são justamente os dias que ele pagou por último.
  let baseDaContagem = avulso.ate || null;
  const subMigrada = session.metadata && session.metadata.migrarDeAssinatura;
  if (subMigrada) {
    try {
      const sub = await stripe.subscriptions.retrieve(subMigrada);
      const fim = fimDoPeriodo(sub);
      if (fim) {
        const fimIso = new Date(fim * 1000).toISOString();
        if (!baseDaContagem || new Date(fimIso) > new Date(baseDaContagem)) baseDaContagem = fimIso;
      }
      // Cancela no fim do período, não agora: o cliente fica com o que pagou.
      if (!sub.cancel_at_period_end && sub.status !== "canceled") {
        await stripe.subscriptions.update(subMigrada, { cancel_at_period_end: true });
        console.log(`Migração para adiantado: assinatura ${subMigrada} marcada pra cancelar no fim do período.`);
      }
    } catch (err) {
      // Falhar aqui não pode travar o crédito: o cliente pagou. Fica o registro
      // pra resolver na mão, e o acesso dele é liberado do mesmo jeito.
      console.error(`Migração para adiantado: não consegui tratar a assinatura ${subMigrada}:`, err.message);
    }
  }

  const ate = estenderAcesso(baseDaContagem, meses);
  await store.setTenant(tenantId, {
    ...tenant,
    stripeCustomerId: session.customer || tenant.stripeCustomerId,
    acessoAvulso: {
      plano: planoId,
      ate,
      origem: "avista",
      compras: [...compras, {
        sessionId: session.id, plano: planoId, meses,
        em: new Date().toISOString(), valorCentavos: session.amount_total,
        ...(subMigrada ? { migrouDe: subMigrada } : {}),
      }],
    },
  });
  console.log(`Acesso à vista creditado: tenant ${tenantId}, plano ${planoId}, até ${ate}.`);
}

async function registrarCompraDaSessao(sessionId) {
  const sessao = await stripe.checkout.sessions.retrieve(sessionId);
  if (!sessao) return null;
  // PIX e boleto não confirmam na hora. A sessão fica `complete` com o
  // pagamento ainda `unpaid`, e o comprador chega na página de obrigado antes
  // de o dinheiro cair — às vezes antes mesmo de abrir o app do banco. Tratar
  // isso como "pagamento não localizado" manda embora quem acabou de pagar.
  if (sessao.payment_status !== "paid") {
    if (sessao.status === "complete") return { pendente: true };
    return null;
  }
  const slug = sessao.metadata && sessao.metadata.ebook;
  const ebook = EBOOKS[slug];
  if (!ebook) return null;
  // Nome local separado: `email` no escopo do módulo é o lib/email.js.
  const emailComprador = (sessao.customer_details && sessao.customer_details.email) || sessao.customer_email || "";
  const token = await store.addCompra(nanoid(32), sessao.id, emailComprador, {
    ebook: ebook.slug,
    titulo: ebook.titulo,
    valorCentavos: sessao.amount_total,
    downloads: 0,
  });

  // Manda o link por e-mail. A página de obrigado também mostra o link, mas ela
  // vive uma aba: quem fechar sem copiar ficaria sem o material que pagou.
  //
  // Esta função é chamada por dois caminhos (webhook e página de obrigado), e o
  // `emailEnviado` é o que impede o comprador de receber o mesmo e-mail duas
  // vezes quando os dois chegam.
  if (emailComprador) {
    const compra = await store.getCompra(token);
    if (compra && !compra.emailEnviado) {
      const envio = await mailer.entregaEbook({
        para: emailComprador,
        titulo: ebook.titulo,
        url: `${PUBLIC_BASE_URL || "https://www.minutei.app.br"}/api/ebook/download/${token}`,
      });
      if (envio.ok) await store.atualizarCompra(token, { emailEnviado: new Date().toISOString() });
    }
  }

  return { token, email: emailComprador, ebook };
}

app.get("/api/ebook/compra/:sessionId", async (req, res) => {
  if (!stripe) return res.status(503).json({ error: "Pagamento indisponível no momento." });
  try {
    const jaTinha = await store.getCompraPorSessao(req.params.sessionId);
    if (jaTinha) {
      const compra = await store.getCompra(jaTinha);
      return res.json({ token: compra.id, email: compra.email, titulo: compra.titulo });
    }
    const nova = await registrarCompraDaSessao(req.params.sessionId);
    if (!nova) return res.status(404).json({ error: "Pagamento não localizado." });
    // 202: o pedido existe e está correto, só ainda não compensou. A página
    // fica consultando até virar, em vez de mostrar erro a quem já pagou.
    if (nova.pendente) return res.status(202).json({ pendente: true });
    res.json({ token: nova.token, email: nova.email, titulo: nova.ebook.titulo });
  } catch (err) {
    // Sessão que o Stripe não conhece é link inválido, não falha nossa: dizer
    // "tente de novo" mandaria a pessoa insistir num botão que nunca vai dar certo.
    if (err && err.code === "resource_missing") return res.status(404).json({ error: "Pagamento não localizado." });
    console.error("Falha ao liberar e-book:", err.message);
    res.status(502).json({ error: "Não foi possível confirmar o pagamento agora." });
  }
});

// O link de download em si. Sem validade: sem e-mail transacional, esse link é
// a única via de entrega que o comprador tem — expirar significaria cobrar de
// alguém e depois tirar o acesso.
app.get("/api/ebook/download/:token", async (req, res) => {
  const compra = await store.getCompra(req.params.token);
  if (!compra) return res.status(404).send("Link inválido.");
  const ebook = EBOOKS[compra.ebook];
  if (!ebook || !ebookDisponivel(ebook)) return res.status(404).send("Arquivo indisponível.");
  await store.registrarDownloadCompra(compra.id);
  res.download(arquivoDoEbook(ebook), `${ebook.arquivo}`);
});

// Lista de quem comprou — é a captação que justificou cobrar barato. Fechada
// para um e-mail só, definido por variável de ambiente; sem ela, a rota não
// existe, em vez de ficar aberta esperando alguém lembrar de protegê-la.
app.get("/api/ebook/admin/compras", requireAuth, async (req, res) => {
  const admin = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (!admin || req.user.email.toLowerCase() !== admin) return res.status(404).json({ error: "Não encontrado" });
  const compras = await store.getCompras();
  res.json({ compras: compras.map(c => ({ email: c.email, titulo: c.titulo, valorCentavos: c.valorCentavos, downloads: c.downloads || 0, criadoEm: c.criadoEm })) });
});

// ================= ATALHOS SEM .html =================
// As páginas moram em arquivos com extensão (/app.html, /corretor.html), mas
// "/app" é o que as pessoas digitam e o que link antigo aponta — e caía num
// "Cannot GET /app". Em vez de uma lista manual que envelhece a cada página
// nova, todo caminho de primeiro nível com um .html correspondente em public/
// redireciona pro arquivo real. Fica no fim de propósito: o static já serviu
// os arquivos e as pastas (/blog, /crm, /educacional) e as rotas de API já
// responderam, então aqui só chega o que sobrou.
//
// revisao.html fica de fora: ela só funciona carregada por /r/:token, que é
// quem coloca o token na URL. Mandar /revisao pra lá entregaria uma página
// quebrada, que é pior que um 404 honesto.
const PAGINAS_SEM_ATALHO = new Set(["index", "revisao"]);
const ATALHOS_HTML = new Set(
  fs.readdirSync(path.join(__dirname, "public"))
    .filter(f => f.endsWith(".html"))
    .map(f => f.slice(0, -".html".length))
    .filter(nome => !PAGINAS_SEM_ATALHO.has(nome))
);

app.get("/:pagina", (req, res, next) => {
  if (!ATALHOS_HTML.has(req.params.pagina)) return next();
  const query = req.originalUrl.slice(req.path.length); // preserva ?upgrade=sucesso
  res.redirect(301, `/${req.params.pagina}.html${query}`);
});

app.use((err, req, res, next) => {
  if (err) return res.status(400).json({ error: err.message || "Erro na requisição" });
  next();
});

// Links de revisão vencidos carregam o PDF inteiro; limpa na subida e uma vez
// por dia pra que o banco não cresça com documento que ninguém mais acessa.
function limparSharesVencidos() {
  store.purgeExpiredShares()
    .then(n => { if (n) console.log(`Links de revisão expirados removidos: ${n}`); })
    .catch(err => console.error("Falha ao limpar links de revisão:", err));
}

store.init(DATA_DIR).then(() => {
  limparSharesVencidos();
  setInterval(limparSharesVencidos, 24 * 60 * 60 * 1000).unref();
  app.listen(PORT, () => {
    console.log(`Minutei rodando em http://localhost:${PORT} (armazenamento: ${store.usingPostgres ? "Postgres" : "arquivos JSON locais"})`);
  });
}).catch(err => {
  console.error("Falha ao inicializar o armazenamento:", err);
  process.exit(1);
});
