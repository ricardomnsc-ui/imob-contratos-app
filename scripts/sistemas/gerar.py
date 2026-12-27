# Gera public/sistema-para-<nicho>/index.html a partir de nichos.py.
# O visual vem do <style> da home (public/index.html): mudou lá, rode de novo aqui.
#   python3 scripts/sistemas/gerar.py
import re, pathlib, html
from PIL import Image
from nichos import N, MOSTRAR_PRECO
R = pathlib.Path(__file__).resolve().parents[2] / 'public'
HOME = (R / 'index.html').read_text(encoding='utf-8')
ESTILO = re.search(r'<style>(.*?)</style>', HOME, re.S).group(1)
MEDIDA = re.search(r'(<!-- Google tag.*?)<meta charset', HOME, re.S)
MEDIDA = MEDIDA.group(1) if MEDIDA else re.search(r'(<script async src="https://www\.googletagmanager.*?)<meta charset', HOME, re.S).group(1)
BARRA = [('/', 'CRM'), ('/contratos/', 'Contratos')] + [(f'/sistema-para-{n["slug"]}/', n['nome']) for n in N] + [('/educacional/', 'Educacional')]
ATUAL = ' aria-current="page"'
a = lambda t: html.escape(t, quote=True)

EXTRA = '''
  /* Próprio das páginas por nicho */
  .marca b { color: var(--nicho); }
  .marca img { border-radius: 7px; }
  .topo nav a.btn-acao, .topo nav a.btn-acao:hover { color: #fff; text-decoration: none; }
  .passo-etapa { color: var(--nicho); }
  .situacao { border-left: 3px solid var(--nicho); padding: 4px 0 4px 16px; font-size: 16px; max-width: 31em; }
  .situacao strong { color: var(--ink); }
  .dor .secao-cab { margin-bottom: 48px; }
  .dor-lista li { border-top-color: var(--nicho); }
  .passo-visual.so { display: flex; justify-content: center; background: color-mix(in srgb, var(--nicho) 9%, #fff); border-radius: 20px; padding: 40px 24px; }
  .passo-visual .so-celular { width: 100%; max-width: 280px; }
  .destaque-n { background: var(--ink); color: #C9D3E0; overflow: hidden; }
  .destaque-n h2 { color: #fff; }
  .destaque-n p { margin-top: 20px; font-size: 19px; line-height: 1.55; }
  .destaque-grade { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 64px; align-items: center; }
  .destaque-n .papel { margin: 0; border-top: 6px solid var(--nicho-claro); background: #fff; box-shadow: 0 30px 60px -30px rgba(0,0,0,.6); }
  .destaque-n .celular { margin: 0 auto; max-width: 300px; border: 1px solid rgba(255,255,255,.18); }
  .modulos div { padding: 24px 0; }
  .modulos dt { display: block; }
  .previsto { display: grid; gap: 0 48px; border-top: 2px solid var(--ink); }
  .previsto li { padding: 28px 0; }
  .previsto b { display: block; font-size: 44px; font-weight: 800; letter-spacing: -.03em; line-height: 1.1; color: var(--ink); margin: 8px 0; }
  .previsto b small { font-size: 16px; font-weight: 400; letter-spacing: 0; color: var(--muted); }
  .previsto { list-style: none; padding: 0; margin: 0; }
  .conversa .lead a { color: #fff; }
  @media (min-width: 901px) { .previsto { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (max-width: 900px) {
    .destaque-grade { grid-template-columns: 1fr; gap: 40px; }
    .hero-visual { margin-top: 64px; }
    .situacao { order: 6; margin-bottom: 56px; }
    .passo-visual.so { margin-right: 0; padding: 28px 16px; }
    .previsto li + li { border-top: 1px solid var(--line); }
  }
'''

def img(n, nome, alt, sizes, cel=False, topo=False):
    base = R / 'img' / 'sistemas' / n['slug']
    w, h = Image.open(base / f'{nome}.webp').size
    u = f'/img/sistemas/{n["slug"]}/{nome}'
    carga = 'fetchpriority="high"' if topo else 'loading="lazy"'
    return f'<img src="{u}.webp" srcset="{u}.webp {w}w, {u}@2x.webp {2*w}w" sizes="{sizes}" width="{w}" height="{h}" alt="{a(alt)}" {carga} />'

def visual(n, cod, alt):
    if cod.startswith('cel:'):
        return f'<figure class="passo-visual so" style="margin-left:0;margin-top:0;margin-bottom:0"><div class="celular so-celular">{img(n, cod[4:], alt, "280px")}</div></figure>'
    return f'<figure class="passo-visual" style="margin-left:0;margin-top:0;margin-bottom:0"><div class="tela">{img(n, cod, alt, "(max-width: 900px) 100vw, 700px")}</div></figure>'

def pagina(n):
    url = f'https://www.minutei.app.br/sistema-para-{n["slug"]}/'
    h = n['hero']
    li = lambda L: ''.join(f'<li>{x}</li>' for x in L)
    barra = ''.join(f'<a href="{u}"{ATUAL if t == n["nome"] else ""}>{t}</a>' for u, t in BARRA)
    icone = f'/img/sistemas/{n["slug"]}/icone.svg'
    passos = ''.join(f'''
      <li class="passo">
        <div>
          <p class="passo-etapa">{e}</p>
          <h3>{t}</h3>
          <p>{p}</p>
          <ul class="itens">{li(it)}</ul>
        </div>
        {visual(n, im, al)}
      </li>''' for e, t, p, it, im, al in n['passos'])
    d = n['destimg']
    dest = (f'<div class="celular">{img(n, d[4:], n["destalt"], "300px")}</div>' if d.startswith('cel:')
            else f'<figure class="papel">{img(n, d, n["destalt"], "(max-width: 900px) 100vw, 640px")}</figure>')
    preco = f'''
<section class="secao" id="preco" aria-labelledby="preco-t">
  <div class="wrap">
    <div class="secao-cab"><h2 id="preco-t">{n["precot"]}</h2><p class="lead">Este é o preço previsto para o lançamento. Ainda não dá para contratar.</p></div>
    <ul class="previsto">{"".join(f'<li><h3>{x}</h3><b>{y} <small>por mês</small></b><p>{z}</p></li>' for x, y, z in n["preco"])}</ul>
  </div>
</section>
''' if MOSTRAR_PRECO else ''
    duv = n['duv'] + [('Já posso contratar?', 'Ainda não. Quem deixar o contato vê o sistema funcionando e é avisado primeiro quando abrir.'),
                      ('As telas desta página são reais?', 'São telas do próprio sistema, com empresa, nomes e valores de exemplo.')]
    extra = ''.join(f'<p class="lead">{x}</p>' for x in n.get('extra', ()))
    return f'''<!doctype html>
<html lang="pt-BR">
<head>
<!-- Gerado por scripts/sistemas/gerar.py. Edite nichos.py, não este arquivo. -->
{MEDIDA}<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Minutei {n["nome"]}: {n["titulo"]}</title>
<meta name="description" content="{a(n["desc"])}" />
<link rel="canonical" href="{url}" />
<meta property="og:type" content="website" />
<meta property="og:title" content="Minutei {n["nome"]}: {a(n["h1"].rstrip("."))}" />
<meta property="og:description" content="{a(n["desc"])}" />
<meta property="og:url" content="{url}" />
<meta property="og:image" content="https://www.minutei.app.br/img/sistemas/{n["slug"]}/og.png" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" type="image/svg+xml" href="{icone}" />
<link rel="apple-touch-icon" href="/brand/apple-touch-icon.png?v=2" />
<link rel="preload" href="/brand/fonts/Metropolis-ExtraBold.woff" as="font" type="font/woff" crossorigin />
<style>{ESTILO}  :root {{ --nicho: {n["cor"]}; --nicho-claro: {n["claro"]}; }}{EXTRA}</style>
</head>
<body>

<div class="produtos"><div class="wrap"><span>Minutei</span>{barra}</div></div>

<header class="topo">
  <div class="wrap">
    <a class="marca" href="/sistema-para-{n["slug"]}/" aria-label="Minutei {n["nome"]}, início"><img src="{icone}" alt="" width="30" height="30" /><span>Minutei <b>{n["nome"]}</b></span></a>
    <nav aria-label="Seções">
      <a class="so-largo" href="#como-funciona">Como funciona</a>
      {'<a class="so-largo" href="#preco">Preço</a>' if MOSTRAR_PRECO else ''}
      <a class="so-largo" href="#duvidas">Dúvidas</a>
      <a class="btn btn-acao" href="#conversa" data-evento="topo">Quero ver funcionando</a>
    </nav>
  </div>
</header>

<main>

<section class="hero">
  <div class="wrap hero-grade">
    <div class="hero-texto">
      <h1>{n["h1"]}</h1>
      <p class="lead">{n["sub"]}</p>
      <div class="hero-acoes">
        <a class="btn btn-acao btn-lg" href="#conversa" data-evento="hero">Quero ver funcionando</a>
        <a class="btn btn-contorno btn-lg" href="#como-funciona">Ver as telas</a>
      </div>
      <p class="situacao"><strong>Ainda não está à venda.</strong> {n["pub"]} Quem deixar o contato agora vê o sistema primeiro.</p>
    </div>
    <div class="hero-visual">
      <figure class="tela" style="margin:0">{img(n, h[0], h[1], "(max-width: 900px) 100vw, 760px", topo=True)}</figure>
      <div class="celular">{img(n, h[2], h[3], "190px")}</div>
    </div>
  </div>
</section>

<div class="troca">
  <div class="wrap">
    <p>Um sistema no lugar de:</p>
    <ul>{li(n["troca"])}</ul>
  </div>
</div>

<section class="dor secao" aria-labelledby="dor-t">
  <div class="wrap">
    <div class="secao-cab"><h2 id="dor-t">{n["dor"]}</h2><p class="lead">{n["dorp"]}</p></div>
    <ul class="dor-lista">{"".join(f"<li><h3>{x}</h3><p>{y}</p></li>" for x, y in n["dores"])}</ul>
  </div>
</section>

<section class="secao" id="como-funciona" aria-labelledby="caminho-t" style="padding-top:0">
  <div class="wrap">
    <div class="secao-cab"><h2 id="caminho-t">{n["cam"]}</h2><p class="lead">{n["camp"]}</p></div>
    <ol class="caminho">{passos}
    </ol>
  </div>
</section>

<section class="destaque-n secao" aria-labelledby="dest-t">
  <div class="wrap destaque-grade">
    <div><h2 id="dest-t">{n["dest"]}</h2>{"".join(f"<p>{x}</p>" for x in n["destp"])}</div>
    {dest}
  </div>
</section>

<section class="secao" aria-labelledby="mais-t">
  <div class="wrap">
    <div class="secao-cab"><h2 id="mais-t">E o que mais vem junto.</h2></div>
    <dl class="modulos">{"".join(f"<div><dt>{x}</dt><dd>{y}</dd></div>" for x, y in n["mod"])}</dl>
  </div>
</section>
{preco}
<section class="conversa secao" id="conversa" aria-labelledby="conversa-t">
  <div class="wrap conversa-grade">
    <div>
      <h2 id="conversa-t">Veja funcionando em 20 minutos.</h2>
      <p class="lead">Deixe seu contato e a gente chama você no WhatsApp. Você conta como trabalha hoje e vê o sistema com a tela aberta.</p>
      <p class="lead">Estamos ouvindo quem vive essa rotina antes de abrir. O que faltar para você entra na nossa lista.</p>
      {extra}
    </div>
    <form class="ficha" id="ficha" novalidate>
      <div class="campo inteiro"><label for="f-nome">Seu nome</label><input id="f-nome" name="nome" autocomplete="name" required maxlength="120" /></div>
      <div class="campo"><label for="f-whats">WhatsApp</label><input id="f-whats" name="whatsapp" type="tel" inputmode="tel" autocomplete="tel" placeholder="11 99999-9999" required maxlength="30" /></div>
      <div class="campo"><label for="f-email">E-mail <small>(opcional)</small></label><input id="f-email" name="email" type="email" autocomplete="email" maxlength="160" /></div>
      <div class="campo inteiro"><label for="f-emp">{n["femp"]} <small>(opcional)</small></label><input id="f-emp" name="imobiliaria" autocomplete="organization" maxlength="160" /></div>
      <div class="campo"><label for="f-tam">{n["fq"]}</label><select id="f-tam" name="pessoas"><option value="">Escolha</option>{"".join(f"<option>{x}</option>" for x in n["fo"])}</select></div>
      <div class="campo"><label for="f-sistema">O que usa hoje <small>(opcional)</small></label><input id="f-sistema" name="sistema" placeholder="Sistema, planilha ou caderno" maxlength="80" /></div>
      <div class="isca" aria-hidden="true"><label for="f-site">Site</label><input id="f-site" name="site" tabindex="-1" autocomplete="off" /></div>
      <p class="ficha-msg" id="ficha-msg" role="status" aria-live="polite"></p>
      <button class="btn btn-acao btn-lg" type="submit" id="ficha-btn">Quero que me chamem</button>
      <p class="ficha-aviso">Usamos seu contato só para essa conversa. <a href="/privacidade/">Aviso de privacidade</a>.</p>
    </form>
  </div>
</section>

<section class="secao" id="duvidas" aria-labelledby="duvidas-t">
  <div class="wrap">
    <div class="secao-cab"><h2 id="duvidas-t">Dúvidas.</h2></div>
    <div class="duvidas">{"".join(f"<details><summary>{x}</summary><p>{y}</p></details>" for x, y in duv)}</div>
  </div>
</section>

</main>

<footer>
  <div class="wrap">
    <a href="/" aria-label="Minutei"><img src="/brand/minutei-logo-light.png" alt="Minutei" /></a>
    <nav aria-label="Rodapé">{"".join(f'<a href="{u}">{t}</a>' for u, t in BARRA)}<a href="/privacidade/">Privacidade</a><a href="mailto:contato@minutei.app.br">contato@minutei.app.br</a></nav>
    <p>© 2026 Minutei</p>
  </div>
</footer>

<script>
  (function (b) {{ b.scrollLeft = b.querySelector('[aria-current]').offsetLeft - b.offsetLeft - 90; }})(document.querySelector('.produtos .wrap'));
  document.querySelectorAll('[data-evento]').forEach(function (a) {{
    a.addEventListener('click', function () {{ try {{ gtag('event', 'quero_ver', {{ posicao: a.dataset.evento, origem: 'sistema-{n["slug"]}' }}); }} catch (e) {{}} }});
  }});
  (function () {{
    var form = document.getElementById('ficha'), msg = document.getElementById('ficha-msg'), btn = document.getElementById('ficha-btn');
    function erro(t, campo) {{ msg.textContent = t; msg.className = 'ficha-msg erro'; if (campo) campo.focus(); }}
    form.addEventListener('submit', async function (ev) {{
      ev.preventDefault();
      var d = Object.fromEntries(new FormData(form).entries());
      d.produto = 'Minutei {n["nome"]}'; d.origem = 'sistema-{n["slug"]}';
      if ((d.nome || '').trim().length < 2) return erro('Diga seu nome para a gente saber com quem falar.', form.nome);
      var dig = (d.whatsapp || '').replace(/\\D/g, '');
      if (dig.length < 10 || dig.length > 13) return erro('Confira o WhatsApp: use DDD e número, como 11 99999-9999.', form.whatsapp);
      btn.disabled = true; btn.textContent = 'Enviando…'; msg.textContent = ''; msg.className = 'ficha-msg';
      try {{
        var r = await fetch('/api/interesse', {{ method: 'POST', headers: {{ 'Content-Type': 'application/json' }}, body: JSON.stringify(d) }});
        var j = await r.json().catch(function () {{ return {{}}; }});
        if (!r.ok) throw new Error(j.error || 'Não conseguimos registrar agora. Tente de novo em instantes.');
        try {{ gtag('event', 'generate_lead', {{ origem: 'sistema-{n["slug"]}' }}); }} catch (e) {{}}
        try {{ fbq('track', 'Lead', {{ content_name: 'sistema-{n["slug"]}' }}); }} catch (e) {{}}
        form.innerHTML = '<div class="ficha-ok" tabindex="-1"><h3></h3><p>A gente chama você no WhatsApp em até um dia útil para marcar a conversa.</p></div>';
        form.querySelector('h3').textContent = 'Recebemos, ' + d.nome.trim().split(' ')[0] + '.';
        form.querySelector('.ficha-ok').focus();
      }} catch (e) {{ btn.disabled = false; btn.textContent = 'Quero que me chamem'; erro(e.message); }}
    }});
  }})();
</script>
</body>
</html>
'''

if __name__ == '__main__':
    for n in N:
        p = R / f'sistema-para-{n["slug"]}'; p.mkdir(exist_ok=True)
        (p / 'index.html').write_text(pagina(n), encoding='utf-8')
        print(p.name)
