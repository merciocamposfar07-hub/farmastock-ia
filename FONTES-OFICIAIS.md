# Fontes oficiais e preparação local

## Farmácia Popular
- https://www.gov.br/saude/pt-br/composicao/sectics/farmacia-popular/codigos-de-barras/2026 — baixar as três relações EAN (medicamentos, fraldas e absorventes), versão vigente; consultada em 29/11/2026, atualização 16/10/2026.
- https://www.gov.br/saude/pt-br/composicao/sectics/farmacia-popular/arquivos/lista-de-medicamentos-e-insumos-pfpb.pdf/view — elenco, distinto da lista EAN.
- Executar `python tools/extract-official-popular.py --med medicamentos.pdf --fraldas fraldas.pdf --absorventes absorventes.pdf --out revisao-ean`.
- Conferir TODOS os códigos, totais, originais, vigência e linhas rejeitadas de `auditoria.json`. Só então importar `candidatos-ean.txt` na atualização integral. Arquivo de auditoria inclui SHA-256 e contexto original; não ativa códigos sozinho.

## Anvisa
- https://consultas.anvisa.gov.br/#/bulario/ — bulas profissionais.
- https://consultas.anvisa.gov.br/#/medicamentos/ — registros, apresentação e categoria regulatória.
- https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/similares — intercambialidade oficial.
- https://dados.anvisa.gov.br/dados/DADOS_ABERTOS_MEDICAMENTOS.csv — cadastro de produtos registrados (não contém todos os esquemas clínicos, não atesta sozinho intercambialidade, não comprova disponibilidade física; consultar vigência).
- Para cada PDF profissional baixado, `python tools/prepare-bula.py bula.pdf --source 'https://consultas.anvisa.gov.br/#/bulario/' --out revisao-bula`. Produz texto, índice candidato de seções, proveniência e modelo vazio. Nenhuma dose é gerada automaticamente. Preencher uma indicação por registro, distinguir população, dose, duração, alimentação, contraindicações, advertências, ajustes e condições de dispensação. Quando a bula não especificar esquema por indicação, conferir diretriz clínica apropriada. Revisar com o farmacêutico antes de importar.
- Utilizar a consulta oficial de intercambialidade por apresentação; não inferir equivalência com base apenas em substância, nem substituição entre genérico e similar.

Nenhum arquivo oficial real de EAN, cadastro ou bula foi baixado/instalado nesta versão; os links são instruções de aquisição, não bases incluídas.

### Fontes adicionais v0.12 (verificadas no índice oficial, não importadas)
- Elenco PFPB: https://www.gov.br/saude/pt-br/composicao/sectics/farmacia-popular/arquivos/lista-de-medicamentos-e-insumos-pfpb.pdf/view
- Catálogo público de documentos de bulas: https://dados.anvisa.gov.br/dados/CONSULTAS/DOCUMENTOS/TA_CONSULTA_BULA_DOCUMENTO.CSV
- Catálogo público de produtos de bulas: https://dados.anvisa.gov.br/dados/CONSULTAS/DOCUMENTOS/TA_CONSULTA_BULA_PRODUTO.CSV
- Intercambialidade: https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/similares
