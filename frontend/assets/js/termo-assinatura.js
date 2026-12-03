(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  const params = new URLSearchParams(location.search);
  const token = params.get("token") || params.get("t");
  const msg = (text, type = "info") => { const el = $("termo-mensagem"); el.hidden = false; el.className = `alert alert-${type}`; el.textContent = text; };
  const formatar = (value) => value ? new Date(value).toLocaleString("pt-BR") : "—";
  const status = (value) => ({ aguardando_assinatura: "Aguardando assinatura", pendente: "Pendente", assinado: "Assinado", expirado: "Expirado", cancelado: "Cancelado" }[String(value || "").toLowerCase()] || value || "Não informado");
  const erroApi = (error) => error?.status === 404 || error?.status === 405 ? "Este link ainda não está ativo no servidor ou o termo não foi disponibilizado." : (error?.message || "Não foi possível carregar o termo.");

  function render(termo) {
    $("termo-intro").textContent = "Confira os dados abaixo antes de manifestar sua concordância.";
    const resumo = $("termo-resumo"); resumo.hidden = false;
    const campos = [["Solicitante", termo.solicitante_nome || termo.solicitante?.nome], ["Empréstimo", termo.emprestimo_id], ["Gerado em", formatar(termo.gerado_em || termo.criado_em)], ["Situação", status(termo.status || termo.situacao)]];
    resumo.innerHTML = campos.filter(([,v]) => v !== undefined && v !== null && v !== "").map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("");
    const url = termo.url || termo.documento_url || termo.visualizacao_url;
    if (url) { $("termo-documento").hidden = false; $("termo-abrir").href = url; $("termo-abrir").hidden = false; }
    if (String(termo.status || termo.situacao).toLowerCase() === "assinado") { msg("Este termo já foi assinado. A cópia assinada permanece disponível pelo documento fornecido pelo servidor.", "ok"); return; }
    $("termo-form").hidden = false;
  }

  $("termo-form").addEventListener("submit", async (event) => {
    event.preventDefault(); if (!$("termo-concordo").checked) return;
    const button = event.currentTarget.querySelector("button"); button.disabled = true; button.textContent = "Registrando…";
    try { await ELO.assinarTermo(token, true); msg("Sua concordância foi enviada ao serviço de assinatura. Aguarde a confirmação do processamento.", "ok"); event.currentTarget.hidden = true; }
    catch (error) { msg(erroApi(error), "error"); button.disabled = false; button.textContent = "Manifestar concordância"; }
  });

  if (!token) { $("termo-intro").textContent = "O link de assinatura está incompleto."; msg("Solicite um novo link à equipe responsável.", "error"); return; }
  ELO.consultarTermoAssinatura(token).then(render).catch((error) => { $("termo-intro").textContent = "Não foi possível carregar o documento."; msg(erroApi(error), "error"); });
})();
