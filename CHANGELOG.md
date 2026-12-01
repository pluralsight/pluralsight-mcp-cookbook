# Changelog

Notable changes to the cookbook and the `pluralsight` plugin. Versions follow the plugin version in `plugins/pluralsight/.claude-plugin/plugin.json`.

## 1.0.0 - 2026-11-30

### Added
- Recipes: 16 copy-and-run recipes in `recipes/`, replacing the earlier `examples/`, each tagged by type, level, role, AI app and connector.
- A static recipes site with search, filters, copy and download, built from `recipes/` and published with GitHub Pages.
- `npm run new-recipe` to start a recipe from a template, and `npm run validate` to check recipes, code and the build.
- Documentation of the channel and team analytics tools of the MCP server.
- `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CODEOWNERS`, and Dependabot updates.
- Agent Plugins package for ChatGPT and Codex: a root `plugin.json` with listing and review metadata under `extensions.com.openai`, an `mcp.json` for the remote Pluralsight MCP server, and `assets/logo.png`.

### Changed
- Contributor docs and the pull request template are now recipe-first.
- `scripts/zip.mjs` can zip files at the top level of the archive when given an empty root name.

### Removed
- The `examples/` folder.

## 0.2.0 - 2026-08-25

### Added
- A schedule script and plan template for the `learning-plan` skill.
- Issue and pull request templates, and guides for adding skills and agents.

### Changed
- Skills now follow the Agent Skills specification.
