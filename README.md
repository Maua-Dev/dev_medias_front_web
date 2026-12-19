# DevMédias Web

Calculadora web de médias acadêmicas da Dev. Community Mauá.

## Desenvolvimento local

Use Node.js 24 e npm. Copie `.env.example` para `.env.local` e configure as duas URLs públicas dos serviços.

- `VITE_CATALOG_URL` contém a base do catálogo, com `courses.json` e `allSubjects.json`.
- `VITE_API_URL` contém a base da API, com `calculate-mean` e `grade-optmizer`.

O Vite valida as URLs durante o start e build. As variáveis `VITE_` integram o bundle público. Use somente URLs públicas, sem credenciais.

```sh
npm ci
npm run dev
npm test
npm run lint
npx playwright install chrome
npm run test:e2e
npm run build
```

## Deploy AWS dev

Domínio dev: `https://devmedias-dev.devmaua.com`. Domínio reservado para produção: `devmedias.devmaua.com`.

O repositório usa environments `dev`, `homolog` e `prod`. Configure `VITE_CATALOG_URL` e `VITE_API_URL` nos três com os endpoints públicos vigentes de produção. No environment `dev`, configure também `AWS_DEV_ACCOUNT_ID`, `AWS_DEPLOY_ROLE_ARN` (role OIDC da organização) e `HOSTED_ZONE_ID` (zona filha). Restrinja deploys à branch `dev`. A trust da role deve permitir `repo:Maua-Dev/dev_medias_front_web:environment:dev`, com acesso ao bootstrap CDK, S3 e CloudFront.

### Provisionamento inicial

Autentique-se na conta dev com AWS SSO, selecione o perfil via `AWS_PROFILE` e exporte `AWS_DEV_ACCOUNT_ID` com o ID dessa conta. Confirme a identidade com `aws sts get-caller-identity`. O bootstrap CDK deve existir em `us-east-1`.

```sh
cd iac
npm ci
npm run typecheck
npm run synth -- --quiet
npx cdk diff DevMediasWebDnsDev --no-change-set
npx cdk deploy DevMediasWebDnsDev
```

Na zona pai `devmaua.com` da conta prod, crie registro NS para `devmedias-dev.devmaua.com` com os servidores do output `NameServers` da stack DNS. Verifique delegação pública com `dig NS devmedias-dev.devmaua.com` e configure `HOSTED_ZONE_ID` no environment dev com o output `HostedZoneId`.

O workflow `deploy-aws.yml` roda por push ou execução manual na branch dev. Valida aplicação, sintetiza e provisiona `DevMediasWebDev`, sincroniza os arquivos no bucket privado, publica `index.html` com `no-cache` e aguarda invalidação CloudFront. A stack DNS permanece independente.

### Verificação

Confira execução do workflow e outputs `BucketName` e `DistributionId`. Verifique certificado ACM emitido, aliases A/AAAA na zona filha, OAC e bloqueio do acesso direto ao bucket. Teste HTTPS no domínio dev e confirme carregamento de catálogo, cálculo de média, meta desejada e persistência após recarregar.
