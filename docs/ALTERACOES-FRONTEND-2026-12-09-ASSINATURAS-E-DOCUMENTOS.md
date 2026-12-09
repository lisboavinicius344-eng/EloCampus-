# Ajustes de documentos, equipamentos e assinaturas — 09/12/2026

## Ajustes no frontend

- Alinhamento central dos controles de seleção de equipamentos na tabela e nos cartões móveis. A seleção continua vinculada à impressão de etiquetas.
- A tela de detalhe de equipamento continua em modo de consulta de documentos (`permitirUpload: false`): apresenta somente documentos associados, sem formulário de inclusão.
- Filtros de documentos por texto, intervalo de datas, horário, usuário solicitante e responsável pela aprovação. Os filtros de usuário consideram os campos de metadados disponíveis no objeto retornado pela API (`usuario_requisitante`, `requisitado_por`, `solicitado_por`, `usuario_nome`, `criado_por_nome`, `usuario.nome`, `criador.nome`; e `aprovado_por`, `aprovador_nome`, `responsavel_aprovacao`, `aprovacao_usuario`, `aprovador.nome`).
- Ajuste de quebra de linha e dimensionamento do texto do termo de compromisso para evitar corte de valores extensos, inclusive “Não informado”.
- Correção de espaçamento e largura da área “Assinatura da devolução”. O campo pode ser recolhido e reaberto sem apagar o desenho já feito.
- Na página pública de assinatura, o conjunto de métodos de assinatura pode ser recolhido e expandido.
- No painel do termo, quando a API retornar `assinatura_url`, `link_assinatura` ou `url_assinatura`, a interface disponibiliza cópia do link individual para compartilhamento e acesso por celular ou computador.

## Assinaturas existentes e integração GOV.BR

A página pública já contempla assinatura desenhada, envio de arquivo e início de fluxo GOV.BR. O frontend chama `POST /api/termos/assinatura/{token}/govbr` por meio de `ELO.iniciarAssinaturaGovBr` e só deve redirecionar para URL devolvida pela API. A implementação efetiva do fluxo GOV.BR depende do backend: credenciais e cadastro da integração oficial, OAuth/autorização, callback, validação do resultado, associação do documento assinado ao empréstimo e auditoria. Não é possível concluir ou validar essa integração apenas com este ZIP, pois ele contém o frontend e não contém o serviço backend que implementa essas rotas.

O link de assinatura também depende de a API gerar token individual, seguro, expirável e revogável e retornar a URL pública no objeto do termo. O frontend não fabrica tokens nem declara assinatura concluída sem confirmação do servidor.

## Validação

Foram executados `node tests/frontend-regressions.cjs`, `node tests/api-contract-smoke.cjs` e `node --check` nos arquivos JavaScript alterados. Esses testes validam o frontend e contratos simulados; não comprovam autenticação, integração GOV.BR ou operações na API de produção.
