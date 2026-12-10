/* Passo a passo de novo-emprestimo.html e nova-reserva.html, uma etapa por vez.
 * Empréstimo: a pessoa leva o equipamento hoje.
 * Reserva: o equipamento fica separado para outro dia; a retirada é feita depois. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const form = $("fluxo");
  const sessao = typeof obterSessao === "function" ? obterSessao() : null;
  if (!form || !sessao) return; // layout.js já redireciona quem não tem sessão.

  const esc = (valor) => EloUtil.esc(valor ?? "");
  const norm = (valor) => String(valor ?? "").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
  const usuarioFinal = ["aluno", "professor", "servidor"].includes(String(sessao.perfil || "").toLowerCase());
  const parametros = new URLSearchParams(location.search);
  const MAXIMO_ITENS = 12;
  const EQUIPAMENTOS_POR_PAGINA = 9;
  const PRAZO_EMPRESTIMO_DIAS = 15;
  const ANTECEDENCIA_RESERVA_DIAS = 30;
  const DURACAO_RESERVA_DIAS = 7;

  const tipo = document.body.dataset.tipo; // "emprestimo" | "reserva"
  let indice = 0;
  let equipamentos = [];
  let pessoas = [];
  let pessoa = null;
  const selecionados = new Set();
  const vindosDoLink = new Set();
  let paginaEquipamentos = 1;
  const assinatura = window.ELOAssinatura?.criar("assinatura-emprestimo");
  const assinaturaEquipe = window.ELOAssinatura?.criar("assinatura-equipe");
  const perfilSessao = String(sessao.perfil || "").toLowerCase();
  const equipe = ["administrador","administrador_geral","administrador-geral","administrador_master","master","operador"].includes(perfilSessao);
  let modeloTermoCarregado = false;
  let carregandoModeloTermo = null;

  const abrirAssinatura = () => {
    const campo = $("assinatura-emprestimo-field");
    const botao = $("abrir-assinatura-emprestimo");
    if (!campo || !botao) return;
    campo.hidden = false;
    botao.hidden = true;
    botao.setAttribute("aria-expanded", "true");
    campo.querySelector("canvas")?.focus();
  };
  $("abrir-assinatura-emprestimo")?.addEventListener("click", abrirAssinatura);

  // Links antigos com tipo=reserva continuam abrindo o fluxo de reserva.
  const enderecoErrado = tipo === "emprestimo" && parametros.get("tipo") === "reserva";
  if (enderecoErrado) {
    if (usuarioFinal && parametros.get("tipo") !== "reserva") parametros.set("aviso", "emprestimo");
    parametros.delete("tipo");
    location.replace(`nova-reserva.html${parametros.toString() ? `?${parametros}` : ""}`);
    return;
  }

  const etapas = () => (reserva() && usuarioFinal ? ["itens", "quando", "conferir"] : (usuarioFinal ? ["itens", "quando", "conferir", "assinar"] : ["pessoa", "itens", "quando", "conferir", "assinar"]));
  const NOMES_ETAPAS = { pessoa: "Quem", itens: "Equipamento", quando: "Quando", conferir: "Conferir", assinar: "Assinar" };
  const reserva = () => tipo === "reserva";

  function mensagem(texto, classe = "error") {
    const caixa = $("fluxo-mensagem");
    caixa.hidden = !texto;
    caixa.className = `alert alert-${classe}`;
    caixa.textContent = texto || "";
    if (texto) caixa.scrollIntoView({ block: "nearest" });
  }

  const paraCampo = (data) => new Date(data.getTime() - data.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const emDias = (dias, base = new Date()) => { const d = new Date(base); d.setDate(d.getDate() + dias); return d; };
  const amanhaAs = (hora) => { const d = emDias(1); d.setHours(hora, 0, 0, 0); return d; };

  // No empréstimo, só o que está na prateleira. Na reserva, o que está
  // emprestado também serve: a API confere se volta antes da data.
  const podeEscolher = (e) => e.condicao !== "Danificado"
    && (e.situacao === "disponivel" || (reserva() && e.situacao === "emprestado"));

  function desenharItens() {
    const termo = norm($("busca-equip").value);
    const lista = equipamentos.filter((e) => podeEscolher(e) && (!termo || norm(`${e.nome} ${e.patrimonio}`).includes(termo)));
    // O que a pessoa escolheu no catálogo aparece primeiro.
    lista.sort((a, b) => vindosDoLink.has(String(b.id)) - vindosDoLink.has(String(a.id)) || String(a.nome).localeCompare(String(b.nome), "pt-BR"));
    const totalPaginas = Math.max(1, Math.ceil(lista.length / EQUIPAMENTOS_POR_PAGINA));
    paginaEquipamentos = Math.min(paginaEquipamentos, totalPaginas);
    const inicio = (paginaEquipamentos - 1) * EQUIPAMENTOS_POR_PAGINA;
    const pagina = lista.slice(inicio, inicio + EQUIPAMENTOS_POR_PAGINA);
    const cheio = selecionados.size >= MAXIMO_ITENS;
    $("contagem-itens").textContent = `${selecionados.size} de ${MAXIMO_ITENS} escolhido(s) · ${lista.length} disponível(is)${totalPaginas > 1 ? ` · página ${paginaEquipamentos} de ${totalPaginas}` : ""}. O limite conta o que a pessoa já tem emprestado ou reservado.`;
    $("lista-itens").innerHTML = lista.length ? pagina.map((e) => {
      const id = String(e.id);
      const marcado = selecionados.has(id);
      const situacao = e.situacao === "emprestado" ? "Emprestado agora" : "Disponível";
      return `<label class="item-opcao${marcado ? " marcado" : ""}">
        <input type="checkbox" value="${esc(id)}"${marcado ? " checked" : ""}${!marcado && cheio ? " disabled" : ""}>
        <span><strong>${esc(e.nome)}</strong><small>${esc(e.patrimonio || "sem patrimônio")}</small></span>
        <span class="pill ${e.situacao === "emprestado" ? "pill-warn" : "pill-ok"}">${situacao}</span>
      </label>`;
    }).join("") : `<p class="muted">${termo ? "Nenhum equipamento encontrado com esse nome ou patrimônio." : "Nenhum equipamento disponível no momento."}</p>`;
    const paginacao = $("paginacao-equipamentos");
    if (paginacao) paginacao.innerHTML = lista.length > EQUIPAMENTOS_POR_PAGINA ? `<nav class="equipamentos-paginacao" aria-label="Paginação de equipamentos"><button class="btn btn-line btn-sm" type="button" data-pagina-equip="anterior" ${paginaEquipamentos === 1 ? "disabled" : ""}>Anterior</button><label><input class="input page-number" type="number" min="1" max="${totalPaginas}" value="${paginaEquipamentos}" data-pagina-equip-input aria-label="Digitar página"> de ${totalPaginas}</label><button class="btn btn-line btn-sm" type="button" data-pagina-equip="proxima" ${paginaEquipamentos === totalPaginas ? "disabled" : ""}>Próxima</button></nav>` : "";
  }

  const rotuloPessoa = (p) => `${p.nome ?? p.nome_completo ?? ""} · ${p.matricula || p.registration || p.email || p.email_institucional || (sessao.master === true ? p.id : "sem e-mail")}`;
  const dadosPessoa = (p) => ({ nome: p.nome ?? p.nome_completo ?? "", matricula: p.matricula ?? p.registration ?? "", email: p.email ?? p.email_institucional ?? "" });

  function escolherPessoa() {
    const termo = norm($("solicitante").value);
    const iguais = (campo) => pessoas.filter((p) => termo && norm(campo(dadosPessoa(p))) === termo);
    // Pelo nome só vale se não houver homônimo.
    pessoa = termo
      ? [(p) => p.matricula, (p) => p.email, (p) => p.nome, (p) => p.id]
        .map(iguais).find((achadas) => achadas.length === 1)?.[0] || null
      : null;
    $("pessoa-escolhida").textContent = pessoa
      ? `Selecionado: ${rotuloPessoa(pessoa)}${pessoa.tipo ? ` (${pessoa.tipo})` : ""}`
      : termo ? "Nenhum cadastro único corresponde ao texto digitado. Confira o nome, matrícula ou e-mail." : "Digite uma pessoa cadastrada em Solicitantes.";
  }

  function desenharSugestoesPessoa() {
    const caixa = $("sugestoes-solicitantes");
    const campo = $("solicitante");
    if (!caixa || !campo) return;
    const termo = norm(campo.value);
    const resultados = pessoas.filter((p) => { const d = dadosPessoa(p); return !termo || norm(`${d.nome} ${d.matricula} ${d.email}`).includes(termo); }).slice(0, 8);
    caixa.innerHTML = resultados.length ? resultados.map((p) => { const d = dadosPessoa(p); return `<button type="button" class="suggestion-option" data-solicitante-id="${esc(p.id)}"><strong>${esc(d.nome)}</strong><small>${esc(d.matricula || d.email || "Solicitante cadastrado")}</small></button>`; }).join("") : '<span class="muted small">Nenhuma pessoa encontrada.</span>';
    caixa.hidden = false;
  }

  function definirDatas() {
    const agora = new Date();
    const retirada = $("retirada");
    const devolucao = $("devolucao");
    $("campo-retirada").hidden = !reserva();
    if (reserva()) {
      retirada.value = paraCampo(amanhaAs(8));
      retirada.min = paraCampo(agora);
      retirada.max = paraCampo(emDias(ANTECEDENCIA_RESERVA_DIAS));
    }
    devolucao.value = paraCampo(amanhaAs(18));
    ajustarLimiteDevolucao();
    // Datas vindas de um link (ex.: reservar novamente).
    [["retirada", parametros.get("inicio")], ["devolucao", parametros.get("fim")]].forEach(([id, valor]) => {
      const data = valor ? new Date(valor) : null;
      if (data && !Number.isNaN(data.getTime())) $(id).value = paraCampo(data);
    });
    $("titulo-quando").textContent = reserva() ? "Quando retira e quando devolve?" : "Quando devolve?";
    $("regra-prazo").textContent = reserva()
      ? `A reserva pode começar em até ${ANTECEDENCIA_RESERVA_DIAS} dias e durar no máximo ${DURACAO_RESERVA_DIAS} dias.`
      : `A retirada é agora. O prazo máximo é de ${PRAZO_EMPRESTIMO_DIAS} dias.`;
  }

  function ajustarLimiteDevolucao() {
    const inicio = reserva() ? new Date($("retirada").value || Date.now()) : new Date();
    if (Number.isNaN(inicio.getTime())) return;
    const limite = emDias(reserva() ? DURACAO_RESERVA_DIAS : PRAZO_EMPRESTIMO_DIAS, inicio);
    const campo = $("devolucao");
    campo.min = paraCampo(inicio);
    campo.max = paraCampo(limite);
  }

  function erroDaEtapa(etapa) {
    if (etapa === "pessoa" && !pessoa) return "Digite o nome, matrícula ou e-mail de uma pessoa cadastrada.";
    if (etapa === "itens" && !selecionados.size) return "Marque pelo menos um equipamento.";
    if (etapa === "itens" && selecionados.size > MAXIMO_ITENS) return `Escolha no máximo ${MAXIMO_ITENS} equipamentos.`;
    if (etapa === "quando") {
      const agora = new Date();
      const inicio = reserva() ? new Date($("retirada").value) : agora;
      const fim = new Date($("devolucao").value);
      if (reserva() && !(inicio > agora)) return "Informe um dia e horário de retirada no futuro.";
      if (reserva() && inicio > emDias(ANTECEDENCIA_RESERVA_DIAS)) return `A reserva pode ser feita com no máximo ${ANTECEDENCIA_RESERVA_DIAS} dias de antecedência.`;
      if (!(fim > inicio)) return reserva() ? "A devolução precisa ser depois da retirada." : "Informe uma devolução no futuro.";
      const dias = reserva() ? DURACAO_RESERVA_DIAS : PRAZO_EMPRESTIMO_DIAS;
      if (fim > emDias(dias, inicio)) return `O prazo máximo é de ${dias} dias.`;
    }
    if (etapa === "assinar" && !$("termo").checked) return "Leia o termo e marque a confirmação antes de assinar.";
    if (etapa === "assinar" && (!assinatura || !assinatura.temConteudo())) return "Registre a assinatura de quem receberá o equipamento.";
    if (etapa === "assinar" && equipe && (!assinaturaEquipe || !assinaturaEquipe.temConteudo())) return "Registre também a assinatura de quem entrega o equipamento.";
    return "";
  }

  function desenharResumo() {
    const nomes = equipamentos.filter((e) => selecionados.has(String(e.id)))
      .map((e) => `<span class="resumo-equipamento"><button class="resumo-equipamento-imagem" type="button" data-image-preview="${esc(e.imagem || "")}" data-image-title="${esc(e.nome)}" aria-label="Abrir imagem de ${esc(e.nome)}">${e.imagem ? `<img src="${esc(e.imagem)}" alt="Foto de ${esc(e.nome)}" loading="lazy">` : `<span class="muted small">Sem foto</span>`}</button><span><strong>${esc(e.nome)}</strong><small>${esc(e.patrimonio || "sem patrimônio")}</small></span></span>`).join("");
    const quando = (id) => esc(EloUtil.dataHora(new Date($(id).value)));
    const linhas = [
      ["O que", reserva() ? "<strong>Reserva</strong> (para depois)" : "<strong>Empréstimo</strong> (leva agora)"],
      ["Quem", esc(pessoa ? rotuloPessoa(pessoa) : sessao.nome || "—")],
      ["Equipamento", nomes],
      ["Retirada", reserva() ? quando("retirada") : "Agora"],
      ["Devolver até", quando("devolucao")],
      $("obs").value.trim() ? ["Observação", esc($("obs").value.trim())] : null,
    ].filter(Boolean);
    $("resumo").innerHTML = linhas.map(([nome, valor]) => `<div><dt>${nome}</dt><dd>${valor}</dd></div>`).join("");
    $("efeito").textContent = !reserva()
      ? "Ao confirmar, o equipamento passa a constar como emprestado para essa pessoa."
      : usuarioFinal
        ? "Seu pedido será analisado pela equipe. Retire o equipamento somente depois da aprovação."
        : "A reserva já fica confirmada. No dia, entregue o equipamento pela tela Reservas.";
  }

  function textoModeloTermo(modelo) {
    if (typeof modelo === "string") return modelo;
    const valor = modelo?.texto || modelo?.conteudo || modelo?.clausulas || modelo?.corpo || modelo?.descricao || modelo?.texto_clausulas || "";
    return Array.isArray(valor) ? valor.join("\n\n") : valor;
  }

  function urlModeloTermo(modelo) {
    if (typeof modelo === "string") return "";
    return modelo?.url || modelo?.arquivo_url || modelo?.termo_url || modelo?.documento_url || modelo?.visualizacao_url || modelo?.download_url || modelo?.arquivo?.url || "";
  }

  async function carregarModeloTermo() {
    const painel = $("modelo-termo-conteudo");
    if (!painel || modeloTermoCarregado || carregandoModeloTermo) return carregandoModeloTermo;
    $("modelo-termo-status").textContent = "Carregando o termo oficial…";
    carregandoModeloTermo = ELO.modeloTermo()
      .then((modelo) => {
        const texto = textoModeloTermo(modelo);
        const url = urlModeloTermo(modelo);
        const iframe = $("modelo-termo-iframe");
        const textoEl = $("modelo-termo-texto");
        const status = $("modelo-termo-status");
        const novaGuia = $("modelo-termo-nova-guia");
        const expandir = $("modelo-termo-expandir");
        if (url && iframe) {
          iframe.src = url; iframe.hidden = false; status.hidden = true;
          if (novaGuia) { novaGuia.href = url; novaGuia.hidden = false; }
          if (expandir) expandir.hidden = false;
        } else if (texto && textoEl) {
          textoEl.textContent = texto; textoEl.hidden = false; status.hidden = true;
        } else {
          status.textContent = "O servidor não retornou o documento do termo.";
        }
        modeloTermoCarregado = true;
      })
      .catch((erro) => {
        const status = $("modelo-termo-status");
        if (status) { status.hidden = false; status.textContent = `Não foi possível carregar o termo oficial: ${erro.message || "tente novamente."}`; }
      })
      .finally(() => { carregandoModeloTermo = null; });
    return carregandoModeloTermo;
  }

  function mostrarEtapa() {
    const lista = etapas();
    const atual = lista[indice];
    form.querySelectorAll("[data-etapa]").forEach((secao) => { secao.hidden = secao.dataset.etapa !== atual; });
    $("etapas").innerHTML = lista.map((etapa, i) => `<li class="${i < indice ? "feita" : i === indice ? "atual" : ""}"${i === indice ? ' aria-current="step"' : ""}><span>${i + 1}</span>${NOMES_ETAPAS[etapa]}</li>`).join("");
    $("voltar").hidden = indice === 0;
    $("campo-termo").hidden = reserva() || atual !== "assinar";
    if ($("assinatura-emprestimo-field")) $("assinatura-emprestimo-field").hidden = atual !== "assinar";
    if ($("assinatura-equipe-field")) $("assinatura-equipe-field").hidden = !equipe || atual !== "assinar";
    if ($("assinatura-equipe-ajuda") && !equipe) $("assinatura-equipe-ajuda").textContent = "A assinatura da administração será solicitada quando o pedido for aceito.";
    if ($("assinatura-emprestimo-field") && atual !== "assinar") {
      $("assinatura-emprestimo-field").hidden = true;
      if ($("abrir-assinatura-emprestimo")) { $("abrir-assinatura-emprestimo").hidden = false; $("abrir-assinatura-emprestimo").setAttribute("aria-expanded", "false"); }
    }
    $("avancar").textContent = atual !== "conferir" && atual !== "assinar" ? "Continuar"
      : atual === "assinar" ? "Assinar e concluir"
        : usuarioFinal ? "Enviar pedido" : "Confirmar reserva";
    if (atual === "itens") desenharItens();
    if (atual === "conferir" || atual === "assinar") desenharResumo();
    if (atual === "assinar") carregarModeloTermo();
  }

  $("modelo-termo-expandir")?.addEventListener("click", (evento) => {
    const painel = $("modelo-termo-conteudo");
    painel?.classList.toggle("is-expanded");
    evento.currentTarget.textContent = painel?.classList.contains("is-expanded") ? "Fechar tela ampla" : "Abrir em tela ampla";
  });

  $("resumo")?.addEventListener("click", (evento) => {
    const botao = evento.target.closest("[data-image-preview]");
    if (!botao || !botao.dataset.imagePreview) return;
    const dialog = document.createElement("dialog");
    dialog.className = "imagem-preview-dialog";
    dialog.innerHTML = `<button class="btn btn-line btn-sm" type="button" data-fechar-imagem>Fechar</button><img src="${esc(botao.dataset.imagePreview)}" alt="${esc(botao.dataset.imageTitle || "Imagem do equipamento")}"><strong>${esc(botao.dataset.imageTitle || "Imagem do equipamento")}</strong>`;
    document.body.appendChild(dialog);
    dialog.showModal();
    const fechar = () => { if (dialog.open) dialog.close(); dialog.remove(); };
    dialog.querySelector("[data-fechar-imagem]").addEventListener("click", fechar);
    dialog.addEventListener("click", (e) => { if (e.target === dialog) fechar(); });
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
  });

  async function confirmar() {
    const botao = $("avancar");
    botao.disabled = true;
    const ids = [...selecionados].map(Number);
    const observacoes = $("obs").value.trim();
    const prevista = new Date($("devolucao").value).toISOString();
    try {
      if (reserva()) {
        await ELO.criarReserva({
          equipamentos: ids,
          data_inicio: new Date($("retirada").value).toISOString(),
          data_fim: prevista,
          observacoes: observacoes || null,
          ...(usuarioFinal ? {} : { solicitante_id: String(pessoa.id) }),
        });
        location.href = `reservas.html?salvo=${usuarioFinal ? "pedido" : "confirmada"}`;
      } else {
        await ELO.registrarEmprestimo({ solicitante_id: String(pessoa?.id || sessao.solicitante_id), equipamentos: ids, prevista, observacoes, assinatura: { recebedor: assinatura?.valor(), entregador: assinaturaEquipe?.valor() || null }, termoAprovado: true });
        location.href = "emprestimos.html?salvo=registrado";
      }
    } catch (erro) {
      mensagem(erro.message || "Não foi possível concluir.");
      botao.disabled = false;
    }
  }

  $("voltar").addEventListener("click", () => { mensagem(""); indice -= 1; mostrarEtapa(); });
  // O botão principal e a tecla Enter avançam uma etapa.
  form.addEventListener("submit", (evento) => {
    evento.preventDefault();
    const atual = etapas()[indice];
    const erro = erroDaEtapa(atual);
    if (erro) { if (atual === "assinar") abrirAssinatura(); return mensagem(erro); }
    mensagem("");
    if (atual === "conferir" && reserva()) return confirmar();
    if (atual === "assinar") return confirmar();
    indice += 1;
    mostrarEtapa();
  });
  $("solicitante").addEventListener("input", escolherPessoa);
  $("solicitante").addEventListener("input", desenharSugestoesPessoa);
  $("solicitante").addEventListener("focus", desenharSugestoesPessoa);
  $("sugestoes-solicitantes")?.addEventListener("click", (evento) => {
    const opcao = evento.target.closest("[data-solicitante-id]");
    if (!opcao) return;
    const selecionada = pessoas.find((p) => String(p.id) === String(opcao.dataset.solicitanteId));
    if (!selecionada) return;
    const dados = dadosPessoa(selecionada);
    $("solicitante").value = dados.nome;
    pessoa = selecionada;
    $("pessoa-escolhida").textContent = `Selecionado: ${rotuloPessoa(selecionada)}${selecionada.tipo ? ` (${selecionada.tipo})` : ""}`;
    $("sugestoes-solicitantes").hidden = true;
  });
  document.addEventListener("click", (evento) => { if (!evento.target.closest("#solicitante, #sugestoes-solicitantes")) $("sugestoes-solicitantes")?.setAttribute("hidden", ""); });
  $("busca-equip").addEventListener("input", () => { paginaEquipamentos = 1; desenharItens(); });
  // Leitor de código de barras: Enter marca o único resultado, sem avançar.
  $("busca-equip").addEventListener("keydown", (evento) => {
    if (evento.key !== "Enter") return;
    evento.preventDefault();
    const caixas = $("lista-itens").querySelectorAll("input");
    if (caixas.length === 1 && !caixas[0].checked && !caixas[0].disabled) {
      selecionados.add(caixas[0].value);
      $("busca-equip").value = "";
      desenharItens();
    }
  });
  $("lista-itens").addEventListener("change", (evento) => {
    const caixa = evento.target;
    if (caixa.matches("[data-pagina-equip-input]")) { paginaEquipamentos = Number(caixa.value) || 1; desenharItens(); return; }
    if (caixa.type !== "checkbox") return;
    if (caixa.checked) selecionados.add(caixa.value); else selecionados.delete(caixa.value);
    desenharItens();
  });
  $("lista-itens").addEventListener("click", (evento) => {
    const botao = evento.target.closest("[data-pagina-equip]");
    if (!botao) return;
    paginaEquipamentos += botao.dataset.paginaEquip === "proxima" ? 1 : -1;
    desenharItens();
    $("lista-itens").querySelector("input")?.focus();
  });
  $("retirada").addEventListener("change", ajustarLimiteDevolucao);

  (async () => {
    definirDatas();
    mostrarEtapa();
    try {
      equipamentos = await ELO.equipamentos();
      paginaEquipamentos = 1;
      const iniciais = [...parametros.getAll("equipamentoId"), ...(parametros.get("equipamentos") || "").split(",")].filter(Boolean);
      iniciais.forEach((id) => {
        if (equipamentos.some((e) => String(e.id) === id && podeEscolher(e))) { selecionados.add(id); vindosDoLink.add(id); }
        else mensagem("Um equipamento escolhido antes não está disponível agora.", "info");
      });
      desenharItens();
    } catch (erro) {
      $("lista-itens").innerHTML = '<p class="muted">Não foi possível carregar os equipamentos.</p>';
      mensagem(`Não foi possível carregar os equipamentos: ${erro.message}`);
    }

    if (usuarioFinal) {
      pessoa = sessao.solicitante_id ? { id: sessao.solicitante_id, nome: sessao.nome, email: sessao.email } : null;
      if (!reserva() && !pessoa) mensagem("Não foi possível identificar o cadastro de solicitante desta conta.");
      return;
    }
    try {
      pessoas = (await ELO.solicitantes()).filter((p) => p.ativo !== false);
      const nome = parametros.get("matricula") || parametros.get("nome");
      if (nome) $("solicitante").value = nome;
      escolherPessoa();
      desenharSugestoesPessoa();
    } catch (erro) {
      mensagem(`Não foi possível carregar as pessoas: ${erro.message}`);
    }
  })();
})();
