"""Barra de produtos do topo do site, uma só para todos os geradores.

As páginas escritas à mão (index, imob, contratos, corretor e educacional) levam a
mesma barra: ao mudar aqui, rode python3 scripts/menu.py para atualizá-las.
"""
import os, re

ITENS = [
    ("/imob/", "Imob"), ("/contratos/", "Contratos"),
    ("/sistema-para-sindicos/", "Síndicos"), ("/sistema-para-clinicas/", "Clínicas"),
    ("/sistema-para-arquitetos/", "Arquitetos"), ("/sistema-para-veiculos/", "Veículos"),
    ("/sistema-para-temporada/", "Temporada"), ("/educacional/", "Educacional"),
]
# No celular a barra rola de lado: começa mostrando a página atual.
ROLAR = ("<script>(function(){var b=document.querySelector('.produtos .wrap'),a=b.querySelector('[aria-current]');"
         "if(a)b.scrollLeft=a.offsetLeft-b.offsetLeft-90})()</script>")


def barra(atual=None):
    marca = ' aria-current="page"'
    links = "".join(f'<a href="{u}"{marca if u == atual else ""}>{t}</a>' for u, t in ITENS)
    # "Minutei" leva para a página da marca, com todos os produtos.
    inicio = '<a class="inicio" href="/" style="color:#fff;font-weight:600;padding-left:0">Minutei</a>'
    return f'<div class="produtos"><div class="wrap">{inicio}{links}</div></div>{ROLAR if atual else ""}'


if __name__ == "__main__":
    pub = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public")
    for arq, atual in [("index.html", None), ("imob/index.html", "/imob/"), ("contratos/index.html", "/contratos/"),
                       ("corretor.html", None), ("educacional/index.html", "/educacional/")]:
        p = os.path.join(pub, arq)
        s = open(p, encoding="utf-8").read()
        s, n = re.subn(r'<div class="produtos">.*?</div></div>(<script>.*?</script>)?', lambda _: barra(atual), s, count=1)
        assert n == 1, arq
        open(p, "w", encoding="utf-8").write(s)
        print("ok", arq)
