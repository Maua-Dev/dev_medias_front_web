# Delegação DNS do frontend de desenvolvimento

O DevMédias Web será publicado na conta AWS dev em `devmedias.dev.devmaua.com`. A zona pública compartilhada `dev.devmaua.com`, delegada pela zona pai `devmaua.com` da conta prod, permite gerenciar a validação do certificado ACM e os aliases CloudFront dentro da conta que hospeda a aplicação, sem exigir credenciais de produção no workflow de deploy. O domínio reservado para a futura hospedagem de produção é `devmedias.devmaua.com`.
