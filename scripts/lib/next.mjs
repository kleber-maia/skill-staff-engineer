import { acceptanceIsCurrent } from "./acceptance.mjs";
import { isGuided, modeOf } from "./autonomy.mjs";
// The single source of "what now". Commands, status, and hooks all ask this
// module, so the lifecycle order lives in code instead of in the agent's memory.
import { resourceReport, CLEANUP_GUIDANCE } from "./resources.mjs";
import { readContext } from "../commands/context.mjs";
import { stagedFiles } from "./git.mjs";
import { laneOf, laneOverflow, sameFingerprint, sourceFingerprint } from "./lanes.mjs";
import { batchFingerprint, readReceipt, receiptMatches } from "./receipt.mjs";
import { requiredReview, reviewIsCurrent } from "./review.mjs";
import { reproIsCurrent } from "../commands/repro.mjs";
import { hasBaseProof } from "./repro.mjs";
import { hasPendingToolkitSave } from "./maintenance.mjs";
import { CLI, PHASES, STATUSES, sessionConcernFiles } from "./session.mjs";
import { skillPath } from "./skills.mjs";

const QUOTE = `--approval-quote "<the operator's exact words>"`;

// Returns { step, waitFor: "agent" | "operator", command, skills, guidance }.
// quick: skip the receipt fingerprint (hooks run on every prompt).
export function nextStep(options) {
  const next = workflowStep(options);
  if (["await-feedback", "handoff", "ship", "await-approval", "resume-save", "sync", "deploy"].includes(next.step)
      && resourceReport(options.cwd, options.session).pending.length) {
    return step("cleanup", { command: `${CLI} resources list`, guidance: `Preserve proof before releasing the preview. ${CLEANUP_GUIDANCE}` });
  }
  return next;
}

function workflowStep({ cwd, config, session, quick = false }) {
  if (!config) return step("install", { guidance: "The toolkit is not installed. Follow the install skill." });
  if (session?.autonomy?.paused) return step("paused", { waitFor: "operator", guidance: "Work is paused. Wait for the operator, then record autonomy resume --instruction with their words." });
  if (hasPendingToolkitSave(cwd)) return step("resume-toolkit-save", { command: `${CLI} save-toolkit`, guidance: "Finish the pending toolkit save and delivery before opening product work." });
  if (session?.status === "delivered") return step("deploy", { command: `${CLI} deploy`, guidance: "Verify deployment of the delivered revision before reporting completion." });
  if (session?.shipping && session.status === STATUSES.OPEN) return step("resume-save", { command: `${CLI} ship`, guidance: "A save was interrupted. Resume the recorded operation; it never creates a second commit. If the batch changed, ship explains how to return to review." });
  const open = session && !session.cleared && session.status === STATUSES.OPEN ? session : null;
  if (!open) {
    if (session?.status === STATUSES.SAVED) return step("sync", { command: `${CLI} ship --sync-only`, guidance: "The last concern is saved but not sent to the shared copy yet." });
    return step("begin", {
      command: `${CLI} begin "<short concern>" --lane <trivial|standard|large>`,
      guidance: [
        session?.releaseOffer ? "The last task is complete. If the operator clearly said yes to its release question, follow .agents/skills/staff-engineer/release.md instead of opening a product concern. Otherwise continue with the new request; never repeat the release question or wait for its answer." : "",
        "Pick the lane from the request:",
        `- trivial: an obvious, low-risk change (copy, a style tweak, a one-line fix) within ${config.rules.lanes.trivial.maxSourceFiles} source files and ${config.rules.lanes.trivial.maxAddedLines} added lines, no data or security impact. Review depth follows risk; approval points follow delegation.`,
        "- standard: anything else of normal size.",
        "- large: more than two areas, new data shapes, or more than a day of work.",
        "When unsure, choose standard. The lane can change later with the lane command.",
        "When the operator reports something broken, add --bug: the fix must be proven by a test that fails on the original code.",
        `Only for product changes the operator asked for. Installing, updating, or configuring the toolkit is maintenance: use install, update, config, or save-toolkit, never a concern.`,
      ].join("\n"),
    });
  }

  const lane = laneOf(open);
  const guided = isGuided(open);
  if (!open.brief) {
    return lane === "trivial" || !guided
      ? step("brief", { command: briefCommand(), guidance: "Record a one-line brief straight from the request; interview only if something is genuinely ambiguous." })
      : step("brief", { command: briefCommand(), skills: ["grill-me"], guidance: "Inspect read-only, interview the operator with grill-me (at most three questions per round, each with a recommendation; never re-ask an earlier decision), then record the agreed brief with each settled decision." });
  }
  if (lane === "large" && !open.plan) {
    return step("plan", { command: `${CLI} plan <path to the agreed plan>`, skills: ["spec-and-plan"], guidance: guided ? "Write the spec and plan, get the operator's agreement in plain language, then record the plan." : "Derive the spec and plan from the request and repository. Record assumptions; ask only for material decisions that cannot be inferred. Record the plan and continue." });
  }

  if (open.phase === PHASES.IMPLEMENTATION) {
    const overflow = laneOverflow(cwd, config, open);
    if (overflow) return step("lane", { command: `${CLI} lane standard`, guidance: overflow });
    if (open.kind === "bug" && !hasBaseProof(open.repro)) {
      return step("repro", {
        command: `${CLI} repro "<command that runs the reproducing test>" --expect-failure "<specific bug diagnostic>"`,
        guidance: "Bug fix: first write a test that shows the reported bug, and run repro before fixing. It must fail on the original code for the bug's reason. Then fix it and run repro again with the same --expect-failure until it passes. Declare changed test drivers with --support-file; budget build and runtime with --timeout-ms. Baselines use independent repositories, never Git worktrees. Only when a test truly cannot show the bug, use repro --waiver \"reason\".",
      });
    }
    if (lane !== "trivial" && !contextIsCurrent(cwd, open)) {
      return step("context", { command: `${CLI} context <planned files...>`, guidance: "Build and read the task-context packet before editing. Rerun it when the scope or imports grow." });
    }
    return step("build", {
      command: `${CLI} preview`,
      skills: lane === "trivial" ? [] : readContext(cwd)?.phases?.build ?? ["solid"],
      guidance: [
        "Implement the smallest working version, exercise the affected behavior, and inspect actual UI evidence where applicable. Use a build or a relevant existing check when needed to establish that it works.",
        "Show concrete evidence before investing in new regression coverage, simplification, code review, or full-suite checks. Those belong to merge preparation after acceptance in every lane.",
        guided ? "Then run preview, share the verified evidence, ask for the operator's approval, and stop. Do not prepare for merging until they accept." : "Then run preview and record acceptance evidence yourself: the operator delegated this checkpoint. Keep the evidence available in the progress update and continue to merge preparation.",
      ].join("\n"),
    });
  }

  if (open.phase === PHASES.AWAITING_FEEDBACK) {
    if (!guided) return step("acceptance", { command: `${CLI} acceptance <evidence.json>`, guidance: "Exercise every criterion and inspect the working result. Record passed evidence for every criterion and visual artifacts; failures need revise and fixes, missing capabilities need a concrete blocker. Do not substitute user feedback for verification." });
    return step("await-feedback", {
      waitFor: "operator",
      command: `${CLI} finalize ${QUOTE}`,
      guidance: [
        "Stop and wait for the operator's reply.",
        `Clear acceptance ("looks good"${open.presentedSource ? ', "ship it"' : ""}): run finalize with their words.`,
        open.presentedSource ? "This legacy preview also approved saving while the entire batch stays exactly as presented." : "Feature acceptance unlocks merge preparation; approval to save follows the final handoff.",
        `A change request, question, or partial praise: run ${CLI} revise and keep building.`,
      ].filter(Boolean).join("\n"),
    });
  }

  // Finalizing.
  if (!guided && !quick && !acceptanceIsCurrent(cwd, config, open)) return step("revise", { command: `${CLI} revise`, guidance: "The result changed or agent evidence is missing. Refresh the preview and acceptance evidence before finishing." });
  const staged = stagedFiles(cwd);
  // Compatibility for a preview approved before the separate preparation checkpoint.
  if (guided && lane === "trivial" && open.presentedSource && open.acceptance) {
    if (!sameFingerprint(open.presentedSource, sourceFingerprint(cwd, config, open))) {
      return step("revise", { command: `${CLI} revise`, guidance: "The source changed after the operator approved it. Return to the preview so they see the final version." });
    }
    if (quick) return step("finish", { guidance: `Stage the whole concern, run ${CLI} lifecycle and ${CLI} verify --mode full, then ship. Run ${CLI} next for the exact step.` });
    if (needsReview(cwd, config, open)) return reviewStep("minimum");
    if (open.kind === "bug" && !reproIsCurrent(cwd, config, open)) return reproStep();
    if (!staged.length || !receiptMatches(readReceipt(cwd, "full"), cwd, config, "staged")) {
      return step("check", { command: `${CLI} lifecycle && ${CLI} verify --mode full`, guidance: "Stage the entire concern, then run lifecycle and the full check once." });
    }
    return step("ship", { command: `${CLI} ship "<imperative message>"`, guidance: "The operator already approved this exact version at the preview. Save it and tell them it is saved, in plain language." });
  }
  if (quick) return step("finish", { skills: ["code-review", "handoff"], guidance: `Simplify the accepted implementation, add meaningful tests and affected docs, review the prepared code, stage everything, run lifecycle and verify --mode full once, then handoff. Run ${CLI} next for the exact step.` });
  if (needsReview(cwd, config, open)) return reviewStep(requiredReview(cwd, config, open).level, Boolean(open.review));
  if (open.kind === "bug" && !reproIsCurrent(cwd, config, open)) return reproStep();
  const receipt = readReceipt(cwd, "full");
  if (!staged.length || !receiptMatches(receipt, cwd, config, "staged")) {
    return step("finish", {
      command: `${CLI} lifecycle && ${CLI} verify --mode full`,
      guidance: [
        "Stage the entire prepared concern, run lifecycle and fix every finding, then verify the final batch once, including required CI checks before merging.",
        `If fixes change code after the review, run ${CLI} review again for the delta. If they change anything the operator can see, run ${CLI} revise and preview again.`,
      ].join("\n"),
    });
  }
  if (open.handoff?.receiptAt !== receipt.at || open.handoff?.batch !== batchFingerprint(cwd, "working", sessionConcernFiles(open, cwd)).digest) {
    return step("handoff", { command: `${CLI} handoff`, skills: ["handoff"], guidance: modeOf(open) === "autonomous" ? "Record the final handoff as a summary and continue to ship without asking for approval." : "Run handoff, finish the draft in the operator's language, send it, and stop." });
  }
  if (modeOf(open) === "autonomous") return step("ship", { command: `${CLI} ship "<imperative message>"`, guidance: "The operator selected autonomous delivery. Ship the verified batch, confirm delivery, and complete any configured deployment. Never fabricate an approval quote." });
  return step("await-approval", {
    waitFor: "operator",
    command: `${CLI} ship "<imperative message>" ${QUOTE}`,
    guidance: `Stop and wait. Only an explicit approval to save ("ship it") after the handoff counts. "Hold" or questions: keep reviewing. Visible changes: run ${CLI} revise.`,
  });
}

export function renderNext(next) {
  return [
    `Next: ${next.step}${next.waitFor === "operator" ? " (wait for the operator)" : ""}`,
    next.command ? `${next.waitFor === "operator" ? "When they reply" : "Run"}: ${next.command}` : "",
    next.skillPaths.length ? `Read: ${next.skillPaths.join(", ")}` : "",
    next.guidance,
  ].filter(Boolean).join("\n");
}

function needsReview(cwd, config, session) {
  return Boolean(requiredReview(cwd, config, session).level) && !reviewIsCurrent(cwd, config, session);
}

function reproStep() {
  return step("repro", { command: `${CLI} repro "<the same test command>" --expect-failure "<the same bug diagnostic>"`, guidance: "The code changed since the last passing reproduction (or it has not passed yet). Run repro again: it must still fail on the original code and pass now." });
}

function reviewStep(level, delta = false) {
  return step("review", {
    command: `${CLI} review`,
    skills: ["simplify", "solid", "code-review"],
    guidance: [
      delta ? "Code changed after the last review: review only the delta the packet shows." : "Prepare for merging: simplify the accepted implementation without changing behavior, add meaningful regression tests, and update affected docs. Then review the prepared code at the required level.",
      `Expected level: ${level}. The review command prints the packet and who reviews it. Act on the findings, then record them with review done.`,
    ].join("\n"),
  });
}

function step(name, { waitFor = "agent", command = null, skills = [], guidance = "" } = {}) {
  return { step: name, waitFor, command, skills, skillPaths: skills.map((name) => skillPath(name)), guidance };
}

function briefCommand() {
  return `${CLI} brief --outcome "..." --accept "..." [--accept "..."] [--non-goal "..."] [--surface "..."] [--decision "Topic: choice"] [--check "<n>: page <path> contains <text>"]`;
}

function contextIsCurrent(cwd, session) {
  const packet = readContext(cwd);
  return Boolean(packet?.at && (!session.startedAt || packet.at >= session.startedAt));
}
