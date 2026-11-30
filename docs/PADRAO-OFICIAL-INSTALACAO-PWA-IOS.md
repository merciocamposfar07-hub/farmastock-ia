# Padrão oficial de instalação de aplicativos PWA com ícone oficial — iOS

**Aprovado pelo proprietário em 30/11/2026.** Referência funcional: FarmaStock IA v0.15 revisão 12, commit `a68e9cdcf08afce3eede671d510bfc1472de67e4`. Homologação [46430615073](https://github.com/merciocamposfar07-hub/farmastock-ia/actions/runs/46430615073) concluída com sucesso. O proprietário confirmou instalação com o ícone oficial pelo Google e pelo Safari; o vídeo de 30/11/2026 às 10:57 mostra a prévia e o ícone correto na tela inicial. Não confundir isso com homologação de autenticação ou de outras funcionalidades.

## Regra permanente para novos projetos PWA

Adotar este padrão desde a primeira versão, substituindo somente a identidade visual, nome, cores, URLs e parâmetros próprios de cada projeto. Nunca reutilizar a arte do FarmaStock em outro aplicativo. Não alterar projetos existentes sem autorização. Aplicativos nativos exigem seus próprios recursos de ícone e processo de distribuição.

## Configuração validada

1. Guardar PNG oficial aprovado, 512 × 512, e registrar seu SHA-256. Não redesenhar nem substituir o ícone.
2. No build, derivar PNGs opacos RGB de 180 × 180 (iOS), 192 × 192 e 512 × 512 (manifesto PWA), preservando proporções e arte; preencher transparências com a cor de fundo oficial. Gerar também nomes convencionais apple-touch-icon.png e apple-touch-icon-precomposed.png para compatibilidade.
3. Converter o PNG de 180 × 180 para uma URL de dados Base64 e inserir diretamente no HTML em **ambas** as tags apple-touch-icon e apple-touch-icon-precomposed, no head. Não depender exclusivamente de URLs externas para essas duas tags.
4. Manter favicon PNG convencional, manifesto versionado com ícones PNG por URL, display standalone, scope e start_url coerentes, id estável próprio do aplicativo, nome e cor de tema. Manter meta apple-mobile-web-app-capable e apple-mobile-web-app-title.
5. Aplicar a mesma configuração à página principal, a todas as rotas de instalação e à página leve opcional de instalação, sem carregar dados de estoque ou módulos pesados nessa página. Não exigir perfil .mobileconfig para instalação convencional.
6. Publicar via HTTPS. Garantir PNG e manifesto acessíveis publicamente, sem autenticação, com MIME correto e política de cache coerente; evitar que o service worker substitua o manifesto ou os ícones por recursos antigos. Atualizar a versão do cache quando necessário.
7. Validar no pacote e na publicação: PNGs decodificáveis e dimensões corretas, SHA-256 do original, bytes Base64 de ambas as tags exatamente iguais ao PNG oficial de 180px, manifesto e URLs funcionais, todas as rotas. Os testes HTTP não substituem teste em iPhone real.

## Modelo de código reutilizável (geração estática no build)

O projeto de referência usa Python + Pillow. Adaptar as variáveis de caminhos e hash a cada projeto; este trecho ilustra o mecanismo, não substitui todo o pipeline de referência.

```python
from pathlib import Path
from PIL import Image
import base64, hashlib, re

root = Path("public")
original = root / "icon-512.png"
expected_sha256 = "HASH_DO_ICONE_OFICIAL_APROVADO"
assert hashlib.sha256(original.read_bytes()).hexdigest() == expected_sha256

with Image.open(original) as im:
    assert im.format == "PNG" and im.size == (512, 512)
    src = im.convert("RGBA")
    # Escolher a cor de fundo aprovada para o projeto.
    background = src.getpixel((256, 40))[:3]
    opaque = Image.new("RGBA", src.size, (*background, 255))
    opaque.alpha_composite(src)
    for size, name in [(180,"apple-touch-icon-v1.png"),
                       (192,"icon-192-v1.png"), (512,"icon-512-v1.png")]:
        opaque.convert("RGB").resize((size,size), Image.Resampling.LANCZOS).save(root/name,"PNG",optimize=True)

png = (root / "apple-touch-icon-v1.png").read_bytes()
for alias in ["apple-touch-icon.png","apple-touch-icon-precomposed.png"]:
    (root / alias).write_bytes(png)
uri = "data:image/png;base64," + base64.b64encode(png).decode("ascii")

# Cada HTML deve conter as duas tags abaixo antes da execução.
for filename in ["index.html", "instalar-ios.html"]:  # adaptar às rotas reais
    page = root / filename
    html = page.read_text(encoding="utf-8")
    for rel in ["apple-touch-icon", "apple-touch-icon-precomposed"]:
        pattern = r'(<link rel="' + rel + r'" sizes="180x180" href=")[^"]+(">)'
        html, count = re.subn(pattern, lambda m: m.group(1)+uri+m.group(2), html)
        assert count == 1, (filename, rel, count)
    page.write_text(html, encoding="utf-8")
```

HTML fonte (antes do build):
```html
<link rel="icon" type="image/png" sizes="180x180" href="/apple-touch-icon-v1.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon-v1.png">
<link rel="apple-touch-icon-precomposed" sizes="180x180" href="/apple-touch-icon-v1.png">
<link rel="manifest" href="/manifest-v1.webmanifest">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="NOME OFICIAL">
```
No HTML publicado, as duas tags touch devem conter a URL Base64 real, não o placeholder nem apenas a URL do PNG.

## Critério de aprovação obrigatório

No iPhone, abrir diretamente no Safari, Compartilhar > Adicionar à Tela de Início > manter Abrir como app web ativado > conferir a prévia com o ícone oficial > Adicionar. Conferir o ícone instalado e a abertura correta do app. Testar instalação nova e, se necessário, remover somente atalhos antigos. Nunca declarar resolvido se o dispositivo ainda exibir uma letra genérica. Não apagar indiscriminadamente dados ou sessões do navegador. Validar outros navegadores e Android conforme o escopo de cada projeto.

## Código canônico da revisão funcional (referências imutáveis)

- [Gerador de ícones e injeção Base64](https://github.com/merciocamposfar07-hub/farmastock-ia/blob/a68e9cdcf08afce3eede671d510bfc1472de67e4/tools/prepare-install-icons.py)
- [Validação de ícones local e publicada](https://github.com/merciocamposfar07-hub/farmastock-ia/blob/a68e9cdcf08afce3eede671d510bfc1472de67e4/tools/check-install-icons.py)
- [Manifesto PWA](https://github.com/merciocamposfar07-hub/farmastock-ia/blob/a68e9cdcf08afce3eede671d510bfc1472de67e4/public/manifest-farmastock-ios-v6.webmanifest)
- [Página leve de instalação](https://github.com/merciocamposfar07-hub/farmastock-ia/blob/a68e9cdcf08afce3eede671d510bfc1472de67e4/public/instalar-farmastock-ios.html)
- [Service worker](https://github.com/merciocamposfar07-hub/farmastock-ia/blob/a68e9cdcf08afce3eede671d510bfc1472de67e4/public/sw.js)
- [Pipeline de publicação e testes](https://github.com/merciocamposfar07-hub/farmastock-ia/blob/a68e9cdcf08afce3eede671d510bfc1472de67e4/.github/workflows/configurar-cloudflare.yml)

A injeção Base64 foi a última alteração antes da confirmação de sucesso. O mecanismo interno exato da falha anterior no WebKit não foi demonstrado; este registro documenta a configuração empiricamente funcional, não uma garantia universal de compatibilidade com versões futuras do iOS.
