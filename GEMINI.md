# GEMINI.md — Antigravity (AGY) Workspace Directives

This file supplements [AGENTS.md](./AGENTS.md) without duplicating it to conserve rule-budget tokens.

- **MCP Intelligence**: `gitnexus` is configured as a stdio MCP server in `~/.gemini/config/mcp_config.json`. Prefer GitNexus graph tools for symbol impact and call-flow discovery once application code exists.
- **Skill Discovery**: Project skills live in `.agents/skills/` (tracked by `skills-lock.json`). Activate only the skills relevant to the current task.
- **Subagents & Workflows**: For parallel multi-file analysis or isolated verification, delegate focused read-only tasks to `research` subagents (`flash` / `flash_lite`) so the main context stays clean.
- **Safety**: Never overwrite user-level or existing project configurations without approval; run commands in sandbox first and only elevate when network or home-config access is genuinely required.
