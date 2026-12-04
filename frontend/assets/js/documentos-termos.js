/* ELO Campus — documentos de solicitantes e termos de empréstimo. */
(() => {
  "use strict";
  const esc = (value) => typeof EloUtil !== "undefined" ? EloUtil.esc(value ?? "") : String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  const fmt = (value) => value ? new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
  const tipoLabel = (value) => ({ comprovante: "Comprovante", fotografia: "Fotografia", nota_fiscal: "Nota fiscal", outro: "Outro" }[String(value || "").toLowerCase()] || value || "Documento");
  const termoLabel = (value) => ({ pendente: "Pendente", aguardando_assinatura: "Aguardando assinatura", assinado: "Assinado", aprovado: "Aprovado", cancelado: "Cancelado", expirado: "Expirado", revogado: "Revogado" }[String(value || "").toLowerCase()] || value || "Não gerado");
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
  const podeEnviar = () => !["aluno", "professor"].includes(String(obterSessao()?.perfil || "").toLowerCase());
  const qrImagem = (url) => `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(url)}`;

  function painelMarkup({ registroTipo, registroId, permitirUpload = false }) {
    return `<section class="documents-panel" data-documents-panel data-registro-tipo="${esc(registroTipo)}" data-registro-id="${esc(registroId)}" aria-labelledby="documentos-titulo">
      <div class="documents-panel-head"><div><span class="panel-kicker">DOCUMENTOS DO SOLICITANTE</span><h3 id="documentos-titulo">Arquivos relacionados</h3><p class="muted">Comprovantes, fotos e outros arquivos ficam vinculados ao cadastro do solicitante e não ao empréstimo.</p></div><button class="btn btn-line btn-sm" type="button" data-documents-refresh>Atualizar</button></div>
      <div class="documents-feedback alert" data-documents-feedback role="status" hidden></div>
      <div class="documents-list" data-documents-list><p class="muted">Carregando documentos…</p></div>
      ${permitirUpload ? `<form class="documents-upload" data-documents-upload hidden><label class="field"><span>Tipo do documento</span><select class="input" name="tipo_documento"><option value="comprovante">Comprovante</option><option value="fotografia">Fotografia</option><option value="nota_fiscal">Nota fiscal</option><option value="outro">Outro</option></select></label><label class="field"><span>Arquivo (${extensoesAceitas}; até ${Math.round(MAX_BYTES / 1024 / 1024)} MB)</span><input class="input" type="file" name="arquivo" accept="application/pdf,image/jpeg,image/png,image/webp" required><small class="muted" data-file-info>Nenhum arquivo selecionado.</small></label><label class="field"><span>Descrição (opcional)</span><input class="input" name="descricao" maxlength="240" placeholder="Ex.: comprovante de entrega"></label><button class="btn btn-primary" type="submit">Enviar documento</button></form>` : ""}
    </section>`;
  }

  function termoMarkup({ registroId }) {
    return `<section class="term-documents-panel documents-panel" data-term-panel data-registro-tipo="emprestimo" data-registro-id="${esc(registroId)}" aria-labelledby="termo-titulo">
      <div class="documents-panel-head"><div><span class="panel-kicker">TERMO DO EMPRÉSTIMO</span><h3 id="termo-titulo">Termo de compromisso</h3><p class="muted">O termo é gerado e guardado pelo servidor, fica vinculado ao empréstimo e pode ser visualizado depois.</p></div><span class="badge badge-off" data-term-status>Consultando…</span></div>
      <div class="term-content" data-term-content>O conteúdo do termo será exibido aqui quando o servidor disponibilizar o registro.</div>
      <p class="term-approval-note" data-term-date></p><p class="term-approval-note" data-term-approval></p>
      <div class="term-actions"><a class="btn btn-line btn-sm" data-term-link target="_blank" rel="noopener" download hidden>Visualizar / baixar PDF</a><a class="btn btn-primary btn-sm" data-sign-link target="_blank" rel="noopener" hidden>Abrir assinatura</a><button class="btn btn-line btn-sm" type="button" data-term-qr hidden>Mostrar QR Code</button><button class="btn btn-line btn-sm" type="button" data-term-generate>Gerar termo</button><button class="btn btn-primary btn-sm" type="button" data-term-send>Gerar link e enviar</button></div>
      <div class="term-qr" data-term-qr-box hidden><img data-term-qr-image alt="QR Code para assinatura do termo"><p class="muted small">Escaneie com o celular, confira o termo, aceite e conclua a assinatura.</p></div>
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
    if (!Array.isArray(docs) || !docs.length) { lista.innerHTML = '<p class="muted">Nenhum documento associado a este solicitante.</p>'; return; }
    lista.innerHTML = docs.map((doc) => { const url = documentoUrl(doc), download = downloadUrl(doc), nome = doc.nome || doc.filename || doc.arquivo_nome || "Documento"; const acao = url ? `<div class="document-buttons"><a class="btn btn-line btn-sm" href="${esc(url)}" target="_blank" rel="noopener">Visualizar</a><a class="btn btn-line btn-sm" href="${esc(download)}" target="_blank" rel="noopener" download>Baixar</a></div>` : `<span class="muted small">Link temporário indisponível ou expirado</span>`; return `<article class="document-row"><div class="document-icon" aria-hidden="true">▧</div><div class="document-copy"><strong>${esc(nome)}</strong><span>${esc(tipoLabel(doc.tipo_documento || doc.tipo))} · ${esc(doc.tamanho_formatado || doc.content_type || "arquivo")} · enviado em ${esc(fmt(doc.criado_em || doc.created_at || doc.data_upload))}</span>${doc.descricao ? `<small>${esc(doc.descricao)}</small>` : ""}${renderPreview(doc, url)}</div><div class="document-action">${acao}</div></article>`; }).join("");
  }

  function atualizarTermo(area, termo = {}) {
    const key = statusKey(termo.status || termo.situacao); area.hidden = false;
    const statusEl = area.querySelector("[data-term-status]"); statusEl.textContent = termoLabel(key); statusEl.dataset.status = key; statusEl.className = `badge ${key === "assinado" || key === "aprovado" ? "badge-ok" : key === "aguardando_assinatura" ? "badge-loan" : key === "cancelado" || key === "expirado" || key === "revogado" ? "badge-late" : "badge-off"}`;
    area.querySelector("[data-term-date]").textContent = termo.assinado_em ? `Assinado em ${fmt(termo.assinado_em)}` : termo.aprovado_em ? `Aprovado em ${fmt(termo.aprovado_em)}` : termo.gerado_em || termo.criado_em ? `Gerado em ${fmt(termo.gerado_em || termo.criado_em)}` : "";
    area.querySelector("[data-term-approval]").textContent = termo.aprovado || termo.termo_aprovado || termo.aprovado_em ? "Aprovação registrada e vinculada a este empréstimo." : "A aprovação será registrada junto da assinatura.";
    const conteudo = termo.conteudo || termo.texto || termo.corpo || termo.descricao; if (conteudo) area.querySelector("[data-term-content]").textContent = conteudo;
    const url = termo.url || termo.documento_url || termo.download_url, link = area.querySelector("[data-term-link]"); link.hidden = !url; if (url) link.href = url;
    const assinatura = termo.assinatura_url || termo.link_assinatura, assinar = area.querySelector("[data-sign-link]"), qr = area.querySelector("[data-term-qr]"); assinar.hidden = !assinatura || ["assinado", "cancelado", "expirado", "revogado"].includes(key); if (assinatura) { assinar.href = assinatura; qr.hidden = false; qr.dataset.url = assinatura; }
    const gerar = area.querySelector("[data-term-generate]"), enviar = area.querySelector("[data-term-send]"); if (gerar) gerar.hidden = ["assinado", "cancelado", "revogado"].includes(key); if (enviar) enviar.hidden = ["assinado", "cancelado", "expirado", "revogado"].includes(key);
  }
  async function carregarTermo(area) { try { atualizarTermo(area, await ELO.termoEmprestimo(area.dataset.registroId)); } catch (erro) { feedback(area, mensagemErro(erro), "error"); } }
  function prepararTermo(area) {
    const staff = podeEnviar(); if (!staff) { area.querySelector("[data-term-generate]")?.remove(); area.querySelector("[data-term-send]")?.remove(); }
    const executar = async (botao, operacao, sucesso) => { botao.disabled = true; try { const resposta = await operacao(); feedback(area, sucesso, "ok"); atualizarTermo(area, resposta?.termo || resposta || {}); } catch (erro) { feedback(area, mensagemErro(erro), "error"); } finally { botao.disabled = false; } };
    area.querySelector("[data-term-generate]")?.addEventListener("click", (event) => executar(event.currentTarget, () => ELO.gerarTermoEmprestimo(area.dataset.registroId), "Termo gerado pelo servidor."));
    area.querySelector("[data-term-send]")?.addEventListener("click", (event) => executar(event.currentTarget, () => ELO.enviarTermoParaAssinatura(area.dataset.registroId), "Link gerado e enviado ao servidor."));
    area.querySelector("[data-term-qr]")?.addEventListener("click", (event) => { const box = area.querySelector("[data-term-qr-box]"), url = event.currentTarget.dataset.url; if (!url) return; box.hidden = !box.hidden; if (!box.hidden) box.querySelector("[data-term-qr-image]").src = qrImagem(url); });
    carregarTermo(area);
  }
  async function carregarPainel(painel) { try { renderDocs(painel, await ELO.documentosRegistro(painel.dataset.registroTipo, painel.dataset.registroId)); } catch (erro) { painel.querySelector("[data-documents-list]").innerHTML = `<p class="muted">${esc(mensagemErro(erro))}</p>`; } }
  function prepararPainel(painel) {
    const upload = painel.querySelector("[data-documents-upload]"); if (upload && podeEnviar()) upload.hidden = false;
    const arquivo = upload?.querySelector('input[type="file"]'); arquivo?.addEventListener("change", () => { const f = arquivo.files?.[0]; const info = upload.querySelector("[data-file-info]"); if (info) info.textContent = f ? `${f.name} · ${(f.size / 1024 / 1024).toFixed(2)} MB` : "Nenhum arquivo selecionado."; });
    painel.querySelector("[data-documents-refresh]")?.addEventListener("click", () => carregarPainel(painel));
    upload?.addEventListener("submit", async (event) => { event.preventDefault(); const botao = upload.querySelector("button[type=submit]"), arquivoAtual = arquivo?.files?.[0]; if (!arquivoAtual) return feedback(painel, "Selecione um arquivo.", "error"); if (!TIPOS_ACEITOS.has(arquivoAtual.type)) return feedback(painel, `Formato não aceito. Use ${extensoesAceitas}.`, "error"); if (arquivoAtual.size > MAX_BYTES) return feedback(painel, `O arquivo excede o limite de ${Math.round(MAX_BYTES / 1024 / 1024)} MB.`, "error"); botao.disabled = true; try { await ELO.enviarDocumento(painel.dataset.registroTipo, painel.dataset.registroId, new FormData(upload)); feedback(painel, "Documento enviado pelo servidor.", "ok"); upload.reset(); await carregarPainel(painel); } catch (erro) { feedback(painel, mensagemErro(erro), "error"); } finally { botao.disabled = false; } });
    carregarPainel(painel);
  }
  window.ELODocumentos = { painelMarkup, termoMarkup, prepararPainel, prepararTermo, carregarPainel };
})();
