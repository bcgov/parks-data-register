# AWS environments

## Accounts

| Account | Environments |
|---|---|
| dev/test | `lza-dev`, `lza-test` |
| prod | `lza-prod` |

Before the LZA migration (Oct 2025), each environment had its own account. The migration put dev and test into one account (commit `8e9f298`).

## Isolation pattern

Each environment gets its own copy of every resource. A name suffix keeps the copies apart:

- `Env` parameter in `pdr-api/template.yaml`
- OpenSearch domains and the Aurora cluster: `!Sub '<base>-${Env}'`
- DynamoDB tables: name passed in already suffixed (`NameRegister-lza-dev`)
- IAM policies scoped to the suffixed names
- Per-environment stack names in `samconfig.toml`

OpenSearch domain names have a 28-character limit, suffix included.

## Aurora (fee register)

Follows the same pattern: one cluster per environment. For now it's deployed to `lza-dev` only (`IsDev` condition in the template).

**Assumption:** Serverless v2 with a minimum of 0 ACUs and a 20-minute auto-pause. Idle dev/test clusters only cost storage. If they stop pausing, revisit sharing one cluster.

Things that keep it awake:

- Scheduled jobs that run more often than every 20 minutes
- RDS Proxy
- Health checks that query the database

**Networking:** DynamoDB and OpenSearch are reached over HTTPS and secured by IAM, so they need no VPC settings. Postgres needs a network path, so the cluster sits in the LZA Data subnets (`DB_SUBNET_IDS`) behind the LZA `Data` security group (`VPC_SG`). Fee Lambdas must run in the VPC.

**Migrations** run after `sam deploy` (the migration Lambda can only run once deployed), so new code is briefly live against the old schema, and stays that way if a migration fails. Write migrations that both the old and new code can run against: add columns and tables first, and remove old ones in a later deploy.

Connect with plain `pg` (no Data API or RDS Proxy). The Dec 4, 2026 decision to move fees off DynamoDB requires the store to be platform-agnostic, so we can move to another managed open-source Postgres later. Resuming takes about 15 seconds: retry failed connections and set Lambda timeouts to allow for it.
