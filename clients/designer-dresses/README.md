# Designer Dresses (`clients/designer-dresses`)

Independent Next.js static-export storefront for Designer Dresses (`fashion-couture`, Business/Premium tier).

## Local Development
- Port: `4003`
- Commands:
  ```powershell
  npm install
  npm run dev        # http://localhost:4003
  npm run typecheck
  npm run build      # Generates static export in out/
  ```

## Cloudflare Pages Deployment
- Root directory / build watch path: `clients/designer-dresses`
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_API_URL` (`https://api.webbharari.in`), `NEXT_PUBLIC_CLIENT_ID=designer-dresses`, `NEXT_PUBLIC_APP_MODE=production`
