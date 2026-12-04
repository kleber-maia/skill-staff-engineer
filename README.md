# Staff Engineer for AI Agents

![Staff Engineer for AI Agents hero](docs/hero.png)

Give your coding agent the playbook of a great engineering team.

## Why use Staff Engineer?

Staff Engineer teaches your agent to think and work like a seasoned software
engineer. It brings proven practices in requirements and planning, software
architecture, maintainable code design, UX and accessibility, debugging and
regression testing, code review, security and data safety, documentation, and
release engineering.

Your agent uses that judgment to keep a small fix focused, give a risky change
a deeper review, and show you what works before it ships. You describe the
outcome you want. Your agent takes care of the engineering.

## Get started

Open your project in Claude Code, Codex, Kimi, Pi, OpenCode, Cursor, or another
coding agent that reads project instructions. Tell it:

> Install https://github.com/kleber-maia/skill-staff-engineer into this project.

The agent previews the install, sets up the latest stable release, and detects
how your project starts and runs its checks. It asks about any missing setup
details and your preferred approval mode, then records the answers. The agent
runs every toolkit command.
The toolkit works across languages and frameworks and requires Git and Node.js
20+ with zero npm dependencies.

## Choose when to check in

| Mode | When you weigh in |
| --- | --- |
| **Final approval** (default) | Approve once after the agent has verified and reviewed the finished change. |
| **Guided** | Review and accept the working preview, then approve the finished change before it ships. |
| **Through delivery** | Authorize the agent to finish and deliver to the agreed destination, including any configured deployment. It checks in for material decisions or blockers that need you. |

The agent tells you the active mode at the start of each task. Say “Walk me
through this one,” “Ask before shipping,” or “Ship when ready” to change it.
“Hold” pauses the work and “Continue” resumes it. Say “Remember this” to keep
a preference for future tasks on that checkout. Saved choices survive upgrades.

## From request to delivery

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/lifecycle-dark.svg">
  <img alt="The toolkit tells the agent what to do next. The agent defines, builds, verifies, reviews, and delivers the change. Guided asks you to accept the preview and approve shipping. Final approval asks only about shipping. Through delivery proceeds as authorized. The agent saves decisions and known issues and recalls them when you bring the next request. You can also opt in to a release." src="docs/lifecycle-light.svg" width="594">
</picture>

### What the agent handles

- **Scope and planning.** Reads project conventions, past decisions, and known
  issues. Writes down the outcome and how to verify it, plans larger changes,
  and asks only about decisions that materially affect the work.
- **Bug proof and regression tests.** Reproduces a bug on the original code in
  an isolated copy and confirms the same test passes with the fix. Adds focused
  coverage where the change needs it.
- **Working previews and cleanup.** Exercises the affected behavior and inspects UI
  changes at relevant screen sizes and states. It checks that changes fit your
  design system and tests accessibility where relevant. The agent shares evidence
  you can review and closes the servers, apps, and other resources it started.
  Say “Leave the preview open” to try it locally.
- **Review and project checks.** Simplifies the change, updates affected docs,
  and reviews code at a depth that matches the risk. The staged gate checks for
  issues such as debug output, loose types, weak tests, protected-file changes,
  and violations of configured architecture rules. The agent runs your project's
  checks, including any required CI, and reruns checks affected by later changes.
  Prose-only edits get lightweight documentation checks.
- **Data and secrets.** Uses disposable test data, keeps credentials out of
  commits and reports, and asks for explicit approval before touching live data
  in ways that change it or taking destructive actions.
- **Handoff and delivery.** Explains what changed, what passed, and any remaining
  issues in plain language. Once authorized, it commits one focused change,
  keeps unrelated edits out, and confirms the push when there is a remote. If
  the push fails, it retries the same commit. For configured deployments, it
  confirms the delivered revision is live and runs smoke checks.
- **Optional releases.** After confirmed delivery and any configured deployment,
  the agent offers the project's release process once. If you say yes, it handles
  versioning, release notes, checks, and publication according to the project's
  playbook and approval requirements.
- **Project memory.** Resumes where work left off and brings relevant settled
  decisions and known issues into later tasks. Those decisions and issues travel
  with the repo. Preferences, verification evidence, and task history stay local.
  Every tenth save, the agent shares a short progress insight.
- **Toolkit updates.** Checks for a newer published stable release before starting
  work, at most daily by default, and saves a clean upgrade on its own. Updates
  preserve project-specific edits outside toolkit-managed files and blocks.

## Setup and reference

- [Manual installation, updates, and removal](AGENTS.md)
- [Workflow, review levels, and delivery](docs/lifecycle.md)
- [FAQ](docs/faq.md) · [Configuration](schemas/config.schema.json) · [CLI guarantees and limits](docs/design.md#trust-boundary)
- [Published releases](https://github.com/kleber-maia/skill-staff-engineer/releases) · [Changelog](CHANGELOG.md)

<details>
<summary>Optional Claude Code plugin</summary>

The plugin adds slash commands, review subagents, and hooks that surface the
next step, check approval quotes against recorded messages, and block
recognized dangerous commands and writes to protected files.

```bash
claude plugin marketplace add kleber-maia/skill-staff-engineer
claude plugin install staff-engineer@staff-engineer
```

Inside your project, run `/staff-engineer:install`.

</details>

[MIT License](LICENSE)
