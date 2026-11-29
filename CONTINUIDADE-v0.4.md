# FarmaStock IA v0.4 — homologação central
Gestão inteligente de estoque · Farmácia Barata do Trabalhador

Continuação do arquivo original v0.3, não uma recriação. Leia também `CONTINUIDADE-v0.3.md` (README original) e `CONTINUIDADE-v0.2.md` (escopo aprovado e roteiro Cloudflare).

**Somente dados fictícios. Não publicado; não homologado para uso profissional.** Nenhum serviço pago contratado. A conta Cloudflare, o repositório privado e o D1 remoto ainda não foram configurados nesta etapa.

## Alterações v0.4
- A entrada principal/PWA agora abre o login central; após login, a página apresenta os três módulos com o mesmo ícone, nome, subtítulo e identificação, e o atalho de scanner. `local.html` preserva o protótipo local, separado do estoque central. A tela central não usa localStorage para estoque.
- Cadastro de produto por lote, entrada, reposição, abertura de embalagem, ajustes de quantidade, venda em carrinho, separação de categorias Farmácia Popular e comercial, histórico e consulta ao banco pela API. Habilitação do programa ainda manual; fracionamento condicionado à apresentação cadastrada. Lote vencido não pode ser vendido ou reposto para venda.
- Ajustes de quantidade exigem revisão esperada e motivo; não permitem alterar identidade/lote/conversão. Correção de metadados precisa de fluxo próprio posterior. Registros de movimentação são imutáveis. As permissões de gestão de equipe não autorizam delegação de poderes que o gestor não possua. Permissões configuráveis e credencial separada (login técnico gerado). Guia central com permissão de leitura e cadastro de indicações por responsável autorizado, fonte, alimentação, cálculo integrado. Nenhum conteúdo clínico pré-populado.
- Relatórios com estoque por laboratório/lote/validade/categoria e unidades físicas, CSV separado de movimentações por modalidade e impressão do estoque para PDF. Quantidade de embalagens contidas em caixas abertas é registrada; número físico exato de caixas abertas não é medido ainda. CSV compatível com Excel, não XLSX nativo nem integração bidirecional. Prévia XML sem entrada automática.
- Alertas em tela de validade (90 dias), estoque crítico e reposição; som opcional na sessão em primeiro plano. Teste Push manual preservado, sem agendamento real. Consulta atualiza ao abrir telas ou por atualização manual; não há sincronização automática em tempo real.
- Foto e OCR existentes preservados, com confirmação bloqueada enquanto a leitura está em curso e nova revisão quando itens são alterados. OCR em inglês sugere termos para busca manual; contagem automática de objetos/cartelas sem código ainda não implementada. BarcodeDetector ainda depende do navegador; fallback multiplataforma pendente.
- Paginação de produtos, relatórios, guia e histórico. Migração 0002 para guia e permissões; quem possuía todos os oito poderes antigos recebe as duas novas permissões de guia. Revisar essa migração antes de aplicar em eventual ambiente existente.

## Testes realizados
Na raiz, Node 22.16 com SQLite experimental:
```
node test.cjs
node --experimental-sqlite test-api.mjs
for f in public/*.js src/*.mjs tools/*.mjs; do node --check "$f"; done
```
Todos passaram: contabilidade, cálculo, atomicidade, idempotência, autorização, revogação, auditoria, rejeição de revisão obsoleta em ajuste, guia, relatórios, paginação básica, tentativa de escalada de permissões e Push com transporte simulado. Não equivalem a D1 remoto ou entrega real Push.

Servidor local de homologação: `node --experimental-sqlite tools/local-server.mjs` (Node 22; em Node 24 o flag pode ser desnecessário). Banco SQLite em memória, somente localhost:8789, login fictício `admin-teste`, senha `senha-local-teste-123`. Reiniciar apaga os dados. A rota health respondeu via curl. Chromium abriu, mas o ambiente bloqueou a navegação localhost (ERR_BLOCKED_BY_ADMINISTRATOR). Portanto o teste de ponta a ponta da interface, câmera, OCR, Push real e dispositivos não foi concluído. Não utilizar o servidor de teste ou suas credenciais em produção.

## Próxima etapa (Work / Cloudflare)
1. Usar este ZIP como base, criar repositório privado sem segredos; autenticar Cloudflare com o titular. Configurar D1 de homologação, migrations 0001 e 0002, Worker Static Assets e secrets conforme `CONTINUIDADE-v0.2.md`. Não aplicar em banco existente sem revisar migração e backup. Não ativar serviço pago. Não colocar senhas/tokens no chat.
2. Executar navegador real em duas sessões, testar login e expiração, cadastro, venda manual e por código, lote, ajuste concorrente, reposição, cartelas, permissões e relatório. Testar câmera iPhone/Android e decoder alternativo. Avaliar idempotência persistente em novas entradas e tentativas após fechar/reabrir tela; adicionar recuperação de senha e reforçar auditoria/segurança. Preparar backup e restauração.
3. Implementar atualização automática, notificações Push registradas/agendadas e deduplicadas, base oficial Farmácia Popular por EAN, intercambialidade oficial e guia validado, XLSX/PDF completo com entradas e saídas e filtros de período, integração Excel, NF-e com conciliação e idempotência, previsão de consumo, controle exato de caixas abertas e metadados. Implementar foto de equivalentes e reconhecimento de cartelas; não inventar identificação/quantidade incerta.
4. Apenas após homologação do núcleo, implementar IA para receitas manuscritas (excluir cópias temporárias e dados extraídos após sete dias, preservar guarda obrigatória separada), vídeos e assistente. Nada de dados reais até validação completa e autorização da farmácia.
