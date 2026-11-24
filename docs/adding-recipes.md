# Adding Recipes

A recipe is a folder in [`recipes/`](../recipes/README.md): a prompt (or a downloadable skill) plus the tags that make it searchable and filterable. Start from a template.

## Quick path

1. **Create the recipe** from a template. The id is lowercase words joined by hyphens, and it is permanent: it becomes the URL.

   ```shell
   npm ci                                           # once
   npm run new-recipe -- my-recipe-id               # a prompt you paste into an assistant
   npm run new-recipe -- my-recipe-id --skill       # a skill or other file people download
   ```

   This creates `recipes/my-recipe-id/` with the id and dates filled in. (The templates live in [`templates/`](../templates/prompt-recipe/recipe.yaml) if you prefer to copy one by hand.)

2. **Edit every file in the folder** and replace every value marked `REPLACE ME`. `recipe.yaml` has a comment on each field saying what it is and which `taxonomy/` file its values come from.
3. **Run the check** and fix whatever it lists. It fails while any `REPLACE ME` is left:

   ```shell
   npm run validate
   ```

4. **Open a pull request** and fill in the template. See [CONTRIBUTING.md](../CONTRIBUTING.md).

## Rules

- **Run it first.** Run the prompt or skill end to end with the connectors it declares, then set `lastVerified` to that day. Readers rely on it.
- **Tags must exist.** Every role, AI application, connector and model id must be in `taxonomy/`. Add a new one in the same PR.
- **Declare every connector** the recipe needs in `recipe.yaml`. Skills and agents in the plugin are limited to the documented tools in the [README](../README.md#mcp-server-tools).
- **Don't hardcode course titles.** The library changes; tell the assistant to use only content the Pluralsight tools return.
- **Screenshots must be safe to publish.** Use output from a public repo or synthetic data, with no real names, emails, customer data or private repositories.
- **Never rename an id.** Change a `label` in `taxonomy/` instead.
- **Update `updated`** (UTC) whenever readers would see something different.
