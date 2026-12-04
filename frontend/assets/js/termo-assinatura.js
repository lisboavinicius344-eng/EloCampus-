(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  const params = new URLSearchParams(location.search);
  const token = params.get("token") || params.get("t");
  const statusKey = (value) => String(value || "").toLowerCase().replace(/[\s-]+/g, "_");
  const statusLabel = (value) => ({ pendente: "Pendente", aguardando_assinatura: "Aguardando assinatura", assinado: "Assinado", expirado: "Expirado", cancelado: "Cancelado", revogado: "Revogado" }[statusKey(value)] || value || "Não informado");
  const msg = (text, type = "info") => { const el = $("termo-mensagem"); el.hidden = false; el.className = `alert alert-${type}`; el.textContent = text; };
  const formatar = (value) => value ? new Date(value).toLocaleString("pt-BR") : "—";
  const erroApi = (error) => {
    if (error?.status === 401 || error?.status === 403) return "Este link não está autorizado ou já não é válido.";
    if (error?.status === 404) return "Link inválido, expirado ou revogado. Solicite um novo link à equipe responsável.";
    if (error?.status === 409) return error.message || "Este termo já foi assinado ou não aceita esta operação.";
    if (error?.status === 405) return "A assinatura ainda não está habilitada no servidor.";
    return error?.message || "Não foi possível comunicar com o servidor.";
  };
  const canvas = $("assinatura-canvas");
  const contexto = canvas?.getContext("2d");
  let desenhando = false;
  let possuiAssinatura = false;
  const ponto = (evento) => { const rect = canvas.getBoundingClientRect(); return { x: (evento.clientX - rect.left) * (canvas.width / rect.width), y: (evento.clientY - rect.top) * (canvas.height / rect.height) }; };
  const iniciar = (evento) => { if (!contexto) return; evento.preventDefault(); desenhando = true; const p = ponto(evento); contexto.beginPath(); contexto.moveTo(p.x, p.y); };
  const mover = (evento) => { if (!desenhando || !contexto) return; evento.preventDefault(); const p = ponto(evento); contexto.lineTo(p.x, p.y); contexto.stroke(); possuiAssinatura = true; };
  const finalizar = () => { desenhando = false; };
  if (contexto) { contexto.strokeStyle = "#161b33"; contexto.lineWidth = 4; contexto.lineCap = "round"; contexto.lineJoin = "round"; canvas.addEventListener("pointerdown", iniciar); canvas.addEventListener("pointermove", mover); canvas.addEventListener("pointerup", finalizar); canvas.addEventListener("pointercancel", finalizar); }
  $("assinatura-limpar")?.addEventListener("click", () => { if (!contexto) return; contexto.clearRect(0, 0, canvas.width, canvas.height); possuiAssinatura = false; });

  function render(termo, mensagem = "") {
    const key = statusKey(termo.status || termo.situacao);
    $("termo-intro").textContent = mensagem || "Confira os dados abaixo antes de manifestar sua concordância.";
    const resumo = $("termo-resumo"); resumo.hidden = false;
    const solicitante = termo.solicitante_nome || termo.solicitante?.nome;
    const campos = [["Solicitante", solicitante], ["Empréstimo", termo.emprestimo_id || termo.emprestimo?.id], ["Equipamento", termo.equipamento_nome || termo.equipamento?.nome], ["Gerado em", formatar(termo.gerado_em || termo.criado_em)], ["Atualizado em", formatar(termo.atualizado_em)], ["Situação", statusLabel(key)], ["Assinado em", formatar(termo.assinado_em)]];
    resumo.innerHTML = campos.filter(([,v]) => v !== undefined && v !== null && v !== "" && v !== "—").map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("");
    const url = termo.url || termo.documento_url || termo.visualizacao_url;
    if (url) { $("termo-documento").hidden = false; $("termo-abrir").href = url; $("termo-abrir").hidden = false; }
    const indisponivel = ["assinado", "cancelado", "expirado", "revogado"].includes(key);
    const form = $("termo-form");
    form.hidden = indisponivel || key === "";
    if (key === "assinado") msg("Assinatura confirmada pelo servidor. Este termo não aceita nova manifestação.", "ok");
    else if (["cancelado", "expirado", "revogado"].includes(key)) msg(`Este termo está ${statusLabel(key).toLowerCase()} e não pode ser assinado.`, "error");
    else if (mensagem) msg(mensagem, "ok");
  }

  $("termo-form").addEventListener("submit", async (event) => {
    event.preventDefault(); if (!$('termo-concordo').checked || !token) return;
    if (!possuiAssinatura) { msg("Desenhe sua assinatura antes de confirmar.", "error"); return; }
    const button = event.currentTarget.querySelector("button"); button.disabled = true; button.textContent = "Confirmando…";
    try {
      const resposta = await ELO.assinarTermo(token, true, canvas.toDataURL("image/png"));
      const confirmado = resposta?.termo || resposta;
      const key = statusKey(confirmado?.status || confirmado?.situacao);
      if (!confirmado || !key) throw new Error("O servidor não retornou o estado confirmado do termo.");
      render(confirmado, key === "assinado" ? "" : "A manifestação foi recebida e o servidor retornou o estado atual do termo.");
      if (key !== "assinado") { msg(`Manifestação recebida, mas o estado definitivo retornado é “${statusLabel(key)}”.`, "info"); }
    } catch (error) { msg(erroApi(error), "error"); button.disabled = false; button.textContent = "Manifestar concordância"; }
  });

  if (!token) { $("termo-intro").textContent = "O link de assinatura está incompleto."; msg("Solicite um novo link à equipe responsável.", "error"); }
  else ELO.consultarTermoAssinatura(token).then((termo) => render(termo)).catch((error) => { $("termo-intro").textContent = "Não foi possível carregar o documento."; msg(erroApi(error), "error"); });
})();
