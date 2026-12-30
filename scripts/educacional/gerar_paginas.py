#!/usr/bin/env python3
"""Gera public/educacional/<slug>/index.html a partir de produtos.py.

Uso: python3 scripts/educacional/gerar_paginas.py
O CSS comum fica em public/educacional/produto.css (escrito à mão).
"""
import html, os, sys, urllib.parse

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(1, os.path.dirname(AQUI))
from menu import barra  # noqa: E402
from produtos import PRODUTOS as _IMOB, GARANTIA_7, KIT_LOCACAO  # noqa: E402
from outras_areas import OUTRAS_AREAS, AREAS  # noqa: E402

PRODUTOS = _IMOB + OUTRAS_AREAS
from ramos import RAMOS, CLINICAS

# Link do Instagram no rodapé: só nas páginas do imobiliário (o @minuteiapp fala com corretor).
IG_RODAPE = '      <a href="https://www.instagram.com/minuteiapp/" rel="noopener">Instagram @minuteiapp</a>\n'
RAMO_DA_AREA = {r["area"]: r for r in RAMOS}

PUBLIC = os.path.normpath(os.path.join(AQUI, "..", "..", "public"))
SITE = "https://www.minutei.app.br"
E = html.escape

SELO = {"venda": ("selo-venda", "À venda"), "lancamento": ("selo-breve", "Lançamento"), "preparo": ("selo-preparo", "Em preparo")}


def avise_href(p):
    q = urllib.parse.urlencode({
        "subject": f"Avise-me: {p['nome']}",
        "body": f"Quero ser avisado quando o material \"{p['nome']}\" estiver à venda.",
    }, quote_via=urllib.parse.quote)
    return f"mailto:contato@minutei.app.br?{q}"


def botao(p, grande=True, texto=None):
    cls = "btn btn-lg" if grande else "btn"
    if p["status"] == "venda":
        t = texto or f"Comprar por {p['preco']}"
        return f'<a class="{cls} btn-acao" href="{p["checkout"]}" data-produto="{p["slug"]}" rel="noopener">{E(t)}</a>'
    t = texto or "Avise-me quando abrir"
    return f'<a class="{cls} btn-acao" href="{E(avise_href(p))}" data-avise="{p["slug"]}">{E(t)}</a>'


def nota_hero(p):
    if p["status"] == "venda":
        return "Pagamento único na Hotmart · arquivos para baixar · 7 dias de garantia"
    if p["status"] == "lancamento":
        return f"Em fase final de cadastro na Hotmart. Preço: {p['preco']}, pagamento único."
    return p.get("situacao", "Em preparo.")


# ------------------------------------------------------------------ blocos
def b_cards(b):
    num = " numerado" if b.get("numerado") else ""
    itens = "".join(f'<li><h3>{E(t)}</h3><p>{E(d)}</p></li>' for t, d in b["itens"])
    dest = f'<p class="destaque">{E(b["destaque"])}</p>' if b.get("destaque") else ""
    return cab(b) + f'<ol class="cartoes{num}">{itens}</ol>{dest}'


def b_texto(b):
    ps = "".join(f"<p>{E(x)}</p>" for x in b["paras"])
    dest = f'<p class="destaque">{E(b["destaque"])}</p>' if b.get("destaque") else ""
    return f'<div class="duas"><div>{cab(b, so_titulo=True)}</div><div class="prosa">{ps}{dest}</div></div>'


def b_conta(b):
    linhas = "".join(f'<div class="{c}"><span>{E(r)}</span><b>{E(v)}</b></div>' for r, v, c in b["linhas"])
    notas = "".join(f"<p>{E(x)}</p>" for x in b["notas"])
    return (f'<div class="duas"><div>{cab(b, so_titulo=True)}<p class="lead">{E(b["intro"])}</p></div>'
            f'<div><div class="conta" aria-label="Exemplo de conta">{linhas}</div><div class="prosa notas">{notas}</div></div></div>')


def b_recebe(b):
    i = b["img"]
    itens = "".join(f"<div><dt>{E(t)}</dt><dd>{E(d)}</dd></div>" for t, d in b["itens"])
    return (f'<h2 class="h2-sec">{E(b["titulo"])}</h2><div class="recebe"><img src="{i["src"]}" width="{i["w"]}" height="{i["h"]}" alt="{E(i["alt"])}" loading="lazy" />'
            f'<dl>{itens}</dl></div>')


def b_quem(b):
    sim = "".join(f"<li>{E(x)}</li>" for x in b["sim"])
    nao = "".join(f"<li>{E(x)}</li>" for x in b.get("nao", []))
    return (f'<div class="quem2"><div class="sim"><h2>Para quem é</h2><ul>{sim}</ul></div>'
            + (f'<div class="nao"><h2>Para quem não é</h2><ul>{nao}</ul></div>' if nao else "") + "</div>")


def b_linha(b):
    itens = "".join(f"<li><h3>{E(t)}</h3><p>{E(d)}</p></li>" for t, d in b["itens"])
    return cab(b) + f'<ol class="linha">{itens}</ol>'


def b_chips(b):
    itens = "".join(f"<li>{E(x)}</li>" for x in b["itens"])
    return cab(b) + f'<ul class="chips">{itens}</ul><p class="nota-sec">{E(b["nota"])}</p>'


def b_paginas(b):
    itens = "".join(f'<figure><img src="{s}" width="724" height="1025" alt="Página do book: {E(l)}" loading="lazy" /><figcaption>{E(l)}</figcaption></figure>' for s, l in b["itens"])
    return f'<h2 class="h2-sec">{E(b["titulo"])}</h2><div class="paginas">{itens}</div>'


def b_partes(b):
    cols = "".join(f'<div class="parte"><span>Parte {n}</span><h3>{E(t)}</h3><ul>' + "".join(f"<li>{E(x)}</li>" for x in xs) + "</ul></div>"
                   for n, (t, xs) in enumerate(b["itens"], 1))
    return cab(b) + f'<div class="partes">{cols}</div>'


def b_alerta(b):
    return (f'<div class="alerta"><span class="olho">{E(b["olho"])}</span><h2>{E(b["titulo"])}</h2><p>{E(b["texto"])}</p></div>')


def b_par(b):
    lados = "".join(f'<div><h3>{E(t)}</h3><p>{E(a)}</p><p class="v">{E(v)}</p><small>{E(f)}</small></div>' for t, a, v, f in b["lados"])
    return cab(b) + f'<div class="par">{lados}</div><p class="fecho">{E(b["fecho"])}</p>'


def b_casos(b):
    cols = ""
    for g, xs in b["grupos"]:
        lis = "".join(f'<li><img src="/img/educacional/p/kit-contrato/{i}.webp" width="320" height="180" loading="lazy" alt="" />{E(t)}</li>' for i, t in xs)
        cols += f"<div><h3>{E(g)}</h3><ol>{lis}</ol></div>"
    return f'<h2 class="h2-sec">{E(b["titulo"])}</h2><div class="casos2">{cols}</div>'


def b_papel(b):
    t, ps = b["clausula"]
    corpo = "".join(f"<p>{x}</p>" for x in ps)  # já vem com <b>/<mark> escritos à mão
    return (f'<div class="duas meio"><div><h2>{E(b["titulo"])}</h2><p class="lead">{E(b["texto"])}</p></div>'
            f'<div class="papel" aria-label="Trecho do contrato de venda"><h3>{E(t)}</h3>{corpo}</div></div>')


def b_abas(b):
    """Prints reais das abas numa faixa que se arrasta de lado; as abas sem print viram uma lista curta."""
    figs = ""
    for a in b["prints"]:
        src = f"/img/educacional/abas/{a['img']}.webp"
        mob = ""
        if a.get("m"):  # recorte mais fechado, legível na tela do celular
            mw, mh = a["m"]
            mob = f'<source media="(max-width: 600px)" srcset="/img/educacional/abas/{a["img"]}-m.webp" width="{mw}" height="{mh}" />'
        largura = min(1100, round(330 * a["w"] / a["h"]))  # no computador, prints largos e baixos ganham mais espaço
        figs += (f'<figure style="--w:{largura}px"><a href="{src}" target="_blank" rel="noopener" aria-label="Abrir o print da aba {E(a["aba"])} em tamanho grande">'
                 f'<picture>{mob}<img src="{src}" width="{a["w"]}" height="{a["h"]}" alt="Print da aba {E(a["aba"])} da planilha no Excel, com dados fictícios" loading="lazy" /></picture></a>'
                 f'<figcaption><b>{E(a["aba"])}</b> {E(a["texto"])}</figcaption></figure>')
    mais = ""
    if b.get("mais"):
        lis = "".join(f"<li><b>{E(t)}</b> {E(d)}</li>" for t, d in b["mais"])
        mais = f'<div class="abas-mais"><h3>{E(b["mais_titulo"])}</h3><ul>{lis}</ul></div>'
    return (cab(b) + f'<div class="abas-faixa" tabindex="0" aria-label="Prints das abas. Arraste para o lado para ver todas.">{figs}</div>'
            f'<p class="abas-dica">Arraste para o lado para ver as outras abas. Toque num print para ver em tamanho grande.</p>{mais}')


def b_video(b, p):
    v = b["src"]
    lis = "".join(f"<li>{E(x)}</li>" for x in b["itens"])
    return (f'<div class="video-grade"><div class="video-caixa"><video src="/video/educacional/{v}.mp4" poster="/video/educacional/{v}.jpg" '
            f'width="540" height="960" muted playsinline loop controls preload="none" data-auto aria-label="{E(b["alt"])}"></video></div>'
            f'<div>{cab(b)}<ul class="checks">{lis}</ul><div class="video-acao">{botao(p)}</div></div></div>')


def cab(b, so_titulo=False):
    o = f'<span class="olho">{E(b["olho"])}</span>' if b.get("olho") else ""
    intro = "" if so_titulo or not b.get("intro") else f'<p class="lead">{E(b["intro"])}</p>'
    return f'<div class="secao-cab">{o}<h2>{E(b["titulo"])}</h2>{intro}</div>'


def b_prints(b):
    itens = "".join(f'<figure><img src="{s}" width="{w}" height="{h}" alt="Imagem da planilha: {E(l)}" loading="lazy" /><figcaption>{E(l)}</figcaption></figure>'
                    for s, w, h, l in b["itens"])
    return cab(b) + f'<div class="prints">{itens}</div>'


def b_recebe_lista(b):
    lis = "".join(f"<li><b>{E(t)}</b>" + (f" {E(d)}" if d else "") + "</li>" for t, d in b["itens"])
    return cab(b) + f'<ul class="checks lista-faz">{lis}</ul>'


BLOCOS = {"prints": b_prints, "recebe_lista": b_recebe_lista, "cards": b_cards, "texto": b_texto, "conta": b_conta, "recebe": b_recebe, "quem": b_quem, "linha": b_linha,
          "chips": b_chips, "paginas": b_paginas, "partes": b_partes, "alerta": b_alerta, "par": b_par, "casos": b_casos, "papel": b_papel,
          "abas": b_abas}
KIT_MEMBROS = ("planilha-crm", "planilha-financeira", "planilha-meta-e-vgv-2027", "planilha-locacao")


def b_kit(b, p):
    k = next(x for x in PRODUTOS if x["slug"] == "kit-planilhas-do-corretor")
    soma = sum(int(x["preco"].replace("R$", "").strip()) for x in PRODUTOS if x["slug"] in KIT_MEMBROS)
    return (f'<div class="kit-aviso"><div><span class="olho">Kit Planilhas do Corretor</span>'
            f'<h2>Esta planilha e mais três por {k["preco"]}</h2>'
            f'<p>CRM, Financeira, Meta e VGV 2027 e Carteira de Locação, cada uma com o seu manual. '
            f'Compradas separadas, as quatro saem por R$ {soma}. No kit, {k["preco"]}, pagamento único.</p></div>'
            f'<div class="kit-aviso-acao"><a class="btn btn-acao" href="{k["checkout"]}" data-produto="{k["slug"]}" rel="noopener">Comprar o kit por {k["preco"]}</a>'
            f'<a class="link-mais" href="/educacional/{k["slug"]}/">Ver o que vem no kit</a></div></div>')


COM_PRODUTO = {"video": b_video, "kit": b_kit}  # blocos que precisam do produto (botão de compra)


# ------------------------------------------------------------------ partes fixas
def hero_visual(p):
    if p.get("hero_folhas"):
        imgs = "".join(f'<img src="{f["src"]}" width="816" height="1158" alt="{E(f["alt"])}" />' for f in p["hero_folhas"])
        return f'<figure class="hero-vis"><div class="folhas">{imgs}</div><figcaption>{E(p["hero_legenda"])}</figcaption></figure>'
    if p.get("hero_livro"):
        i = p["hero_livro"]
        return f'<div class="hero-vis livro"><img src="{i["src"]}" width="{i["w"]}" height="{i["h"]}" alt="{E(i["alt"])}" fetchpriority="high" /></div>'
    i = p["hero_img"]
    return f'<div class="hero-vis"><img class="quadro" src="{i["src"]}" width="{i["w"]}" height="{i["h"]}" alt="{E(i["alt"])}" fetchpriority="high" /></div>'


def oferta(p):
    lis = "".join(f"<li>{E(x)}</li>" for x in p["oferta"])
    if p["status"] == "venda":
        caixa = (f'<span class="rotulo">Pagamento único</span><strong class="valor">{p["preco"]}</strong>'
                 f'<p>Sem mensalidade. Os arquivos ficam na área de compras da Hotmart.</p>{botao(p, texto="Comprar na Hotmart")}'
                 f'<p class="nota"><b>{E(GARANTIA_7)}</b></p>'
                 f'<div class="links"><span>Links deste material</span>'
                 f'<a href="{p["checkout"]}" data-produto="{p["slug"]}" rel="noopener">Pagamento: {E(p["checkout"].replace("https://", ""))}</a>'
                 + (f'<a href="{p["hotmart"]}" rel="noopener">Página do produto na Hotmart</a>' if p.get("hotmart") else "")
                 + '</div>')
        h = f"Leve a {p['curto']}" if p["nome"].startswith("Planilha") else f"Leve o {p['curto']}"
    elif p["status"] == "lancamento":
        caixa = (f'<span class="rotulo">Preço</span><strong class="valor">{p["preco"]}</strong>'
                 f'<p>O cadastro na Hotmart está na fase final. Deixe seu e-mail e avisamos quando abrir.</p>{botao(p)}'
                 f'<p class="nota">Quando abrir: pagamento único e 7 dias de garantia na Hotmart.</p>')
        h = "Abre em breve"
    else:
        caixa = (f'<span class="rotulo">Situação</span><strong class="valor menor">Em preparo</strong>'
                 f'<p>{E(p.get("situacao", ""))} Preço e data serão avisados por e-mail.</p>{botao(p)}')
        h = "Ainda não está à venda"
    return (f'<section class="secao oferta" id="oferta" aria-labelledby="oferta-t"><div class="wrap oferta-grade">'
            f'<div><span class="olho">{E(p["tipo"])}</span><h2 id="oferta-t">{E(h)}</h2><ul class="checks">{lis}</ul></div>'
            f'<div class="caixa">{caixa}</div></div></section>')


FAQ_COMUM = [
    ("Como recebo o material?", "Depois que o pagamento é confirmado, os arquivos ficam na área de compras da Hotmart, e ela avisa você por e-mail."),
    ("E se não servir para mim?", "Os materiais vendidos na Hotmart têm 7 dias de garantia. Peça o reembolso pela própria Hotmart nesse prazo."),
    ("Posso compartilhar os arquivos?", "O material é de uso individual. Você pode usar no seu trabalho, mas não revender nem distribuir os arquivos."),
    ("Como falo com vocês?", 'Pelo e-mail <a href="mailto:contato@minutei.app.br">contato@minutei.app.br</a>.'),
]


def faq(p):
    itens = [(q, E(r)) for q, r in p["faq"]] + FAQ_COMUM
    ds = "".join(f"<details><summary>{E(q)}</summary><p>{r}</p></details>" for q, r in itens)
    return (f'<section class="secao" id="duvidas" aria-labelledby="duvidas-t"><div class="wrap">'
            f'<div class="secao-cab"><h2 id="duvidas-t">Dúvidas comuns</h2></div><div class="duvidas">{ds}</div></div></section>')


def outros(p):
    cards = ""
    area = p.get("area", "imob")
    for o in PRODUTOS:
        if o["slug"] == p["slug"] or o.get("area", "imob") != area:
            continue
        c = o["card"]
        cls, rot = SELO[o["status"]]
        preco = o.get("preco") if o["status"] != "preparo" else "Em breve"
        forma = " retrato" if c["forma"] == "retrato" else ""
        w, h = (c.get("w", 800), c.get("h", 800))
        cards += (f'<a class="mini" href="/educacional/{o["slug"]}/"><div class="mini-img{forma}"><img src="{c["img"]}" width="{w}" height="{h}" alt="" loading="lazy" /></div>'
                  f'<div class="mini-corpo"><span class="selo {cls}">{rot}</span><h3>{E(o["nome"])}</h3><span class="mini-preco">{E(preco)}</span></div></a>')
    return (f'<section class="secao catalogo" aria-labelledby="outros-t"><div class="wrap">'
            f'<div class="secao-cab"><span class="olho">{E(AREAS[area])}</span><h2 id="outros-t">Outros materiais</h2></div>'
            f'<div class="minis">{cards}</div><p class="ver-todos"><a class="btn btn-contorno" href="/educacional/#materiais">Ver todos os materiais e links</a></p></div></section>')


def trilha_ramo(p):
    r = RAMO_DA_AREA.get(p.get("area", "imob"))
    if not r or not r["pagina"]:
        return ""
    return f'<a href="/{r["slug"]}/">{E(r["nome"])}</a><span aria-hidden="true">/</span>'


def pagina(p):
    cls, rot = SELO[p["status"]]
    url = f"{SITE}/educacional/{p['slug']}/"
    og = p["card"]["img"]
    blocos = ""
    fundo = False
    lista = list(p["blocos"])
    if p["slug"] in KIT_MEMBROS:
        lista.insert(min(2, len(lista)), {"tipo": "kit"})
    for b in lista:
        extra = " catalogo" if fundo else ""
        corpo = COM_PRODUTO[b["tipo"]](b, p) if b["tipo"] in COM_PRODUTO else BLOCOS[b["tipo"]](b)
        blocos += f'<section class="secao{extra} b-{b["tipo"]}"><div class="wrap">{corpo}</div></section>\n'
        fundo = not fundo
    aviso = f'<p class="aviso-final">{E(p["aviso"])}</p>' if p.get("aviso") else ""
    topo_btn = botao(p, grande=False, texto=(f"Comprar · {p['preco']}" if p["status"] == "venda" else "Avise-me"))
    return f"""<!doctype html>
<html lang="pt-BR">
<head>
<!-- Gerado por scripts/educacional/gerar_paginas.py. Edite produtos.py, não este arquivo. -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-14TMWXS8BM"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){{dataLayer.push(arguments);}}
  gtag('js', new Date());
  gtag('config', 'G-14TMWXS8BM');
  gtag('config', 'AW-18326486969');
</script>
<script>
  if (/(^|\.)minutei\.app\.br$/.test(location.hostname)) {{
    !function(f,b,e,v,n,t,s){{if(f.fbq)return;n=f.fbq=function(){{n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)}};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
    fbq('init', '1214985840966488'); fbq('track', 'PageView');
  }}
</script>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>{E(p['nome'])} — Minutei Educacional</title>
<meta name="description" content="{E(p['descricao'])}" />
<link rel="canonical" href="{url}" />
<meta property="og:type" content="product" />
<meta property="og:title" content="{E(p['nome'])} — Minutei Educacional" />
<meta property="og:description" content="{E(p['descricao'])}" />
<meta property="og:url" content="{url}" />
<meta property="og:image" content="{SITE}{og}" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" type="image/png" sizes="32x32" href="/brand/favicon-32.png?v=2" />
<link rel="apple-touch-icon" href="/brand/apple-touch-icon.png?v=2" />
<link rel="preload" href="/brand/fonts/Metropolis-ExtraBold.woff" as="font" type="font/woff" crossorigin />
<link rel="stylesheet" href="/educacional/produto.css?v=2" />
</head>
<body>

{barra("/educacional/")}

<header class="topo">
  <div class="wrap">
    <a class="marca" href="/educacional/" aria-label="Minutei Educacional, início"><img src="/brand/minutei-icon-192.png" alt="" width="30" height="30" /><span>Minutei <b>Educacional</b></span></a>
    <nav aria-label="Seções">
      <a class="so-largo" href="/educacional/#materiais">Todos os materiais</a>
      <a class="so-largo" href="#duvidas">Dúvidas</a>
      {topo_btn}
    </nav>
  </div>
</header>

<main>
<section class="hero">
  <div class="wrap">
    <nav class="trilha" aria-label="Você está em"><a href="/educacional/">Educacional</a><span aria-hidden="true">/</span>{trilha_ramo(p)}<span>{E(p['nome'])}</span></nav>
    <div class="hero-grade">
      <div>
        <div class="hero-selos"><span class="selo {cls}">{rot}</span><span class="tipo">{E(p['tipo'])}</span></div>
        <h1>{p['h1']}</h1>
        <p class="lead">{E(p['lead'])}</p>
        <div class="hero-acoes">{botao(p)}<a class="btn btn-claro btn-lg" href="#conteudo">Ver o que vem</a></div>
        <p class="hero-nota">{E(nota_hero(p))}</p>
      </div>
      {hero_visual(p)}
    </div>
  </div>
</section>

<div id="conteudo"></div>
{blocos}
{oferta(p)}
{aviso}
{faq(p)}
{outros(p)}
</main>

<footer>
  <div class="wrap">
    <a href="/" aria-label="Minutei"><img src="/brand/minutei-logo-light.png" alt="Minutei" /></a>
    <nav aria-label="Rodapé">
      <a href="/imob/">Minutei Imob</a>
      <a href="/contratos/">Minutei Contratos</a>
      <a href="/educacional/">Educacional</a>
      <a href="/blog/">Blog</a>
{"" if p.get("area") else IG_RODAPE}      <a href="mailto:contato@minutei.app.br">contato@minutei.app.br</a>
    </nav>
    <p>© 2026 Minutei</p>
  </div>
</footer>

<script>
  document.querySelectorAll('[data-produto]').forEach(function (a) {{
    a.addEventListener('click', function () {{
      try {{ fbq('track', 'InitiateCheckout', {{ content_ids: [a.dataset.produto], content_name: a.dataset.produto }}); }} catch (e) {{}}
      try {{ gtag('event', 'begin_checkout', {{ item_name: a.dataset.produto, origem: 'pagina-produto' }}); }} catch (e) {{}}
    }});
  }});
  // Vídeo sem som toca sozinho só enquanto aparece na tela (e nunca para quem pediu menos movimento).
  var vids = document.querySelectorAll('video[data-auto]');
  if (vids.length && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {{
    var io = new IntersectionObserver(function (es) {{
      es.forEach(function (e) {{
        var v = e.target;
        if (e.isIntersecting) {{ if (v.paused && !v.dataset.parado) {{ v.preload = 'auto'; v.play().catch(function () {{}}); }} }}
        else if (!v.paused) {{ v.dataset.saiu = '1'; v.pause(); }}
      }});
    }}, {{ threshold: 0.5 }});
    vids.forEach(function (v) {{
      // Se a pessoa pausou com o vídeo na tela, ele não volta a tocar sozinho.
      v.addEventListener('pause', function () {{ if (v.dataset.saiu) {{ delete v.dataset.saiu; }} else {{ v.dataset.parado = '1'; }} }});
      v.addEventListener('play', function () {{ delete v.dataset.parado; }});
      io.observe(v);
    }});
  }}
  document.querySelectorAll('[data-avise]').forEach(function (a) {{
    a.addEventListener('click', function () {{
      try {{ gtag('event', 'generate_lead', {{ item_name: a.dataset.avise, origem: 'pagina-produto' }}); }} catch (e) {{}}
    }});
  }});
</script>
</body>
</html>
"""


def tabela_links():
    linhas = ""
    for p in PRODUTOS:
        cls, rot = SELO[p["status"]]
        preco = p.get("preco", "") if p["status"] != "preparo" else "—"
        if p["status"] == "venda":
            pag = (f'<span class="tl-pag"><a href="{p["checkout"]}" data-produto="{p["slug"]}" rel="noopener">Comprar na Hotmart</a>'
                   + (f'<a href="{p["hotmart"]}" rel="noopener">Página na Hotmart</a>' if p.get("hotmart") else "")
                   + '</span>')
        elif p["status"] == "lancamento":
            pag = '<span class="sem">Abre em breve</span>'
        else:
            pag = '<span class="sem">Ainda não está à venda</span>'
        linhas += (f'<tr><td>{E(p["nome"])}</td><td data-r="Situação"><span class="selo {cls}">{rot}</span></td>'
                   f'<td data-r="Preço" class="tl-preco">{E(preco)}</td>'
                   f'<td data-r="Página"><a href="/educacional/{p["slug"]}/">Ver a página</a></td><td data-r="Pagamento">{pag}</td></tr>\n')
    return ('<div style="overflow-x:auto"><table class="tabela-links"><thead><tr><th>Material</th><th>Situação</th><th>Preço</th>'
            f'<th>Página de vendas</th><th>Pagamento</th></tr></thead><tbody>\n{linhas}</tbody></table></div>\n')


def e_planilha(p):
    return p["nome"].startswith("Planilha") or p.get("tipo", "").startswith("Planilha")


def card_vitrine(p):
    c = p["card"]
    forma = " retrato" if c["forma"] == "retrato" else ""
    w, h = (c.get("w", 800), c.get("h", 800))
    cls, rot = SELO[p["status"]]
    tipo = "planilha" if e_planilha(p) else "book"
    tags = ("venda" if p["status"] == "venda" else "breve") + f" {tipo} {p.get('area', 'imob')}"
    if p["status"] == "venda":
        pe = (f'<span class="preco">{p["preco"]}<small>pagamento único</small></span>'
              f'<a class="btn btn-acao" href="{p["checkout"]}" data-produto="{p["slug"]}" rel="noopener">Comprar</a>')
    else:
        pe = (f'<span class="preco">{p["preco"]}<small>em breve</small></span>'
              f'<a class="btn btn-contorno" href="#lista" data-avise="{E(p["nome"])}">Avise-me</a>')
    return (f'      <article class="card" data-tags="{tags}">\n'
            f'        <div class="card-img{forma}"><img src="{c["img"]}" alt="Capa: {E(p["nome"])}" width="{w}" height="{h}" loading="lazy" /></div>\n'
            f'        <div class="card-corpo">\n          <span class="selo {cls}">{rot}</span>\n          <h3>{E(p["nome"])}</h3>\n'
            f'          <p>{E(p["resumo"])}</p>\n          <a class="link-mais" href="/educacional/{p["slug"]}/">Ver a página do produto</a>\n'
            f'          <div class="card-pe">{pe}</div>\n        </div>\n      </article>\n')


def bloco_outras():
    cards = "".join(card_vitrine(p) for p in OUTRAS_AREAS)
    opcoes = "".join(f"          <option>{E(p['nome'])}</option>\n" for p in OUTRAS_AREAS)
    return cards, opcoes


def bloco_ramos():
    cards = ""
    for r in RAMOS:
        ps = [p for p in PRODUTOS if p.get("area", "imob") == r["area"]]
        n_pl = sum(1 for p in ps if e_planilha(p))
        n_kit = sum(1 for p in ps if p["nome"].startswith("Kit"))
        n_bk = len(ps) - n_pl - n_kit
        pl = lambda n, s, p: f"{n} {s if n == 1 else p}"
        conta = " · ".join(x for x in (pl(n_pl, "planilha", "planilhas") if n_pl else "", pl(n_bk, "book", "books") if n_bk else "",
                                        pl(n_kit, "kit", "kits") if n_kit else "") if x)
        href = f"/{r['slug']}/" if r["pagina"] else f"/educacional/?ramo={r['area']}#materiais"
        cards += (f'      <a class="ramo" href="{href}" style="--r:{r["cor"]}"><img src="{r["icone"]}" alt="" width="44" height="44" />'
                  f'<span class="ramo-t">{E(r["titulo"])}</span><q>{E(r["frase"])}</q><span class="ramo-n">{E(conta)}</span>'
                  f'<span class="ramo-ir">{"Ver a página do ramo" if r["pagina"] else "Ver os materiais"}</span></a>\n')
    return cards


CURTO_RAMO = {"Lojas de carros": "carros"}


def bloco_faixa():
    ps = [p for p in PRODUTOS if p["status"] == "venda"]
    n_kit = sum(1 for p in ps if p["nome"].startswith("Kit"))
    n_pl = sum(1 for p in ps if e_planilha(p) and not p["nome"].startswith("Kit"))
    n_bk = len(ps) - n_pl - n_kit
    nomes = [CURTO_RAMO.get(r["nome"], r["nome"].lower()) for r in RAMOS]
    lista = ", ".join(nomes[:-1]) + " e " + nomes[-1]
    return (f'    <div><strong>{len(RAMOS)} ramos</strong><span>{E(lista)}</span></div>\n'
            f'    <div><strong>{n_pl} planilhas</strong><span>para Excel, com manual</span></div>\n'
            f'    <div><strong>{n_bk} books</strong><span>em PDF, para ler no celular ou imprimir</span></div>\n'
            f'    <div><strong>{n_kit} kits</strong><span>contratos, planilhas, locação e temporada</span></div>\n')


def atualiza_vitrine():
    caminho = os.path.join(PUBLIC, "educacional", "index.html")
    s = open(caminho, encoding="utf-8").read()
    a, b = "<!-- LINKS:inicio -->", "<!-- LINKS:fim -->"
    i, j = s.index(a) + len(a), s.index(b)
    s = s[:i] + "\n" + tabela_links() + s[j:]
    grupos, opcoes = bloco_outras()
    for (a, b), novo in (((("<!-- OUTRAS:inicio -->", "<!-- OUTRAS:fim -->")), grupos), ((("<!-- OPCOES:inicio -->", "<!-- OPCOES:fim -->")), opcoes),
                         ((("<!-- RAMOS:inicio -->", "<!-- RAMOS:fim -->")), bloco_ramos()),
                         ((("<!-- FAIXA:inicio -->", "<!-- FAIXA:fim -->")), bloco_faixa())):
        i, j = s.index(a) + len(a), s.index(b)
        s = s[:i] + "\n" + novo + "    " + s[j:]
    open(caminho, "w", encoding="utf-8").write(s)
    print("ok tabela de links em /educacional/")


def main():
    for p in PRODUTOS:
        d = os.path.join(PUBLIC, "educacional", p["slug"])
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
            f.write(pagina(p))
        print("ok", f"/educacional/{p['slug']}/")
    atualiza_vitrine()
    from gerar_ramo import pagina_ramo
    for r in RAMOS:
        if r["pagina"]:
            d = os.path.join(PUBLIC, r["slug"])
            os.makedirs(d, exist_ok=True)
            with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
                f.write(pagina_ramo(r))
            print("ok", f"/{r['slug']}/")


if __name__ == "__main__":
    main()
