# FarmaStock IA v0.3 — homologação
Projeto derivado do ZIP original v0.2. Consulte CONTINUIDADE-v0.2.md para o histórico e o escopo aprovado.

A página inicial conserva os módulos locais. O rodapé abre a homologação central, com login, consulta de estoque e saída por lote usando a mesma câmera, fotografia e revisão de carrinho. A central carrega os produtos da API ao entrar, atualizar e concluir uma saída. Em outra sessão use Atualizar. A API exige as permissões correspondentes. Recebimento e cadastro centrais ainda usam a rota POST /api/products da v0.2. A foto sem código legível passa por OCR Tesseract no navegador, com arquivos do motor e modelo inglês incluídos. A busca sugere termos do cadastro para seleção humana. Homologar etiquetas brasileiras, múltiplas unidades e desempenho no iPhone. O leitor contínuo depende de BarcodeDetector.

Execute em Node 24 na raiz: node test.cjs e node test-api.mjs. A pasta .github/workflows contém a rotina de testes para o repositório privado. Os testes usam SQLite em memória e transporte Push simulado.

Para executar o Worker localmente, use Wrangler 4, configure um D1 exclusivo de homologação conforme o roteiro anterior, aplique as migrations localmente e use wrangler dev. Defina BOOTSTRAP_SECRET em .dev.vars para o primeiro administrador fictício. A página central exige a API na mesma origem. Mantenha os identificadores, permissões de conta e segredos sob controle da farmácia.

Para testar Web Push em HTTPS, configure VAPID_PUBLIC_KEY (chave pública P-256 não comprimida em base64url), VAPID_PRIVATE_JWK (secret, JSON JWK privado correspondente) e VAPID_SUBJECT (contato mailto). A ação Testar notificação Push solicita inscrição e envia uma notificação de homologação ao aparelho. O endpoint é usado somente para esse teste. Agendamento, regras automáticas de validade/reposição, entrega com o app fechado e testes em hardware permanecem pendentes.

Antes da liberação: testar D1 remoto em duas sessões concorrentes, recuperação de credenciais, backup/restauração, revisão de permissões, leitura de cinco itens, repetidos, itens ilegíveis e etiquetas com reflexo, entrega Push com o aplicativo fechado e conferência dos saldos e do histórico. Usar exclusivamente dados fictícios.
