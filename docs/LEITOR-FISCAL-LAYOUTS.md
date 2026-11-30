# Biblioteca de estruturas fiscais — FarmaStock IA r19

Base pública consultada em 30/11/2026:
- Manual de Orientação do Contribuinte, DANFE: https://moc.sped.fazenda.pr.gov.br/NFe_NFCe/DanfeCodigoBarras.html
- Exemplos públicos do setor de medicamentos: https://intranet.elmartecnologia.com.br/ci/uploads/201037/00008202610/Documento%2004.pdf
- Exemplos de cosméticos e fraldas: https://www.riobom.pr.gov.br/public/admin/globalarq/licitacao/arquivo/6af369f5007e1558553a291245eed819.pdf
- Variações de NCM e desconto em documentos de fraldas: https://www.aracatuba.sp.gov.br/controle/arquivo/482aa4b790c4a3bd-68f0f335bed67718226547-55fc37667e7ccc07.pdf

Referência privada examinada na conversa: fotografia de DANFE de distribuidora de produtos farmacêuticos com colunas de rastreio e PMC. Nenhuma chave, identidade, valores, imagem ou texto privado foi incluído neste repositório.

A biblioteca em public/fiscal-reader.js declara perfis estruturais, não nomes de fornecedores. O detector usa rótulos de coluna; há regras para NCM anterior à descrição, PMC, desconto unitário e rastreabilidade inserida na descrição ou em linhas adicionais. Regras independentes podem se combinar. Seções repetidas podem ser interpretadas em sequência; conferir que todas as folhas pertencem à mesma NF-e. O conteúdo de cada item continua sendo um rascunho. Nunca confundir cProd com EAN, unidade fiscal com embalagem física ou valor da nota com valor da mercadoria. Não inferir lote ou validade não legível; múltiplos lotes ambíguos exigem revisão.

Testes sintéticos: test-fiscal-r19.cjs e regressões anteriores. Aprovação desses testes não comprova leitura de fotografia real nem universalidade. É necessário um conjunto autorizado de DANFEs reais, com gabarito conferido campo a campo, diferentes emissores, orientação, resolução, impressão e páginas. Não publicar documentos fiscais reais no repositório. Não realizar entradas reais durante homologação. O OCR permanece local. Não há consulta SEFAZ nem serviço pago.

Critério de aceitação: nenhuma troca de emitente/destinatário, produto/lote/quantidade; número de itens e valores confrontados com original; nenhum campo ilegível inventado; confirmação humana e física obrigatória. Layout simplificado, etiqueta, documentos de serviços e cupons não são homologados como recebimento NF-e 55 por esta revisão.
