/* ELO Campus — documentos de solicitantes e termos de empréstimo. */
(() => {
  "use strict";
  const esc = (value) => typeof EloUtil !== "undefined" ? EloUtil.esc(value ?? "") : String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  const fmt = (value) => value ? new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
  const tipoLabel = (value) => ({ comprovante: "Comprovante", fotografia: "Fotografia", nota_fiscal: "Nota fiscal", outro: "Outro" }[String(value || "").toLowerCase()] || value || "Documento");
  const termoLabel = (value) => {
    const original = String(value ?? "").trim().replace(/^\((.*)\)$/, "$1").trim();
    const chave = original.toLowerCase();
    return ({ pendente: "Pendente", aguardando_assinatura: "Aguardando assinatura", assinado: "Assinado", aprovado: "Aprovado", cancelado: "Cancelado", expirado: "Expirado", revogado: "Revogado" }[chave] || original || "Não informado");
  };
  const statusKey = (value) => String(value || "").toLowerCase().replace(/[\s-]+/g, "_");
  const MAX_BYTES = Number(window.ELO_DOCUMENT_MAX_BYTES || 10 * 1024 * 1024);
  const TIPOS_ACEITOS = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
  const extensoesAceitas = ".pdf, .jpg, .jpeg, .png ou .webp";
  const mensagemErro = (erro) => {
    if (erro?.status === 401) return "Sua sessão expirou ou não permite consultar este documento.";
    if (erro?.status === 403) return "Você não tem permissão para acessar este documento.";
    if (erro?.status === 404 || erro?.status === 405) return "Este recurso ainda não está disponível na API. A tela está pronta, mas o backend precisa publicar o contrato de documentos e termos.";
    if (erro?.status === 409) return erro.message || "A operação não é compatível com o estado atual do termo.";
    return erro?.message || "Não foi possível consultar os documentos.";
  };
  const feedback = (painel, texto, tipo = "info") => { const el = painel.querySelector("[data-documents-feedback]"); if (!el) return; el.hidden = false; el.className = `documents-feedback alert alert-${tipo}`; el.textContent = texto; };
  const documentoUrl = (doc) => doc.url || doc.download_url || doc.visualizacao_url || doc.link || "";
  const downloadUrl = (doc) => doc.download_url || documentoUrl(doc);
  const qrImagem = (url) => `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(url)}`;

  function painelMarkup({ registroTipo, registroId, permitirUpload = false }) {
    return `<section class="documents-panel" data-documents-panel data-registro-tipo="${esc(registroTipo)}" data-registro-id="${esc(registroId)}" aria-labelledby="documentos-titulo">
      <div class="documents-panel-head"><div><span class="panel-kicker">DOCUMENTOS E TERMOS</span><h3 id="documentos-titulo">Documentos e termos para conferência</h3><p class="muted">Visualize os documentos e termos já vinculados ao cadastro do solicitante.</p></div></div>
      <div class="documents-feedback alert" data-documents-feedback role="status" hidden></div>
      <div class="documents-filters" data-documents-filters role="search" aria-label="Filtrar documentos">
        <label class="field"><span>Buscar</span><input class="input" type="search" data-documents-search placeholder="Nome, tipo ou descrição" autocomplete="off"></label>
        <label class="field"><span>De</span><input class="input" type="date" data-documents-from aria-label="Data inicial"></label>
        <label class="field"><span>Até</span><input class="input" type="date" data-documents-to aria-label="Data final"></label>
        <label class="field"><span>Hora mínima</span><input class="input" type="time" data-documents-time-from aria-label="Hora mínima"></label>
        <label class="field"><span>Hora máxima</span><input class="input" type="time" data-documents-time-to aria-label="Hora máxima"></label>
        ${registroTipo !== "solicitante" ? '<label class="field"><span>Requisitado por</span><select class="input" data-documents-requester><option value="">Todos</option></select></label>' : ""}
        <label class="field"><span>Aprovado por</span><select class="input" data-documents-approver><option value="">Todos</option></select></label>
        <button class="btn btn-line btn-sm" type="button" data-documents-clear-filters>Limpar filtros</button>
      </div>
      <div class="documents-list" data-documents-list><p class="muted">Carregando documentos…</p></div>
      ${permitirUpload ? `<form class="documents-upload" data-documents-upload hidden><label class="field"><span>Tipo do documento</span><select class="input" name="tipo_documento"><option value="comprovante">Comprovante</option><option value="fotografia">Fotografia</option><option value="nota_fiscal">Nota fiscal</option><option value="outro">Outro</option></select></label><label class="field"><span>Arquivo (${extensoesAceitas}; até ${Math.round(MAX_BYTES / 1024 / 1024)} MB)</span><input class="input" type="file" name="arquivo" accept="application/pdf,image/jpeg,image/png,image/webp" required><small class="muted" data-file-info>Nenhum arquivo selecionado.</small></label><label class="field"><span>Descrição (opcional)</span><input class="input" name="descricao" maxlength="240" placeholder="Ex.: comprovante de entrega"></label><button class="btn btn-primary" type="submit">Enviar documento</button></form>` : ""}
    </section>`;
  }

  function termoMarkup({ registroId }) {
    return `<section class="term-documents-panel documents-panel" data-term-panel data-registro-tipo="emprestimo" data-registro-id="${esc(registroId)}" aria-labelledby="termo-titulo">
      <div class="documents-panel-head"><div><span class="panel-kicker">TERMO DO EMPRÉSTIMO</span><h3 id="termo-titulo">Termo de compromisso</h3><p class="muted">Termo já assinado e arquivado. Este espaço serve apenas para conferência e leitura.</p></div><span class="badge badge-off" data-term-status>Consultando…</span></div>
      <div class="term-content" data-term-content>O arquivo do termo será exibido aqui quando o servidor disponibilizar o registro.</div>
      <p class="term-approval-note" data-term-date></p><p class="term-approval-note" data-term-approval></p>
      <div class="term-actions"><a class="btn btn-line btn-sm" data-term-link target="_blank" rel="noopener" hidden>Visualizar termo em nova guia</a><button class="btn btn-line btn-sm" type="button" data-term-qr hidden>Mostrar QR Code</button></div>
      <div class="term-qr" data-term-qr-box hidden><img data-term-qr-image alt="QR Code para visualizar o termo"><p class="muted small">Aponte a câmera do celular para abrir o termo.</p></div>
      <div class="documents-feedback alert" data-documents-feedback role="status" hidden></div>
    </section>`;
  }

  function renderPreview(doc, url) {
    const mime = String(doc.content_type || doc.mime_type || "").toLowerCase();
    if (!url || !(mime === "application/pdf" || mime.startsWith("image/"))) return "";
    return `<details class="document-preview"><summary>Pré-visualizar</summary><div>${mime === "application/pdf" ? `<iframe src="${esc(url)}" title="Pré-visualização de ${esc(doc.nome || doc.arquivo_nome || "PDF")}" loading="lazy"></iframe>` : `<img src="${esc(url)}" alt="Pré-visualização de ${esc(doc.nome || doc.arquivo_nome || "imagem")}" loading="lazy">`}</div></details>`;
  }
  function renderDocs(painel, docs) {
    const lista = painel.querySelector("[data-documents-list]");
    const todos = Array.isArray(docs) ? docs : [];
    const valor = (seletor) => painel.querySelector(seletor)?.value || "";
    const termo = String(valor("[data-documents-search]")).toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const de = valor("[data-documents-from]");
    const ate = valor("[data-documents-to]");
    const horaDe = valor("[data-documents-time-from]");
    const horaAte = valor("[data-documents-time-to]");
    const requisitante = valor("[data-documents-requester]");
    const aprovador = valor("[data-documents-approver]");
    const nomePessoa = (obj, campos) => {
      for (const campo of campos) {
        const valorCampo = campo.split(".").reduce((atual, chave) => atual?.[chave], obj);
        if (valorCampo !== undefined && valorCampo !== null && String(valorCampo).trim()) return String(valorCampo).trim();
      }
      return "";
    };
    const filtrados = todos.filter((doc) => {
      const data = doc.criado_em || doc.created_at || doc.data_upload;
      const dt = data ? new Date(data) : null;
      const iso = dt && !Number.isNaN(dt.getTime()) ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}` : "";
      const hora = dt && !Number.isNaN(dt.getTime()) ? `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}` : "";
      const quemRequisitou = nomePessoa(doc, ["requisitado_por_nome", "requisitante_nome", "usuario_nome", "criado_por_nome", "requisitado_por.nome", "requisitante.nome", "usuario.nome", "criado_por.nome"]);
      const quemAprovou = nomePessoa(doc, ["aprovado_por_nome", "aprovador_nome", "responsavel_aprovacao_nome", "aprovado_por.nome", "aprovador.nome", "responsavel_aprovacao.nome"]);
      const texto = [doc.nome, doc.filename, doc.arquivo_nome, doc.tipo_documento, doc.tipo, doc.descricao, quemRequisitou, quemAprovou].join(" ").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return (!termo || texto.includes(termo)) && (!de || (iso && iso >= de)) && (!ate || (iso && iso <= ate)) && (!horaDe || (hora && hora >= horaDe)) && (!horaAte || (hora && hora <= horaAte)) && (!requisitante || quemRequisitou === requisitante) && (!aprovador || quemAprovou === aprovador);
    });
    if (!todos.length) { lista.innerHTML = '<p class="muted">Nenhum documento associado a este solicitante.</p>'; return; }
    if (!filtrados.length) { lista.innerHTML = '<p class="muted">Nenhum documento corresponde aos filtros informados.</p>'; return; }
    lista.innerHTML = filtrados.map((doc) => { const url = documentoUrl(doc), download = downloadUrl(doc), nome = doc.nome || doc.filename || doc.arquivo_nome || "Documento"; const acao = url ? `<div class="document-buttons"><a class="btn btn-line btn-sm" href="${esc(url)}" target="_blank" rel="noopener">Visualizar</a><a class="btn btn-line btn-sm" href="${esc(download)}" target="_blank" rel="noopener" download>Baixar</a></div>` : `<span class="muted small">Link temporário indisponível ou expirado</span>`; return `<article class="document-row"><div class="document-icon" aria-hidden="true">▧</div><div class="document-copy"><strong>${esc(nome)}</strong><span>${esc(tipoLabel(doc.tipo_documento || doc.tipo))} · ${esc(doc.tamanho_formatado || doc.content_type || "arquivo")} · enviado em ${esc(fmt(doc.criado_em || doc.created_at || doc.data_upload))}</span>${doc.descricao ? `<small>${esc(doc.descricao)}</small>` : ""}${renderPreview(doc, url)}</div><div class="document-action">${acao}</div></article>`; }).join("");
  }

  function atualizarTermo(area, termo = {}) {
    const key = statusKey(termo.status || termo.situacao); area.hidden = false;
    const statusEl = area.querySelector("[data-term-status]"); statusEl.textContent = termoLabel(key); statusEl.dataset.status = key; statusEl.className = `badge ${key === "assinado" || key === "aprovado" ? "badge-ok" : key === "aguardando_assinatura" ? "badge-loan" : key === "cancelado" || key === "expirado" || key === "revogado" ? "badge-late" : "badge-off"}`;
    area.querySelector("[data-term-date]").textContent = termo.assinado_em ? `Assinado em ${fmt(termo.assinado_em)}` : termo.aprovado_em ? `Aprovado em ${fmt(termo.aprovado_em)}` : termo.gerado_em || termo.criado_em ? `Registrado em ${fmt(termo.gerado_em || termo.criado_em)}` : "";
    area.querySelector("[data-term-approval]").textContent = termo.aprovado || termo.termo_aprovado || termo.aprovado_em ? "Confirmação registrada e vinculada a este empréstimo." : "";
    const conteudo = termo.conteudo || termo.texto || termo.corpo || termo.descricao;
    if (conteudo) area.querySelector("[data-term-content]").textContent = conteudo;
    const url = termo.url || termo.arquivo_url || termo.termo_url || termo.documento_url || termo.visualizacao_url || termo.download_url;
    const link = area.querySelector("[data-term-link]"); link.hidden = !url; if (url) link.href = url;
    const qr = area.querySelector("[data-term-qr]"); qr.hidden = !url; if (url) qr.dataset.url = url;
  }
  async function carregarTermo(area) { try { atualizarTermo(area, await ELO.termoEmprestimo(area.dataset.registroId)); } catch (erro) { feedback(area, mensagemErro(erro), "error"); } }
  function prepararTermo(area) {
    area.querySelector("[data-term-qr]")?.addEventListener("click", (event) => { const box = area.querySelector("[data-term-qr-box]"), url = event.currentTarget.dataset.url; if (!url) return; box.hidden = !box.hidden; if (!box.hidden) box.querySelector("[data-term-qr-image]").src = qrImagem(url); });
    carregarTermo(area);
  }
  function preencherFiltroPessoa(painel, seletor, campos) {
    const select = painel.querySelector(seletor);
    if (!select) return;
    const atual = select.value;
    const nomes = [...new Set((painel._documentos || []).map((doc) => campos.reduce((valor, campo) => {
      const achado = campo.split(".").reduce((obj, chave) => obj?.[chave], doc);
      return valor || (achado == null ? "" : String(achado).trim());
    }, "")).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    select.replaceChildren(new Option("Todos", ""), ...nomes.map((nome) => new Option(nome, nome)));
    select.value = nomes.includes(atual) ? atual : "";
  }
  async function carregarPainel(painel) {
    try {
      painel._documentos = await ELO.documentosRegistro(painel.dataset.registroTipo, painel.dataset.registroId);
      preencherFiltroPessoa(painel, "[data-documents-requester]", ["requisitado_por_nome", "requisitante_nome", "usuario_nome", "criado_por_nome", "requisitado_por.nome", "requisitante.nome", "usuario.nome", "criado_por.nome"]);
      preencherFiltroPessoa(painel, "[data-documents-approver]", ["aprovado_por_nome", "aprovador_nome", "responsavel_aprovacao_nome", "aprovado_por.nome", "aprovador.nome", "responsavel_aprovacao.nome"]);
      renderDocs(painel, painel._documentos);
    } catch (erro) { painel.querySelector("[data-documents-list]").innerHTML = `<p class="muted">${esc(mensagemErro(erro))}</p>`; }
  }
  function prepararPainel(painel) {
    const upload = painel.querySelector("[data-documents-upload]"); if (upload && (typeof obterSessao !== "function" || !["aluno", "professor"].includes(String(obterSessao()?.perfil || "").toLowerCase()))) upload.hidden = false;
    const arquivo = upload?.querySelector('input[type="file"]'); arquivo?.addEventListener("change", () => { const f = arquivo.files?.[0]; const info = upload.querySelector("[data-file-info]"); if (info) info.textContent = f ? `${f.name} · ${(f.size / 1024 / 1024).toFixed(2)} MB` : "Nenhum arquivo selecionado."; });
    painel.querySelector("[data-documents-refresh]")?.addEventListener("click", () => carregarPainel(painel));
    const filtros = painel.querySelector("[data-documents-filters]");
    filtros?.addEventListener("input", () => renderDocs(painel, painel._documentos || []));
    filtros?.addEventListener("change", () => renderDocs(painel, painel._documentos || []));
    filtros?.querySelector("[data-documents-clear-filters]")?.addEventListener("click", () => { filtros.querySelectorAll("input, select").forEach((input) => { input.value = ""; }); renderDocs(painel, painel._documentos || []); });
    upload?.addEventListener("submit", async (event) => { event.preventDefault(); const botao = upload.querySelector("button[type=submit]"), arquivoAtual = arquivo?.files?.[0]; if (!arquivoAtual) return feedback(painel, "Selecione um arquivo.", "error"); if (!TIPOS_ACEITOS.has(arquivoAtual.type)) return feedback(painel, `Formato não aceito. Use ${extensoesAceitas}.`, "error"); if (arquivoAtual.size > MAX_BYTES) return feedback(painel, `O arquivo excede o limite de ${Math.round(MAX_BYTES / 1024 / 1024)} MB.`, "error"); botao.disabled = true; try { await ELO.enviarDocumento(painel.dataset.registroTipo, painel.dataset.registroId, new FormData(upload)); feedback(painel, "Documento enviado pelo servidor.", "ok"); upload.reset(); await carregarPainel(painel); } catch (erro) { feedback(painel, mensagemErro(erro), "error"); } finally { botao.disabled = false; } });
    carregarPainel(painel);
  }
  window.ELODocumentos = { painelMarkup, termoMarkup, prepararPainel, prepararTermo, carregarPainel };
})();
