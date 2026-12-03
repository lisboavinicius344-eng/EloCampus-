# Contrato de integração — documentos e termos

A atualização do frontend não implementa armazenamento, geração de PDF ou assinatura. O navegador conversa somente com a API; a API deve intermediar o MinIO e o serviço de assinatura.

## Documentos

- `GET /api/documentos?tipo_registro=emprestimo|equipamento|solicitante&registro_id={id}` deve retornar uma lista direta ou `{ documentos: [] }`.
- `POST /api/documentos` deve aceitar `multipart/form-data` com `tipo_registro`, `registro_id`, `tipo_documento`, `descricao` e `arquivo`. Deve validar permissões, tipo/tamanho e salvar o binário no armazenamento externo.
- Cada documento pode retornar `id`, `nome` ou `arquivo_nome`, `tipo_documento`, `content_type`, `tamanho_formatado`, `descricao`, `criado_em` e uma URL temporária ou autorizada em `url`, `download_url` ou `visualizacao_url`.
- A URL deve ser emitida pelo backend/MinIO e não deve expor credenciais permanentes. O frontend abre essa URL em nova aba; não persiste o arquivo nem o token no navegador.

## Termos de responsabilidade

- `GET /api/emprestimos/{id}/termo` deve retornar `{ termo: {...} }` ou o objeto do termo. O objeto deve incluir `status`/`situacao` (`pendente`, `aguardando_assinatura`, `assinado`, `cancelado` ou `expirado`), dados do empréstimo/solicitante e, quando aplicável, `url`/`documento_url` e `assinatura_url`/`link_assinatura`.
- `POST /api/emprestimos/{id}/termo/gerar` deve gerar ou recuperar de modo idempotente o termo baseado no empréstimo.
- `POST /api/emprestimos/{id}/termo/enviar-assinatura` deve solicitar o envio do link por e-mail e retornar a URL individual ou os dados do termo. O backend deve registrar a notificação e não retornar segredo de serviço.
- `GET /api/termos/assinatura/{token}` é público e deve retornar somente os dados necessários à conferência do termo. O token deve ser aleatório, expirável e revogável.
- `POST /api/termos/assinatura/{token}/assinar` recebe `{ concorda: true }`. A API deve autenticar/validar o fluxo, registrar data, IP/auditoria conforme a política institucional e retornar o estado confirmado do termo. O frontend não considera a assinatura concluída antes de receber resposta HTTP de sucesso.

## Notificações e estados

O backend deve retornar erros HTTP semânticos (`401/403/404/409/422/500`) com `erro` ou `mensagem`. A interface mostra estados de carregamento, vazio, pendente, assinado e indisponibilidade da integração. Enquanto as rotas não existirem, a tela informa a dependência e não cria dados fictícios.

## Dependências pendentes

Neste pacote original não foram encontrados endpoints de documentos, MinIO ou termos. A publicação do backend precisa disponibilizar as rotas acima, CORS para o domínio do frontend e permissões por perfil. A geração do PDF, expiração de links, envio de e-mails, validade jurídica e retenção são responsabilidades do backend/serviços especializados.
