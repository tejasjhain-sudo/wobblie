# ECHO Infrastructure & AWS Deployment Guide ($90 Credit Budget)

## Local Development

1. Start PostgreSQL:
   ```bash
   docker compose up -d postgres
   ```
2. Copy `.env.example` to `.env` and run migrations + seed:
   ```bash
   pnpm db:generate
   pnpm db:migrate
   pnpm db:seed
   ```
3. Start the API and Web app:
   ```bash
   pnpm dev
   ```

## Cost-Conscious AWS Deployment (~$15–$20/month)

To stay well within **$90 in AWS credits**:
- **Compute:** 1x `t4g.small` (ARM64, 2 vCPU, 2 GB RAM, ~$12/mo) or `t3.small` EC2 instance.
- **Database:** PostgreSQL running in Docker Compose on the same EC2 instance with a persistent EBS volume (avoids RDS $15+/mo overhead during prototype).
- **Reverse Proxy & TLS:** Caddy or Nginx on the instance for automatic Let's Encrypt HTTPS.
- **Future Cognito Integration:** `User.cognitoSub` is already reserved in `packages/database/prisma/schema.prisma` for seamless migration when ready.
