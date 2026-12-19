# Delegação DNS do frontend de desenvolvimento

O DevMédias Web será publicado na conta AWS dev em `devmedias-dev.devmaua.com`. A zona pai `devmaua.com` pertence à conta prod. Uma zona pública própria na conta dev, delegada por registros NS na zona pai, permite gerenciar a validação do certificado ACM e os aliases CloudFront dentro da conta que hospeda a aplicação, sem exigir credenciais de produção no workflow de deploy. O domínio reservado para a futura hospedagem de produção é `devmedias.devmaua.com`.
