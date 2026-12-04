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
  const MAXIMO_ITENS = 3;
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

  // O texto do termo e se os termos estão ligados. Ligados, o empréstimo ganha
  // a etapa "Assinar". Enquanto a resposta não chega, vale "ligado": a API
  // confere de novo no fim e nada é registrado sem a assinatura.
  let modelo = { ativos: true };
  const exigeAssinatura = () => !usuarioFinal && !reserva() && modelo.ativos !== false;

  // Aluno e professor só reservam. Links antigos de reserva também vêm para cá.
  const enderecoErrado = tipo === "emprestimo" && (usuarioFinal || parametros.get("tipo") === "reserva");
  if (enderecoErrado) {
    if (usuarioFinal && parametros.get("tipo") !== "reserva") parametros.set("aviso", "emprestimo");
    parametros.delete("tipo");
    location.replace(`nova-reserva.html${parametros.toString() ? `?${parametros}` : ""}`);
    return;
  }

  const etapas = () => (usuarioFinal
    ? ["itens", "quando", "conferir"]
    : ["pessoa", "itens", "quando", "conferir", ...(exigeAssinatura() ? ["assinar"] : [])]);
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
    if (lista.length > EQUIPAMENTOS_POR_PAGINA) {
      $("lista-itens").insertAdjacentHTML("beforeend", `<nav class="equipamentos-paginacao" aria-label="Paginação de equipamentos"><button class="btn btn-line btn-sm" type="button" data-pagina-equip="anterior" ${paginaEquipamentos === 1 ? "disabled" : ""}>Anterior</button><label><input class="input page-number" type="number" min="1" max="${totalPaginas}" value="${paginaEquipamentos}" data-pagina-equip-input aria-label="Digitar página"> de ${totalPaginas}</label><button class="btn btn-line btn-sm" type="button" data-pagina-equip="proxima" ${paginaEquipamentos === totalPaginas ? "disabled" : ""}>Próxima</button></nav>`);
    }
  }

  const rotuloPessoa = (p) => `${p.nome} · ${p.matricula || p.email || (sessao.master === true ? p.id : "sem e-mail")}`;

  function escolherPessoa() {
    const termo = norm($("solicitante").value);
    const iguais = (campo) => pessoas.filter((p) => norm(campo(p)) === termo);
    // Pelo nome só vale se não houver homônimo.
    pessoa = termo
      ? [rotuloPessoa, (p) => p.matricula, (p) => p.email, (p) => p.nome, (p) => p.id]
        .map(iguais).find((achadas) => achadas.length === 1)?.[0] || null
      : null;
    $("pessoa-escolhida").textContent = pessoa
      ? `Selecionado: ${rotuloPessoa(pessoa)}${pessoa.tipo ? ` (${pessoa.tipo})` : ""}`
      : termo ? "Escolha uma pessoa da lista." : "A pessoa precisa estar cadastrada em Solicitantes.";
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
    if (etapa === "pessoa" && !pessoa) return "Escolha na lista quem vai usar o equipamento.";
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
    if (etapa === "conferir" && usuarioFinal && !$("termo").checked) return "Marque a confirmação antes de enviar.";
    if (etapa === "assinar" && (!assinatura || !assinatura.temConteudo())) return "Registre a assinatura da pessoa que está recebendo o equipamento.";
    return "";
  }

  function desenharResumo() {
    const nomes = equipamentos.filter((e) => selecionados.has(String(e.id)))
      .map((e) => `${esc(e.nome)} <small>${esc(e.patrimonio)}</small>`).join("<br>");
    const quando = (id) => esc(EloUtil.dataHora(new Date($(id).value)));
    const linhas = [
      ["O que", reserva() ? "<strong>Reserva</strong> (para depois)" : "<strong>Empréstimo</strong> (leva agora)"],
      usuarioFinal ? null : ["Quem", esc(pessoa ? rotuloPessoa(pessoa) : "—")],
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

  // O que a pessoa lê para assinar é o mesmo texto que sai no PDF: vem da API.
  function desenharTermo() {
    const caixa = $("termo-texto");
    if (!caixa) return;

    const criar = (tag, texto, classe) => {
      const no = document.createElement(tag);
      if (classe) no.className = classe;
      no.textContent = texto;
      return no;
    };
    const nomes = equipamentos.filter((e) => selecionados.has(String(e.id))).map((e) => e.nome).join(", ");
    const partes = [
      criar("strong", modelo.titulo || "Termo de responsabilidade"),
      criar("p", `Quem recebe: ${pessoa ? pessoa.nome : "—"} · Equipamento: ${nomes || "—"} · Devolver até: ${EloUtil.dataHora(new Date($("devolucao").value))}`, "muted"),
    ];

    if (modelo.clausulas?.length) {
      if (modelo.introducao) partes.push(criar("p", modelo.introducao));
      const lista = document.createElement("ol");
      modelo.clausulas.forEach((clausula) => lista.append(criar("li", clausula)));
      partes.push(lista, criar("p", modelo.aceite || "", "termo-aceite"));
    } else {
      partes.push(criar("p", "Carregando o texto do termo…", "muted"));
    }

    caixa.replaceChildren(...partes);
  }

  function mostrarEtapa() {
    const lista = etapas();
    const atual = lista[indice];
    form.querySelectorAll("[data-etapa]").forEach((secao) => { secao.hidden = secao.dataset.etapa !== atual; });
    $("etapas").innerHTML = lista.map((etapa, i) => `<li class="${i < indice ? "feita" : i === indice ? "atual" : ""}"${i === indice ? ' aria-current="step"' : ""}><span>${i + 1}</span>${NOMES_ETAPAS[etapa]}</li>`).join("");
    $("voltar").hidden = indice === 0;
    $("campo-termo").hidden = !usuarioFinal;
    if ($("assinatura-emprestimo-field")) $("assinatura-emprestimo-field").hidden = atual !== "assinar";
    const ultima = indice === lista.length - 1;
    $("avancar").textContent = !ultima ? "Continuar"
      : atual === "assinar" ? "Assinar e concluir"
        : reserva() ? (usuarioFinal ? "Enviar pedido" : "Confirmar reserva") : "Confirmar empréstimo";
    if (atual === "itens") desenharItens();
    if (atual === "conferir" || atual === "assinar") desenharResumo();
    if (atual === "assinar") desenharTermo();
  }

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
        await ELO.registrarEmprestimo({ solicitante_id: String(pessoa.id), equipamentos: ids, prevista, observacoes, assinatura: assinatura?.valor(), termoAprovado: true });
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
    if (erro) return mensagem(erro);
    mensagem("");
    if (indice === etapas().length - 1) return confirmar();
    indice += 1;
    mostrarEtapa();
  });
  $("solicitante").addEventListener("input", escolherPessoa);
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

    requisitar("/termos/modelo")
      .then((dados) => { modelo = dados; mostrarEtapa(); })
      .catch((erro) => {
        // API sem a rota (versão antiga): segue sem termo. Outro erro: mantém a
        // assinatura (a API confere no fim) e o texto fica indisponível.
        if (erro.status === 404 || erro.status === 405) { modelo = { ativos: false }; mostrarEtapa(); }
      });

    if (parametros.get("aviso") === "emprestimo") mensagem("Sua conta não faz empréstimos: quem empresta é a equipe. Aqui você pede uma reserva.", "info");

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

    if (usuarioFinal) return;
    try {
      pessoas = (await ELO.solicitantes()).filter((p) => p.ativo !== false);
      $("lista-solicitantes").replaceChildren(...pessoas.map((p) => new Option(rotuloPessoa(p), rotuloPessoa(p))));
      const nome = parametros.get("matricula") || parametros.get("nome");
      if (nome) $("solicitante").value = nome;
      escolherPessoa();
    } catch (erro) {
      mensagem(`Não foi possível carregar as pessoas: ${erro.message}`);
    }
  })();
})();
