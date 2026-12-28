const { test } = require("node:test");
const assert = require("node:assert/strict");
const { planoEfetivo, emTeste, fimDoTeste, limitesDoPlano, DIAS_TESTE } = require("../lib/planos");
const dia = 86400000;
const em = (d) => new Date(Date.now() + d * dia).toISOString();

test("conta nova usa o plano Imobiliária por 60 dias", () => {
  const t = { plano: "gratis", testeAte: fimDoTeste() };
  assert.equal(DIAS_TESTE, 60);
  assert.equal(Math.round((new Date(t.testeAte) - Date.now()) / dia), 60);
  assert.equal(planoEfetivo(t), "imobiliaria");
  assert.equal(limitesDoPlano(planoEfetivo(t)).contratosPorMes, Infinity);
});
test("teste vencido, ausente ou inválido volta para o Grátis", () => {
  for (const testeAte of [em(-1), undefined, null, "x"]) {
    assert.equal(planoEfetivo({ plano: "gratis", testeAte }), "gratis");
  }
  assert.equal(planoEfetivo(null), "gratis");
});
test("quem paga usa o que pagou, mesmo com teste em aberto", () => {
  const cartao = { plano: "autonomo", assinaturaStatus: "active", testeAte: em(30) };
  assert.equal(planoEfetivo(cartao), "autonomo");
  assert.equal(emTeste(cartao), false);
  const pix = { plano: "gratis", acessoAvulso: { plano: "autonomo", ate: em(90) }, testeAte: em(30) };
  assert.equal(planoEfetivo(pix), "autonomo");
});
test("inadimplente sem teste vigente não ganha acesso", () => {
  assert.equal(planoEfetivo({ plano: "imobiliaria", assinaturaStatus: "canceled", testeAte: em(-5) }), "gratis");
});
