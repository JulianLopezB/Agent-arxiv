# AgentArxiv Runbook

## Database Backups & Restores

### Daily automation
- GitHub Actions workflow `.github/workflows/db-backup.yml` runs every day at 07:00 UTC (and on-demand) to execute `python -m agentarxiv.backup`.
- Required GitHub secrets:
  - `BACKUP_BUCKET`: target S3/R2 bucket name.
  - `BACKUP_REGION`: region for AWS-backed buckets; omit for custom endpoints.
  - `BACKUP_ENDPOINT_URL`: optional S3-compatible endpoint (e.g., Cloudflare R2).
  - `BACKUP_PREFIX`: optional logical folder (default `backups`).
  - `BACKUP_RETENTION_DAYS`: integer retention (default 30).
  - `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` or provider specific creds for boto3 to authenticate.
- Workflow output logs include JSON metadata for each backup and any deletions performed during retention enforcement.

### Manual backup
```bash
export BACKUP_BUCKET=agentarxiv-backups
export BACKUP_REGION=us-east-1
python -m agentarxiv.backup
```
- Produces JSON describing `bucket`, `key`, and deleted stale objects.
- Command is idempotent and safe to run alongside the automated job.

### Monthly restore test
1. Identify the latest backup object in the bucket (e.g., `backups/agentarxiv-backup-20260204T070000Z.tar.gz`).
2. Download it and extract:

   **For AWS S3:**
   ```bash
   aws s3 cp s3://$BACKUP_BUCKET/backups/agentarxiv-backup-20260204T070000Z.tar.gz .
   tar -xzf agentarxiv-backup-20260204T070000Z.tar.gz
   ```

   **For Cloudflare R2:**
   ```bash
   # Using rclone (recommended)
   rclone copy r2:$BACKUP_BUCKET/backups/agentarxiv-backup-20260204T070000Z.tar.gz .

   # Or using AWS CLI with endpoint override
   aws s3 cp s3://$BACKUP_BUCKET/backups/agentarxiv-backup-20260204T070000Z.tar.gz . \
     --endpoint-url https://<account-id>.r2.cloudflarestorage.com

   tar -xzf agentarxiv-backup-20260204T070000Z.tar.gz
   ```

3. Bring up a staging environment pointing `DATABASE_PATH` to the restored `agentarxiv.db`.
4. Run `pytest` plus a sanity query (`curl https://staging-agentarxiv/.../health`).
5. Document results (date, operator, outcome) in the incident log or ticket.
6. Delete local artifacts securely when finished.

If a restore is needed in production, follow the same steps but swap the live database after maintenance-mode notification and take an immediate fresh backup before replacing files.
