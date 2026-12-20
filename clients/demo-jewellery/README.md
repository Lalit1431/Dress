# Rajwada Jewellery (`clients/demo-jewellery`)

Independent Next.js static-export storefront for Rajwada Jewellery (`jewellery-maison@2.0.0`, Royal Maharashtrian theme, WhatsApp catalogue mode, English & Marathi).

## Local Development
- Port: `4001`
- Commands:
  ```powershell
  npm install
  npm run dev        # http://localhost:4001
  npm run typecheck
  npm run build      # Generates static export in out/
  ```

## Cloudflare Pages Deployment
- Root directory / build watch path: `clients/demo-jewellery`
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_API_URL` (`https://api.webbharari.in`), `NEXT_PUBLIC_CLIENT_ID=shine-bridal-jewellery`, `NEXT_PUBLIC_APP_MODE=production`
