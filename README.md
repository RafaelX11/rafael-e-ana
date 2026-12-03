# Rafael & Ana — site pronto para publicar

O `index.html` mantém o layout do arquivo enviado. `app.js` foi preparado para fotos e recados persistentes via Supabase, com login por link de e-mail e políticas RLS no servidor: visitantes leem o conteúdo público; cada conta só pode substituir/remover as próprias fotos e alterar/apagar os próprios recados.

## Estado real

- **Ainda não está publicado.** A conta Cloudflare exige login e não está conectada neste ambiente; a URL `rafael-e-ana.pages.dev` não respondeu como site ativo, e GitHub Pages deu 404.
- **Ainda não há banco/storage Supabase configurado.** Por isso `config.js` está vazio e a interface informa que fotos/recados não salvam. Não há segredo ou credencial neste repositório.
- O repositório GitHub é público; o conteúdo do site ficará público quando ativarem Pages. O domínio `.com` não foi comprado nem configurado.

## Ligar fotos e recados (sem chave secreta no navegador)

1. Crie um projeto Supabase no plano Free; não adicione forma de pagamento nem faça upgrade. Acesse SQL Editor e execute `supabase/schema.sql`.
2. Em Authentication → URL Configuration, configure o Site URL para o domínio `https://<seu-projeto>.pages.dev` depois de criar Pages; inclua esse domínio como Redirect URL.
3. Copie apenas Project URL e a chave **Publishable** para `config.js`. Nunca use `service_role` no navegador.
4. O login é por link de e-mail. Qualquer pessoa com e-mail confirmado pode criar conta e publicar. As regras no banco/Storage, não a interface, bloqueiam alteração de conteúdo alheio.

## Publicar sem domínio pago

1. Entre em Cloudflare Pages e escolha **Create a project → Connect to Git**; selecione `RafaelX11/rafael-e-ana`, branch `main`.
2. Como é HTML estático na raiz, escolha preset **None**, deixe o comando de build vazio e use `.` como diretório de saída. Não configure Worker nem cobrança.
3. Use apenas o endereço gratuito `*.pages.dev`; não adicione domínio próprio.
4. Faça os passos de Auth acima com o endereço que o painel gerar; então cadastre os valores públicos de Supabase em `config.js` e envie novo commit.

## Limites e privacidade

Supabase Free inclui 1 GB de arquivos, 500 MB de banco, 5 GB de tráfego de saída, 50 mil usuários ativos/mês e pode pausar projetos com pouca atividade por 7 dias. O bucket limita cada foto a 5 MB e aceita JPG/PNG/WebP/GIF. Se lotar a cota, uploads param; não há cobrança automática por excedente no plano Free, mas upgrade é pago e não foi autorizado. Fotos e recados são públicos; não coloque conteúdo privado. O login é necessário para publicar. Não há CAPTCHA/moderação, então contas válidas podem publicar conteúdo e consumir a cota; monitore o projeto e não associe pagamento.

Cloudflare Pages Free permite 500 builds/mês, até 20 mil arquivos e 25 MiB por arquivo. O site é estático e não usa Functions.
