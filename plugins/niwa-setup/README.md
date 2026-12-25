# Niwa Setup

Use this skill in an existing website project to locate the storefront, check for a duplicate widget and prepare an installation preview. Start by asking your agent to check the project for Niwa without making edits.

For a local install, use Node 24, the `niwa-ai` package from npm or the verified archive from the Hub, the public Hub origin and the store ID. The plugin connects to one read-only server, `https://hub.niwachat.com/sdk/mcp`, which returns the current release and receives no source code. A native booking site also needs a published service. The skill explains how to verify an installation and undo generated edits. It includes no seller credentials, hosted session, executable hooks or payment tools.

## Install in Claude Code

```
/plugin install niwa-setup --marketplace xDeathscythe/niwa-sdk
```
