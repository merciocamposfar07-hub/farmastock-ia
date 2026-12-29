## Homologação central v0.15 · revisão 48

- Política de economia D1 (24/12/2026): análises automáticas completas de estoque, compras, giro, validade e promoções às segundas e sextas, 08:05 (America/Recife), no banco real; revisão de promoções da Admin IA nos mesmos dias às 08:00, respeitado o intervalo mínimo de 15 dias. O prazo de validade e categorias continuam como no código anterior. Push individual por medicamento/apresentação ou lote; estoque crítico e compra urgente combinados quando referentes ao mesmo produto. As consultas manuais e o disparo existente por conferência de caixas continuam disponíveis. A cada 15 minutos roda apenas a entrega de episódios já calculados, lembrete semanal de conferência e aviso de cadastro; não se recomputa o estoque/histórico nesse ciclo. Um aviso pendente reflete o último cálculo até a próxima atualização.
- Reenvio somente enquanto aviso ativo e não lido: críticos, recompra urgente, vencidos e previsão de falta a cada 2 h; reposição a cada 4 h; giro, próximas compras, validade e demais necessidades diariamente. A abertura do aviso exato pelo Push ou a marcação como lido interrompe o reenvio; situação resolvida ou inscrição silenciada também. O histórico permanece e uma nova ocorrência pode gerar outro aviso. Até oito tentativas por ciclo, priorizando avisos inéditos.
- Não presume giro sem dados suficientes; usa contagens físicas, vendas registradas e estimativas do motor de compras já existente. Não movimenta estoque. Preserva inscrições Push, lembretes periódicos, aviso de cadastro e modo teste isolado. A exibição depende das permissões e do aparelho.

## Homologação central v0.15 · revisão 47

- Novo atalho **Prateleira de Éticos**: visão de medicamentos de referência/éticos no estoque único, com leitura de EAN/GS1, pesquisa manual, até oito fotos complementares da mesma embalagem, saldo do depósito e da prateleira comercial, saída pelo fluxo existente e relatórios PDF/Excel por produto ou prateleira.
- A identificação não cria saldos nem movimentações. Lotes e validades permanecem individualizados; a confirmação de saída reutiliza o mecanismo de baixa e conciliação.
- As permissões de consulta, saída, ajuste e relatório são respeitadas separadamente.

# FarmaStock IA v0.10 — catálogo oficial e preparação de atualização

Gestão inteligente de estoque e atendimento profissional · Farmácia Barata do Trabalhador

Leia [CONTINUIDADE-v0.9-v0.10.md](CONTINUIDADE-v0.9-v0.10.md) para dados, testes e limitações desta versão. Catálogo regulatório incorporado, não clínico. Não liberado para produção.

# FarmaStock IA v0.8 — preparação para homologação
Gestão inteligente de estoque e atendimento profissional · Farmácia Barata do Trabalhador

Continuação direta da v0.7. Identidade visual e operações anteriores preservadas. Somente dados fictícios. Nenhum serviço pago ou implantação externa.

## Novidades
- Fluxo opcional Excel Microsoft Graph com autorização delegada PKCE, modelo XLSX, publicação manual confirmada do saldo e leitura de comandos com revisão e confirmação. Ainda não é sincronização automática em segundo plano; conta organizacional e configuração necessárias, sem teste remoto.
- Ferramenta de backup D1 criptografado com age, destinada a executor autorizado. Agendamento e restauração remotos ainda não configurados.
- CI para empacotar ZXing quando houver rede e disponibilizar artefato, checagem de prontidão e testes do contrato Excel. Biblioteca real ainda ausente por bloqueio DNS.
- Todos os testes locais existentes e novos passaram. Consulte CONTINUIDADE-v0.7-v0.8.md para detalhes, limitações, fontes e configuração.

## Antes de homologar
Receber PDFs oficiais e ativar base após conferência; preparar base clínica e intercambialidade validada; incorporar decoder real; configurar GitHub/Cloudflare/D1/VAPID/contas, backups e testes isolados. OCR não é contagem de objetos; funções avançadas de IA permanecem adiadas. Não liberar produção apenas por aprovação dos testes unitários.

## Histórico v0.7

# FarmaStock IA v0.7 — preparação sem IA generativa
Gestão inteligente de estoque e atendimento profissional · Farmácia Barata do Trabalhador

Continuação direta da v0.6, preservando identidade, ícones, funções e API. **Não liberado para produção; somente dados fictícios.** Nenhuma conta externa acessada, serviço pago ou publicação efetuada.

## Novidades v0.7
- Scanner: leitor local experimental Code 128 subset C numérico para DANFE, verificação de checksum, além dos leitores EAN anteriores; validação por linha sintética. Adaptador para ZXing multi-format (QR, DataMatrix, EAN e Code 128) e script `node tools/vendor-zxing.mjs` para empacotar a biblioteca MIT, versão 0.21.3, localmente, sem CDN nem envio de imagens. **Download da biblioteca bloqueado (DNS/registry); adaptador testado apenas com mock.** O fallback QR/DataMatrix ainda não está disponível universalmente. Quando instalado, adaptador decodifica um código por leitura; não garante contagem de múltiplos objetos.
- OCR de notas fiscais: identifica chave de 44 dígitos (inclusive agrupada) com dígito verificador, número, fornecedor, transportadora e data quando rotulados e inequívocos; sugere nomes e quantidades de linhas claramente marcadas `QTD: 5 UN`. Quantidades ausentes, ambíguas ou não rotuladas não são preenchidas por adivinhação. A quantidade OCR sugerida é exibida para revisão, não usada como confirmação física. XML continua preferencial. Não houve teste com DANFE real nem garantia para todo layout.
- Fotografia de venda mista: executa OCR mesmo quando encontra códigos de barras, sugere produtos adicionais pelo texto e exige revisão; não duplica sugestão de código já lido. Itens idênticos sem código e embalagens ilegíveis ainda exigem conferência. Não constitui contagem automática de objetos.
- Farmácia Popular: utilitário para combinar as três listas PDF em um conjunto de candidatos, com trilha de auditoria por categoria, SHA-256, linhas rejeitadas e totais distintos. Não ativa automaticamente. Fontes e procedimento em `FONTES-OFICIAIS.md`.
- Guia: atalhos para Bulário e registro oficiais; utilitário para preparar revisão de bulas profissionais em PDF com texto, localização de seções, hash e rascunho clínico vazio. Não cria doses nem uma base validada. O importador clínico existente permanece.
- Cache PWA atualizado para os novos scripts e CI com testes adicionais. Banco, migrations e ícone oficiais preservados.

## Testes v0.7 executados
`node test.cjs`, `node test-v07.cjs`, `node --experimental-sqlite test-api.mjs`, `node --check` de scripts JS/MJS. Todos passaram localmente. Teste v0.7 abrange chave NF-e e dígito verificador, quantidade ambígua, sugestão OCR mista, Code 128-C sintético e contrato simulado do adaptador. Não houve teste de câmera ou OCR reais, browser end-to-end, D1 remoto ou Push real. Os utilitários de PDF foram verificados com dados sintéticos (quando disponíveis); não foram usados para ativar listas oficiais.

## Bloqueios remanescentes
1. Receber os três arquivos oficiais Farmácia Popular, conferir EANs, importar e validar; carregar cadastro Anvisa e alimentar/validar conteúdo farmacológico por indicação, além de verificar relações de intercambialidade.
2. Empacotar ZXing real, validar QR/DataMatrix/Code128 e OCR em fotos reais; contagem visual de objetos sem códigos continua não resolvida.
3. Excel automático ainda requer implementação Microsoft Graph/OAuth e conta/planilha autorizadas; exportação XLSX e importação CSV manual funcionam localmente. Backup remoto, sincronização real e Push real requerem infraestrutura autorizada. Não foi configurada rotina remota.
4. Publicar em homologação, configurar Cloudflare e D1, validar segurança e dispositivos. IA avançada foi adiada conforme instrução.

## Histórico v0.6 (preservado)

# FarmaStock IA v0.6 — homologação central
Gestão inteligente de estoque e atendimento profissional · Farmácia Barata do Trabalhador

Continuação direta da v0.5, sem IA generativa e sem publicação. **Somente dados fictícios. Não liberado para uso profissional ou registro de receitas reais.** Identidade, ícone oficial, três módulos, atalho do scanner, protótipo local e operações anteriores preservados. A API central é a referência; `local.html` é apenas o protótipo legado, não tem os novos módulos centrais. Nenhuma conta externa foi acessada ou serviço pago contratado.

## Novidades implementadas na v0.6
- Pedidos por fornecedor, transportadora, referência e previsão; itens com quantidade de embalagens esperada e EAN opcional. Entregas parciais atualizam pedido e estoque na mesma transação. Entrada com NF-e pode vincular linha do pedido; excedente é rejeitado, sem saldo parcial. Status pendente/parcial/recebido e indicação de atraso. Não inclui cancelamento ou gestão de cotação, rastreio externo, aprovação de divergência/excedente, ou devolução que reabra automaticamente um pedido.
- Correção de nome, princípio ativo, laboratório, lote, validade, apresentação, EAN e classificação com motivo, revisão concorrente e histórico. Retirada por perda/avaria/vencimento ou devolução com origem explícita (caixa fechada, embalagem em caixa aberta, avulsa depósito, prateleira, cartela); não conta como venda. Saldo em caixas abertas mantido pela distribuição registrada; seleção física do lote/caixa continua necessária. EAN do catálogo reconhecido na consulta e venda.
- NF-e XML: até 80 linhas por transação sem vínculo a pedido, até 40 quando há vínculo. Pré-carregamento dos lotes e linhas do pedido para reduzir consultas D1. Sugestão inicial de quantidade para unidades simples quando há lote único correspondente; usuário confirma unidade e quantidade física. Fonte XML ou transcrição OCR arquivada com hash e permissão, limite 500 KB. Histórico permite recuperar arquivo de texto/XML. Não guarda a foto do DANFE, não valida assinatura fiscal nem confirma autenticidade; não substitui o arquivo fiscal legal. Para várias notas, cada chave corresponde a um recebimento; não repetir entrada da mesma chave. OCR impresso e reconhecimento de nomes continuam experimentais; dados ausentes são revisados manualmente.
- Scanner: interpretação GS1 de código **já decodificado** (GTIN, lote e validade quando presentes, sintaxe GS1 comum e Digital Link). Leitor EAN alternativo anterior preservado. QR/DataMatrix dependem de suporte do BarcodeDetector no aparelho; não há decoder universal local para eles. Foto com múltiplos códigos legíveis mantém contagem por leitura, sem contar objetos cegamente. OCR sem código sugere nomes e quantidade inicial 1 explicitamente para revisão; não equivale a contagem física, e não identifica todos os objetos ou cartelas. Fotos mistas com códigos e sem códigos ainda exigem seleção manual dos não reconhecidos. Motor Tesseract incluído; sem API paga.
- Farmácia Popular: importação integral por versão, com etapas em lotes de 80, contagem declarada, conferência e ativação atômica. Versão anterior arquivada, códigos ausentes retirados do conjunto ativo. Um produto antes classificado como habilitado que não aparece na nova versão passa a requerer confirmação; ausência não comprova que seja exclusivamente comercial. Importador incremental legado funciona antes de ativar versão integral. **Lista oficial real ainda não incluída**; download do PDF falhou neste ambiente. `tools/extract-popular.py` gera candidatos de arquivo oficial local, exigindo conferência integral. Fonte: Ministério da Saúde, https://www.gov.br/saude/pt-br/composicao/sectics/farmacia-popular/codigos-de-barras/2026 (lista EAN medicamentos atualizada 16/10/2026 no momento da consulta; conferir também insumos/fraldas/absorventes e versões posteriores).
- Guia farmacêutico: importador em lotes de 25 registros previamente conferidos, campos de marca, princípio ativo, concentração, laboratório, classificação, apresentação, indicação, população, posologia, alimentação, contraindicações, interações, advertências, efeitos adversos, ajustes e exigência de receita; indicações clicáveis e calculadora preservadas. Retirada de indicação inválida sem excluir registro técnico. Consulta de intercambialidade direta registrada por farmacêutico, com EANs exatos, fonte e data da Anvisa; candidatos por composição não são classificados como equivalência oficial automática. **Não há base clínica completa validada, nem lista oficial de relações carregada.** Acesse https://consultas.anvisa.gov.br/#/medicamentos/ e https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/similares. Não inventar regimes nem inferir intercambialidade genérico–similar.
- Relatórios: filtros de produto/laboratório/categoria e datas de movimentos, estoque atual por lote (não saldo histórico na data do filtro), Excel XLSX e CSV, impressão/salvar PDF via navegador. Não é gerador de PDF independente do navegador. Excel: modelo CSV para entrada/saída comercial/perda/devolução com ID e revisão de lote, prévia e confirmação atômica. Importação rejeita CSV obsoleto e não baixa produtos Farmácia Popular pelo fluxo de venda comercial do CSV. XLSX de identificação de lotes. Não há sincronização automática Microsoft Graph/OAuth.
- Preferências de validade 180/90/60/30/15/7 dias, som em primeiro plano, central de alertas e marcação de leitura por usuário. Atualização periódica (30 segundos enquanto visível) do saldo e contador de alertas; atualização da lista de estoque sem interromper formulários. Não é WebSocket nem garantia de tempo real; relatórios e carrinhos são instantâneos de consulta, servidor valida as transações. Push genérico continua exigindo VAPID/HTTPS/permissão, cron verifica preferências e limita 35 inscrições candidatas por execução; deduplicação diária e som conforme aparelho. Escalabilidade e entrega reais não homologadas.
- Gerenciamento de acesso: redefinição de senha por administrador autorizado, troca pelo próprio usuário, encerramento das sessões anteriores, registro de ação sem senha em histórico. Backup/restauração local por utilitário de linha de comando em arquivo novo, verificação de integridade/revisões/recibos e hash de fonte NF. Instruções D1 e Excel em `tools/D1-E-EXCEL.md`. Backup remoto automático não configurado; arquivo de backup precisa armazenamento autorizado e criptografado.

## Testes locais executados
Node 22.16, SQLite experimental; Python 3 para backup.
```
node test.cjs
node --experimental-sqlite test-api.mjs
for f in public/*.js src/*.mjs tools/*.mjs; do node --check "$f"; done
```
Todos passaram, inclusive testes legados e novos de pedidos parciais/limite excedido/atomicidade, correção concorrente, devolução/perdas, arquivo fiscal/hash/idempotência, versões EAN/exclusões, intercambialidade fictícia, preferências de alertas/leitura, guia/retirada, recuperação de credenciais, parser GS1 e CSV. Push testado com transporte simulado, não entregue a aparelho. Snapshot fictício: backup, restauração e verificação passaram, SHA-256 idêntico; arquivos de teste não incluídos. Ícones SVG/PNG com hashes idênticos à v0.5. Não houve homologação de navegador, câmera, scanner, OCR, impressão PDF, dispositivo real, sincronização simultânea ou D1 real. Não afirme que todos os fluxos da interface passaram por teste end-to-end.

## Executar localmente
`node --experimental-sqlite tools/local-server.mjs` na raiz. Servidor local em SQLite em memória, apenas dados de teste; credencial de teste documentada em CONTINUIDADE-v0.4.md (nunca usar em servidor público). Aplique migrations 0001 a 0004 apenas em banco de homologação separado e confira backups. Configure identificador D1 no wrangler.toml, secrets de bootstrap e VAPID conforme documentação anterior. Revisar ambiente, segurança, limites de CPU, armazenamento e cotas; não publicar dados reais nesta fase.

## Pendências de conclusão
1. Carregar versões oficiais completas da Farmácia Popular e relações da Anvisa, revisar e alimentar guia farmacológico com fontes profissionais; validação humana obrigatória. As telas e importadores existem, dados oficiais não estão completos.
2. Homologar scanner/câmera/OCR/fotografias, QR/DataMatrix nos dispositivos, recepção de notas grandes, impressão/relatórios XLSX, concorrência entre funcionários, notificações reais, sessões e recuperação de credenciais. Se necessário, incorporar decoder QR/DataMatrix compatível com Safari; isso ainda é código pendente, não só teste. Melhorar OCR de DANFE por layouts, leitura mista e tratamento de divergências físicas. Não considerar OCR como contagem de objetos.
3. GitHub privado, Cloudflare Worker/Assets e D1, HTTPS, configuração VAPID, monitoramento, rotina de backup remoto e restauração em banco isolado; Excel Microsoft Graph/OAuth só após escolha do workbook e autorização compatível. PWA em iPhone/Android/computador. Não ativar serviço pago sem autorização.
4. Segunda etapa (adiada por decisão do usuário): IA visual para interpretação de receitas manuscritas, contagem/reconhecimento avançado de objetos por fotos e vídeos, assistente conversacional. Exclusão automática das cópias temporárias de receitas após 7 dias, guarda legal em arquivo oficial separado. Nenhum desses recursos é necessário para os saldos, cálculo, consulta a bases cadastradas e registros convencionais.

Leia CONTINUIDADE-v0.5.md e CONTINUIDADE-v0.4.md para histórico. A v0.6 é uma evolução funcional, não uma liberação de produção.

## v0.11
Consulte `CONTINUIDADE-v0.10-v0.11.md` e `TESTES-v0.11.txt` para o estado mais recente. Novas rotas autenticadas de consulta ao Bulário e arquivo interno de PDF, migration 0006, e workflow de atualização com ativação condicionada. As limitações das versões anteriores continuam válidas quando não explicitamente superadas. Não há download automático de PDF confirmado nem corpus clínico completo.

## v0.12 — elenco oficial e navegação de bulas
Leia `CONTINUIDADE-v0.11-v0.12.md` para as alterações, testes e bloqueios. Aplicar também `migrations/0007_leaflet_sections.sql`. A nova rotina diária valida o elenco e as listas EAN; o guia permite consulta literal das seções da bula arquivada e conferida. Não confundir com catálogo clínico validado nem com recuperação automática do PDF. O acesso à API Anvisa ainda precisa ser resolvido; foram localizados dois CSVs públicos de documentos e produtos de bulas, ainda não inspecionados. O aplicativo permanece em preparação, sem publicação e sem homologação real.

## v0.13 — contrato oficial do Bulário
Leia `CONTINUIDADE-v0.12-v0.13.md`. Corrigido o contrato dos dados de bula conforme OpenAPI recebido, adicionados histórico e consulta regulatória por processo, comparação de registro e expediente e testes simulados. O contrato não inclui download de bula; não há corpus clínico validado nem teste ao vivo. Credenciais privadas só no servidor. Sem novas migrações.

## v0.14 — preparação de homologação
Leia `CONTINUIDADE-v0.13-v0.14.md`. Correção de scripts da PWA, piloto de recuperação de PDF oficial com seleção e controles de segurança, smoke test HTTP, workflow manual isolado e testes de QR/DataMatrix com biblioteca real preparados para CI. O piloto PDF permanece desativado até confirmação da rota e teste autorizado; não confundir com base clínica validada. O pacote não é produção. Não há credenciais reais incluídas.

## Fluxo operacional simplificado (revisão prática)
- Pesquisa única no estoque, por nome, substância, laboratório, EAN e correspondências cadastrais da base Anvisa; resultados não certificam intercambialidade. Lotes e apresentações permanecem separados.
- Acessos rápidos usam os mesmos serviços de recebimento, consulta, transferências, saídas, relatórios e alertas. A conferência é feita na ficha do produto.
- Transferência em ambas as direções (embalagens e cartelas quando aplicável), com saldo global preservado e auditoria. Dados desconhecidos são indicados como pendentes, nunca inventados.
- Recebimentos com identificação e quantidade física confirmadas podem conservar validade e conversões pendentes; divergências de identificação ficam em recebimentos físicos a regularizar, sem duplicar saldo.
- Relatórios PDF/Excel por estoque geral, depósito, comercial, produto individual, vencimentos (180 dias), compras, alto e baixo giro. Mantém relatórios tradicionais.
- Central preventiva avalia datas, movimentações e sugestões de marketing; o servidor verifica alertas gerais duas vezes por dia. Silenciar Push desvincula o aparelho do envio sem apagar a inscrição local; a central continua gerando avisos para usuários autorizados. Reativar restaura a vinculação. Entrega física depende da autorização do dispositivo.
- Não há alteração destrutiva no banco; registros e trilhas de auditoria preservados.

### Revisão visual 34 — 17/12/2026

- Tela inicial: cabeçalho e controles de sessão compactos, pesquisa com largura útil, onze atalhos e os módulos existentes.
- Superfícies de módulos e atalhos iguais ao azul-marinho do fundo, contornos e ícones verde-turquesa, contraste de texto e alvos de toque preservados.
- Central de alertas em linha inteira; ícone de mercadoria saindo no atalho de saída manual. Scanner opcional original mantido em área própria abaixo da região rolável, sem encobrir operações.
- Revisão 34 no rodapé e atualização do cache PWA; identificação fiscal r33 permanece para compatibilidade com rotas de instalação e arquivos fiscais existentes. Sem alterações de esquema, operações de estoque, permissões, IA ou notificações.
- Teste de navegador com tela inicial real e dados simulados em 320, 375, 390, 430 e 768 pixels; validação de contraste, alvos, largura, cliques, rotas e permissões antes da implantação.

### Revisão 35 — identidade editável e acabamento uniforme
- Todos os botões da interface central, inclusive navegação, recuperação, formulários e confirmações, usam superfície azul-marinho e contorno verde, preservando os indicadores semânticos de alerta, estado e desabilitação.
- Cadastro da farmácia em um acesso na tela inicial, disponível para administrador/proprietário autorizado no modo real. Nome, endereço, telefone e e-mail são opcionais; a edição não altera o cadastro fiscal (razão social/CNPJ), nem o estoque.
- A migração 0119 preserva a identificação anterior; os dados passam a ser persistidos no D1 real e usados no cabeçalho, PDF/Excel e artes de promoção. O modo teste pode ler a identidade, mas não pode alterá-la. O login público recebe apenas o nome.
- Homologação automatizada do cadastro, autorização, isolamento, relatórios e navegação mobile; validação física em iPhone deve ser feita após publicação.

### Revisão 36 — quantidade conforme apresentação
- Consulta comum, consulta inteligente e exportação pelo acesso rápido/resultado consultado apresentam embalagens conforme a apresentação física. Spray, aerossol, líquidos, frascos, cosméticos e outras apresentações incompatíveis não exibem cartelas. Cartelas aparecem quando a apresentação é comprovada por cadastro, descrição explícita ou saldo de apresentação sólida.
- Contagens antigas de cartelas incompatíveis ficam sinalizadas como divergência de unidade sem apagar, somar como embalagens inteiras ou transferir registros automaticamente. O editor completo continua disponível para conferência.
- Acessos de transferência, entrada, abertura e baixas pelo resultado da consulta não oferecem cartelas para apresentação incompatível. A emissão individual PDF/XLSX segue a mesma regra; relatórios mistos identificam células não aplicáveis.

### Revisão 37 — validade individual por apresentação e lote
- A validade cadastrada é exibida imediatamente abaixo de cada apresentação e na seção visível de cada lote, em DD/MM/AAAA. Datas iguais permanecem individualizadas, e registros sem data apresentam “A conferir”. Quantidades por local e ações de cada lote são preservadas.
- A consulta inteligente e suas exportações PDF/Excel/WhatsApp exibem datas por lote, incluindo dosagem e apresentação no Excel; o relatório de estoque também apresenta validade individual. Não há migração nem alteração de saldos ou validades existentes.
- Homologação automatizada: Busonid 32/50 com datas iguais, lotes com datas distintas, lote sem validade, quantidades, PDF/Excel, consulta comum e inteligente, e ausência de alteração do estoque.

### Revisão 38 — edição no resultado da busca
- Em cada apresentação/lote, data brasileira, lote e quantidades são editáveis no próprio cartão, com um Salvar edição. Dados complementares também são editáveis na mesma tela; tarefas distintas continuam acessíveis. Preserva permissões, revisão concorrente, auditoria, tentativa idempotente e verificação da gravação.
- Nomenclatura aprovada: quantidade de caixas fechadas, embalagens por caixa fechada, embalagens nas caixas abertas, embalagens da prateleira do estoque e da prateleira comercial. Campos de número de caixas abertas e embalagens avulsas não são exibidos nesse cartão. Saldos previamente existentes e ferramentas de conferência detalhada são preservados; totais incluem todos os saldos registrados. Cartelas somente quando aplicáveis.
- Aviso de validade individual em 90 dias, hoje e vencido, calculado na consulta, inclusive antes do Push e independentemente de alertas lidos. Rotatividade, crítica, recompra, reposição e promoções reutilizam análises existentes. Dados ausentes permanecem a conferir.
- Testes de contrato e navegador (320, 390 e 768 px) para edição, validade, status, preservação de saldo, concorrência, permissões e unidade de apresentação.

### Revisão 39 — total da prateleira do estoque editável e salvamento flexível
- O campo Embalagens da prateleira do estoque também pode ser editado diretamente. O valor é reconciliado com caixas fechadas e embalagens nas caixas abertas, registrando internamente o residual já suportado pelo estoque. Alterar componentes sem editar o total mantém o residual existente. Nunca duplica quantidades.
- Campos vazios de contagem mantêm valores anteriores; informações complementares podem ficar vazias. Campos inválidos ou incompatíveis são sinalizados individualmente, sem impedir o envio das demais mudanças válidas. A gravação preserva as proteções contra conflito, lote duplicado e perda de dados.

### Revisão 40 — tipografia móvel e visual uniforme
- Recompra, demais indicadores e rótulos do cadastro não quebram no meio da palavra. Os campos complementares são empilhados, com rótulo completo acima do campo de largura total; nome, apresentação e princípio ativo aceitam quebra natural de linha.
- A consulta usa uma superfície azul-marinho única e apenas o contorno do lote; as áreas internas deixam de ter fundos sobrepostos, bordas ou separadores redundantes. Mantém o verde de ação, os alertas semânticos, os alvos de toque, as quantidades e todos os fluxos de edição.
- Homologação visual em 320, 375, 390 e 768 px: teste das quebras de palavra com Range, largura/posição dos campos de metadados, ausência de bordas internas, cor do fundo, overflow e fluxos de gravação; imagens de inteligência, cadastro e produto no artefato visual.

### Revisão 41 — rolagem móvel estável
- Corrige a permissão implícita de rolagem horizontal no painel vertical com scanner fixo. A coluna do aplicativo se limita à largura disponível, e o toque permite rolagem vertical e ampliação por pinça sem arrastar a página lateralmente.
- Conferência manual: controles de quantidade mantêm as três colunas dentro do cartão; campos de data e demais entradas respeitam a largura do formulário. Tabelas largas mantêm rolagem horizontal independente, sem deslocar a aplicação.
- Evita reconstruir os resultados quando a resposta do catálogo contém as mesmas correspondências, preservando foco e posição durante a edição.
- Testa a conferência manual real com cadastro novo e existente, campos complementares abertos, controles, foco, rolagem vertical e tentativa de deslocamento lateral, incluindo WebKit móvel e Chromium. Não altera regras, estoque ou permissões.

### Revisão 42 — acesso rápido às prateleiras
- Acrescenta exclusivamente os atalhos **Prateleira do estoque** e **Prateleira comercial** na tela inicial, após Consultar estoque e Transferir entre prateleiras.
- Cada um abre diretamente o mesmo inventário existente na Inteligência de Estoque, com conferência manual e foto/vídeo, respeitando as permissões de leitura e ajuste. Os demais onze atalhos, as quatro inteligências/seções e todos os fluxos permanecem inalterados.
- Valida os treze atalhos sem duplicação, os destinos corretos, permissões e layout em cinco larguras de tela. Nenhuma mudança no banco ou nas regras de movimentação.

### Revisão 43 — fotografias complementares no cadastro
- As duas prateleiras têm acesso a Fotografar produto para cadastro, além da conferência manual e do inventário de grupos por foto/vídeo já existentes. O próprio formulário manual, de produto novo ou existente, contém câmera, seleção de várias fotos, remoção, status e reanálise.
- Cada nova foto (até oito no mesmo formulário) é analisada em conjunto com as anteriores pela Gemini. O resultado traz um único conjunto dos 13 campos cadastrais e as imagens de evidência por campo. Divergências ou imagens de produtos/lotes diferentes não são preenchidas automaticamente. Valores já informados ou alterados manualmente são mantidos; erros de leitura não impedem a edição e salvamento manual.
- Fotos não são entradas de estoque: não alteram quantidades físicas, modalidades de venda ou confirmação de fracionamento. Quantidades e dados que não aparecerem nas fotos são conferidos manualmente. As fotos temporárias não entram no lote de gravação. A sugestão de cadastro existente por lote e identificação evita novas duplicações, mantendo a contagem já digitada.
- Testes de normalização, interface Chromium/WebKit com cinco fotos (leitura progressiva, remoção, falha e reanálise, conflitos, valores manuais e gravação única) e reconhecimento ao vivo com cinco imagens sintéticas complementares.

### Revisão 44 — conversão opcional sem mensagem de erro
- Zero ou campo vazio em fatores de conversão significa informação não fornecida, armazenada como nulo, nunca um multiplicador zero. A consulta e a conferência manual aceitam ambos. Quantidades físicas continuam preservadas: quando existem caixas fechadas sem conversão, o total permanece a conferir, sem contabilizar saldo fictício.
- Alterações válidas confirmadas exibem mensagem de sucesso; quando algum valor realmente inválido é ignorado, a confirmação indica que apenas mudanças válidas foram salvas e o detalhe fica no próprio cadastro.
- Testes cobrem zero, campo vazio, conversão desconhecida, preservação de quantidades, total conhecido sem caixas fechadas, total a conferir com caixas fechadas e gravação de outras alterações na interface.

### Revisão 45 — recompra baseada em evidência de consumo
- Nenhuma previsão quantitativa de demanda antes de sete dias completos de observação. Estoque realmente no mínimo ou zerado continua crítico, com sugestão baseada no mínimo/meta configurados e não em extrapolação. Consulta exibe “Analisando consumo” quando ainda há saldo regular e histórico insuficiente.
- Correção inline, alterações cadastrais, transferências, perdas, ajustes ambíguos e contagens com menos de 24 horas entre observações não geram consumo estimado. Conferência periódica intencional permanece disponível e só contribui após sete dias de observações. Histórico antigo de edição conjunta sem finalidade explícita fica fora da estimativa, sem alterar quantidades ou auditoria.
- Vendas por embalagem/cartela usam a equivalência da época da saída, evitando multiplicação incorreta após edição da conversão. A lista PDF/Excel de compras usa o mesmo plano do servidor que a consulta, inteligência e alertas.
- Testes reproduzem a projeção indevida de aproximadamente 23.752 embalagens para saldo 39, mantêm alerta de saldo realmente crítico e validam a estimativa madura, SQL histórico, correções, contagem periódica e interface.

### Revisão 46 — conferência manual sem segunda confirmação
- A gravação da quantidade manual confirma os campos efetivamente informados, inclusive zero e uma recontagem com a mesma quantidade. Campos vazios conservam os valores existentes. A distribuição das caixas abertas é preservada na recontagem sem mudança.
- Retira a mensagem redundante de conferência da prateleira e identifica com precisão campos não preenchidos e dados incompletos. O campo de total do depósito informa explicitamente que inclui caixas; contagens contraditórias não substituem saldos válidos.
- Os indicadores de compras e reposição usam embalagens físicas conhecidas, sem exigir conversão em cartelas/unidades quando inaplicável. Informações genuinamente ausentes continuam distintas de zero; validade e consumo insuficiente não viram pendência de conferência nem geram previsão fictícia. O lembrete semanal permanece.

### Revisão 49 — identificação na prateleira e novo cadastro explícito

Os acessos diretos às prateleiras comercial e do estoque pesquisam todo o estoque, inclusive lotes com saldo zero no depósito ou na exposição. Identificação por código de barras ou até oito fotos da mesma embalagem não cria cadastro nem movimentação. A correspondência é conferida por produto, lote e validade; casos divergentes pedem seleção/conferência manual. O botão **Cadastrar novo produto** permanece independente e permite informar o produto encontrado apenas na prateleira, com confirmação opcional da ausência no depósito. A contagem de produto já cadastrado modifica apenas a localização selecionada; aumento da exposição proveniente do saldo já contabilizado no depósito usa transferência atômica, preservando o estoque geral. Inventário coletivo por foto/vídeo continua disponível; registros potencialmente correspondentes não são pré-selecionados como novos quando a identificação é ambígua. O estoque real não é usado nos testes.

### Revisão 50 — fotos de múltiplos produtos na prateleira
- A identificação aceita até oito fotos por sessão, separa registros por laboratório, apresentação, lote e validade, e mantém evidência de cada foto no respectivo grupo. Fotos ambíguas não fornecem dados a outro grupo. Nenhuma quantidade é estimada pelas fotos nem gravada antes da confirmação.
- A conferência de vários grupos usa o inventário transacional existente, com quantidades físicas individuais e origem explícita para aumentos já contabilizados no depósito. Produto novo permanece uma escolha explícita.
- A consulta por medicamento mostra saldo válido consolidado para apresentações orais sólidas identificáveis com mesmo princípio ativo, dosagem, conteúdo e tipo de liberação. Mantém os saldos e alertas por laboratório, sem esconder uma variante crítica pelo saldo positivo de outra. Validades e lotes continuam separados; saldo incompleto não é tratado como zero. Não é indicação de intercambialidade.

### Revisão 51 — reconhecimento universal e prateleira de éticos
- A leitura em grupos vale para todas as categorias nas prateleiras comercial, depósito e éticos. A prateleira de éticos mantém seu filtro de classificação e não permite saída de produtos genéricos/similares ou não medicamentosos nessa tela. Fotos não criam venda nem movimento.
- A identificação distingue fabricante, apresentação, dosagem, lote, validade, EAN e, para não medicamentosos, variantes como tamanho, marca, quantidade e conteúdo. Divergências legíveis de forma, via ou tamanho de embalagem impedem vínculo automático; dados ambíguos ficam para confirmação.
- A visão consolidada agora aceita outras apresentações farmacêuticas com princípio ativo, concentração e conteúdo explicitamente compatíveis, sem aglutinar diferentes vias, doses ou tamanhos. O saldo de cada fabricante, lote e validade permanece individual; consolidação é apenas análise de estoque, não recomendação de substituição.

### Revisão 52 — recompra por caixa fechada
- Zero ou uma caixa fechada confirmada no depósito, por produto/apresentação/laboratório e somando lotes, gera aviso individual de recompra mesmo com saldo nas prateleiras. Dados não contados não valem zero. A quantidade física não altera o registro de vendas; o aviso não gera pedido automaticamente.
- Após salvar uma contagem de caixas, a avaliação em segundo plano é acionada no ambiente real; o ciclo de 15 minutos continua como recuperação. A leitura e resolução mantêm a política de episódios.
- Domingos (America/Recife): suspender o envio inicial e a renotificação de estoque crítico, recompra urgente, próximas compras e previsão de falta. A central preserva as condições pendentes; na segunda-feira, enviar apenas as que continuarem ativas e não lidas. Alertas de validade e reposição interna não são suprimidos por essa regra.

### Revisão 53 — quantidade de recompra em caixas fechadas
- Nos Push de recompra, estoque crítico, próximas compras e previsão de falta, o saldo do depósito e a recomendação são expressos em caixas fechadas de fornecimento. A demanda permanece calculada em unidades comerciais internamente; quando a capacidade de caixa é conhecida, a recomendação é arredondada para cima em caixas completas.
- Ao restarem zero ou uma caixa confirmadas, a meta mínima sugerida é duas caixas fechadas (comprar duas ou uma, respectivamente, ou mais conforme a demanda). Se o tamanho estiver ausente ou divergente, não se inventa uma conversão; indique a quantidade mínima conhecida e a necessidade de confirmação. Pedidos em aberto são sinalizados antes da compra. Não altera saldo de prateleira nem emite pedidos.
- Mantida a suspensão dominical e as renotificações. Avisos de validade, giro e reposição interna mantêm suas unidades próprias.

### Publicação segura R53: estoque/Push separado do diagnóstico externo Gemini
- A homologação R51 (execução 50515133474) aprovou os testes reais de reconhecimento e publicou o aplicativo. O patch R53 conserva esse reconhecimento (o ajuste experimental de prompt R52 foi retirado desta publicação) e altera apenas estoques, regras de recompra, calendário e notificações.
- O classificador de escopo verifica o diff integral desde R51 e os hashes exatos dos oito arquivos de execução revisados. Apenas esse patch pode reutilizar a homologação real de IA e executar os testes externos Gemini em fluxo independente, com resultado próprio e sem credenciais de Cloudflare. Qualquer alteração fora do conjunto, inclusive em reconhecimento, obriga a validação real completa antes de publicar.
- Na publicação de estoque/Push mantêm-se todos os testes locais e de integração, recuperação D1, testes de interface, transporte Push no Worker local e verificação dos arquivos públicos. O estado da API externa é diagnosticado separadamente; não se afirma uma homologação Gemini nova se o serviço não responder.


### R54 — Pendências de recebimento
- Em Entradas, o contador indica leituras físicas pendentes; entradas concluídas permanecem no histórico, fora da fila. Possíveis duplicidades seguem sinalizadas separadamente.
- O botão Pendências de recebimento (N) abre somente leituras físicas não resolvidas, com produto, laboratório, lote, validade, quantidade e motivo registrados; a lista usa a paginação existente e exclui estornos, descartes e regularizações.
- Corrigir/regularizar e descartar duplicidade (segundo permissões e confirmação existente) devolvem diretamente à fila atualizada; abrir a fila não altera o estoque. Nenhuma pendência anterior é regularizada automaticamente.
- R54 preserva o servidor e os fluxos de reconhecimento, com verificação específica por hashes a partir de R53 e teste de interface móvel.

### Revisão 55 — recebimentos sem conferência redundante

- A fila de pendências contém apenas leituras físicas arquivadas que ainda não foram contabilizadas. O descarte de uma leitura extra exige confirmação administrativa, encerra apenas a leitura selecionada, grava auditoria e não modifica o estoque registrado; repetir a operação não duplica registros.
- Leituras antigas identificadas por nome e quantidade de embalagens podem ser regularizadas diretamente da fila, mediante confirmação de que ainda não foram contabilizadas.
- Lote, laboratório e conversões ausentes não bloqueiam o lançamento de mercadoria identificada. Sem conversões, controle por embalagem física. Validade não informada não bloqueia a entrada: mantenha-a em branco, sinalizada para edição posterior. Não deduzir validade por lote.
- Mesmo EAN e lote podem ter validades observadas distintas. A migração 0121 altera exclusivamente o índice de unicidade, preserva os dados existentes e mantém a data na chave de identificação.
- Não há alteração automática dos registros físicos históricos da farmácia.

### Revisão 56 — localização física por lote

- Consulta e cadastro/conferência manual permitem distribuir caixas fechadas, embalagens nas caixas abertas, embalagens fora das caixas, embalagens comerciais e cartelas aplicáveis entre locais livres, com quantidade por local. A localização não cria nem movimenta estoque, não é obrigatória e não exige recadastrar produtos. Pesquisa inclui os locais; PDF e Excel de estoque por seleção exibem o endereço físico.
- Recebimento por etiqueta (individual e conjunto), NF-e, avulsos, regularização e adição manual oferecem local opcional para a quantidade recebida. Múltiplos locais são informados na ficha do lote. Quantidade localizada parcial é permitida; a soma por tipo não pode exceder o saldo físico registrado. Um local não informado não representa saldo zero.
- As localizações ficam no JSON do lote, com revisão e auditoria existentes; nenhuma migração destrutiva, tabela paralela de saldo ou atualização automática de registros históricos. Uma localização anterior que não acompanha a revisão atual é exibida como última informação a conferir. Não se presume a caixa efetivamente retirada em vendas ou transferências sem endereço informado. Reorganização física pode ser registrada na mesma edição, sem movimentação.
- Testes automatizados R56 verificam D1/SQLite em memória, cadastro novo e existente, múltiplos locais, soma e saldo invariável, recebimento, concorrência, idempotência, auditoria, leitura/edição autorizadas, sincronização, pesquisa e relatórios; o teste de navegador passa pelo formulário real nas quatro larguras existentes. Reconhecimento Gemini, modelos e prompts não são alterados. A homologação externa de Gemini continua no diagnóstico independente, conforme o processo R55; o fluxo de publicação mantém os testes de estoque, interface, banco e verificação dos ativos públicos.

### Revisão 57 — nome comercial e princípio ativo
- Registro fotográfico passa a preservar o nome impresso e a substância separadamente em mercadorias avulsas, etiquetas, inventário e cadastro por múltiplas faces. Associações, sais e hidratos são preservados quando legíveis; lacunas não impedem salvar e não são preenchidas por adivinhação.
- Campo editável e pesquisa por nome ou princípio ativo, inclusive na consulta por lote; recebimento pode completar substância ausente no produto existente, mas não substituir valor previamente registrado. Edição manual permite correção posterior.
- Dados históricos sem evidência permanecem a conferir. Teste isolado usa embalagem sintética com nome Aberalgina e dipirona monoidratada; nenhuma entrada real é criada.

### Revisão 58 — edição de validade no teclado numérico
- A edição direta de validade insere as barras automaticamente após dia e mês no formato DD/MM/AAAA. Preserva apagamento, seleção de trechos, colagem numérica e ISO; datas inexistentes ou incompletas continuam sujeitas à validação original. Nenhuma validade ou quantidade já armazenada é alterada pela publicação.
- Testes de digitação, colagem, edição, exclusão e gravação em Chromium e WebKit, incluindo a edição individual dos lotes.

### Revisão 59 — identificação automática no estoque existente
- Consulta por EAN validado, nome cadastrado exato ou abreviação de nome genérico de substância única (por exemplo, ANLODIPINO 10 MG → BESILATO DE ANLODIPINO). Princípio ativo e categoria oficial Anvisa/CMED são separados; referência exige evidência na Lista de Medicamentos de Referência (LMR), por número de registro e apresentação, e não apenas a categoria Novo.
- Em Consultar estoque → Completar cadastros automaticamente, o operador analisa todos os registros incompletos, revisa o resultado e salva em lote, sem digitar cada princípio ativo. Casos ambíguos, indisponíveis ou contraditórios ficam pendentes; dados previamente informados são preservados. Campos incompletos no novo cadastro/recebimento também podem ser completados pelo catálogo.
- A finalidade catalog usa revisão e auditoria idempotente e não modifica saldo, lote, validade, localização, conversão, nem confirma contagem física. Nenhum dado de estoque real é alterado pela implantação. Teste R59 usa registros do catálogo versionado e SQLite isolado.
- Fontes: https://dados.anvisa.gov.br/dados/TA_PRECO_MEDICAMENTO.csv e https://dados.anvisa.gov.br/dados/DADOS_ABERTOS_MEDICAMENTOS.csv ; LMR https://www.gov.br/anvisa/pt-br/setorregulado/regularizacao/medicamentos/medicamentos-de-referencia/lista-de-medicamentos-de-referencia . O índice LMR versionado foi extraído das listas A e B de 10/07/2026 (1.217 registros e 2.066 apresentações extraídas com segurança), tem SHA-256 verificado na homologação e só classifica apresentações compatíveis. Dados de linhas não extraídas ou divergentes ficam pendentes; a ferramenta build-reference-list.py permite atualizar diretamente dos PDFs oficiais quando disponíveis. Campos detalhados não disponibilizados no catálogo não são inferidos (a foto legível continua sendo fonte para sais/hidratos impressos).

### Revisão 60 — Unidades no cadastro manual
- Embalagens individuais fechadas (caixinhas) na prateleira comercial não são caixas grandes do fornecedor. Cadastro pela prateleira comercial oferece também seção opcional de depósito, com caixas grandes, embalagens por caixa, embalagens soltas e em caixa aberta, e cartelas avulsas. A confirmação de depósito vazio não pode sobrescrever uma contagem positiva. Campos e persistência de saldos já existentes são mantidos; não há migração de dados.

### Revisão 62 — Cadastro por EAN e margens no iPhone
- Leitura comercial consulta o EAN exato no catálogo Anvisa/CMED e preenche nome, princípio ativo, concentração quando identificada, apresentação, laboratório e classificação. Dados incertos continuam editáveis; lote, validade e quantidade não são inferidos. O EAN 7896006290629 corresponde ao registro GLAUB, Similar.
- Cancelar cadastro/edição no início ou no fim descarta somente o rascunho, sem movimentar o estoque. Cadastro e contagem acessíveis também pela Prateleira de Éticos, respeitando permissões e classe real do produto.
- Data de validade editável em DD/MM/AAAA, armazenada em ISO; campos e botões limitados à coluna útil em Safari/WebKit e Chromium. Sem mudança no servidor, D1, Gemini ou agendas de estoque R61.
