# Página de um ramo (/clinicas/ e, depois, os outros). Chamado por gerar_paginas.py.
# Textos vêm de ramos.py e dos produtos (outras_areas.py). Nada de número inventado.
import html

from produtos import PRODUTOS as _IMOB
from outras_areas import OUTRAS_AREAS
from ramos import CLINICAS

E = html.escape
SITE = "https://www.minutei.app.br"
TEXTOS = {"clinicas": CLINICAS}
PRODUTOS = _IMOB + OUTRAS_AREAS


def card(p):
    c = p["card"]
    forma = " retrato" if c["forma"] == "retrato" else ""
    w, h = (c.get("w", 800), c.get("h", 800))
    itens = "".join(f"<li>{E(x)}</li>" for x in p["oferta"])
    if p["status"] == "venda":
        pe = (f'<span class="preco">{p["preco"]}<small>pagamento único</small></span>'
              f'<a class="btn btn-acao" href="{p["checkout"]}" data-produto="{p["slug"]}" rel="noopener">Comprar</a>')
    else:
        pe = f'<span class="preco">{p["preco"]}<small>em breve</small></span>'
    return (f'<article class="rcard"><div class="rcard-img{forma}"><img src="{c["img"]}" alt="Capa: {E(p["nome"])}" width="{w}" height="{h}" loading="lazy" /></div>'
            f'<div class="rcard-corpo"><span class="tipo">{E(p["tipo"])}</span><h3>{E(p["nome"])}</h3><p>{E(p["resumo"])}</p>'
            f'<ul class="checks">{itens}</ul>'
            f'<a class="link-mais" href="/educacional/{p["slug"]}/">Ver tudo o que vem</a>'
            f'<div class="rcard-pe">{pe}</div></div></article>')


def pagina_ramo(r):
    t = TEXTOS[r["slug"]]
    ps = [p for p in PRODUTOS if p.get("area") == r["area"]]
    url = f"{SITE}/{r['slug']}/"
    desc = f"Materiais do Minutei para {r['titulo'].lower()}: " + " e ".join(p["nome"] for p in ps) + ". Pagamento único e 7 dias de garantia na Hotmart."
    cards = "".join(card(p) for p in ps)
    dores = "".join(f'<div class="rdor"><q>{E(a)}</q><p>{E(b)}</p></div>' for a, b in t["dores"])
    sis = "".join(f"<li>{E(x)}</li>" for x in t["sistema_itens"])
    faq = "".join(f"<details><summary>{E(a)}</summary><p>{E(b)}</p></details>" for a, b in t["faq"])
    capas = "".join(f'<img src="{p["card"]["img"]}" alt="" width="800" height="800" />' for p in ps[:2])
    return f"""<!doctype html>
<html lang="pt-BR">
<head>
<!-- Gerado por scripts/educacional/gerar_ramo.py. Edite ramos.py, não este arquivo. -->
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
<title>Minutei {E(r['nome'])} — materiais para {E(r['titulo'].lower())}</title>
<meta name="description" content="{E(desc)}" />
<link rel="canonical" href="{url}" />
<meta property="og:type" content="website" />
<meta property="og:title" content="Minutei {E(r['nome'])}" />
<meta property="og:description" content="{E(desc)}" />
<meta property="og:url" content="{url}" />
<meta property="og:image" content="{SITE}{ps[0]['card']['img']}" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" type="image/svg+xml" href="{r['icone']}" />
<link rel="preload" href="/brand/fonts/Metropolis-ExtraBold.woff" as="font" type="font/woff" crossorigin />
<link rel="stylesheet" href="/educacional/produto.css?v=1" />
<style>
  :root {{ --nicho: {r['cor']}; --nicho-claro: {r.get('claro', r['cor'])}; --nicho-fundo: {r.get('fundo', '#F7F9FC')}; }}
  .marca img.logo {{ height: 30px; width: auto; }}
  .hero::before {{ background: radial-gradient(55% 60% at 78% 30%, color-mix(in srgb, var(--nicho) 38%, transparent), transparent 70%); }}
  .hero h1 em, .hero .olho {{ color: var(--nicho-claro); }}
  .hero-brinde {{ margin-top: 14px; font-size: 15px; color: rgba(255,255,255,.85); }}
  .hero-brinde strong {{ color: #fff; }}
  .hero-brinde a {{ color: #fff; text-decoration: underline; text-underline-offset: 3px; }}
  .olho {{ color: var(--nicho); }}
  .ramo-capas {{ position: relative; min-height: 380px; }}
  .ramo-capas img {{ position: absolute; width: 62%; border-radius: 14px; box-shadow: 0 24px 60px rgba(10,22,40,.18); }}
  .ramo-capas img:first-child {{ left: 0; top: 30px; transform: rotate(-4deg); }}
  .ramo-capas img:last-child {{ right: 0; top: 0; transform: rotate(3deg); }}
  .rcards {{ display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }}
  .rcard {{ background: #fff; border: 1px solid var(--line); border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; }}
  .rcard-img img {{ width: 100%; height: auto; display: block; }}
  .rcard-corpo {{ padding: 22px 24px 24px; display: flex; flex-direction: column; gap: 10px; flex: 1; }}
  .rcard .tipo {{ font-size: 13px; font-weight: 700; color: var(--nicho); text-transform: uppercase; letter-spacing: .04em; }}
  .rcard h3 {{ font-size: 22px; }}
  .rcard .checks {{ margin: 4px 0; }}
  .rcard .link-mais {{ font-weight: 600; color: var(--ink); }}
  .rcard-pe {{ margin-top: auto; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-top: 14px; border-top: 1px solid var(--line); }}
  .rcard .preco {{ font-size: 26px; font-weight: 800; color: var(--ink); display: flex; flex-direction: column; line-height: 1.1; }}
  .rcard .preco small {{ font-size: 13px; font-weight: 400; color: var(--muted); }}
  .rdores {{ display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }}
  .rdor {{ background: #fff; border-left: 4px solid var(--nicho); border-radius: 10px; padding: 18px 20px; }}
  .rdor q {{ display: block; font-weight: 700; color: var(--ink); font-size: 18px; margin-bottom: 6px; quotes: "“" "”"; }}
  .rdor p {{ color: var(--ink-2); margin: 0; }}
  .em-preparo {{ background: var(--ink); color: #fff; border-radius: 20px; padding: 40px; display: grid; grid-template-columns: 1.2fr 1fr; gap: 36px; }}
  .em-preparo h2, .em-preparo h3 {{ color: #fff; }}
  .em-preparo .olho {{ color: var(--nicho-claro); }}
  .em-preparo p, .em-preparo li {{ color: #D6DEEA; }}
  .em-preparo small {{ color: #A9B6C8; display: block; margin-top: 14px; }}
  .em-preparo form {{ display: flex; flex-direction: column; gap: 10px; background: rgba(255,255,255,.06); border-radius: 14px; padding: 22px; }}
  .em-preparo label {{ font-weight: 600; }}
  .em-preparo input {{ font: inherit; padding: 12px 14px; border-radius: 10px; border: 1px solid #33435A; background: #fff; color: var(--ink); }}
  @media (max-width: 820px) {{
    .rcards, .rdores, .em-preparo {{ grid-template-columns: 1fr; }}
    .em-preparo {{ padding: 26px; }}
    .ramo-capas {{ min-height: 260px; }}
  }}
</style>
</head>
<body>

<div class="produtos"><div class="wrap"><span>Minutei</span><a href="/">CRM</a><a href="/contratos/">Contratos</a><a href="/educacional/">Educacional</a><a href="/{r['slug']}/" aria-current="page">{E(r['nome'])}</a></div></div>

<header class="topo">
  <div class="wrap">
    <a class="marca" href="/{r['slug']}/" aria-label="Minutei {E(r['nome'])}, início"><img class="logo" src="{r['logo']}" alt="Minutei {E(r['nome'])}" /></a>
    <nav aria-label="Seções">
      <a class="so-largo" href="#materiais">Materiais</a>
      <a class="so-largo" href="#sistema">Sistema</a>
      <a class="so-largo" href="#duvidas">Dúvidas</a>
      <a class="btn btn-acao" href="#materiais">Ver os materiais</a>
    </nav>
  </div>
</header>

<main>
<section class="hero">
  <div class="wrap">
    <nav class="trilha" aria-label="Você está em"><a href="/educacional/">Educacional</a><span aria-hidden="true">/</span><span>{E(r['nome'])}</span></nav>
    <div class="hero-grade">
      <div>
        <span class="olho">Minutei para {E(r['titulo'].lower())}</span>
        <h1>{t['h1']}</h1>
        <p class="lead">{E(t['lead'])}</p>
        <div class="hero-acoes"><a class="btn btn-acao btn-lg" href="#materiais">Ver os materiais</a><a class="btn btn-claro btn-lg" href="#sistema">Conhecer o sistema</a></div>
        <p class="hero-nota">Pagamento único · Arquivos para baixar · 7 dias de garantia na Hotmart</p>
        {f'<p class="hero-brinde"><strong>Grátis:</strong> <a href="{r["brinde"]["url"]}" data-evento="brinde_{r["slug"]}">{E(r["brinde"]["texto"])}</a></p>' if r.get("brinde") else ''}
      </div>
      <div class="ramo-capas" aria-hidden="true">{capas}</div>
    </div>
  </div>
</section>

<section class="secao catalogo" aria-labelledby="dores-t">
  <div class="wrap">
    <div class="secao-cab"><span class="olho">Comece pelo que pesa hoje</span><h2 id="dores-t">Alguma destas perguntas é sua?</h2></div>
    <div class="rdores">{dores}</div>
  </div>
</section>

<section class="secao" id="materiais" aria-labelledby="materiais-t">
  <div class="wrap">
    <div class="secao-cab"><span class="olho">Os materiais da clínica</span><h2 id="materiais-t">Escolha por onde começar</h2>
      <p class="lead">O book explica o que muda. A planilha faz a conta com os seus números.</p></div>
    <div class="rcards">{cards}</div>
  </div>
</section>

<section class="secao catalogo" id="sistema" aria-labelledby="sistema-t">
  <div class="wrap">
    <div class="em-preparo">
      <div>
        <span class="olho">Em preparo</span>
        <h2 id="sistema-t">{E(t['sistema_h'])}</h2>
        <p>{E(t['sistema_p'])}</p>
        <ul class="checks">{sis}</ul>
        <small>{E(t['sistema_nota'])}</small>
      </div>
      <form id="formRamo">
        <h3>Quero saber quando abrir</h3>
        <label for="ramo-email">Seu e-mail</label>
        <input id="ramo-email" type="email" name="email" required placeholder="seu@email.com.br" autocomplete="email" />
        <button class="btn btn-acao btn-lg" type="submit">Avise-me</button>
        <small>Abre o seu e-mail com a mensagem pronta para contato@minutei.app.br.</small>
      </form>
    </div>
  </div>
</section>

<section class="secao" id="duvidas" aria-labelledby="duvidas-t">
  <div class="wrap">
    <div class="secao-cab"><h2 id="duvidas-t">Dúvidas comuns</h2></div>
    <div class="duvidas">{faq}</div>
    <p class="aviso-final">Os exemplos dos materiais usam nomes e valores fictícios. Os materiais informam e não substituem o contador nem o advogado.</p>
  </div>
</section>
</main>

<footer>
  <div class="wrap">
    <a href="/" aria-label="Minutei"><img src="/brand/minutei-logo-light.png" alt="Minutei" /></a>
    <nav aria-label="Rodapé">
      <a href="/">Minutei CRM</a>
      <a href="/contratos/">Minutei Contratos</a>
      <a href="/educacional/">Educacional</a>
      <a href="/blog/">Blog</a>
      <a href="mailto:contato@minutei.app.br">contato@minutei.app.br</a>
    </nav>
    <p>© 2026 Minutei</p>
  </div>
</footer>

<script>
  document.querySelectorAll('[data-produto]').forEach(function (a) {{
    a.addEventListener('click', function () {{
      try {{ fbq('track', 'InitiateCheckout', {{ content_ids: [a.dataset.produto], content_name: a.dataset.produto }}); }} catch (e) {{}}
      try {{ gtag('event', 'begin_checkout', {{ item_name: a.dataset.produto, origem: 'ramo-{r['slug']}' }}); }} catch (e) {{}}
    }});
  }});
  document.getElementById('formRamo').addEventListener('submit', function (e) {{
    e.preventDefault();
    var email = e.target.email.value.trim();
    if (!email) return;
    try {{ gtag('event', 'generate_lead', {{ origem: 'ramo-{r['slug']}', item_name: 'sistema' }}); }} catch (err) {{}}
    window.location.href = 'mailto:contato@minutei.app.br'
      + '?subject=' + encodeURIComponent('Minutei {r['nome']}: quero saber quando abrir')
      + '&body=' + encodeURIComponent('Meu e-mail: ' + email + '\\n\\nQuero ser avisado quando o Minutei para {r['titulo'].lower()} abrir.');
  }});
</script>
</body>
</html>
"""
