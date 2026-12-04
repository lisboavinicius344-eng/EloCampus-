/* Campo de assinatura reutilizável nos fluxos presenciais do ELO Campus. */
(() => {
  "use strict";
  window.ELOAssinatura = {
    criar(id) {
      const host = typeof id === "string" ? document.getElementById(id) : id;
      if (!host) return null;
      host.innerHTML = '<canvas width="1200" height="300" aria-label="Campo para desenhar a assinatura"></canvas><button class="btn btn-line btn-sm" type="button" data-limpar-assinatura>Limpar assinatura</button>';
      const canvas = host.querySelector("canvas"), ctx = canvas.getContext("2d");
      let desenhando = false, possui = false;
      const ponto = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * canvas.width / r.width, y: (e.clientY - r.top) * canvas.height / r.height }; };
      const iniciar = (e) => { e.preventDefault(); desenhando = true; const p = ponto(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); };
      const mover = (e) => { if (!desenhando) return; e.preventDefault(); const p = ponto(e); ctx.lineTo(p.x, p.y); ctx.stroke(); possui = true; };
      ctx.strokeStyle = "#161b33"; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.lineJoin = "round";
      canvas.addEventListener("pointerdown", iniciar); canvas.addEventListener("pointermove", mover);
      ["pointerup", "pointercancel", "pointerleave"].forEach((n) => canvas.addEventListener(n, () => { desenhando = false; }));
      host.querySelector("[data-limpar-assinatura]").addEventListener("click", () => { ctx.clearRect(0, 0, canvas.width, canvas.height); possui = false; });
      return { temConteudo: () => possui, valor: () => possui ? canvas.toDataURL("image/png") : null, limpar: () => { ctx.clearRect(0, 0, canvas.width, canvas.height); possui = false; } };
    },
  };
})();
