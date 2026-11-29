# FarmaStock IA v0.9 — continuidade

Base: ZIP v0.8 recebido no chat. Identidade visual, ícones (hashes idênticos), módulos e funções preservados. Ambiente ainda de homologação, somente dados fictícios.

## Farmácia Popular

Os quatro PDFs fornecidos pelo usuário estão em `data/farmacia-popular/originais/`. O arquivo chamado FarmaciaPopular.pdf é a lista EAN de medicamentos (9 páginas); PopularMED.pdf é o elenco (1 página). Fraldas 16 páginas, absorventes 4. Foram confrontados os códigos de cada página extraídos por pdftotext e PyMuPDF, e o elenco por pdfplumber. As listas EAN são datadas de 16/10/2026; o elenco é de 31/08/2026.

- 657 medicamentos, 1.175 fraldas, 230 absorventes: 2.062 EANs distintos, sem duplicidades. 2.046 passam no dígito verificador, 16 não (1 medicamento, 15 fraldas). Todos os registros são preservados com arquivo, página, produto, indicação e status. Não alterar dígitos por suposição. A lista `ean-conferir.csv` contém os 16 registros; conferir a embalagem e a fonte oficial. As divergências não são habilitadas automaticamente; classificação comercial manual não significa autorização pelo PFPB.
- `src/popular-data.mjs` é o snapshot embutido no Worker, gerado por `tools/build-popular-base.py`; não depende de upload/importação inicial. API `popular/status` e `popular/lookup` utilizam a base embutida enquanto nenhuma versão integral posterior estiver ativa. Nova versão integral ativada substitui (não soma) a anterior. Importação parcial antiga desativada para prevenir alteração inadequada da lista. Versões posteriores via TXT preservam códigos, fonte e data, mas não importam as descrições automaticamente; atualizar o snapshot completo por pipeline para preservar os metadados.
- Cadastro, correção cadastral, consulta, saída e relatório usam a mesma regra de elegibilidade. Ausência de EAN válido na lista vigente habilita apenas o fluxo comercial, não comprova elegibilidade futura. EAN anterior removido e previamente habilitado exige conferência; EAN sem validação não autoriza automaticamente PFPB. A lista é de elegibilidade e não de autorização operacional de dispensação. Os 41 itens do elenco são informativos, não monografias clínicas.

## Planilha separada

O histórico técnico do CSC aponta para Google Sheets/Apps Script. O Google Drive conectado respondeu com perfil da conta, mas a ferramenta de conversão recusou três formatos de referência do modelo com INVALID_ARGUMENT. Foi criada apenas a pasta ChatGPT no Drive; nenhuma planilha CSC foi lida, editada ou compartilhada. Não foi criada planilha nativa nem configuradas credenciais Google Cloud. O modelo vazio `data/modelos/FarmaStock_IA_Planilha_Exclusiva.xlsx` contém FS_Estoque, FS_Movimentacoes e Leia-me. Importe como planilha Google exclusiva, mantendo o cabeçalho exato; garantir no mínimo 2001 linhas em FS_Estoque e 100 linhas em FS_Movimentacoes. O aplicativo também oferece o modelo em XLSX.

A integração Google Sheets está programada no Worker, mantendo Microsoft Graph opcional. Ver `tools/GOOGLE-SHEETS.md`. Testes de JWT, escopo, destino, RAW, concorrência e leitura realizados com transporte simulado. Rotina cron de 10 minutos exige habilitação explícita `GOOGLE_SHEETS_AUTO=1`, não habilitada no pacote. A publicação é somente na aba FS_Estoque, que não é fonte oficial de saldo. Importação de comandos exige confirmação e revisão do lote; não apaga linhas de movimentação. Sem sincronização Google real até configurar e testar.

## Pendências reais (não confundir com homologação)

1. Base farmacológica de bulas profissionais e relações de intercambialidade por registro/apresentação ainda não alimentadas/validadas. Anvisa orienta consulta diária via sistema de consultas, e não lista estática histórica. Não usar correspondência de princípio ativo como comprovação de intercambialidade. A base de preços CMED pode ajudar a identificar apresentações/EANs, não substitui bula nem validação clínica. Localizado TA_PRECO_MEDICAMENTO.csv no índice oficial; download bloqueado. 
2. QR/DataMatrix: biblioteca ZXing externa ainda ausente por falha DNS; montagem versionada no CI. Contagem automática confiável de cartelas sem texto/código e funções avançadas de IA continuam pendentes. OCR de imagens reais deve ser avaliado.
3. Publicação GitHub/Cloudflare, banco D1, contas de serviço Google, planilha privada, Push, backup remoto, sincronização e testes iOS/Android. Nenhuma publicação realizada. Testar concorrência real, segurança, performance e restauração antes de dados reais. Limite da integração Google inicial: 2.000 lotes e 80 comandos por confirmação; ampliar conforme volume real.

## Verificação

`node test.cjs`, `node test-v07.cjs`, `node test-v08.cjs`, `node --experimental-sqlite test-api.mjs`, `node --experimental-sqlite test-v09.mjs`; análise sintática de JS/MJS; `node tools/check-ready.mjs` (informa scanner externo e D1 pendentes). Aplicar todas as migrações na sequência até 0005. O pacote não contém segredos reais. Não afirmar que falta somente homologação: dados clínicos e reconhecimento avançado não estão completos.
