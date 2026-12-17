# Publicação na VPS

O mesmo código roda no Lovable e na VPS. O endereço aberto no navegador decide a tela (`src/lib/host.ts`).

| Endereço | O que abre |
| --- | --- |
| `https://conxrastreiosbrasil.com` (e `www.`) | Site do consumidor, rastreio, reembolso e `/docs` |
| `https://painel.conxrastreiosbrasil.com` | Painel administrativo (login na própria `/`) |
| `https://api.conxrastreiosbrasil.com` | API pública: repassa para o backend |

## 1. DNS

Aponte `conxrastreiosbrasil.com`, `www`, `painel` e `api` (registros A) para o IP da VPS.

## 2. Gerar o site

```sh
bun install
bun run build:vps
```

`build:vps` gera a pasta `dist/` já chamando o backend por `https://api.conxrastreiosbrasil.com`.
Copie o conteúdo de `dist/` para `/var/www/conx`. As fotos do site ficam em `public/conx/` e vão junto na build.

O arquivo `.env` precisa estar presente na hora da build (chave pública e identificador do projeto).

## 3. nginx

Use `deploy/nginx.conf.example`: troque `BACKEND_HOST` pelo endereço de `VITE_SUPABASE_URL` do `.env` (sem `https://`), ative o site e emita os certificados HTTPS para os quatro endereços.

Dois pontos obrigatórios:

- O site precisa devolver `index.html` para qualquer caminho, senão `/rastreio/CODIGO` aberto direto dá erro 404.
- O proxy da API precisa repassar **todos** os caminhos (`/functions/v1`, `/auth/v1`, `/rest/v1`, `/storage/v1`, `/realtime/v1` com WebSocket), não só as funções: o login e as listas do painel passam por eles.

## 4. Segredo do backend

O segredo `PUBLIC_SITE_URL` deve ser `https://conxrastreiosbrasil.com`. Ele define os links de rastreio e reembolso dos e-mails e o `tracking_url` devolvido pela API.

## 5. Conferência

```sh
curl -I https://conxrastreiosbrasil.com/rastreio/TESTE123        # 200
curl -I https://conxrastreiosbrasil.com/conx/conx-caminhao.webp  # 200 image/webp
curl -i -X POST "https://api.conxrastreiosbrasil.com/functions/v1/track-ingest?key=invalida" \
  -H "Content-Type: application/json" -d '{}'                    # 401 em JSON
```

Depois entre no painel em `https://painel.conxrastreiosbrasil.com` e abra `/docs` no domínio principal: o endereço da API e os links de rastreio devem mostrar o domínio próprio.

## Integrações antigas

Quem já integrou com o endereço direto do backend continua funcionando: os dois endereços chegam à mesma função.
