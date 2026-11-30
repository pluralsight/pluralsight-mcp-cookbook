# Adding Agents

Agents are specialized subagents with their own system prompt, tool restrictions, and context. They live in `plugins/pluralsight/agents/<agent-name>.md`.

Use an agent (instead of a skill) when the task is open-ended and research-heavy — the agent iterates in its own context and reports back a finished result. Use a skill when you're encoding a repeatable procedure into the current conversation.

## Format

```markdown
---
name: my-agent-name
description: What the agent does and when to delegate to it. The main assistant uses this to decide when to hand off.
tools: mcp__plugin_pluralsight_pluralsight__inferences___search_pluralsight_library, mcp__pluralsight__inferences___search_pluralsight_library
---

System prompt for the agent. Define:

- Its role and expertise.
- A concrete process (ordered steps naming exact tools).
- Rules and constraints (e.g. "only recommend content that appeared in
  tool results").
- The shape of its final report.
```

### Tool names

The fully-qualified name of an MCP tool depends on **how the server was configured**, so list each tool in both forms (only the matching set resolves at runtime):

| Setup | Prefix |
| --- | --- |
| Plugin install (the normal case) | `mcp__plugin_pluralsight_pluralsight__` |
| Manual `.mcp.json` server named `pluralsight` | `mcp__pluralsight__` |

The available tool names to append to either prefix (the leader and write tools only work for people with the right access):

- `inferences___search_pluralsight_library`
- `inferences___query_pluralsight_content_index`
- `inferences___query_pluralsight_clip_index`
- `inferences___query_pluralsight_help_center_index`
- `inferences___get_user_content_activity`
- `inferences___list_channels`
- `inferences___get_channel_details`
- `inferences___analytics_explore`
- `inferences___analytics_execute`
- `inferences___create_channel`
- `inferences___update_channel`
- `inferences___assign_team_to_channel`
- `inferences___submit_user_feedback`
