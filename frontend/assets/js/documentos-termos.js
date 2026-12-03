/* ELO Campus — documentos e termos de responsabilidade.
 * As operações abaixo só apresentam sucesso quando a API confirma a operação.
 * Consulte docs/CONTRATO-DOCUMENTOS-E-TERMOS.md para o contrato esperado.
 */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (value) => typeof EloUtil !== "undefined" ? EloUtil.esc(value ?? "") : String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
  const fmt = (value) => value ? new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—";
  const tipoLabel = (value) => ({ termo_responsabilidade: "Termo de responsabilidade", comprovante: "Comprovante", fotografia: "Fotografia", nota_fiscal: "Nota fiscal", outro: "Outro" }[String(value || "").toLowerCase()] || value || "Documento");
  const termoLabel = (value) => ({ aguardando_assinatura: "Aguardando assinatura", pendente: "Pendente", assinado: "Assinado", cancelado: "Cancelado", expirado: "Expirado" }[String(value || "").toLowerCase()] || value || "Não gerado");
  const mensagemErro = (erro) => erro?.status === 404 || erro?.status === 405 ? "Este recurso ainda não está disponível na API. A tela está pronta para a integração, mas o backend precisa publicar o contrato de documentos e termos." : (erro?.message || "Não foi possível consultar os documentos.");

  function painelMarkup({ registroTipo, registroId, permitirUpload = false }) {
    return `<section class="documents-panel" data-documents-panel data-registro-tipo="${esc(registroTipo)}" data-registro-id="${esc(registroId)}" aria-labelledby="documentos-titulo">
      <div class="documents-panel-head"><div><span class="panel-kicker">ARQUIVOS E TERMOS</span><h3 id="documentos-titulo">Documentos relacionados</h3><p class="muted">Arquivos associados a este registro, sem armazenamento no navegador.</p></div><button class="btn btn-line btn-sm" type="button" data-documents-refresh>Atualizar</button></div>
      <div class="documents-feedback alert" data-documents-feedback role="status" hidden></div>
      <div class="documents-list" data-documents-list><p class="muted">Carregando documentos…</p></div>
      ${permitirUpload ? `<form class="documents-upload" data-documents-upload hidden><label class="field"><span>Tipo do documento</span><select class="input" name="tipo_documento"><option value="comprovante">Comprovante</option><option value="fotografia">Fotografia</option><option value="nota_fiscal">Nota fiscal</option><option value="outro">Outro</option></select></label><label class="field"><span>Arquivo</span><input class="input" type="file" name="arquivo" required></label><label class="field"><span>Descrição (opcional)</span><input class="input" name="descricao" maxlength="240" placeholder="Ex.: comprovante de entrega"></label><button class="btn btn-primary" type="submit">Enviar documento</button></form>` : ""}
    </section>`;
  }

  function feedback(painel, texto, tipo = "info") {
    const el = painel.querySelector("[data-documents-feedback]");
    if (!el) return;
    el.hidden = false; el.className = `documents-feedback alert alert-${tipo}`; el.textContent = texto;
  }

  function documentoUrl(doc) {
    return doc.url || doc.download_url || doc.visualizacao_url || doc.link || "";
  }
  function renderDocs(painel, docs) {
    const lista = painel.querySelector("[data-documents-list]");
    if (!Array.isArray(docs) || !docs.length) { lista.innerHTML = '<p class="muted">Nenhum documento associado a este registro.</p>'; return; }
    lista.innerHTML = docs.map((doc) => {
      const url = documentoUrl(doc);
      const nome = doc.nome || doc.filename || doc.arquivo_nome || "Documento";
      const acao = url ? `<a class="btn btn-line btn-sm" href="${esc(url)}" target="_blank" rel="noopener">Visualizar / baixar</a>` : `<span class="muted small">Link será disponibilizado pelo servidor</span>`;
      return `<article class="document-row"><div class="document-icon" aria-hidden="true">▧</div><div class="document-copy"><strong>${esc(nome)}</strong><span>${esc(tipoLabel(doc.tipo_documento || doc.tipo))} · ${esc(doc.tamanho_formatado || doc.content_type || "arquivo")} · enviado em ${esc(fmt(doc.criado_em || doc.created_at || doc.data_upload))}</span>${doc.descricao ? `<small>${esc(doc.descricao)}</small>` : ""}</div><div class="document-action">${acao}</div></article>`;
    }).join("");
  }

  async function carregarPainel(painel) {
    try {
      const docs = await ELO.documentosRegistro(painel.dataset.registroTipo, painel.dataset.registroId);
      renderDocs(painel, docs);
      await carregarTermo(painel);
    } catch (erro) {
      painel.querySelector("[data-documents-list]").innerHTML = `<p class="muted">${esc(mensagemErro(erro))}</p>`;
      const termo = painel.querySelector("[data-term-panel]"); if (termo) termo.hidden = true;
    }
  }

  async function carregarTermo(painel) {
    if (painel.dataset.registroTipo !== "emprestimo") return;
    const area = painel.querySelector("[data-term-panel]"); if (!area) return;
    try {
      const termo = await ELO.termoEmprestimo(painel.dataset.registroId);
      area.hidden = false;
      const status = termo.status || termo.situacao;
      area.querySelector("[data-term-status]").textContent = termoLabel(status);
      area.querySelector("[data-term-date]").textContent = termo.assinado_em ? `Assinado em ${fmt(termo.assinado_em)}` : (termo.atualizado_em ? `Atualizado em ${fmt(termo.atualizado_em)}` : "");
      const link = area.querySelector("[data-term-link]");
      const url = termo.url || termo.documento_url || termo.download_url;
      if (url) { link.href = url; link.hidden = false; }
      const assinatura = termo.assinatura_url || termo.link_assinatura;
      const assinar = area.querySelector("[data-sign-link]");
      if (assinatura) { assinar.href = assinatura; assinar.hidden = false; }
    } catch (erro) {
      area.hidden = false;
      area.querySelector("[data-term-status]").textContent = mensagemErro(erro);
    }
  }

  function incluirTermo(painel) {
    if (painel.dataset.registroTipo !== "emprestimo") return;
    const termo = document.createElement("div"); termo.className = "term-panel"; termo.dataset.termPanel = "";
    termo.innerHTML = `<div><span class="panel-kicker">ASSINATURA</span><h4>Termo de responsabilidade</h4><p class="muted" data-term-date></p></div><div class="term-actions"><span class="badge badge-off" data-term-status>Consultando…</span><a class="btn btn-line btn-sm" data-term-link target="_blank" rel="noopener" hidden>Baixar assinado</a><a class="btn btn-primary btn-sm" data-sign-link target="_blank" rel="noopener" hidden>Abrir assinatura</a><button class="btn btn-line btn-sm" type="button" data-term-generate>Gerar termo</button><button class="btn btn-primary btn-sm" type="button" data-term-send>Enviar link</button></div>`;
    painel.appendChild(termo);
  }

  function prepararAcoesTermo(painel) {
    const area = painel.querySelector("[data-term-panel]");
    if (!area || painel.dataset.registroTipo !== "emprestimo") return;
    const staff = !["aluno", "professor"].includes(String(obterSessao()?.perfil || "").toLowerCase());
    if (!staff) { area.querySelector("[data-term-generate]")?.remove(); area.querySelector("[data-term-send]")?.remove(); return; }
    const executar = async (botao, operacao, sucesso) => { botao.disabled = true; try { await operacao(); feedback(painel, sucesso, "ok"); await carregarPainel(painel); } catch (erro) { feedback(painel, mensagemErro(erro), "error"); } finally { botao.disabled = false; } };
    area.querySelector("[data-term-generate]")?.addEventListener("click", (event) => executar(event.currentTarget, () => ELO.gerarTermoEmprestimo(painel.dataset.registroId), "Termo gerado pelo servidor."));
    area.querySelector("[data-term-send]")?.addEventListener("click", (event) => executar(event.currentTarget, () => ELO.enviarTermoParaAssinatura(painel.dataset.registroId), "Link de assinatura solicitado ao servidor."));
  }

  function prepararPainel(painel) {
    incluirTermo(painel);
    prepararAcoesTermo(painel);
    const staff = !["aluno", "professor"].includes(String(obterSessao()?.perfil || "").toLowerCase());
    const upload = painel.querySelector("[data-documents-upload]"); if (upload && staff) upload.hidden = false;
    painel.querySelector("[data-documents-refresh]")?.addEventListener("click", () => carregarPainel(painel));
    upload?.addEventListener("submit", async (event) => {
      event.preventDefault(); const botao = upload.querySelector("button[type=submit]"); botao.disabled = true;
      try { await ELO.enviarDocumento(painel.dataset.registroTipo, painel.dataset.registroId, new FormData(upload)); feedback(painel, "Documento enviado pelo servidor.", "ok"); upload.reset(); await carregarPainel(painel); }
      catch (erro) { feedback(painel, mensagemErro(erro), "error"); }
      finally { botao.disabled = false; }
    });
    carregarPainel(painel);
  }

  window.ELODocumentos = { painelMarkup, prepararPainel, carregarPainel };
})();
