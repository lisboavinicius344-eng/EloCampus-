/* Lista de reservas: equipamentos separados para outro dia. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const sessao = obterSessao() || {};
  const equipe = ["administrador", "administrador_geral", "administrador-geral", "administrador_master", "master", "operador"]
    .includes(String(sessao.perfil || "").toLowerCase());
  const esc = (valor) => EloUtil.esc(valor ?? "");
  const data = (valor) => (valor ? EloUtil.dataHora(new Date(valor)) : "—");
  const corpo = $("res-tbody");
  document.body.classList.add(equipe ? "reservas-equipe" : "reservas-aluno");

  // A retirada abre 2 horas antes do início e vai até o fim da reserva.
  const inicioDaRetirada = (r) => new Date(new Date(r.data_inicio).getTime() - 2 * 60 * 60 * 1000);
  const podeRetirar = (r) => Date.now() >= inicioDaRetirada(r).getTime() && Date.now() <= new Date(r.data_fim).getTime();

  const ABAS = [
    { id: "confirmadas", rotulo: "Confirmadas", status: ["aprovada"] },
    { id: "aguardando", rotulo: "Aguardando aprovação", status: ["pendente"] },
    { id: "encerradas", rotulo: "Encerradas", status: ["concluida", "retirada", "rejeitada", "cancelada", "expirada"] },
  ];
  let aba = null;
  let reservas = [];

  function situacao(r) {
    const status = String(r.status || "").toLowerCase();
    if (status === "aprovada") return podeRetirar(r) ? ["Pronta para retirar", "pill-ok"] : ["Confirmada", "pill-ok"];
    return ({
      pendente: ["Aguardando aprovação", "pill-warn"],
      concluida: ["Já retirada", "pill-ok"],
      retirada: ["Já retirada", "pill-ok"],
      rejeitada: ["Recusada", "pill-late"],
      cancelada: ["Cancelada", "pill-late"],
      expirada: ["Expirada", "pill-late"],
    })[status] || [r.status || "—", "pill-warn"];
  }

  const itensDe = (r) => (Array.isArray(r.itens) ? r.itens : []);
  const nomesDe = (r) => itensDe(r).map((i) => i.equipamento || `Equipamento #${i.equipamento_id}`).join(", ") || "—";
  const nomeDe = (r) => (typeof r.solicitante === "object" ? r.solicitante?.nome : r.solicitante) || "—";

  function aviso(texto, classe = "ok") {
    const caixa = $("res-aviso");
    caixa.hidden = false;
    caixa.className = `alert alert-${classe}`;
    caixa.textContent = texto;
  }

  // ---------------------------------------------------------------- entrega com assinatura
  // O texto do termo e se os termos estão ligados. Com eles desligados, a
  // entrega continua como era: sem quadro de assinatura.
  let modelo = null;

  async function carregarModelo() {
    if (modelo) return modelo;

    try {
      modelo = await requisitar("/termos/modelo");
    } catch (erro) {
      // Back sem a rota (versão antiga): segue sem termo. Outro erro, não.
      if (erro.status !== 404 && erro.status !== 405) throw erro;
      modelo = { ativos: false };
    }

    return modelo;
  }

  const criar = (tag, classe, texto) => {
    const elemento = document.createElement(tag);
    if (classe) elemento.className = classe;
    if (texto !== undefined) elemento.textContent = texto;
    return elemento;
  };

  let dialogo = null;

  function montarDialogo() {
    const d = criar("dialog", "entrega");
    d.tabIndex = -1;
    d.setAttribute("aria-labelledby", "entrega-titulo");
    const corpo = criar("div", "entrega-corpo");

    const titulo = criar("h2", "", "Entregar equipamento");
    titulo.id = "entrega-titulo";
    corpo.append(
      titulo,
      criar("p", "muted", "Confira com a pessoa, peça para ler o termo e assinar no quadro. Ao concluir, a reserva vira um empréstimo."),
    );

    const resumo = criar("dl", "entrega-resumo");
    resumo.dataset.resumo = "";
    const termo = criar("details", "entrega-termo");
    termo.open = true;
    termo.append(criar("summary", "", ""), criar("ol"), criar("p", "entrega-aceite"));

    const campo = criar("fieldset", "signature-field");
    campo.append(criar("legend", "", "Assinatura de quem recebe"));
    const quadro = criar("div", "signature-pad-wrap");
    quadro.id = "assinatura-entrega";
    campo.append(quadro);

    const erro = criar("div", "alert alert-error");
    erro.setAttribute("role", "alert");
    erro.hidden = true;
    erro.dataset.erro = "";

    const acoes = criar("div", "entrega-acoes");
    const cancelar = criar("button", "btn btn-line", "Cancelar");
    cancelar.type = "button";
    cancelar.dataset.cancelar = "";
    const concluir = criar("button", "btn btn-primary", "Assinar e entregar");
    concluir.type = "button";
    concluir.dataset.concluir = "";
    acoes.append(cancelar, concluir);

    const rodape = criar("div", "entrega-rodape");
    rodape.append(erro, acoes);

    corpo.append(resumo, termo, campo, rodape);
    d.append(corpo);
    document.body.append(d);
    return d;
  }

  function abrirEntrega(r, origem) {
    dialogo = dialogo || montarDialogo();
    const d = dialogo;
    const q = (seletor) => d.querySelector(seletor);

    // Dados da pessoa e do equipamento: sempre como texto, nunca como HTML.
    q("[data-resumo]").replaceChildren(...[
      ["Quem recebe", nomeDe(r)],
      ["Equipamento", nomesDe(r)],
      ["Devolver até", data(r.data_fim)],
    ].map(([nome, valor]) => {
      const linha = criar("div");
      linha.append(criar("dt", "", nome), criar("dd", "", valor));
      return linha;
    }));

    q(".entrega-termo summary").textContent = modelo.titulo || "Termo de responsabilidade";
    q(".entrega-termo ol").replaceChildren(...(modelo.clausulas || []).map((c) => criar("li", "", c)));
    q(".entrega-aceite").textContent = modelo.aceite || "";

    const erro = q("[data-erro]");
    const mostrarErro = (texto) => { erro.hidden = !texto; erro.textContent = texto || ""; };
    mostrarErro("");

    if (!window.ELOAssinatura) {
      aviso("O quadro de assinatura não carregou. Atualize a página (Ctrl+F5) e tente de novo.", "error");
      return;
    }

    const quadro = window.ELOAssinatura.criar("assinatura-entrega");
    const concluir = q("[data-concluir]");
    const cancelar = q("[data-cancelar]");
    concluir.disabled = false;
    concluir.textContent = "Assinar e entregar";

    // Cada abertura troca os botões por cópias limpas, sem ouvintes antigos.
    const novoConcluir = concluir.cloneNode(true);
    const novoCancelar = cancelar.cloneNode(true);
    concluir.replaceWith(novoConcluir);
    cancelar.replaceWith(novoCancelar);

    novoCancelar.addEventListener("click", () => d.close());
    d.onclose = () => quadro.limpar();

    novoConcluir.addEventListener("click", async () => {
      if (!quadro.temConteudo()) {
        mostrarErro("Peça para a pessoa assinar no quadro antes de continuar.");
        return;
      }

      mostrarErro("");
      novoConcluir.disabled = true;
      novoCancelar.disabled = true;
      novoConcluir.textContent = "Entregando…";

      try {
        await ELO.retirarReserva(r.id, { assinatura: quadro.valor() });
        d.close();
        aviso("Equipamento entregue e termo assinado guardado. Agora ele aparece em Empréstimos.");
        await carregar();
      } catch (falha) {
        // Nada foi registrado: a pessoa pode assinar de novo e tentar outra vez.
        mostrarErro(
          (falha.message || "Não foi possível concluir a entrega.") +
          (falha.status === 503 ? " A entrega NÃO foi registrada." : "")
        );
        novoConcluir.disabled = false;
        novoCancelar.disabled = false;
        novoConcluir.textContent = "Assinar e entregar";
      }
    });

    d.showModal();
    // O foco começa na janela, e não no título do termo (que ficaria com um contorno).
    d.focus({ preventScroll: true });
    origem.disabled = false;
  }

  async function entregar(r, botaoOrigem, resumo) {
    botaoOrigem.disabled = true;

    try {
      await carregarModelo();
    } catch (erro) {
      aviso(erro.message || "Não foi possível preparar a entrega. Tente de novo.", "error");
      botaoOrigem.disabled = false;
      return;
    }

    if (!modelo.ativos) {
      botaoOrigem.disabled = false;

      if (confirm(`Entregar o equipamento agora? A reserva vira um empréstimo, com devolução até ${data(r.data_fim)}.\n\n${resumo}`)) {
        executar(botaoOrigem, () => ELO.retirarReserva(r.id, {}), "Equipamento entregue. Agora ele aparece em Empréstimos.");
      }
      return;
    }

    abrirEntrega(r, botaoOrigem);
  }

  async function executar(botao, operacao, sucesso) {
    botao.disabled = true;
    try {
      const resposta = await operacao();
      aviso(sucesso || resposta?.mensagem || "Pronto.");
      await carregar();
    } catch (erro) {
      aviso(erro.message || "Não foi possível concluir.", "error");
      botao.disabled = false;
    }
  }

  function botoesDe(r) {
    const botoes = [];
    const botao = (texto, classe, aoClicar) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `btn btn-sm ${classe}`;
      b.textContent = texto;
      b.addEventListener("click", () => aoClicar(b));
      botoes.push(b);
      return b;
    };
    const resumo = `${nomeDe(r)}\n${nomesDe(r)}\nDe ${data(r.data_inicio)} até ${data(r.data_fim)}`;

    if (equipe && r.status === "pendente") {
      botao("Aprovar", "btn-primary", (b) => {
        if (confirm(`Aprovar esta reserva?\n\n${resumo}`)) executar(b, () => ELO.aprovarReserva(r.id), "Reserva aprovada.");
      });
      botao("Recusar", "btn-line", (b) => {
        if (confirm(`Recusar este pedido? Não é possível desfazer.\n\n${resumo}`)) executar(b, () => ELO.rejeitarReserva(r.id), "Pedido recusado.");
      });
    }
    if (equipe && r.status === "aprovada") {
      const botaoEntregar = botao("Entregar agora", "btn-primary", (b) => entregar(r, b, resumo));
      botaoEntregar.disabled = !podeRetirar(r);
    }
    if (["pendente", "aprovada"].includes(r.status) && !(equipe && r.status === "pendente")) {
      botao(equipe ? "Cancelar" : "Cancelar reserva", "btn-line", (b) => {
        if (confirm(`Cancelar esta reserva?\n\n${resumo}`)) executar(b, () => ELO.cancelarReserva(r.id), "Reserva cancelada.");
      });
    }
    if (!equipe && !["pendente", "aprovada", "concluida", "retirada"].includes(r.status) && itensDe(r).length) {
      botao("Reservar de novo", "btn-line", () => {
        const ids = itensDe(r).map((i) => i.equipamento_id).join(",");
        location.href = `nova-reserva.html?equipamentos=${encodeURIComponent(ids)}`;
      });
    }
    return botoes;
  }

  function desenhar() {
    $("res-abas").innerHTML = ABAS.map((a) => {
      const total = reservas.filter((r) => a.status.includes(r.status)).length;
      return `<button type="button" class="tab" role="tab" data-aba="${a.id}" aria-selected="${a.id === aba}">${a.rotulo} · ${total}</button>`;
    }).join("");

    const atual = ABAS.find((a) => a.id === aba);
    const lista = reservas.filter((r) => atual.status.includes(r.status))
      .sort((a, b) => (new Date(a.data_inicio) - new Date(b.data_inicio)) * (aba === "encerradas" ? -1 : 1));
    corpo.replaceChildren();
    if (!lista.length) {
      corpo.innerHTML = `<tr><td class="res-empty" colspan="5">Nenhuma reserva em “${atual.rotulo}”.</td></tr>`;
      return;
    }
    lista.forEach((r) => {
      const [texto, classe] = situacao(r);
      const aguardandoDia = r.status === "aprovada" && Date.now() < inicioDaRetirada(r).getTime();
      const linha = document.createElement("tr");
      linha.innerHTML = `<td class="res-col-solicitante">${esc(nomeDe(r))}</td>
        <td class="res-equipamentos">${esc(nomesDe(r))}</td>
        <td class="res-period">${esc(data(r.data_inicio))}<span>até ${esc(data(r.data_fim))}</span></td>
        <td><span class="pill ${classe}">${esc(texto)}</span>${aguardandoDia ? `<small class="res-retirada-info">Retirada a partir de ${esc(data(inicioDaRetirada(r)))}</small>` : ""}</td>
        <td><div class="api-actions"></div></td>`;
      linha.querySelector(".api-actions").append(...botoesDe(r));
      corpo.append(linha);
    });
  }

  async function carregar() {
    try {
      const resposta = await ELO.reservas();
      reservas = Array.isArray(resposta) ? resposta : [];
      // Na primeira vez, abre a aba que pede ação.
      if (!aba) {
        const tem = (status) => reservas.some((r) => r.status === status);
        aba = equipe && tem("pendente") ? "aguardando" : !tem("aprovada") && tem("pendente") ? "aguardando" : "confirmadas";
      }
      desenhar();
    } catch (erro) {
      corpo.innerHTML = `<tr><td class="res-empty" colspan="5">${esc(erro.message || "Não foi possível carregar as reservas.")}</td></tr>`;
    }
  }

  $("res-abas").addEventListener("click", (evento) => {
    const botao = evento.target.closest("[data-aba]");
    if (!botao) return;
    aba = botao.dataset.aba;
    desenhar();
  });

  if (!equipe) {
    $("res-titulo").textContent = "Minhas reservas";
    $("res-new-link").textContent = "Reservar";
    $("res-new-link").href = "nova-reserva.html";
  }

  const salvo = new URLSearchParams(location.search).get("salvo");
  const MENSAGENS = {
    confirmada: "Reserva confirmada. No dia, use “Entregar agora”.",
    pedido: "Pedido enviado. Aguarde a aprovação da equipe.",
    registrado: "Pedido enviado. Aguarde a aprovação da equipe.",
  };
  if (MENSAGENS[salvo]) {
    aviso(MENSAGENS[salvo]);
    if (salvo === "confirmada") aba = "confirmadas";
    else aba = "aguardando";
    history.replaceState(null, "", location.pathname);
  }
  carregar();
})();
