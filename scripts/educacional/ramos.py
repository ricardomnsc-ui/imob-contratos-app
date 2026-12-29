# Os ramos atendidos pelo Minutei Educacional.
# "area" é a mesma chave de AREAS (outras_areas.py). "pagina" diz se o ramo já
# tem página própria (/<slug>/); quem não tem cai no Educacional com a aba do ramo.
# Cores: imobiliárias, clínicas e veículos vêm da marca do ecossistema
# (previa-ecossistema, 22/12/2026). Autônomos e comércio ainda não têm cor
# aprovada: as duas abaixo são provisórias.

RAMOS = [
  {"area": "imob", "slug": "imobiliarias", "nome": "Imobiliário", "titulo": "Corretores e imobiliárias",
   "cor": "#3B9CFF", "icone": "/brand/ramos/minutei-imobiliarias-icone.svg", "pagina": False,
   "frase": "Esqueci de retornar um cliente e ele comprou com outro."},
  {"area": "saude", "slug": "clinicas", "nome": "Clínicas", "titulo": "Clínicas e consultórios",
   "cor": "#B4306A", "claro": "#FF8FBC", "fundo": "#FBEAF1",
   "icone": "/brand/ramos/minutei-clinicas-icone.svg", "logo": "/brand/ramos/minutei-clinicas-fundo-claro.svg", "pagina": True,
   "frase": "Não sei quanto sobra de cada atendimento depois da taxa e do imposto.",
   "brinde": {"url": "/clinicas/fichas-gratis/", "texto": "duas fichas para conferir o preço em 2027"}},
  {"area": "autonomos", "slug": "autonomos", "nome": "Autônomos", "titulo": "Autônomos e prestadores",
   "cor": "#0F8F84", "icone": "/brand/ramos/minutei-autonomos-icone.svg", "pagina": False,
   "frase": "Cobro pelo que o mercado cobra e não sei quanto guardar para o imposto."},
  {"area": "carros", "slug": "lojas-de-carros", "nome": "Lojas de carros", "titulo": "Lojas de carros",
   "cor": "#7A5C00", "icone": "/brand/ramos/minutei-veiculos-icone.svg", "pagina": False,
   "frase": "Vendi o carro e não sei quanto ele deixou depois dos impostos."},
  {"area": "comercio", "slug": "comercio", "nome": "Comércio", "titulo": "Lojas, restaurantes e salões",
   "cor": "#4E7A1E", "icone": "/brand/ramos/minutei-comercio-icone.svg", "pagina": False,
   "frase": "Não sei montar a escala com duas folgas sem fechar a loja."},
  # Cor provisória (a da demonstração, #B7E36A, não dá para ler em fundo branco).
  {"area": "temporada", "slug": "temporada", "nome": "Temporada", "titulo": "Locação por temporada",
   "cor": "#5E4BB0", "icone": "/brand/ramos/minutei-temporada-icone.svg", "pagina": False,
   "frase": "A diária entra, mas não sei quanto sobra depois da plataforma e da limpeza."},
  # Cores e ícones provisórios (29/12/2026), ainda sem aprovação.
  {"area": "pessoal", "slug": "casa-e-familia", "nome": "Casa e família", "titulo": "Casa e família",
   "cor": "#C2410C", "icone": "/brand/ramos/minutei-pessoal-icone.svg", "pagina": False,
   "frase": "O dinheiro entra e some, e eu não sei para onde foi."},
  {"area": "condominio", "slug": "condominios", "nome": "Condomínios", "titulo": "Condomínios e síndicos",
   "cor": "#475569", "icone": "/brand/ramos/minutei-condominios-icone.svg", "pagina": False,
   "frase": "A portaria 24 horas com quatro pessoas deixa um turno vazio."},
]

# Página de Clínicas. O sistema para clínicas ainda não está à venda: a página
# só mostra o que já existe no Minutei hoje e pede o contato. Sem preço do
# sistema (os preços das fichas de nicho não foram aprovados).
CLINICAS = {
  "h1": "Preço, imposto e atendimento da clínica <em>no lugar</em>",
  "lead": "Um book sobre a reforma tributária no consultório e uma planilha para saber quanto sobra de cada atendimento. Pagamento único, arquivos para baixar.",
  "dores": [
    ("Mudo o preço em 2027 ou espero?", "O book mostra como trocar o imposto velho pelo novo no preço, sem somar os dois."),
    ("O tratamento em dez vezes: em que mês pesa o imposto?", "O book mostra em que mês o imposto pesa no caixa."),
    ("O convênio paga pouco e ainda glosa.", "A planilha faz a conta de cada convênio, já com a glosa."),
    ("A maquininha come uma parte que eu não vejo.", "A planilha mostra a taxa e o caixa de 1 a 12 parcelas."),
  ],
  "sistema_h": "O sistema do Minutei para clínicas",
  "sistema_p": "Do anúncio até a avaliação marcada. O sistema vai mostrar quem chamou, quem respondeu e quem ficou esperando. Ainda não está à venda: deixe o seu e-mail para saber quando abrir.",
  "sistema_itens": [
    "Página de contato para a bio e os anúncios",
    "Fila de atendimento, com prazo para responder",
    "Funil com as etapas que a clínica definir",
    "Retorno do dia, com a mensagem pronta para o WhatsApp",
  ],
  "sistema_nota": "Prontuário, exame e foto clínica continuam no sistema que você já usa. O Minutei guarda só o contato e o interesse.",
  "faq": [
    ("Preciso comprar os dois?", "Não. Cada material é vendido separado, com pagamento único e 7 dias de garantia na Hotmart."),
    ("Serve para quem atende como pessoa física?", "Sim. O book tem uma parte para quem atende como pessoa física, outra para o Simples e outra para o lucro presumido."),
    ("A planilha substitui o meu sistema de gestão?", "Não. Ela faz a conta do preço de cada procedimento. Agenda, prontuário e financeiro continuam no seu sistema."),
    ("O sistema para clínicas já pode ser contratado?", "Ainda não. Quem deixar o e-mail é avisado primeiro quando abrir."),
  ],
}
