# SYSTEM S.A.

Aplicação administrativa em React/Vite para pequenos comércios. O frontend continua em JavaScript; autenticação, produtos, vendas, estoque e dashboard usam uma API Node.js com PostgreSQL e isolamento por empresa.

## Preparar ambiente local

1. Instale e inicie o PostgreSQL, crie o banco `system_sa` e um usuário com acesso a ele.
2. Instale as dependências e crie sua configuração local:

   ```powershell
   npm install
   Copy-Item .env.example .env
   ```

3. Edite `.env`: configure `DATABASE_URL` e substitua `PLATFORM_ADMIN_TOKEN` por um segredo aleatório longo. Não compartilhe nem versione esse arquivo.
4. Aplique as migrações e inicie API e frontend juntos:

   ```powershell
   npm.cmd run db:migrate
   npm.cmd run dev:all
   ```

O inicializador encerra listeners antigos nas portas da API e do Vite, inicia a API, aguarda `/api/health` e então inicia o frontend. A porta da API vem de `API_PORT`; o Vite usa `5173` em modo estrito e encaminha `/api` para a porta configurada. Encerre os dois serviços com `Ctrl+C`.

## Autenticação e aprovação de empresas

- Uma empresa pode enviar uma solicitação de cadastro; a empresa e sua conta administradora ficam pendentes.
- Um operador da plataforma lista as solicitações com `GET /api/platform/organizations?status=pending` e as aprova ou rejeita com `PATCH /api/platform/organizations/:id`, enviando `{"status":"active"}` ou `{"status":"rejected"}`.
- Essas rotas exigem `Authorization: Bearer <PLATFORM_ADMIN_TOKEN>`. Mantenha esse segredo somente no servidor.
- O login usa cookie `HttpOnly`, hash de senha e sessões armazenadas no PostgreSQL.
- Nesta primeira fatia, cada e-mail pertence a uma única empresa. Não há painel visual de aprovação, convites para funcionários, verificação por e-mail nem recuperação de senha.
- Cadastros de empresa enviam uma mensagem automática de agradecimento quando `SMTP_HOST`, `SMTP_USER` e `SMTP_PASSWORD` estão configurados. Use uma senha de aplicativo do Gmail, não a senha normal da conta.

## O que já funciona e o que ainda não foi migrado

- Login, solicitação de cadastro de empresa e sessão centralizada pela API.
- Painel administrativo em `/platform` para aprovar ou rejeitar solicitações de empresas com o token de operador.
- Cadastro e edição de produtos, pesquisa, PDV, vendas e indicadores são centralizados e filtrados pela empresa autenticada.
- A finalização da venda, a baixa do estoque e o lançamento de receita ocorrem na mesma transação PostgreSQL. Cancelamentos repõem o estoque, registram o estorno financeiro e preservam o histórico da venda.
- A página Vendas lista os registros recentes e permite cancelar uma venda concluída. O estorno é apenas contábil no sistema; não solicita reembolso a adquirentes ou provedores PIX.
- O módulo Estoque apresenta posição atual, alerta de mínimo, histórico de movimentações e ajustes manuais de entrada/saída transacionais, com validação para impedir saldo negativo.
- Fornecedores têm cadastro fiscal e endereço; Compras aceita entrada manual ou XML de NF-e, atualiza custo/estoque e cria conta a pagar pendente na mesma transação.
- A importação XML exige fornecedor previamente cadastrado pelo CNPJ e produtos associados pelo código de barras. Quantidades fracionárias, itens sem correspondência e notas com múltiplas parcelas são recusados para evitar lançamentos incorretos.
- A edição de produto usa controle de versão para evitar sobrescrever alterações concorrentes. Produtos removidos são arquivados para preservar o histórico.
- Os dados locais existentes no IndexedDB não são apagados nem importados automaticamente. Faça backup antes de qualquer migração de dados.
- A baixa de contas a pagar, contas a receber, parcelamento e categorias financeiras já contam com registro financeiro básico. Convites, recuperação de senha, verificação de e-mail e emissão fiscal ainda não foram implementados.
- O comprovante do PDV é interno, sem validade fiscal; não há integração real de pagamento ou emissão fiscal.

**Ainda não implante como SaaS público.** Antes disso, será necessário criar o painel e a auditoria de aprovação, adicionar verificação de e-mail e revisar controles operacionais. Em produção, use HTTPS, configure `APP_ORIGIN` para a origem real, `DATABASE_SSL=true`, segredos fora do repositório e armazenamento compartilhado para limites de requisição se houver várias instâncias da API.

## Importação da tabela IBPT

Use um CSV ou JSON com os campos `ncm`, `aliquota_federal`, `aliquota_estadual`, `aliquota_municipal`, `vigencia_inicio` e `vigencia_fim`. Também são aceitos os nomes terminados em `_bps` para percentuais já em pontos-base.

```powershell
npm.cmd run db:import-ibpt -- caminho\para\ibpt.csv
```

O cálculo mantém as alíquotas CBS e IBS preparadas na tabela, mas usa apenas Federal + Estadual + Municipal enquanto a Reforma Tributária não estiver configurada operacionalmente.

## Verificações

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

Com a API ativa, também é possível verificar os serviços essenciais:

```powershell
npm.cmd run test:api-health
```

## Publicação do código

Não publique `.env`, `dist/`, `node_modules/`, credenciais ou dados locais.

Após instalar o Git:

```powershell
git init
git add .
git commit -m "feat: primeira versão do SYSTEM S.A."
git branch -M main
git remote add origin <URL-DO-REPOSITORIO>
git push -u origin main
```

### Verificação integrada de venda

Com API ativa, configure temporariamente `VERIFY_EMAIL`, `VERIFY_PASSWORD`, `VERIFY_PRODUCT_ID` e `VERIFY_SALES_FLOW_CONFIRM=YES` no ambiente do terminal. O produto precisa estar ativo, pertencer à empresa autenticada, ter estoque e preço maior que zero. O script cria uma venda de uma unidade, verifica baixa/receita, cancela a venda e verifica reposição/estorno. Ele deixa a venda cancelada no histórico para auditoria.

```powershell
npm.cmd run test:sales-flow
```

Não grave credenciais de verificação no repositório nem as envie por chat. A origem de `APP_ORIGIN` aceita uma lista separada por vírgulas; as duas origens locais também são permitidas. `.env` e `dist/` ficam fora do Git.

`INDEX.HTML` inicia a aplicação React. Os serviços antigos em `js/services` permanecem para as funcionalidades ainda locais.
