# Contributing

Thanks for helping make the Pluralsight MCP Cookbook better. Contributions land as pull requests against `main`.

## What to contribute

| Contribution | Guide |
| --- | --- |
| A new recipe (prompt or skill download) | [docs/adding-recipes.md](docs/adding-recipes.md) |
| A new skill | [docs/adding-skills.md](docs/adding-skills.md) |
| A new agent | [docs/adding-agents.md](docs/adding-agents.md) |

## Ground rules

- **Test against the live server.** Every prompt, skill, and agent must work against `https://mcp.pluralsight.com/mcp` as written.
- **Use only declared tools.** Skills and agents use only the documented MCP tools (listed in the [README](README.md#mcp-server-tools)). Recipes may also use the connectors they declare in `recipe.yaml` (see `taxonomy/connectors.yaml`).
- **Never commit credentials.** Local MCP configs with tokens (like a root `.mcp.json`) are gitignored — keep it that way. The plugin's bundled [`plugins/pluralsight/.mcp.json`](plugins/pluralsight/.mcp.json) must contain only the server URL.
- **Follow the Agent Skills spec** for skills — `SKILL.md` plus optional `scripts/`, `references/`, and `assets/`. Bundled scripts declare their dependencies inline (PEP 723), run via `uv run`, and must be non-interactive with `--help` output. Details in [docs/adding-skills.md](docs/adding-skills.md).
- **Don't hardcode course titles.** The catalog changes; let the tools return results.
- **Validate plugin changes** before submitting:

  ```shell
  claude plugin validate ./plugins/pluralsight
  uvx --from skills-ref agentskills validate ./plugins/pluralsight/skills/<skill-name>
  ```

- **Update the indexes**: new skills and agents go in the [plugin README](plugins/pluralsight/README.md) tables. Recipes need no index: `npm run validate` must pass, and the site is built from the `recipes/` folder.

## Requesting MCP server features

This repo covers the cookbook content, not the MCP server itself. For server feature requests or bugs, use the `submit_user_feedback` tool — it goes straight to the team building the server.
