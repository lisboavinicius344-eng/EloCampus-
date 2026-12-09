(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const token = params.get("token") || params.get("t");
  const statusKey = (value) => String(value || "").toLowerCase().replace(/[\s-]+/g, "_");
  const statusLabel = (value) => ({ pendente: "Pendente", aguardando_assinatura: "Aguardando assinatura", assinado: "Assinado", expirado: "Expirado", cancelado: "Cancelado", revogado: "Revogado" }[statusKey(value)] || value || "Não informado");
  const msg = (text, type = "info") => { const el = $("termo-mensagem"); el.hidden = false; el.className = `alert alert-${type}`; el.textContent = text; };
  const formatar = (value) => value ? new Date(value).toLocaleString("pt-BR") : "—";
  const erroApi = (error) => { if (error?.status === 401 || error?.status === 403 || error?.status === 404) return "Este link não está autorizado ou já não é válido."; if (error?.status === 409) return error.message || "Este termo já foi assinado ou não aceita esta operação."; if (error?.status === 405) return "Esta modalidade de assinatura ainda não está habilitada no servidor."; return error?.message || "Não foi possível comunicar com o servidor."; };
  const qrImagem = (url) => `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(url)}`;
  const canvas = $("assinatura-canvas"), contexto = canvas?.getContext("2d");
  let desenhando = false, possuiAssinatura = false, metodo = "desenho", termoAtual = null;
  const ponto = (evento) => { const rect = canvas.getBoundingClientRect(); return { x: (evento.clientX - rect.left) * (canvas.width / rect.width), y: (evento.clientY - rect.top) * (canvas.height / rect.height) }; };
  const iniciar = (evento) => { if (!contexto) return; evento.preventDefault(); desenhando = true; const p = ponto(evento); contexto.beginPath(); contexto.moveTo(p.x, p.y); };
  const mover = (evento) => { if (!desenhando || !contexto) return; evento.preventDefault(); const p = ponto(evento); contexto.lineTo(p.x, p.y); contexto.stroke(); possuiAssinatura = true; };
  if (contexto) { contexto.strokeStyle = "#161b33"; contexto.lineWidth = 4; contexto.lineCap = "round"; contexto.lineJoin = "round"; canvas.addEventListener("pointerdown", iniciar); canvas.addEventListener("pointermove", mover); ["pointerup", "pointercancel", "pointerleave"].forEach((n) => canvas.addEventListener(n, () => { desenhando = false; })); }
  $("assinatura-limpar")?.addEventListener("click", () => { contexto?.clearRect(0, 0, canvas.width, canvas.height); possuiAssinatura = false; });
  function selecionarMetodo(novo) { metodo = novo; document.querySelectorAll("[data-sign-method]").forEach((el) => { const ativo = el.dataset.signMethod === novo; el.classList.toggle("is-active", ativo); el.setAttribute("aria-selected", String(ativo)); }); document.querySelectorAll("[data-method-panel]").forEach((el) => { el.hidden = el.dataset.methodPanel !== novo; }); }
  document.querySelectorAll("[data-sign-method]").forEach((el) => el.addEventListener("click", () => selecionarMetodo(el.dataset.signMethod)));
  $("alternar-opcoes-assinatura")?.addEventListener("click", (event) => {
    const botao = event.currentTarget, painel = $("opcoes-assinatura"), recolhido = !painel.hidden;
    painel.hidden = recolhido;
    botao.setAttribute("aria-expanded", String(!recolhido));
    botao.textContent = recolhido ? "Expandir opções de assinatura" : "Recolher opções de assinatura";
  });
  $("assinatura-arquivo")?.addEventListener("change", (event) => { const arquivo = event.target.files?.[0]; $("assinatura-arquivo-info").textContent = arquivo ? `${arquivo.name} · ${(arquivo.size / 1024 / 1024).toFixed(2)} MB` : "Nenhum arquivo selecionado."; });
  function render(termo, mensagem = "") {
    termoAtual = termo;
    const key = statusKey(termo.status || termo.situacao);
    $("termo-intro").textContent = mensagem || "Confira o arquivo e os dados abaixo antes de manifestar sua concordância.";
    const resumo = $("termo-resumo"); resumo.hidden = false;
    const campos = [["Solicitante", termo.solicitante_nome || termo.solicitante?.nome], ["Empréstimo", termo.emprestimo_id || termo.emprestimo?.id], ["Equipamento", termo.equipamento_nome || termo.equipamento?.nome], ["Gerado em", formatar(termo.gerado_em || termo.criado_em)], ["Situação", statusLabel(key)], ["Assinado em", formatar(termo.assinado_em)]];
    resumo.innerHTML = campos.filter(([,v]) => v !== undefined && v !== null && v !== "" && v !== "—").map(([label, value]) => `<div><dt>${label}</dt><dd>${String(value).replace(/[<>]/g, "")}</dd></div>`).join("");
    const url = termo.url || termo.arquivo_url || termo.termo_url || termo.documento_url || termo.visualizacao_url || termo.download_url;
    if (url) { $("termo-documento").hidden = false; $("termo-abrir").href = url; $("termo-abrir").hidden = false; $("termo-frame").src = url; $("termo-frame-ampliado").src = url; $("termo-qr-image").src = qrImagem(location.href); }
    const govUrl = termo.govbr_url || termo.gov_br_url || termo.assinatura_govbr_url;
    const gov = $("assinar-govbr"); if (govUrl) gov.dataset.url = govUrl; gov.disabled = false;
    const indisponivel = ["assinado", "cancelado", "expirado", "revogado"].includes(key); $("termo-form").hidden = indisponivel || !url;
    if (key === "assinado") msg("Assinatura confirmada pelo servidor. Este termo não aceita nova manifestação.", "ok"); else if (indisponivel) msg(`Este termo está ${statusLabel(key).toLowerCase()} e não pode ser assinado.`, "error");
  }
  $("termo-tela-cheia")?.addEventListener("click", () => $("termo-leitor").showModal());
  $("termo-fechar-leitor")?.addEventListener("click", () => $("termo-leitor").close());
  $("termo-qr")?.addEventListener("click", () => { const box = $("termo-qr-box"); box.hidden = !box.hidden; });
  $("assinar-govbr")?.addEventListener("click", async () => { const button = $("assinar-govbr"), atual = button.dataset.url; button.disabled = true; try { const resposta = atual ? { url: atual } : await ELO.iniciarAssinaturaGovBr(token); const url = resposta?.url || resposta?.redirect_url || resposta?.govbr_url || resposta?.gov_br_url; if (!url) throw new Error("O servidor não retornou o endereço de autenticação gov.br."); button.dataset.url = url; window.open(url, "_blank", "noopener"); } catch (error) { msg(erroApi(error), "error"); } finally { button.disabled = false; } });
  $("termo-form").addEventListener("submit", async (event) => {
    event.preventDefault(); if (!$("termo-concordo").checked || !token) return;
    const arquivo = $("assinatura-arquivo")?.files?.[0];
    if (metodo === "desenho" && !possuiAssinatura) return msg("Desenhe sua assinatura antes de confirmar.", "error");
    if (metodo === "arquivo" && !arquivo) return msg("Escolha o arquivo da assinatura antes de confirmar.", "error");
    const button = event.currentTarget.querySelector("button[type=submit]"); button.disabled = true; button.textContent = "Confirmando…";
    try {
      const resposta = metodo === "arquivo" ? await ELO.assinarTermoArquivo(token, arquivo) : await ELO.assinarTermo(token, true, canvas.toDataURL("image/png"));
      const confirmado = resposta?.termo || resposta; const key = statusKey(confirmado?.status || confirmado?.situacao); if (!confirmado || !key) throw new Error("O servidor não retornou o estado confirmado do termo."); render(confirmado, key === "assinado" ? "" : "A manifestação foi recebida e o servidor retornou o estado atual do termo."); if (key !== "assinado") msg(`Manifestação recebida, mas o estado definitivo retornado é “${statusLabel(key)}”.`, "info");
    } catch (error) { msg(erroApi(error), "error"); button.disabled = false; button.textContent = "Confirmar assinatura"; }
  });
  if (!token) { $("termo-intro").textContent = "O link de assinatura está incompleto."; msg("Solicite um novo link à equipe responsável.", "error"); }
  else ELO.consultarTermoAssinatura(token).then((termo) => render(termo)).catch((error) => { $("termo-intro").textContent = "Não foi possível carregar o documento."; msg(erroApi(error), "error"); });
})();
