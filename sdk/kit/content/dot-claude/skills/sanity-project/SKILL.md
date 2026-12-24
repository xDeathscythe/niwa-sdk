---
name: sanity-project
description: Connect Sanity, back up content, copy between environments and change existing documents. Use for setup, tokens, CORS, datasets, migrations and restores.
---

# The Sanity project

`npm run setup` signs in, makes or takes a project, allows the addresses, makes two keys, adds the webhook, imports the examples and writes `.env`. It can run again at any time. Without questions:

```sh
npm run setup -- --yes --name "My site" --site https://www.example.com
npm run setup -- --project abc123 --no-seed
```

Signing in and choosing a plan is up to the owner. Never print `.env` or put a key into a file that git keeps.

**Backup and copies**
```sh
npm run content -- backup
npm run content -- copy production staging --replace staging
```
`copy` saves the target first and asks for its name twice. Backups contain messages from the form. Keep them out of git.

**Changing existing documents**, for example after renaming a field:
1. `npm run content -- backup`
2. `npx sanity migrations create "Rename lead to text"`
3. `npx sanity migrations run ID` is a dry run. Read what it would change.
4. Run it on a copy of the dataset with `--dataset staging --no-dry-run`, look at the site, then on production.

Deploy code that understands both names first, migrate, then remove the old name. In the other order the live site loses the field for some minutes.
