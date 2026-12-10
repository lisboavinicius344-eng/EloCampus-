/* Catálogo simplificado de autoatendimento: somente itens disponíveis. */
(async function () {
  const $ = (id) => document.getElementById(id);
  const esc = (value) => EloUtil.esc(value ?? "");
  const normalizar = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
  const busca = $("busca-disponivel");
  const categoria = $("categoria-disponivel");
  const grade = $("grade-disponiveis");
  const contagem = $("contagem-disponivel");
  const erro = $("erro-disponiveis");
  let disponiveis = [];

  const detalhe = $("detalhe-disponivel");
  const foto = $("detalhe-foto");
  const semFoto = $("detalhe-sem-foto");
  const ESTADOS = { novo: "Novo", bom: "Bom", regular: "Regular", danificado: "Danificado" };
  const linkReserva = (item) => `nova-reserva.html?equipamentoId=${encodeURIComponent(item.id)}`;

  function mostrarSemFoto(mensagem) {
    foto.hidden = true;
    semFoto.textContent = mensagem;
    semFoto.hidden = false;
  }

  function abrirDetalhe(item) {
    $("detalhe-nome").textContent = item.nome;
    const campos = [
      ["Tipo", item.categoria || "Outros"],
      ["Código do item", item.patrimonio],
      ["Localização", item.localizacao || "Não informada"],
      ["Setor", item.setor],
      ["Estado de conservação", ESTADOS[item.estado_conservacao]],
    ];
    $("detalhe-dados").innerHTML = campos
      .filter(([, valor]) => valor)
      .map(([rotulo, valor]) => `<div><dt>${rotulo}</dt><dd>${esc(valor)}</dd></div>`)
      .join("");
    $("detalhe-reservar").href = linkReserva(item);
    if (item.imagem) {
      semFoto.hidden = true;
      foto.hidden = false;
      foto.alt = `Foto de ${item.nome}`;
      foto.src = item.imagem;
    } else {
      foto.removeAttribute("src");
      mostrarSemFoto("Este equipamento ainda não tem foto.");
    }
    detalhe.showModal();
  }

  foto.addEventListener("error", () => {
    if (foto.getAttribute("src")) mostrarSemFoto("Não foi possível carregar a foto.");
  });
  $("detalhe-fechar").addEventListener("click", () => detalhe.close());
  // Clique fora da janela (no fundo escurecido) também fecha.
  detalhe.addEventListener("click", (evento) => { if (evento.target === detalhe) detalhe.close(); });
  grade.addEventListener("click", (evento) => {
    const cartao = evento.target.closest(".available-card");
    if (!cartao || evento.target.closest("a")) return;
    const item = disponiveis.find((candidato) => String(candidato.id) === cartao.dataset.id);
    if (item) abrirDetalhe(item);
  });

  function renderizar() {
    const termo = normalizar(busca.value);
    const tipo = categoria.value;
    const resultado = disponiveis.filter((item) =>
      (!termo || normalizar(`${item.nome} ${item.categoria}`).includes(termo)) &&
      (!tipo || item.categoria === tipo)
    ).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    contagem.textContent = resultado.length === 1 ? "1 item disponível" : `${resultado.length} itens disponíveis`;
    if (!resultado.length) {
      grade.innerHTML = `<div class="available-empty"><h2>${disponiveis.length ? "Não encontramos esse equipamento" : "Nenhum item disponível agora"}</h2><p>${disponiveis.length ? "Tente outro nome ou tipo de equipamento." : "Quando algum item estiver livre para empréstimo, ele aparecerá aqui."}</p>${disponiveis.length ? '<button class="btn btn-ghost" type="button" id="limpar-busca">Limpar busca</button>' : '<a class="btn btn-ghost" href="dashboard.html">Voltar ao início</a>'}</div>`;
      $("limpar-busca")?.addEventListener("click", () => { busca.value = ""; categoria.value = ""; renderizar(); busca.focus(); });
      return;
    }
    grade.innerHTML = resultado.map((item) => {
      const visual = ELO_VISUAIS.categoria(item.categoria);
      return `<article class="available-card" data-id="${esc(item.id)}">
        <div class="available-card-top"><span class="available-icon" aria-hidden="true">${visual[0]}</span><span class="available-status">Disponível</span></div>
        <h2>${esc(item.nome)}</h2>
        <p class="available-kind">${esc(item.categoria || "Outros")}</p>
        <p class="available-code">Código do item: ${esc(item.patrimonio)}</p>
        <p class="available-code">Localização: ${esc(item.localizacao || "Não informada")}</p>
        <button class="btn btn-ghost available-more" type="button" aria-haspopup="dialog" aria-label="Ver detalhes de ${esc(item.nome)}">Ver foto e detalhes</button>
        <a class="btn btn-primary" href="${linkReserva(item)}">Reservar <span aria-hidden="true">→</span></a>
      </article>`;
    }).join("");
  }

  try {
    const items = await ELO.equipamentos();
    disponiveis = (Array.isArray(items) ? items : []).filter((item) => item.situacao === "disponivel");
    const tipos = [...new Set(disponiveis.map((item) => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    categoria.insertAdjacentHTML("beforeend", tipos.map((tipo) => `<option value="${esc(tipo)}">${esc(tipo)}</option>`).join(""));
    busca.addEventListener("input", renderizar);
    categoria.addEventListener("change", renderizar);
    renderizar();
  } catch (failure) {
    grade.innerHTML = "";
    contagem.textContent = "";
    erro.textContent = `Não foi possível carregar os equipamentos. ${failure.message || "Tente novamente."}`;
    erro.hidden = false;
  }
})();
