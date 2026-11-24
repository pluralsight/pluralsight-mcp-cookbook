# Recipes

Copy-and-run recipes for the Pluralsight MCP Server: prompts you paste into your AI assistant, and one installable skill. Each recipe is tagged by type, level, role, AI application and connector, so it can be searched and filtered.

**Prerequisite:** the Pluralsight MCP server connected to your client, either via the [plugin](../plugins/pluralsight/README.md) or [manual setup](../docs/installation.md#manual-mcp-setup-without-the-plugin).

## Browse them

The recipes are listed, searchable and filterable on the Pluralsight recipes site. Each folder here is one recipe.

## Layout

```
recipes/<id>/              one folder per recipe; <id> is the URL slug and never changes
  recipe.yaml              metadata and tags (schema/recipe.schema.json)
  what-it-does.md          "What it does" section
  how-to-run.md            "How to run it" section
  prompt.md                prompt recipes: the exact text the Copy button copies
  files/                   skill recipes: the download, plus PREVIEW.md shown before download
  media/                   gallery and hero images
taxonomy/                  controlled vocabularies; recipes store the `id`, sites show the `label`
surfaces/                  where recipes publish; file names are the allowed `destinations`
schema/                    JSON Schema for recipes, taxonomy and surfaces
scripts/validate.mjs       schema and cross-file checks
scripts/load.mjs           reference loader: recipes with every tag resolved
scripts/build-json.mjs     dist/recipes.json and dist/assets/, the data sites consume
```

Closed taxonomy lists (type, level, access, media type) drive site behavior and change rarely. Open lists (roles, AI applications, connectors, models) grow with a one-line PR to the matching file in `taxonomy/`.

## Add or change a recipe

1. Run `npm run new-recipe -- <your-id>` (add `--skill` for a downloadable file). It creates `recipes/<your-id>/` from a template with the id and dates filled in. The id is lowercase words joined by hyphens.
2. Edit every file in the new folder and replace each `REPLACE ME`. `recipe.yaml` has a comment on every field, and editors with `yaml-language-server` (VS Code with the YAML extension) autocomplete and check it.
3. Tags must be ids that already exist in `taxonomy/`. To add a new AI application, connector, model or role, add it to that file in the same PR.
4. Set `updated` to now (UTC, e.g. `2026-12-01T15:00:00Z`) and `lastVerified` to the day you last ran it end to end.
5. Run `npm run validate` and fix any errors, then open a PR.

**Rules the schema can't express (validate.mjs enforces them):** the folder name equals `id`; the type matches the payload (`prompt` type means a `prompt` payload, every other type means a `file` payload); each listed variable appears in the prompt as `[NAME]`; a `featured` surface must also be in `destinations`; related recipes exist; files exist and downloads are 50 MB or smaller.

**Never rename an `id`**, whether a recipe's or a tag's. Recipe ids are URLs, and tag ids are stored in recipes. To rename something people see, change its `label`. To retire a tag, set `deprecated: true`.

## Commands

```shell
npm ci
npm run validate          # errors fail, warnings print
npm run build             # dist/recipes.json for every surface
npm run build:kitchen     # MCP Kitchen recipes only
```
