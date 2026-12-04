# Contrato de integração — documentos e termos

O frontend conversa exclusivamente com a API. A API intermedeia o MinIO e o serviço de assinatura; o navegador não recebe credenciais de armazenamento, não persiste arquivos e não gera PDFs localmente.

## Documentos

`GET /api/documentos?tipo_registro=emprestimo|equipamento|solicitante&registro_id={id}` deve retornar uma lista direta ou `{ "documentos": [] }`. O backend deve aplicar a autorização ao registro consultado.

`POST /api/documentos` deve aceitar `multipart/form-data` com `tipo_registro`, `registro_id`, `tipo_documento`, `descricao` e `arquivo`. O frontend acrescenta apenas `tipo_registro` e `registro_id` ao `FormData`; os demais campos são enviados pelo formulário. O backend deve validar novamente permissões, tipo, tamanho e integridade do arquivo antes de salvar o binário no armazenamento externo.

A resposta de um documento pode conter `id`, `nome` ou `arquivo_nome`, `tipo_documento`, `content_type` ou `mime_type`, `tamanho_formatado`, `descricao`, `criado_em` e uma URL temporária ou autorizada em `url`, `download_url` ou `visualizacao_url`. A URL deve ser emitida pelo backend/MinIO e pode expirar. Quando a URL não existir ou estiver expirada, o frontend informa essa condição sem fabricar um link.

Para a validação complementar no navegador, o frontend aceita atualmente PDF, JPG/JPEG, PNG e WEBP e usa limite padrão de 10 MiB. A implantação pode ajustar esse limite antes do carregamento por `window.ELO_DOCUMENT_MAX_BYTES`; o backend continua sendo a autoridade final. Se a política institucional exigir outros formatos ou limites, a variável e o contrato devem ser atualizados em conjunto.

Quando `content_type`/`mime_type` for `application/pdf` ou imagem, a interface oferece pré-visualização integrada e também ações separadas para visualizar em nova aba e baixar. A pré-visualização não substitui a validação do backend nem armazena o arquivo localmente.

## Integração por registro

Documentos gerais de comprovantes, fotos e arquivos administrativos são consultados na área **Solicitantes**, vinculados ao cadastro da pessoa. A tela de empréstimos não usa esse painel genérico: nela permanece somente o painel específico do termo de compromisso. Equipamentos e solicitantes podem expor upload para perfis autorizados pelo backend; a interface esconde o formulário para alunos e professores. Essa ocultação é apenas de experiência: a API precisa impor a autorização definitiva.

## Termos de responsabilidade

`GET /api/emprestimos/{id}/termo` deve retornar `{ "termo": {...} }` ou o objeto do termo. O objeto deve incluir `status` ou `situacao`, dados do empréstimo/solicitante e, quando aplicável, `url`/`documento_url`/`download_url`, `assinatura_url`/`link_assinatura`, `assinado_em`, `gerado_em`/`criado_em` e `atualizado_em`.

`POST /api/emprestimos/{id}/termo/gerar` deve gerar ou recuperar de modo idempotente o termo baseado no empréstimo. O registro operacional de empréstimo deve aceitar `assinatura` (data URL PNG validada) e `termo_aprovado: true`; a API deve guardar a assinatura, vincular o termo ao empréstimo e registrar a aprovação/data. A devolução também deve aceitar esses campos no endpoint de retorno do item. `POST /api/emprestimos/{id}/termo/enviar-assinatura` deve solicitar o envio do link individual por e-mail e retornar a URL ou os dados atualizados do termo. A API deve registrar a notificação e não retornar segredos de serviço.

No fluxo principal de empréstimo a assinatura manuscrita ocorre antes do `POST /api/emprestimos`, na etapa final “Assinar”, usando mouse, toque ou caneta. Reservas não exigem assinatura no pedido; a assinatura deve ocorrer quando a reserva for retirada e convertida em empréstimo, conforme a operação de entrega disponibilizada pelo backend.

O endpoint de envio deve retornar `assinatura_url` ou `link_assinatura`; o frontend pode transformar essa URL em QR Code para a alternativa presencial/remota: a pessoa escaneia, confere o conteúdo, aceita e conclui em `POST /api/termos/assinatura/{token}/assinar`. O QR nunca deve conter token criado pelo navegador; se a API não retornar uma URL válida, o botão permanece oculto.

A interface reconhece `pendente`, `aguardando_assinatura`, `assinado`, `cancelado`, `expirado` e `revogado`. Ações incompatíveis são escondidas: termos assinados não são reenviados, termos cancelados não são gerados novamente pela interface e termos expirados/cancelados/revogados não são abertos para nova assinatura.

## Assinatura pública

`GET /api/termos/assinatura/{token}` é público e deve retornar somente os dados necessários à conferência do termo. O token deve ser aleatório, expirável e revogável.

`POST /api/termos/assinatura/{token}/assinar` recebe `{ "concorda": true, "assinatura": "data:image/png;base64,..." }`. O campo `assinatura` contém o traço manuscrito capturado por mouse, toque ou caneta digital; o backend deve validar formato/tamanho, vinculá-lo ao termo e preservar sua integridade junto da auditoria. A resposta deve retornar o estado confirmado do termo, diretamente ou em `{ "termo": {...} }`. O frontend só apresenta “Assinado” quando essa resposta contém um estado confirmado `assinado`; se o servidor retornar outro estado, a página mostra esse estado sem declarar a operação concluída. O backend deve autenticar/validar o fluxo, registrar data e auditoria conforme a política institucional e impedir repetição incompatível.

## Erros e notificações

A API deve usar respostas semânticas (`401`, `403`, `404`, `409`, `422` e `500`) com `erro` ou `mensagem`. O frontend trata sessão inválida, falta de permissão, link inválido/expirado/revogado, conflito de estado, validação de arquivo, indisponibilidade e erros de comunicação. Enquanto os endpoints não existirem, a interface informa a dependência do backend e não cria dados fictícios.

## Dependências pendentes

A publicação do backend precisa disponibilizar as rotas acima, CORS para o domínio do frontend, URLs temporárias/autorizadas do MinIO, política de tipos e tamanho, permissões por perfil, geração do PDF, expiração/revogação de links, envio de e-mails, validade jurídica e retenção. Essas responsabilidades permanecem fora do frontend.
