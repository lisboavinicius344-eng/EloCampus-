# Atualizações do frontend — documentos e termos

## Arquivos modificados

A camada de integração em `frontend/assets/js/api.js` foi preservada e complementada pela evolução de `documentos-termos.js`, `termo-assinatura.js`, `solicitantes-manager.js`, `equipamento-detalhe.js` e `emprestimos-ui.js`. Também foram atualizados os estilos e as páginas de empréstimos, equipamento, solicitantes e assinatura pública.

O teste de regressão em `tests/frontend-regressions.cjs` recebeu verificações específicas para upload, pré-visualização, integração com solicitantes e confirmação definitiva da assinatura.

## Funcionalidades implementadas

Documentos agora podem ser consultados nos detalhes de equipamentos, empréstimos e solicitantes. Os perfis autorizados pelo frontend podem enviar arquivos com indicação do formato e limite, nome e tamanho do arquivo, validação antecipada, bloqueio contra cliques repetidos, mensagem de envio e atualização da lista após confirmação da API.

A listagem oferece visualização em nova aba, download e pré-visualização integrada para imagens e PDFs quando a API retorna o tipo MIME e uma URL válida. Links ausentes ou expirados são informados sem criar URLs fictícias.

O painel de termos respeita os estados retornados pelo servidor e esconde ações incompatíveis para termos assinados, cancelados, expirados ou revogados. A página pública de assinatura agora utiliza a resposta definitiva de `POST /termos/assinatura/{token}/assinar`; ela só exibe o termo como assinado quando o backend retorna o estado confirmado `assinado`.

## Testes realizados

Foram executados com sucesso `node tests/frontend-regressions.cjs`, `node tests/api-contract-smoke.cjs`, `node --check` em todos os JavaScripts do frontend e uma verificação de referências locais de scripts, estilos e páginas.

Esses testes são estáticos e de contrato simulado. Não houve autenticação nem operação contra a API de produção nesta sessão.

## Dependências do backend

Continuam necessárias as rotas de documentos, URLs temporárias/autorizadas do MinIO, política oficial de MIME e tamanho, permissões por registro, geração idempotente do termo, envio do link, consulta pública por token e resposta definitiva após assinatura. O contrato atualizado está em `docs/CONTRATO-DOCUMENTOS-E-TERMOS.md`.
