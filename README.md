# Pluralsight MCP Cookbook

Recipes, skills, and agents for the **Pluralsight MCP Server**. Connect your AI assistant to Pluralsight to search the learning library, build personalized learning plans, manage learning channels and team analytics, and get platform support without leaving your editor.

The [Pluralsight MCP Server](https://mcp.pluralsight.com/mcp) exposes tools to search courses, labs, paths, and assessments; find specific tutorial clips; check your learning activity; search Help Center docs; create and manage channels; and, for leaders, query team analytics. This cookbook shows how to use them, from copy-and-paste recipes to full agent workflows.

## Quick start

### Claude Code

```shell
/plugin marketplace add pluralsight/pluralsight-mcp-cookbook
/plugin install pluralsight@pluralsight
```

### VS Code (GitHub Copilot)

Add to your settings, then install **pluralsight** from the Extensions view (`@agentPlugins`):

```json
"chat.plugins.marketplaces": ["pluralsight/pluralsight-mcp-cookbook"]
```

Installing the plugin configures the MCP server, three skills, and a learning-advisor agent. Authenticate with your Pluralsight account on first use. Full instructions (including MCP-only setup without the plugin): [docs/installation.md](docs/installation.md).

### Try it

```text
What have I been learning on Pluralsight recently?
```

```text
Find me an intermediate course on Terraform.
```

```text
/pluralsight:learning-plan become a Kubernetes administrator in 3 months
```

## What's in this repo

| | |
| --- | --- |
| [`plugins/pluralsight/`](plugins/pluralsight/README.md) | The installable plugin: MCP server config, skills, and agents |
| [`recipes/`](recipes/README.md) | Copy-and-run recipes (prompts and one skill), tagged by level, role, AI app, and connector, and the site that lists them |
| [`docs/`](docs/installation.md) | Installation and contributor guides |

## MCP server tools

Read-only tools:

| Tool | What it does |
| --- | --- |
| `search_pluralsight_library` | Find courses, labs, learning paths, Skill IQ assessments, and practice exams, with level and sort filters |
| `query_pluralsight_clip_index` | Semantic search over video clips, with a short summary of each clip when one exists |
| `query_pluralsight_help_center_index` | Search official Help Center articles (account, billing, platform) |
| `get_user_content_activity` | Fetch your last 3 interactions across all Pluralsight content types |
| `list_channels` | List your learning channels (learning paths) with their ids and your role in each |
| `get_channel_details` | Get one channel's ordered content list, including titles and content types |
| `analytics_explore` | Leaders: discover which team analytics queries exist and which filters and fields each supports |
| `analytics_execute` | Leaders: run a team analytics query and get the rows back (capped at 200) |

Tools that write:

| Tool | What it does |
| --- | --- |
| `create_channel` | Create a learning path (channel) from content ids returned by search; leaders can turn on analytics |
| `update_channel` | Change a channel's title or description, add content to the end of it, or (leaders) turn on analytics |
| `assign_team_to_channel` | Leaders: give your team viewer access to a channel and email them instructions |
| `submit_user_feedback` | Send structured feedback about the MCP server to Pluralsight |

Leader tools return an error for people who don't manage a team. 

## Preview the recipes site

To see the recipes site on your machine, you need [Node.js](https://nodejs.org) 20 or later and Python 3.

```shell
npm ci
npm run build
python3 -m http.server 8000 -d dist
```

Then open <http://localhost:8000>. Stop the server with `Ctrl+C`.

- Serve it as above. Opening `dist/index.html` straight from your files won't work, because the page loads its recipes over HTTP.
- After you change a recipe or the site, stop the server, run `npm run build` again, and restart it. The build recreates `dist/`.
- `npm run validate` checks everything (recipes, code and the build) without starting a server.

## Contributing

We welcome new recipes, skills, and agents — see [CONTRIBUTING.md](CONTRIBUTING.md). Skills follow the open [Agent Skills specification](https://agentskills.io/specification.md); [`learning-plan`](plugins/pluralsight/skills/learning-plan/SKILL.md) is the reference implementation.

## Feedback

The fastest way to reach the team building the MCP server is through the server itself: ask your assistant to *"send feedback about the Pluralsight MCP server"*. For issues with this cookbook, open a GitHub issue.

## License

[MIT](LICENSE)

## Privacy Policy
[Pluralsight Privacy Policy](https://legal.pluralsight.com/policies?name=privacy-notice)