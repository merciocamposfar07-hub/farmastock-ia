# Preparação de backup, restauração e Excel

## D1: executar somente por administrador autorizado, fora do app
1. Confirme a conta e identificador do banco de homologação. Use Wrangler em sessão autenticada; nunca coloque tokens no repositório.
2. Exportação: `umask 077; npx wrangler d1 export NOME_D1_HOMOLOGACAO --remote --output=backup-homologacao.sql`. Calcule SHA-256; mantenha o arquivo em armazenamento autorizado e criptografado. Este arquivo contém hashes de senhas, histórico e dados fiscais; não envie por WhatsApp ou Git.
3. Restauração: crie um **novo banco D1 vazio e isolado** e execute `npx wrangler d1 execute NOME_D1_RESTAURACAO --remote --file=backup-homologacao.sql`. Verifique a compatibilidade do dump, integridade, movimentos, lotes, pedidos, guias e fontes, permissões e autenticação; revogue sessões antigas antes de ligar o ambiente restaurado a qualquer aparelho. Nunca execute em produção sem plano aprovado.
4. Configure a rotina de exportação e retenção/criptografia sob controle da farmácia. D1 Time Travel também pode ajudar; consulte a documentação e o plano. Nenhuma rotina remota foi ativada nesta versão.
5. Para SQLite local, `python tools/backup.py backup origem.sqlite copia.sqlite`, `python tools/backup.py verify copia.sqlite`, `python tools/backup.py restore copia.sqlite restaurado.sqlite`. Os destinos devem ser novos; o utilitário verifica integridade, FKs, saldo/revisão, pedidos e hash das fontes fiscais. Não é backup criptografado por si só.

## Excel
Exportação XLSX e CSV de movimentações, importação de CSV com revisão por lote, motivo, prévia e confirmação transacional disponíveis sem Microsoft. A edição de uma planilha exportada não altera o estoque até importar e confirmar. A conexão automática exige autorização Microsoft e workbook compatível. Para integração futura: registro de aplicativo OAuth com fluxo delegado Authorization Code + PKCE; Graph Excel em OneDrive for Business/SharePoint; tabela de consulta de estoque somente leitura e tabela separada de comandos com ID de lote, revisão, tipo, unidade, quantidade e motivo. Usar o mesmo endpoint de movimentos e autenticação, não dar acesso direto ao banco, não reaplicar comandos já registrados; credenciais no servidor e consentimento explícito. Não estão implementados o OAuth nem a sincronização Graph.

Referências: https://developers.cloudflare.com/d1/best-practices/import-export-data/ ; https://developers.cloudflare.com/d1/reference/time-travel/ ; https://learn.microsoft.com/pt-br/graph/api/resources/excel?view=graph-rest-1.0

## Complemento v0.8
A integração delegada interativa foi acrescentada: use o modelo dedicado XLSX, registre SPA Microsoft Entra com redirect exato /index.html e Files.ReadWrite delegado. Configure os três IDs pela tela; nenhum segredo ou senha Microsoft no app. Publicação e importação exigem confirmação; sem sincronização automática em segundo plano. Consulte CONTINUIDADE-v0.7-v0.8.md.
Backup remoto: FARMA_BACKUP_RECIPIENT=age1... node tools/remote-backup.mjs BANCO PASTA_AUTORIZADA. Instale age e Wrangler em host confiável. Agende externamente após validar; armazene chave privada separadamente. Não executado remotamente.
