# Staff Engineer for AI Agents

Staff Engineer gives your coding agent a workflow for building, checking, and
delivering changes. On UI work, your agent uses the working feature, inspects
how it looks, and shows you what it checked before asking you to approve it.

Works with Claude Code, Codex, Cursor, and other coding agents that read project
instructions. Requires Git and Node.js 20 or later. The toolkit has zero npm
dependencies.

## Get started

Open your project in your coding agent and send this message.

> Install https://github.com/kleber-maia/skill-staff-engineer into this project.

Your agent installs the latest stable release and confirms how to start your
project and run its checks. Try it on a real task once setup is done.

> Make the Orders filters usable on mobile. Keep my filters and scroll position
> when I open an order and go back.

## What it adds to UI work

- **Fits your product.** The agent checks the existing screen before editing and
  uses your components, typography, spacing, and colors. It pays attention to
  loading, empty, and error states, along with keyboard focus and reduced motion
  where relevant. On web projects, the toolkit can flag issues such as blocking
  browser dialogs and hard-coded colors that bypass the theme.
- **Tests what people actually do.** The agent opens the working preview, walks
  the affected flow, and checks the smallest and largest supported screen sizes.
  For Orders, it applies a filter, opens an order, and checks that the list
  returns to the same place with the filter still applied.
- **Gives you something to review.** The handoff explains what worked, what
  screen sizes were checked, and what evidence you can inspect. Say “Leave the
  preview open” if you want to try it locally. By default the agent shares
  evidence and closes the preview it started.

[See the UI quality checklist.](skills/staff-engineer/references/ui-quality.md)

## Choose when to check in

| Mode | What to expect |
| --- | --- |
| **Final approval** · default | The agent verifies the result, reviews the change, and runs project checks. You approve once, when it’s ready to ship. |
| **Guided** | Say “Walk me through this one” to review a working preview and approve again before shipping. |
| **Through delivery** | Say “Ship when ready” to delegate delivery and any configured deployment to the approved destination. |

Say “Hold” to pause, or “Ask before shipping” to restore the final checkpoint.
Say “Remember this” to keep a preference for future tasks.

## What gets checked

The agent records what success looks like before building. For a bug fix, it
proves the bug on the original code and runs the same check again after the fix.
Before shipping, it reviews the change at a depth that fits the risk and runs
your project’s configured checks. Once authorized, it commits the verified
change and confirms delivery to the intended Git branch if a remote is
configured. Project decisions and known issues carry forward to later tasks.

## Setup and reference

- [Manual installation](AGENTS.md#install-steps) and [updates and removal](AGENTS.md#upgrading-removing)
- [How the workflow and checks work](docs/lifecycle.md)
- [FAQ](docs/faq.md) and [configuration options](schemas/config.schema.json)
- [Published releases](https://github.com/kleber-maia/skill-staff-engineer/releases) and [changelog](CHANGELOG.md)

<details>
<summary>Optional Claude Code plugin</summary>

The plugin adds slash commands, review subagents, and hooks. Run these in your
terminal, then use `/staff-engineer:install` in Claude Code with your project open.

```bash
claude plugin marketplace add kleber-maia/skill-staff-engineer
claude plugin install staff-engineer@staff-engineer
```

</details>

[MIT License](LICENSE)
