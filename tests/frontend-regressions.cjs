/* Frontend regression tests: node tests/frontend-regressions.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

const fixedNow = Date.parse('2026-11-05T12:00:00Z');
class FixedDate extends Date {
  constructor(...args) { super(...(args.length ? args : [fixedNow])); }
  static now() { return fixedNow; }
}
const source = read('frontend/assets/js/layout.js');
const utilSource = source.slice(source.indexOf('const EloUtil = {'), source.indexOf('\n(function () {'));
const context = vm.createContext({ Date: FixedDate });
vm.runInContext(utilSource + '\nthis.util = EloUtil;', context);
const prazo = (value) => vm.runInContext(`util.prazo(${JSON.stringify(value)})`, context);
const dias = (value) => vm.runInContext(`util.diasAtraso(${JSON.stringify(value)})`, context);

assert.equal(prazo('2026-11-05T15:00:00Z').texto, 'Vence hoje');
assert.equal(prazo('2026-11-06T15:00:00Z').texto, 'Vence em 1 dia');
assert.equal(prazo('2026-11-12T15:00:00Z').texto, 'Vence em 7 dias');
assert.equal(prazo('2026-11-05T10:00:00Z').texto, 'Atrasado desde hoje');
assert.equal(prazo('2026-11-04T15:00:00Z').texto, 'Atrasado há 1 dia');
assert.equal(dias('2026-11-06T15:00:00Z'), -1);
assert.equal(dias('2026-11-12T15:00:00Z'), -7);
assert.equal(prazo('not-a-date').texto, 'Prazo não informado');

const loans = read('frontend/assets/js/emprestimos-ui.js');
const loanCss = read('frontend/assets/css/emprestimos.css');
assert.match(loans, /classList\.toggle\("is-selected"/);
assert.match(loanCss, /#lista-emprestimos tr\[data-item-id\]\.is-selected/);
assert.doesNotMatch(read('frontend/pages/emprestimos.html'), /detalhe-cobrar/);
assert.doesNotMatch(loans, /data-cobrar/);
assert.doesNotMatch(read('frontend/pages/devolucoes.html'), /lista-emprestimos-ativos|active-loans/);
assert.match(read('frontend/assets/js/perfil.js'), /MAX_INPUT_BYTES|prepararImagem|perfil-foto-remover/);
assert.match(read('frontend/pages/perfil.html'), /id="perfil-foto"/);
assert.doesNotMatch(read('frontend/pages/perfil.html'), /Atualize seus dados pessoais|Voltar ao painel/);
assert.match(read('frontend/assets/css/devolucoes.css'), /\.stat-icon\.active/);
assert.match(read('frontend/assets/css/dashboard.css'), /\.admin-actions \.admin-action-loan[\s\S]*min-height: 88px/);
assert.match(read('frontend/assets/css/equipamentos.css'), /table-scroll-top.*display: none/);
assert.match(read('frontend/assets/css/page-polish.css'), /table:not\(\.table-eq\)/);
const categoriesCss = read('frontend/assets/css/page-polish.css');
assert.match(categoriesCss, /\.categorias-table \.api-code[\s\S]*white-space:\s*nowrap/);
assert.match(categoriesCss, /\.categorias-table \.api-code[\s\S]*word-break:\s*keep-all/);
assert.match(read('frontend/pages/categorias.html'), /page-polish\.css\?v=2026\.12\.02\.1/);
const equipmentJs = read('frontend/assets/js/equipamentos.js');
const layoutJs = read('frontend/assets/js/layout.js');
assert.match(equipmentJs, /data-selecionar-todos/);
assert.match(equipmentJs, /filtrar\(\)\.forEach\(\(equipamento\)/);
assert.match(layoutJs, /dataset\.pagina === "equipamentos"/);

const maintenanceHtml = read('frontend/pages/manutencoes.html');
const maintenanceJs = read('frontend/assets/js/manutencoes-ui.js');
assert.match(maintenanceHtml, /id="man-inativar"/);
assert.match(maintenanceHtml, /id="man-motivo-inativacao"/);
assert.match(maintenanceJs, /window\.confirm\(/g);
assert.match(maintenanceJs, /ELO\.removerEquipamento/);

const reserveCss = read('frontend/assets/css/novo-emprestimo.css');
assert.match(reserveCss, /\.novo-emprestimo-page form\.split/);
assert.match(reserveCss, /#adicionar-equip/);
assert.match(read('frontend/assets/js/fluxo-emprestimos.js'), /EQUIPAMENTOS_POR_PAGINA/);
assert.match(read('frontend/assets/js/fluxo-emprestimos.js'), /data-pagina-equip/);
assert.match(reserveCss, /equipamentos-paginacao/);
assert.match(read('frontend/assets/js/fluxo-emprestimos.js'), /EQUIPAMENTOS_POR_PAGINA = 9/);
assert.match(read('frontend/assets/js/fluxo-emprestimos.js'), /data-pagina-equip-input/);
assert.doesNotMatch(read('frontend/assets/js/fluxo-emprestimos.js'), /data-pagina-equip-select/);
assert.match(read('frontend/assets/js/fluxo-emprestimos.js'), /assinar/);
assert.match(read('frontend/pages/novo-emprestimo.html'), /data-etapa="assinar"/);
assert.match(read('frontend/assets/js/fluxo-emprestimos.js'), /Assinar e concluir/);
assert.match(read('frontend/assets/js/assinatura-campo.js'), /pointerdown/);
assert.doesNotMatch(read('frontend/pages/devolucoes.html'), /assinatura-devolucao|assinatura-campo\.js/);
assert.doesNotMatch(read('frontend/assets/js/emprestimos-ui.js'), /assinaturaDevolucao|assinatura-devolucao|assinatura:/);
assert.doesNotMatch(read('frontend/pages/devolucoes.html'), /assinatura-recebida|Pessoa assinou o recebimento/);
assert.doesNotMatch(read('frontend/assets/js/emprestimos-ui.js'), /assinaturaRecebida|assinatura-recebida/);
assert.match(read('frontend/assets/js/api.js'), /termo_aprovado/);
assert.match(read('frontend/assets/js/api.js'), /modeloTermo/);
assert.match(read('frontend/assets/js/fluxo-emprestimos.js'), /ELO\.modeloTermo\(\)/);
assert.match(read('frontend/pages/novo-emprestimo.html'), /id="modelo-termo-conteudo"/);
assert.doesNotMatch(read('frontend/pages/novo-emprestimo.html'), /arquivo fornecido pelo servidor/);
const docsJs = read('frontend/assets/js/documentos-termos.js');
const signatureJs = read('frontend/assets/js/termo-assinatura.js');
const docsContract = read('docs/CONTRATO-DOCUMENTOS-E-TERMOS.md');
assert.match(docsJs, /TIPOS_ACEITOS/);
assert.match(docsJs, /data-file-info/);
assert.match(docsJs, /document-preview/);
assert.doesNotMatch(docsJs, /data-term-send|data-term-generate/);
assert.match(docsJs, /termoMarkup/);
assert.match(docsJs, /qrserver/);
assert.match(docsJs, /assinado.*cancelado.*expirado/);
assert.match(signatureJs, /assinarTermoArquivo/);
assert.match(signatureJs, /iniciarAssinaturaGovBr/);
assert.match(signatureJs, /ELO\.assinarTermo/);
assert.match(signatureJs, /statusLabel/);
assert.match(signatureJs, /assinatura-canvas/);
assert.match(signatureJs, /toDataURL/);
assert.match(read('frontend/pages/termo-assinatura.html'), /id="assinatura-canvas"/);
assert.match(read('frontend/pages/solicitantes.html'), /documentos-termos\.js/);
assert.match(read('frontend/assets/js/solicitantes-manager.js'), /registroTipo: "solicitante"/);
assert.match(read('frontend/assets/js/solicitantes-manager.js'), /data-documentos-toggle/);
assert.match(read('frontend/assets/js/solicitantes-manager.js'), /POR_PAGINA = 9/);
assert.match(read('frontend/assets/js/usuarios-equipe.js'), /POR_PAGINA = 9/);
assert.match(read('frontend/assets/js/equipamentos.js'), /TAMANHO_PAGINA = 9/);
assert.match(read('frontend/assets/css/solicitantes.css'), /documentos-detalhe-row/);
assert.match(docsContract, /ELO_DOCUMENT_MAX_BYTES/);
assert.match(docsContract, /estado confirmado/);
console.log('ELO Campus document/term regressions: PASS');
