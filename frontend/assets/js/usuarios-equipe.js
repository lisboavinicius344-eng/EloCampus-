/* Gestão de equipe: o frontend nunca renderiza nem persiste valores de senha. */
"use strict";
(() => {
  const byId = (id) => document.getElementById(id);
  const form = byId("usuarios-api-form");
  if (!form) return;
  const aviso = byId("usuarios-api-aviso");
  const tbody = byId("api-usuarios-tbody");
  const botaoCriar = byId("api-usuario-criar");
  const sessao = typeof obterSessao === "function" ? obterSessao() : null;
  const POR_PAGINA = 9;
  let paginaAtual = 1;

  function mostrarAviso(texto, tipo = "info") {
    aviso.className = `alert ${tipo === "ok" ? "alert-ok" : tipo === "error" ? "alert-error" : "alert-info"}`;
    aviso.textContent = texto;
    aviso.hidden = false;
  }
  function mensagemOperacao(resposta, acao) {
    if (resposta?.email_enviado === false) {
      return `${acao} foi concluída, mas o e-mail não foi enviado. Por segurança, nenhuma senha será exibida nesta tela. Verifique o serviço de e-mail e tente reenviar as instruções.`;
    }
    return resposta?.mensagem || resposta?.message || `${acao} concluída. Se a conta estiver ativa, as instruções serão enviadas ao e-mail cadastrado.`;
  }
  function perfilLegivel(papel) {
    return ({ admin: "Administrador", administrador: "Administrador", operador: "Operador", aluno: "Aluno", professor: "Professor", servidor: "Servidor (TAE)", tae: "Servidor (TAE)" })[String(papel || "").toLowerCase()] || "—";
  }
  // Tipos que a equipe pode atribuir. Para liberar um novo tipo (ex.: portaria), basta incluí-lo aqui
  // (e no <select> de criação em usuarios.html), depois que a API o aceitar.
  const PAPEIS_EDITAVEIS = [["operador", "Operador"], ["admin", "Administrador"]];
  function papelNormalizado(papel) {
    const valor = String(papel || "").toLowerCase();
    return valor === "administrador" ? "admin" : valor;
  }
  function criarSeletorPerfil(usuario) {
    const atual = papelNormalizado(usuario.papel);
    const select = document.createElement("select");
    select.className = "input team-role-select";
    select.setAttribute("aria-label", `Alterar perfil de ${usuario.nome}`);
    PAPEIS_EDITAVEIS.forEach(([valor, texto]) => select.add(new Option(texto, valor)));
    const editavel = PAPEIS_EDITAVEIS.some(([valor]) => valor === atual);
    if (!editavel) select.add(new Option(perfilLegivel(usuario.papel), atual), 0);
    select.value = atual;
    const propria = Boolean(sessao) && String(sessao.id) === String(usuario.id);
    // A API continua sendo a autoridade; aqui só evitamos o clique óbvio em si mesmo ou em perfis fora da lista.
    select.disabled = !editavel || propria;
    if (propria) select.title = "Você não pode alterar o próprio perfil.";
    select.addEventListener("change", async () => {
      const novo = select.value;
      const rotulo = select.selectedOptions[0].text;
      if (!confirm(`Alterar o perfil de ${usuario.nome} (${usuario.email}) para ${rotulo}?\n\nAs permissões da conta mudam no próximo acesso.`)) {
        select.value = atual;
        return;
      }
      select.disabled = true;
      try {
        const resultado = await ELO.alterarPapelUsuario(usuario.id, novo);
        mostrarAviso(resultado?.mensagem || `Perfil de ${usuario.nome} alterado para ${rotulo}.`, "ok");
        await carregar();
      } catch (erro) {
        mostrarAviso(erro.message || "Não foi possível alterar o perfil da conta.", "error");
        select.value = atual;
        select.disabled = false;
      }
    });
    return select;
  }
  function adicionarCelula(linha, texto, rotulo, classe = "") {
    const celula = document.createElement("td");
    celula.textContent = texto || "—";
    if (rotulo) celula.dataset.label = rotulo;
    if (classe) celula.className = classe;
    linha.appendChild(celula);
    return celula;
  }
  async function carregar() {
    tbody.replaceChildren();
    const carregando = document.createElement("tr");
    const celula = document.createElement("td");
    celula.colSpan = 6;
    celula.textContent = "Carregando contas…";
    carregando.appendChild(celula);
    tbody.appendChild(carregando);
    try {
      const resposta = await ELO.usuarios();
      const usuarios = Array.isArray(resposta) ? resposta : [];
      const totalPaginas = Math.max(1, Math.ceil(usuarios.length / POR_PAGINA));
      paginaAtual = Math.min(paginaAtual, totalPaginas);
      const visiveis = usuarios.slice((paginaAtual - 1) * POR_PAGINA, paginaAtual * POR_PAGINA);
      tbody.replaceChildren();
      if (!usuarios.length) {
        const vazio = document.createElement("tr");
        const mensagem = document.createElement("td");
        mensagem.colSpan = 6;
        mensagem.textContent = "Nenhuma conta de equipe encontrada.";
        vazio.appendChild(mensagem);
        tbody.appendChild(vazio);
        return;
      }
      visiveis.forEach((usuario) => {
        const linha = document.createElement("tr");
        adicionarCelula(linha, usuario.nome, "Nome", "team-name");
        adicionarCelula(linha, usuario.email, "E-mail", "team-email");
        adicionarCelula(linha, perfilLegivel(usuario.papel), "Perfil", "team-profile");
        const primeiroAcesso = document.createElement("td");
        primeiroAcesso.dataset.label = "Primeiro acesso";
        const etiqueta = document.createElement("span");
        etiqueta.className = `pill ${usuario.deve_trocar_senha ? "pill-warn" : "pill-ok"}`;
        etiqueta.textContent = usuario.deve_trocar_senha ? "Aguardando primeiro acesso" : "Concluído";
        primeiroAcesso.appendChild(etiqueta);
        linha.appendChild(primeiroAcesso);
        const status = document.createElement("td");
        status.dataset.label = "Situação";
        const ativo = usuario.ativo !== false;
        const statusPill = document.createElement("span");
        statusPill.className = `pill ${ativo ? "pill-ok" : "pill-warn"}`;
        statusPill.textContent = ativo ? "Ativo" : "Inativo";
        status.appendChild(statusPill);
        linha.appendChild(status);
        const acoes = document.createElement("td");
        acoes.dataset.label = "Ações";
        acoes.className = "team-actions";
        if (ativo) {
        acoes.appendChild(criarSeletorPerfil(usuario));
        const reenviar = document.createElement("button");
        reenviar.type = "button";
        reenviar.className = "btn btn-sm btn-line";
        reenviar.textContent = "Reenviar instruções";
        // A API continua sendo a autoridade para impedir operações não permitidas, como desativar a própria conta.
        reenviar.addEventListener("click", async () => {
          const confirmado = confirm(`Reenviar as instruções de acesso para ${usuario.nome} (${usuario.email})?\n\nUma nova instrução será enviada ao endereço cadastrado.`);
          if (!confirmado) return;
          reenviar.disabled = true;
          reenviar.textContent = "Enviando…";
          try {
            const resultado = await ELO.reenviarSenha(usuario.id);
            mostrarAviso(mensagemOperacao(resultado, "A solicitação de reenvio"), resultado?.email_enviado === false ? "info" : "ok");
            await carregar();
          } catch (erro) {
            mostrarAviso(erro.message || "Não foi possível solicitar o reenvio das instruções.", "error");
          } finally {
            reenviar.disabled = false;
            reenviar.textContent = "Reenviar instruções";
          }
        });
        acoes.appendChild(reenviar);
          const desativar = document.createElement("button"); desativar.type = "button"; desativar.className = "btn btn-sm btn-ghost"; desativar.textContent = "Desativar";
          desativar.addEventListener("click", async () => {
            if (!confirm(`Desativar a conta de ${usuario.nome}?`)) return;
            try { const resultado = await ELO.desativarUsuario(usuario.id); mostrarAviso(resultado?.mensagem || "Conta desativada.", "ok"); await carregar(); }
            catch (erro) { mostrarAviso(erro.message || "Não foi possível desativar a conta.", "error"); }
          }); acoes.appendChild(desativar);
        } else {
          const reativar = document.createElement("button");
          reativar.type = "button";
          reativar.className = "btn btn-sm btn-primary";
          reativar.textContent = "Reativar";
          reativar.addEventListener("click", async () => {
            if (!confirm(`Reativar a conta de ${usuario.nome}?`)) return;
            reativar.disabled = true; reativar.textContent = "Reativando…";
            try {
              const resultado = await ELO.reativarUsuario(usuario.id);
              mostrarAviso(resultado?.mensagem || `Conta de ${usuario.nome} reativada.`, "ok");
              await carregar();
            } catch (erro) {
              mostrarAviso(erro.message || "Não foi possível reativar a conta.", "error");
              reativar.disabled = false; reativar.textContent = "Reativar";
            }
          });
          acoes.appendChild(reativar);
        }
        linha.appendChild(acoes);
        tbody.appendChild(linha);
      });
      if (totalPaginas > 1) {
        const linha = document.createElement("tr");
        const celula = document.createElement("td"); celula.colSpan = 6;
        celula.innerHTML = `<nav class="lista-paginacao" aria-label="Paginação de perfis"><button class="btn btn-line btn-sm" type="button" data-equipe-pagina="anterior" ${paginaAtual === 1 ? "disabled" : ""}>Anterior</button><label>Ir para <input class="input page-number" type="number" min="1" max="${totalPaginas}" value="${paginaAtual}" data-equipe-pagina-input aria-label="Digitar página"> <select class="input" data-equipe-pagina-select aria-label="Escolher página">${Array.from({length: totalPaginas}, (_, i) => `<option value="${i + 1}"${i + 1 === paginaAtual ? " selected" : ""}>Página ${i + 1}</option>`).join("")}</select></label><button class="btn btn-line btn-sm" type="button" data-equipe-pagina="proxima" ${paginaAtual === totalPaginas ? "disabled" : ""}>Próxima</button></nav>`;
        linha.appendChild(celula); tbody.appendChild(linha);
      }
    } catch (erro) {
      tbody.replaceChildren();
      const linha = document.createElement("tr");
      const celulaErro = document.createElement("td");
      celulaErro.colSpan = 6;
      celulaErro.textContent = "Não foi possível carregar as contas. Tente atualizar a lista.";
      linha.appendChild(celulaErro);
      tbody.appendChild(linha);
      mostrarAviso(erro.message || "Falha ao consultar a API de usuários.", "error");
    }
  }

  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const nomeEl = byId("api-usuario-nome");
    const emailEl = byId("api-usuario-email");
    const nome = nomeEl.value.trim();
    const email = emailEl.value.trim().toLowerCase();
    const papel = byId("api-usuario-papel").value;
    if (nome.split(/\s+/).filter(Boolean).length < 2) { mostrarAviso("Informe o nome completo.", "error"); nomeEl.focus(); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { mostrarAviso("Informe um e-mail válido.", "error"); emailEl.focus(); return; }
    if (!["admin", "operador"].includes(papel)) { mostrarAviso("Selecione um perfil válido.", "error"); return; }
    botaoCriar.disabled = true;
    botaoCriar.textContent = "Criando conta…";
    try {
      const resultado = await ELO.criarUsuario({ nome, email, papel });
      mostrarAviso(mensagemOperacao(resultado, "A criação da conta"), resultado?.email_enviado === false ? "info" : "ok");
      form.reset();
      await carregar();
    } catch (erro) {
      mostrarAviso(erro.message || "Não foi possível criar a conta.", "error");
    } finally {
      botaoCriar.disabled = false;
      botaoCriar.textContent = "Criar conta e enviar instruções";
    }
  });
  byId("api-usuarios-atualizar").addEventListener("click", () => { paginaAtual = 1; carregar(); });
  tbody.addEventListener("click", (event) => { const botao = event.target.closest("[data-equipe-pagina]"); if (!botao) return; paginaAtual += botao.dataset.equipePagina === "proxima" ? 1 : -1; carregar(); });
  tbody.addEventListener("change", (event) => { if (!event.target.matches("[data-equipe-pagina-select], [data-equipe-pagina-input]")) return; paginaAtual = Number(event.target.value) || 1; carregar(); });
  // O identificador da sessão é mantido apenas para contexto; nenhum segredo de usuário é lido ou exibido aqui.
  void sessao;
  carregar();
})();
