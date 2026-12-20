# Noor Atelier Boutique (`clients/demo-boutique`)

Independent Next.js static-export storefront for Noor Atelier Boutique (`basic` / Starter tier).

## Local Development
- Port: `4002`
- Commands:
  ```powershell
  npm install
  npm run dev        # http://localhost:4002
  npm run typecheck
  npm run build      # Generates static export in out/
  ```

## Cloudflare Pages Deployment
- Root directory / build watch path: `clients/demo-boutique`
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_API_URL` (`https://api.webbharari.in`), `NEXT_PUBLIC_CLIENT_ID=demo-boutique`, `NEXT_PUBLIC_APP_MODE=production`
