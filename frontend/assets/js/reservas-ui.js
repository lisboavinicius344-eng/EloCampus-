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
  let entregaAtual = null;
  let assinaturaEntrega = null;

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

  function fecharEntrega() {
    $("modal-entrega")?.setAttribute("hidden", "");
    assinaturaEntrega?.limpar();
    assinaturaEntrega = null;
    entregaAtual = null;
  }

  function abrirEntrega(reserva, botaoOrigem, resumo) {
    entregaAtual = { reserva, botaoOrigem };
    $("entrega-resumo").textContent = `${resumo.replace(/\n/g, " · ")} A pessoa deve assinar abaixo antes da entrega.`;
    $("modal-entrega").hidden = false;
    assinaturaEntrega = window.ELOAssinatura?.criar("assinatura-entrega");
    $("confirmar-entrega")?.focus();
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
      const entregar = botao("Entregar agora", "btn-primary", (b) => {
        if (podeRetirar(r)) abrirEntrega(r, b, `Devolução até ${data(r.data_fim)}.\n\n${resumo}`);
      });
      entregar.disabled = !podeRetirar(r);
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

  $("cancelar-entrega")?.addEventListener("click", fecharEntrega);
  $("modal-entrega")?.addEventListener("click", (evento) => { if (evento.target.id === "modal-entrega") fecharEntrega(); });
  $("confirmar-entrega")?.addEventListener("click", async () => {
    if (!entregaAtual) return;
    const botao = $("confirmar-entrega");
    if (!assinaturaEntrega?.temConteudo()) { aviso("Desenhe a assinatura da pessoa antes de concluir a entrega.", "error"); return; }
    botao.disabled = true;
    try {
      await ELO.retirarReserva(entregaAtual.reserva.id, { assinatura: assinaturaEntrega.valor(), termo_aprovado: true });
      fecharEntrega();
      aviso("Equipamento entregue. O empréstimo e o termo foram registrados.");
      await carregar();
    } catch (erro) {
      aviso(erro.message || "Não foi possível registrar a entrega.", "error");
      botao.disabled = false;
    }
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
