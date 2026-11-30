# Pluralsight Plugin

Connects your AI coding assistant to the [Pluralsight MCP Server](https://mcp.pluralsight.com/mcp) and adds skills and an agent for working with Pluralsight learning content.

Installing this plugin configures the MCP server automatically — see [installation](../../docs/installation.md) for Claude Code and VS Code instructions. On first use you'll be prompted to authenticate with your Pluralsight account.

## What's included

### MCP server tools

Read-only tools:

| Tool | What it does |
| --- | --- |
| `search_pluralsight_library` | Find courses, labs, learning paths, Skill IQ assessments, and practice exams, with level and sort filters |
| `query_pluralsight_content_index` | Semantic search over course clips and tutorial content, filtered to your licensed libraries |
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

Leader tools return an error for people who don't manage a team. Tool names and behavior come from the server, so ask your assistant to list the server's tools if this list looks out of date.

### Skills

Skills trigger automatically when your request matches, or invoke them directly:

| Skill | Invoke | Use for |
| --- | --- | --- |
| [find-learning-content](skills/find-learning-content/SKILL.md) | `/pluralsight:find-learning-content <topic>` | Finding the right course, lab, path, or assessment |
| [learning-plan](skills/learning-plan/SKILL.md) | `/pluralsight:learning-plan <goal>` | Building a personalized, ordered study plan |
| [pluralsight-support](skills/pluralsight-support/SKILL.md) | `/pluralsight:pluralsight-support <question>` | Account, billing, and platform questions |

Skills follow the [Agent Skills specification](https://agentskills.io/specification.md). `learning-plan` bundles a [schedule script](skills/learning-plan/scripts/build_schedule.py) that turns a plan into dated weeks, plus [references](skills/learning-plan/references/plan-design.md) and an [output template](skills/learning-plan/assets/plan-template.md).

### Agents

| Agent | Use for |
| --- | --- |
| [learning-advisor](agents/learning-advisor.md) | Open-ended curriculum design — reviews your activity and builds a milestone-based learning plan toward a goal |

## Try it

After installing, ask things like:

- "Find me an intermediate course on Terraform"
- "/pluralsight:learning-plan become a Kubernetes administrator in 3 months"
- "How do I cancel my Pluralsight subscription?"

For ready-to-run prompts and workflows, see the [recipes](../../recipes/README.md).
