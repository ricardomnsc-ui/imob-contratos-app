# Os 14 materiais que já estavam à venda na Hotmart e ainda não tinham página (29/12/2026).
# Textos tirados das descrições cadastradas na Hotmart (cerebro/Agentes/minutei/producao e fila).
# Preços e links de pagamento conferidos no checkout da Hotmart em 29/12/2026.
# Nada de número inventado: os números que aparecem são os dos exemplos fictícios dos próprios arquivos.

IMG = "/img/educacional/p"


def _pag(pasta, itens):
    return {"tipo": "paginas", "titulo": "Veja por dentro", "itens": [(f"{IMG}/{pasta}/p{n}.webp", l) for n, l in itens]}


def _prints(pasta, itens):
    return {"tipo": "prints", "titulo": "Veja por dentro", "intro": "Imagens da planilha e do manual, com os exemplos fictícios que vêm no arquivo.",
            "itens": [(f"{IMG}/{pasta}/p{n}.webp", w, h, l) for n, w, h, l in itens]}


def _recebe(pasta, itens, capa=True):
    src = f"{IMG}/{pasta}/capa.webp" if capa else f"{IMG}/{pasta}/quadrada.webp"
    w, h = (724, 1025) if capa else (800, 800)
    return {"tipo": "recebe", "titulo": "O que você recebe", "img": {"src": src, "w": w, "h": h, "alt": ""}, "itens": itens}


def _faz(titulo, itens):
    return {"tipo": "recebe_lista", "titulo": titulo, "itens": itens}


def _base(slug, area, nome, curto, tipo, codigo, preco, pasta, resumo, descricao, h1, lead, livro):
    p = {"slug": slug, "area": area, "nome": nome, "curto": curto, "tipo": tipo, "status": "venda",
         "checkout": f"https://pay.hotmart.com/{codigo}?checkoutMode=10", "preco": preco,
         "card": {"img": f"{IMG}/{pasta}/quadrada.webp", "forma": "quadrada"},
         "resumo": resumo, "descricao": descricao, "h1": h1, "lead": lead}
    if livro:
        p["hero_livro"] = {"src": f"{IMG}/{pasta}/capa.webp", "w": 724, "h": 1025, "alt": f"Capa do book {nome}"}
    else:
        p["hero_img"] = {"src": f"{IMG}/{pasta}/quadrada.webp", "w": 800, "h": 800, "alt": nome}
    return p


_NAO_SUBST = "O material informa e não substitui o contador nem o advogado."
_FAQ_EXCEL = ("Funciona no Google Planilhas ou no celular?", "A planilha foi feita e conferida no Excel do computador. Ela não foi testada no Google Planilhas nem no app do celular. Para preencher, use o Excel no computador.")
_FAQ_FORMULA = ("Preciso saber mexer em fórmulas?", "Não. Você preenche os campos indicados no manual, e as contas se fazem sozinhas.")

NOVOS = []

# ------------------------------------------------------------------ IMOBILIÁRIO
p = _base("juros-em-2027", "imob", "Juros em 2027: como conversar com quem quer financiar", "book Juros em 2027", "Book em PDF",
          "T109222859R", "R$ 37", "juros-2027",
          "Como explicar a taxa, transformar juros em parcela e responder com calma quando a conversa chega no financiamento.",
          "Book em PDF para corretores: a taxa explicada em reais, SAC e Price, dez objeções com resposta e mensagens prontas. 45 páginas e sete fichas. R$ 37.",
          "Fale de juros com o cliente <em>sem travar a conversa</em>",
          "O book mostra como explicar a taxa, transformar juros em parcela e responder com calma, sem prever o futuro e sem empurrar o cliente para uma dívida.", True)
p["blocos"] = [
    _faz("O que você vai encontrar", [
        ("A diferença entre a Selic e a taxa do contrato", ""), ("Quanto os bancos cobraram em média, segundo o Banco Central", ""),
        ("SAC, Price, CET, entrada, prazo e renda com contas prontas", ""), ("Dez objeções, com a pergunta certa, uma resposta possível e o que não dizer", ""),
        ("Mensagens para enviar a simulação e voltar a falar com quem parou", ""), ("Portabilidade, pagamento antecipado e a conversa com o proprietário", "")]),
    _pag("juros-2027", [("03", "A conversa em uma página"), ("04", "Quanto os bancos cobraram"), ("05", "Quanto pesa um ponto"), ("07", "“A parcela não cabe”")]),
    _recebe("juros-2027", [("Book em PDF com 45 páginas", "Para ler no celular ou imprimir."), ("Sete fichas em A4", "Para usar no atendimento."),
                           ("Um exemplo fictício em todas as contas", "Do começo ao fim do book.")]),
    {"tipo": "quem", "sim": ["Corretores de imóveis que atendem clientes que precisam de financiamento."],
     "nao": ["Quem procura previsão de juros, indicação de banco ou promessa de aprovação. Só o banco informa a taxa e a parcela de cada cliente."]},
]
p["oferta"] = ["Book em PDF com 45 páginas", "Sete fichas em A4", "Dez objeções com resposta"]
p["faq"] = [("O book diz qual banco escolher?", "Não. Ele não indica banco e não prevê juros. As contas são estimativas, sem a TR."),
            ("Os números estão atualizados?", "Taxas e regras foram consultadas em 27 de dezembro de 2026 e podem mudar. Antes de falar de taxa com um cliente, faça uma simulação no banco.")]
p["aviso"] = "Os exemplos usam nomes e valores fictícios. O book não promete aprovação nem venda."
NOVOS.append(p)

p = _base("financiamento-ou-consorcio", "imob", "Financiamento ou consórcio? As duas contas lado a lado", "book Financiamento ou consórcio?", "Book em PDF",
          "Y109237716T", "R$ 37", "financiamento-consorcio",
          "Compare os dois caminhos com os mesmos números, com o aluguel da espera e três datas de contemplação, sem empurrar nenhum deles.",
          "Book em PDF para corretores e imobiliárias: financiamento e consórcio com os mesmos números, aluguel da espera e três datas de contemplação. 43 páginas e quatro fichas. R$ 37.",
          "Financiamento ou consórcio: <em>as duas contas</em> com os mesmos números",
          "O cliente pergunta “e se eu fizer um consórcio?”. Se você responde só com a taxa, a conta fica pela metade.", True)
p["blocos"] = [
    _faz("Dentro do book", [
        ("Como funcionam o financiamento, o consórcio, o sorteio e os tipos de lance", ""), ("Por que 11% ao ano e 21% do plano todo não se comparam", ""),
        ("Um exemplo completo, com parcela, reajuste, aluguel durante a espera e três datas de contemplação", ""),
        ("Até quando a espera compensa no exemplo, e o que muda esse resultado", ""), ("O uso do FGTS, a desistência, o atraso e a compra de carta contemplada", ""),
        ("O que você pode e o que não pode dizer, dez respostas, quatro mensagens e um roteiro de cinco minutos", "")]),
    _pag("financiamento-consorcio", [("03", "A diferença em uma página"), ("04", "A parcela ao longo do tempo"), ("05", "Tudo muda com a data"), ("06", "Até quando vale esperar?")]),
    _recebe("financiamento-consorcio", [("Book em PDF com 43 páginas", "Para ler no celular ou imprimir."),
                                        ("Quatro fichas em A4", "As duas contas, a primeira conversa, o que conferir antes de assinar o consórcio e a comparação de propostas.")]),
    {"tipo": "quem", "sim": ["Corretores e donos de imobiliária que atendem compradores em dúvida entre financiamento e consórcio."],
     "nao": ["Quem procura indicação de banco, administradora ou produto financeiro. O book não promete contemplação nem crédito."]},
]
p["oferta"] = ["Book em PDF com 43 páginas", "Quatro fichas em A4", "Dez respostas e quatro mensagens"]
p["faq"] = [("O book diz qual caminho é melhor?", "Não. Ele mostra as duas contas lado a lado e quando cada caminho costuma servir. A escolha é do cliente."),
            ("Os números estão atualizados?", "Regras e números oficiais foram consultados em 27 e 28 de dezembro de 2026 e podem mudar.")]
p["aviso"] = "Pessoas, imóveis, taxas e valores dos exemplos são fictícios. O book não substitui advogado nem consultor financeiro."
NOVOS.append(p)

p = _base("vou-pensar", "imob", "“Vou pensar”: as objeções do cliente e o que responder", "book “Vou pensar”", "Book em PDF",
          "F109236251B", "R$ 37", "vou-pensar",
          "22 objeções de quem compra, vende e aluga: o que está por trás, o que perguntar, uma resposta possível e o que não dizer.",
          "Book em PDF para corretores e imobiliárias: 22 objeções de quem compra, vende e aluga, 24 cartões para recortar e quatro fichas. 55 páginas. R$ 37.",
          "Descubra o que está por trás <em>do “vou pensar”</em>",
          "O cliente gostou, elogiou e disse “vou pensar”. O book ajuda a descobrir o motivo por trás da frase e a responder com honestidade, sem pressionar.", True)
p["blocos"] = [
    _faz("São 22 objeções", [
        ("De quem compra", "“Vou pensar”, “está caro”, “vi mais barato”, “preciso falar em casa”, “não quero assinar nada” e outras."),
        ("De quem vende", "“Sua comissão é alta”, “já tenho um corretor”, “anuncia mais alto”, “não dou exclusividade” e outras."),
        ("De quem aluga", "“Não tenho fiador”, “e se eu sair antes?” e outras."),
        ("Para cada uma", "O que pode estar por trás, o que perguntar, uma resposta possível e o que não dizer.")]),
    _pag("vou-pensar", [("02", "A mesma conversa, com perguntas"), ("03", "1. “Vou pensar”"), ("04", "Mais barato ou mais caro?"), ("05", "Os cartões para recortar")]),
    _recebe("vou-pensar", [("Book em PDF com 55 páginas", "Para ler no celular ou imprimir."),
                           ("24 cartões para imprimir e recortar", "A frase na frente, a pergunta e a resposta atrás. Dois vêm em branco para as suas frases."),
                           ("Quatro fichas em A4", "Usar os cartões, preparar a conversa, contar as objeções do mês e treinar a equipe.")]),
    {"tipo": "quem", "sim": ["Corretores, captadores e donos de imobiliária que atendem compradores, proprietários e inquilinos."],
     "nao": ["Quem procura frases para pressionar o cliente. As respostas são sugestões, e nenhuma garante venda."]},
]
p["oferta"] = ["Book em PDF com 55 páginas", "24 cartões para recortar", "Quatro fichas em A4"]
p["faq"] = [("Serve para treinar a equipe?", "Sim. Há um treino de 15 minutos e uma ficha para treinar a equipe com os cartões."),
            ("Como imprimir os cartões?", "Em A4, tamanho real, frente e verso, virando na borda longa. Teste com a primeira folha.")]
p["aviso"] = "Pessoas, imóveis e valores dos exemplos são fictícios. O book não substitui advogado."
NOVOS.append(p)

p = _base("plano-2027-do-corretor", "imob", "Plano 2027 do corretor: da meta de VGV à rotina da semana", "book Plano 2027 do corretor", "Book em PDF",
          "V109221236I", "R$ 27", "plano-2027",
          "Uma meta com conta por trás: do dinheiro de que você precisa em 2027 até os contatos e visitas de cada semana.",
          "Book em PDF para corretores: a conta do ano, a meta de vendas e de VGV, contatos e visitas por semana e o calendário de 2027. 41 páginas e sete fichas. R$ 27.",
          "A sua meta de 2027 <em>com conta por trás</em>",
          "O book começa pelo dinheiro de que você precisa em 2027. Depois passa pela comissão, pelo VGV, pelas visitas e pelos contatos de cada semana.", True)
p["blocos"] = [
    _faz("O que você vai montar", [
        ("A conta do ano, com reserva e parte dos impostos", ""), ("A meta de vendas e de VGV", ""),
        ("Quantos contatos, visitas, propostas e captações existem por trás de cada venda", ""), ("O calendário de 2027, com feriados e dias úteis", ""),
        ("A previsão das comissões que ainda vão cair", ""), ("Uma revisão de vinte minutos toda sexta", "")]),
    _pag("plano-2027", [("03", "O plano em uma página"), ("04", "Do dinheiro à meta"), ("05", "Três tamanhos de ano"), ("07", "A reunião com você mesmo")]),
    _recebe("plano-2027", [("Book em PDF com 41 páginas", "Para ler no celular ou imprimir."), ("Sete fichas em A4 para preencher", ""),
                           ("Um exemplo fictício em todas as contas", "Do começo ao fim.")]),
    {"tipo": "quem", "sim": ["Corretores de imóveis que vivem de comissão e querem planejar 2027."],
     "nao": ["Quem procura promessa de vendas ou de renda. A parte dos impostos deve ser confirmada com o seu contador."]},
]
p["oferta"] = ["Book em PDF com 41 páginas", "Sete fichas em A4", "Calendário de 2027"]
p["faq"] = [("Tem planilha junto?", "Não. O book traz fichas para preencher. Quem quer a conta pronta no Excel tem a Planilha Meta e VGV 2027, vendida separado."),
            ("E os feriados da minha cidade?", "O book traz os feriados nacionais. Feriados locais podem mudar e entram por sua conta.")]
p["aviso"] = "Os exemplos usam nomes e valores fictícios."
NOVOS.append(p)

p = _base("planilha-meta-e-vgv-2027", "imob", "Planilha Meta e VGV 2027", "Planilha Meta e VGV 2027", "Planilha para Excel",
          "X109221277Y", "R$ 27", "planilha-meta-vgv",
          "Quantas vendas pagam o seu ano, a meta de VGV e quantos contatos fazer por semana, com aviso de comissão atrasada.",
          "Planilha para Excel para corretores: meta de VGV a partir das suas contas, meta de cada mês com os feriados de 2027, até 300 vendas e equipe de até 20 corretores. R$ 27.",
          "Saiba quanto precisa vender <em>e se está no caminho</em>",
          "Você escreve as contas do mês, o valor médio dos imóveis e a sua parte na comissão. A planilha mostra quantas vendas pagam o ano, a meta de VGV e quantos contatos fazer por semana.", False)
p["blocos"] = [
    _faz("O que ela faz", [
        ("Divide a meta pelos meses de 2027, com feriados e férias", ""), ("Registra até 300 vendas e calcula a sua comissão", ""),
        ("Avisa quando uma comissão atrasa", ""), ("Compara contatos, visitas, propostas e captações com a meta", ""),
        ("Mostra se você está no ritmo até hoje e compara três tamanhos de ano", ""), ("Soma as metas de uma equipe de até 20 corretores", "")]),
    _prints("planilha-meta-vgv", [("02", 1046, 563, "O seu ano em uma página"), ("03", 524, 338, "A meta que cabe na sua vida"),
                                  ("04", 620, 338, "A meta de cada mês"), ("05", 651, 338, "Do contato à venda")]),
    _recebe("planilha-meta-vgv", [("Planilha para Excel", "Preenchida com um exemplo fictício, para você ver como funciona."), ("Manual em PDF", "")], capa=False),
    {"tipo": "quem", "sim": ["Corretores de imóveis e donos de imobiliária pequena que querem acompanhar metas."],
     "nao": ["Quem não tem o Excel. A planilha não calcula o seu imposto, não prevê vendas e não garante renda."]},
]
p["oferta"] = ["Planilha para Excel", "Exemplo fictício para apagar", "Manual em PDF"]
p["faq"] = [_FAQ_EXCEL, _FAQ_FORMULA]
NOVOS.append(p)

p = _base("tres-caminhos-da-compra", "imob", "Três Caminhos da Compra", "Três Caminhos da Compra", "Planilha para Excel",
          "L109243844K", "R$ 27", "planilha-tres-caminhos",
          "Financiar, entrar em um consórcio ou juntar para comprar à vista: os três caminhos lado a lado, em dinheiro de hoje.",
          "Planilha para Excel para corretores e imobiliárias: financiamento, consórcio e compra à vista lado a lado, com folha A4 para mandar ao cliente. R$ 27.",
          "Mostre ao cliente <em>os três caminhos</em> da compra",
          "Você digita o preço do imóvel, o dinheiro guardado, o aluguel e as propostas. A planilha mostra quando o cliente recebe a chave, quanto sai por mês e quanto paga no total.", False)
p["blocos"] = [
    _faz("O que ela faz", [
        ("Mostra quando o cliente recebe a chave, quanto sai por mês e quanto paga no total", ""), ("Compara Price e SAC e testa outra entrada e outro prazo", ""),
        ("Testa três datas de contemplação do consórcio, com lance próprio e embutido", ""), ("Calcula quanto tempo leva para juntar e comprar à vista", ""),
        ("Avisa se vai faltar dinheiro na hora da compra", ""), ("Compara até quatro bancos e quatro administradoras e monta uma folha A4 para o cliente", "")]),
    _prints("planilha-tres-caminhos", [("02", 818, 390, "Os três caminhos, lado a lado"), ("03", 754, 393, "E se a vez demorar?"),
                                       ("04", 1200, 513, "O caminho ano a ano"), ("05", 458, 393, "Folha para o cliente")]),
    _recebe("planilha-tres-caminhos", [("Planilha para Excel com oito abas", "Com gráficos e um casal fictício de exemplo."), ("Manual em PDF", "")], capa=False),
    {"tipo": "quem", "sim": ["Corretores de imóveis e donos de imobiliária que atendem compradores."],
     "nao": ["Quem quer que a planilha escolha pelo cliente. Os resultados são estimativas para conversar. Valem os números do banco e da administradora."]},
]
p["oferta"] = ["Planilha para Excel com oito abas", "Folha A4 para o cliente", "Manual em PDF"]
p["faq"] = [("A planilha promete contemplação ou crédito?", "Não. Ela não promete contemplação nem aprovação de crédito, e não diz qual caminho escolher."), _FAQ_EXCEL]
NOVOS.append(p)

p = _base("kit-carteira-de-locacao", "imob", "Kit Carteira de Locação", "Kit Carteira de Locação", "Kit com planilha, modelos e manual",
          "R109237124D", "R$ 97", "kit-carteira-locacao",
          "A rotina completa para administrar aluguéis, da conversa com o proprietário à devolução das chaves: planilha, 13 modelos em Word e manual.",
          "Kit para corretores com Creci e imobiliárias pequenas: planilha para até 150 contratos, 13 modelos em Word, 10 exemplos, manual de 42 páginas e 8 checklists. R$ 97.",
          "Administre aluguéis <em>com uma rotina do começo ao fim</em>",
          "Da conversa com o proprietário à devolução das chaves. Feito para corretores com Creci e imobiliárias pequenas que querem começar ou organizar uma carteira de locação residencial.", True)
p["blocos"] = [
    _faz("O que vem no kit", [
        ("Planilha com sete abas", "Resumo, carteira, mês, relatório do proprietário, captação, cálculos e taxa. Aceita até 150 contratos."),
        ("Treze modelos em Word", "Roteiro de captação, proposta, condições da administração, cadastro, laudo de vistoria, recibos de chaves, 24 mensagens, reajuste, acerto de saída e outros."),
        ("Dez exemplos preenchidos", "Com pessoas e valores fictícios."),
        ("Manual de 42 páginas", "Com as contas de atraso, repasse, reajuste, multa e caução."),
        ("Oito checklists em A4", "E uma folha de controle para imprimir."),
        ("A mesma história em tudo", "Ela aparece na planilha, nos modelos e no manual. Assim, você vê de onde sai cada número.")]),
    _pag("kit-carteira-locacao", [("03", "As oito etapas"), ("04", "A conta do atraso"), ("05", "O repasse sem susto"), ("06", "A última conta")]),
    {"tipo": "quem", "sim": ["Corretores com Creci e donos de imobiliárias pequenas que administram ou querem administrar aluguéis."],
     "nao": ["Quem procura o contrato de locação ou de administração pronto. O kit traz os quinze pontos para combinar com o proprietário e levar ao seu advogado."]},
]
p["oferta"] = ["Planilha para até 150 contratos", "Treze modelos em Word e dez exemplos", "Manual de 42 páginas e oito checklists"]
p["faq"] = [("O kit envia mensagens ou gera boletos?", "Não. Ele não envia mensagens, não gera boletos e não busca índices. As 24 mensagens são modelos para você copiar."),
            ("Tem contrato de locação?", "Não. O kit traz os pontos para combinar e levar ao seu advogado, que redige o contrato."),
            ("Qual a diferença para a Planilha Carteira de Locação?", "A planilha controla os contratos. O kit traz a rotina inteira: planilha própria, modelos, manual e checklists.")]
p["aviso"] = "Edição de dezembro de 2026. Leis e regras podem mudar. O material informa e não substitui advogado nem contador, e não garante clientes, renda ou aluguel em dia."
NOVOS.append(p)

# ------------------------------------------------------------------ LOJAS DE CARROS
p = _base("negocio-seguro", "carros", "Negócio seguro: os números antes de comprar ou vender um carro", "book Negócio seguro", "Book em PDF",
          "S109225617N", "R$ 37", "negocio-seguro",
          "Quanto custa cada dia de carro parado, até quanto pagar na compra e até onde baixar o preço, com um semáforo para decidir.",
          "Book em PDF para lojas de usados e seminovos: custo do dia parado, compra máxima, dia limite, preço mínimo e semáforo de compra. 48 páginas e sete fichas. R$ 37.",
          "Faça a conta <em>antes de fechar</em> o negócio",
          "No exemplo do book, um carro comprado por R$ 60 mil e vendido por R$ 72 mil deixa R$ 2.194 depois de 45 dias. Você vê cada passo dessa conta e aprende a fazer a sua.", True)
p["blocos"] = [
    _faz("O que você vai encontrar", [
        ("Quanto custa cada dia de um carro parado", ""), ("Até quanto pagar na compra", ""), ("O dia em que o carro para de dar resultado", ""),
        ("Até onde o vendedor pode baixar o preço", ""), ("Troca, garantia, formas de pagamento e golpes comuns", ""),
        ("Quantos carros a loja precisa vender para pagar as despesas, e um semáforo para decidir a compra", "")]),
    _pag("negocio-seguro", [("02", "Os sete números"), ("03", "3. A compra máxima"), ("04", "4. O dia limite"), ("06", "Como o semáforo funciona")]),
    _recebe("negocio-seguro", [("Book em PDF com 48 páginas", "Para ler no celular ou imprimir."), ("Sete fichas em A4", "Para usar na loja."),
                               ("Uma loja fictícia em todas as contas", "")]),
    {"tipo": "quem", "sim": ["Donos, gerentes e compradores de lojas de carros usados e seminovos."],
     "nao": ["Quem procura o cálculo dos impostos da loja. O book não substitui contador, advogado nem laudo do carro."]},
]
p["oferta"] = ["Book em PDF com 48 páginas", "Sete fichas em A4", "Semáforo para decidir a compra"]
p["faq"] = [("Os limites do semáforo servem para a minha loja?", "Os limites do book são exemplos. Ele mostra como definir os seus."),
            ("E a porcentagem de impostos?", "A do book é só um exemplo. Peça a sua ao contador antes de usar as contas.")]
p["aviso"] = "O book não garante lucro nem venda. Regras e taxas foram consultadas em 27 de dezembro de 2026 e podem mudar."
NOVOS.append(p)

p = _base("semaforo-da-negociacao", "carros", "Semáforo da Negociação", "Semáforo da Negociação", "Planilha para Excel",
          "I109235761E", "R$ 37", "planilha-semaforo",
          "Verde, amarelo ou vermelho em cada compra, até quanto pagar, o dia limite de cada carro e o preço mínimo de hoje.",
          "Planilha para Excel para lojas de usados e seminovos: sinal de cada compra, até quanto pagar, dia limite, preço mínimo e a conta da troca. Nove abas. R$ 37.",
          "Saiba se a compra é <em>verde, amarela ou vermelha</em>",
          "Você digita o preço pedido, o preparo, a venda realista e os dias previstos. A planilha responde verde, amarelo ou vermelho e mostra o motivo.", False)
p["blocos"] = [
    _faz("O que ela faz", [
        ("Dá o sinal de cada compra com quatro perguntas: sobra, folga, parte do estoque e papéis", ""), ("Mostra até quanto pagar para o sinal ficar verde", ""),
        ("Calcula o dia limite de cada carro do pátio e o preço mínimo de hoje", ""), ("Avisa quais carros resolver primeiro e compara vender hoje, esperar ou repassar", ""),
        ("Faz a conta do usado que entra na troca", ""), ("Mostra o que cada mês deixou e quantas vendas pagam as despesas fixas", "")]),
    _prints("planilha-semaforo", [("02", 976, 563, "O pátio em uma página"), ("03", 800, 361, "A conta de um carro"),
                                  ("04", 1054, 485, "Os carros do pátio"), ("05", 846, 563, "O usado na troca")]),
    _recebe("planilha-semaforo", [("Planilha para Excel com nove abas", "Espaço para 60 compras avaliadas e 200 carros, com uma loja fictícia de exemplo."), ("Manual em PDF", "")], capa=False),
    {"tipo": "quem", "sim": ["Donos, gerentes e compradores de lojas de usados e seminovos."],
     "nao": ["Quem procura garantia de lucro. A planilha ajuda a decidir, mas não substitui o contador, o advogado nem o laudo do carro."]},
]
p["oferta"] = ["Planilha para Excel com nove abas", "Loja fictícia de exemplo", "Manual em PDF"]
p["faq"] = [("Os limites das cores são do mercado?", "Não. São um exemplo. Você troca pelos seus, e a porcentagem de impostos também é sua: peça ao contador."),
            ("E a reforma tributária?", "A partir de março de 2027 a reforma muda essa conta para os usados. Confira a porcentagem com o contador."), _FAQ_EXCEL]
NOVOS.append(p)

# ------------------------------------------------------------------ CASA E FAMÍLIA
_FAQ_BANCO = ("A planilha se conecta ao banco?", "Não. Você anota os valores. Ela não se conecta ao banco, não paga contas e não indica investimentos.")

p = _base("meu-dinheiro-2027", "pessoal", "Meu Dinheiro 2027", "Meu Dinheiro 2027", "Planilha para Excel",
          "U109244446K", "R$ 27", "planilha-meu-dinheiro",
          "Para quem mora ou decide sozinho: quanto sobrou, o que ainda falta pagar e onde passou do limite.",
          "Planilha para Excel para quem mora ou decide sozinho: resumo do mês, contas que faltam, parcelas, fatura do cartão, metas e reserva. R$ 27.",
          "Saiba <em>para onde o seu dinheiro vai</em>",
          "Você anota o que entra, as contas e os gastos. A planilha mostra quanto sobrou, o que ainda falta pagar e onde você passou do limite.", False)
p["blocos"] = [
    _faz("O que ela faz", [
        ("Mostra o mês em um resumo com frases simples e gráfico", ""), ("Separa o essencial das escolhas e compara com o seu plano", ""),
        ("Avisa quais contas fixas ainda faltam pagar", ""), ("Distribui as parcelas nos meses e estima a fatura do cartão", ""),
        ("Acompanha até oito metas e calcula o tamanho da reserva", ""), ("Prepara você para IPVA, IPTU, presentes e outros gastos fora do mês", "")]),
    _prints("planilha-meu-dinheiro", [("01", 911, 561, "O resumo do mês"), ("03", 834, 337, "As contas que voltam todo mês"),
                                      ("05", 567, 337, "O que você está guardando"), ("07", 928, 393, "O ano inteiro")]),
    _recebe("planilha-meu-dinheiro", [("Duas planilhas para Excel", "Uma vazia, para usar, e outra preenchida com uma pessoa fictícia, para aprender."), ("Manual em PDF", "")], capa=False),
    {"tipo": "quem", "sim": ["Pessoas que moram ou decidem sozinhas e querem organizar o dinheiro do mês."],
     "nao": ["Casais que dividem as contas: para eles existe a Nosso Dinheiro 2027."]},
]
p["oferta"] = ["Planilha vazia e planilha de exemplo", "Manual em PDF", "Pagamento único"]
p["faq"] = [_FAQ_BANCO, ("Posso mudar as porcentagens?", "Sim. As porcentagens são um ponto de partida: você muda como quiser."), _FAQ_EXCEL]
NOVOS.append(p)

p = _base("nosso-dinheiro-2027", "pessoal", "Nosso Dinheiro 2027", "Nosso Dinheiro 2027", "Planilha para Excel",
          "N109245018F", "R$ 27", "planilha-nosso-dinheiro",
          "Para casais: cada gasto com quem pagou e de quem é, e no fim do mês quem transfere para quem.",
          "Planilha para Excel para casais: o acerto do mês, divisão meio a meio ou pela renda, com ou sem conta conjunta, parcelas, cartões e metas. R$ 27.",
          "Saiba <em>quem pagou o quê</em> no mês",
          "Vocês anotam cada gasto, quem pagou e de quem é: de uma das pessoas ou dos dois. A planilha faz a conta e mostra quem transfere para quem.", False)
p["blocos"] = [
    _faz("O que ela faz", [
        ("Mostra o acerto do mês em uma frase, com a conta aberta passo a passo", ""), ("Divide meio a meio, pela renda ou do jeito que vocês escolherem", ""),
        ("Separa o que é de cada pessoa do que é do casal, com ou sem conta conjunta", ""), ("Acompanha o dinheiro livre que cada pessoa combinou", ""),
        ("Avisa quais contas fixas faltam e quem paga cada uma", ""), ("Distribui as parcelas, estima a fatura de cada cartão e acompanha até oito metas", "")]),
    _prints("planilha-nosso-dinheiro", [("02", 912, 488, "O resumo do mês"), ("03", 1200, 554, "O acerto entre vocês"), ("05", 827, 1170, "O que cada aba faz, no manual")]),
    _recebe("planilha-nosso-dinheiro", [("Duas planilhas para Excel", "Uma vazia, para usar, e outra preenchida com um casal fictício, para aprender."), ("Manual em PDF", "")], capa=False),
    {"tipo": "quem", "sim": ["Casais que dividem as contas e querem saber quem paga o quê."],
     "nao": ["Quem quer que a planilha faça as transferências. Ela só mostra a conta. A regra da divisão é um combinado de vocês."]},
]
p["oferta"] = ["Planilha vazia e planilha de exemplo", "Manual em PDF", "Pagamento único"]
p["faq"] = [_FAQ_BANCO, ("Funciona sem conta conjunta?", "Sim. Funciona com ou sem conta conjunta."), _FAQ_EXCEL]
NOVOS.append(p)

p = _base("dinheiro-da-casa-2027", "pessoal", "Dinheiro da Casa 2027", "Dinheiro da Casa 2027", "Planilha para Excel",
          "E109246054P", "R$ 27", "planilha-dinheiro-da-casa",
          "Para famílias: as contas da casa, os gastos dos filhos, a lista do mercado, a mesada e os planos do ano.",
          "Planilha para Excel para famílias de até seis pessoas: contas da casa, gastos de cada pessoa, lista do mercado, mesada, cartões e planos. R$ 27.",
          "As contas da casa, dos filhos e dos planos <em>no mesmo lugar</em>",
          "Vocês anotam cada gasto, quem pagou e para quem foi: para a casa toda ou para uma das pessoas. A planilha mostra para onde foi o dinheiro e quanto sobrou.", False)
p["blocos"] = [
    _faz("O que ela faz", [
        ("Serve para até seis pessoas, entre adultos e crianças", ""), ("Mostra quanto vai para a casa toda e para cada pessoa", ""),
        ("Avisa quais contas fixas faltam e quanto sobra depois delas", ""), ("Monta a lista do mercado, calcula quanto ela vai custar e mostra os preços que mudaram", ""),
        ("Acompanha a mesada: o que cada filho ou filha recebeu, gastou e guardou", ""), ("Prepara para IPVA, IPTU, material escolar e festas, e acompanha até dez planos", "")]),
    _prints("planilha-dinheiro-da-casa", [("02", 924, 564, "O resumo do mês"), ("03", 1048, 564, "A lista do mercado"), ("06", 827, 1170, "Quem pagou e para quem foi, no manual")]),
    _recebe("planilha-dinheiro-da-casa", [("Duas planilhas para Excel", "Uma vazia, para usar, e outra preenchida com uma família fictícia, para aprender."), ("Manual em PDF", "")], capa=False),
    {"tipo": "quem", "sim": ["Famílias que querem organizar as contas da casa, os filhos e os planos."],
     "nao": ["Quem mora sozinho: para isso existe a Meu Dinheiro 2027."]},
]
p["oferta"] = ["Planilha vazia e planilha de exemplo", "Manual em PDF", "Pagamento único"]
p["faq"] = [_FAQ_BANCO, ("Posso mudar as porcentagens do plano?", "Sim. Elas são um ponto de partida, e vocês podem mudar."), _FAQ_EXCEL]
NOVOS.append(p)

p = _base("essencial-ou-nao", "pessoal", "Essencial ou não? Guia prático para decidir cada gasto", "guia Essencial ou não?", "Book em PDF",
          "P109254433O", "R$ 19", "essencial-ou-nao",
          "Quase todo gasto tem uma parte essencial, uma parte que é escolha e um vazamento. O guia ensina a separar as três.",
          "Book em PDF para quem quer gastar melhor sem cortar tudo: cinco perguntas, sete tipos de gasto, a ordem para cortar e um plano de sete dias. 38 páginas. R$ 19.",
          "Gaste melhor <em>sem cortar tudo</em>",
          "Cortar tudo não funciona. Não cortar nada também não. O guia mostra em qual parte de cada gasto mexer e por onde começar.", True)
p["blocos"] = [
    _faz("Dentro do book", [
        ("Cinco perguntas para separar o essencial, a escolha e o vazamento", ""), ("Moradia, comida, transporte, saúde, assinaturas, família e lazer, um por um", ""),
        ("Um mês completo de exemplo, dividido em três cores", ""), ("A ordem para cortar, começando pelo que dói menos", ""),
        ("O que fazer quando nem o essencial cabe na renda", ""), ("Mensagens prontas para pedir desconto e um plano de sete dias", "")]),
    _pag("essencial-ou-nao", [("03", "A resposta em uma página"), ("04", "Três gavetas, não duas"), ("06", "O mês da Marina"), ("07", "Por onde começar a cortar")]),
    _recebe("essencial-ou-nao", [("Book em PDF com 38 páginas", "Para ler no celular ou imprimir."),
                                 ("Cinco folhas em A4", "O mapa do mês, o filtro de um gasto, a lista “outra hora”, a caça às cobranças e oito cartões de bolso.")]),
    {"tipo": "quem", "sim": ["Pessoas que querem gastar melhor, sem cortar tudo, e não sabem por onde começar."],
     "nao": ["Quem procura indicação de investimento, banco ou empréstimo. O book é educativo e não promete quanto você vai economizar."]},
]
p["oferta"] = ["Book em PDF com 38 páginas", "Cinco folhas em A4", "Oito cartões de bolso"]
p["faq"] = [("Lazer e café na rua são tratados como erro?", "Não. A ideia é gastar com o que importa para você."),
            ("Tem planilha junto?", "Não. São folhas para imprimir. Quem quer a conta no Excel tem a Meu Dinheiro 2027, vendida separado.")]
p["aviso"] = "A pessoa e os valores dos exemplos são fictícios. O book não substitui consultor financeiro, advogado, médico ou psicólogo."
NOVOS.append(p)

# ------------------------------------------------------------------ CONDOMÍNIOS
p = _base("o-condominio-em-2027", "condominio", "O condomínio em 2027", "book O condomínio em 2027", "Book em PDF",
          "W109214809D", "R$ 37", "condominio-2027",
          "A escala 5x2 da portaria, a conta da 12x36, modelos de pauta e ata, e a regra dos 80% da reforma tributária.",
          "Book em PDF para síndicos, conselheiros e administradoras: escala 5x2 da equipe, custo por unidade, modelos de pauta, ata e avisos, e a reforma tributária. 42 páginas e cinco fichas. R$ 37.",
          "A escala da equipe e a reforma tributária <em>no seu condomínio</em>",
          "A escala 5x2 já está valendo. O book mostra o que muda para porteiros e zeladores, por que uma portaria 24 horas com quatro pessoas deixa um turno vazio e quanto pode custar a cobertura por unidade.", True)
p["blocos"] = [
    _faz("Você também encontra", [
        ("Um exemplo de escala semanal com cinco porteiros", ""), ("A conta da 12x36 em meses de 30 e 31 dias", ""),
        ("Modelos de pauta, ata, aditivo e avisos aos moradores", ""), ("A regra dos 80%, que define quando o condomínio pode pagar CBS e IBS", ""),
        ("Perguntas para fornecedores que pedem aumento por causa da reforma", ""), ("Um plano de 30 dias", "")]),
    _pag("condominio-2027", [("02", "As datas em uma página"), ("04", "A conta que não fecha"), ("05", "A escala 12x36"), ("06", "A regra dos 80%")]),
    _recebe("condominio-2027", [("Book em PDF com 42 páginas", "Para ler no celular ou imprimir."),
                                ("Cinco fichas em A4", "Equipe, escala, comparação de custos, receitas e fornecedores.")]),
    {"tipo": "quem", "sim": ["Síndicos, conselheiros e administradoras de condomínio."],
     "nao": ["Quem procura um parecer para o seu prédio. " + _NAO_SUBST]},
]
p["oferta"] = ["Book em PDF com 42 páginas", "Cinco fichas em A4", "Modelos de pauta, ata e avisos"]
p["faq"] = [("E se as regras mudarem?", "O material é a edição de dezembro de 2026 e mostra quais regras ainda podem mudar."),
            ("Serve para prédio com portaria terceirizada?", "O book compara caminhos para a portaria. As contas de escala são para a equipe própria.")]
p["aviso"] = "Os exemplos usam nomes e valores fictícios. " + _NAO_SUBST
NOVOS.append(p)

p = _base("planilha-escala-e-custo-do-condominio", "condominio", "Planilha de Escala e Custo do Condomínio", "Planilha de Escala e Custo do Condomínio", "Planilha para Excel",
          "S109214814J", "R$ 27", "planilha-condominio",
          "Monte a escala 5x2 da portaria, veja os turnos sem gente e leve o custo por unidade para a assembleia.",
          "Planilha para Excel para síndicos e administradoras: escala 5x2 da portaria, avisos de folga e descanso, custo de cada pessoa e aumento por unidade. Sete abas. R$ 27.",
          "Monte a escala 5x2 e leve <em>a conta para a assembleia</em>",
          "Você informa a equipe, os turnos e os dias de trabalho. A planilha mostra os turnos sem gente e avisa quando alguém tem menos de duas folgas, passa do limite de horas ou descansa pouco entre dois turnos.", False)
p["blocos"] = [
    _faz("O que ela faz", [
        ("Mostra os turnos sem gente na escala", ""), ("Avisa folga a menos, horas a mais e descanso curto entre dois turnos", ""),
        ("Calcula o custo de cada pessoa da equipe", ""), ("Compara três caminhos para a portaria", ""),
        ("Divide o aumento por unidade, igual ou por fração ideal", ""), ("Sete abas: Resumo, Escala, Equipe, 12x36, Comparar, Assembleia e Ajustes", "")]),
    _prints("planilha-condominio", [("02", 579, 819, "Como abrir e os primeiros passos, no manual"), ("03", 579, 819, "O que cada aba faz, no manual")]),
    _recebe("planilha-condominio", [("Planilha para Excel com sete abas", "Espaço para 15 pessoas, 8 turnos e 28 dias por vez, com exemplos fictícios que você pode apagar."), ("Manual em PDF", "")], capa=False),
    {"tipo": "quem", "sim": ["Síndicos, conselheiros e administradoras de prédios com equipe própria."],
     "nao": ["Quem quer que a planilha monte a escala sozinha ou feche a folha. Ela não substitui o contador nem o advogado."]},
]
p["oferta"] = ["Planilha para Excel com sete abas", "Exemplos fictícios para apagar", "Manual em PDF"]
p["faq"] = [("Vale para a convenção da minha cidade?", "A convenção coletiva da sua cidade pode ter outras regras. Confira com o contador ou o advogado do condomínio."), _FAQ_EXCEL]
NOVOS.append(p)
