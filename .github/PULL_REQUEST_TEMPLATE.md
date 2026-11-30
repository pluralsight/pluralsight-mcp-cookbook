## What this changes

<!-- One or two lines. Link any related issue. -->

## Type of change

- [ ] New recipe
- [ ] Updated recipe
- [ ] Skill or agent
- [ ] Docs or tooling

## Recipe checklist (skip if this isn't a recipe)

- [ ] I made it with `npm run new-recipe` and replaced every `REPLACE ME`
- [ ] I ran the prompt or skill end to end with the connectors it declares, and `lastVerified` is that day
- [ ] `npm run validate` passes
- [ ] If I changed an existing recipe, I updated its `updated` time
- [ ] Any role, AI app, connector or model I added to `taxonomy/` is one this recipe needs
- [ ] Screenshots, if any, come from a public repository or synthetic data: no real names, emails, customer data or private repositories
- [ ] The prompt doesn't hardcode course titles 

## How you tested it

<!-- The prompt you ran and what the assistant did. For skills and agents, note
     whether you tested direct invocation, auto-triggering, or both. -->

```text

```

## Skill or agent checklist (skip if this isn't a skill or agent)

- [ ] Tested against the live server (`https://mcp.pluralsight.com/mcp`) as written
- [ ] Uses only the documented MCP tools (listed in the README)
- [ ] `claude plugin validate ./plugins/pluralsight` passes
- [ ] Skill changes: `uvx --from skills-ref agentskills validate <skill-dir>` passes, and any `scripts/` are non-interactive with `--help` output
- [ ] Added to the [plugin README](../plugins/pluralsight/README.md) tables

## For everyone

- [ ] No credentials committed (the bundled `plugins/pluralsight/.mcp.json` still contains only the server URL)
- [ ] Relative links resolve
