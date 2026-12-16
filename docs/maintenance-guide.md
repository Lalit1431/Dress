# Maintenance Guide

## Monthly Maintenance Checklist (Per Client)

### Basic Plan (₹500/month)
- Add/update up to agreed product/banner edits in `clients/<client-id>/products.ts`
- Verify SSL certificate & domain uptime
- Update WhatsApp number, seasonal announcements, or policy notices
- Rebuild and redeploy static site

### Premium Plan (₹750/month)
- All Basic maintenance items
- Update Instagram lookbook tiles (`homepage.instagramPosts`), New Arrivals, and Best Sellers flags
- Verify search, filters, Quick View, Wishlist, Bag, and GSAP hero performance after updates
- Run `npm run typecheck && npm test && npm run build:client` before each deployment

### Advanced Plan (₹1,500/month)
- All Premium maintenance items
- Monitor database backups, inventory sync, order webhook logs, and payment gateway health
- Review admin user roles, dependency security patches, and analytics integrity
