#!/usr/bin/env node
// Regenerate both README diagrams with node docs/lifecycle-diagram.mjs.
import { writeFileSync } from "node:fs";

const FLOW = [
  {
    title: "Agent defines the change",
    lines: [
      "Shows the approval mode and recalls decisions and known issues.",
      "Reads project context, sets acceptance criteria, and plans larger work.",
    ],
  },
  {
    title: "Agent builds one focused change",
    lines: ["For bugs, proves the failure first and confirms the fix."],
  },
  {
    title: "Agent verifies the working result",
    lines: [
      "Exercises real behavior and inspects affected visuals.",
      "Gathers evidence for each acceptance criterion.",
    ],
  },
  {
    choices: [
      { mode: "Guided", action: "You accept the preview", operator: true },
      { mode: "Final approval or Through delivery", action: "Agent records acceptance" },
    ],
  },
  {
    title: "Agent prepares the change and hands it off",
    lines: [
      "Simplifies, adds regression tests, updates docs, and reviews.",
      "Runs the staged gate, project checks, and required CI.",
      "Explains what changed and what was verified.",
    ],
  },
  {
    choices: [
      { mode: "Guided or Final approval", action: "You approve shipping", operator: true },
      { mode: "Through delivery", action: "Agent ships as authorized" },
    ],
  },
  {
    title: "Agent delivers and saves project decisions",
    lines: [
      "Commits one change with settled decisions and known issues.",
      "Confirms the push and retries the same commit if needed.",
      "Checks the live revision and runs smoke tests if deployed.",
    ],
  },
  {
    choices: [
      { mode: "Next request", action: "You describe a new change", operator: true },
      { mode: "Optional release", action: "Agent runs it if you opt in", operator: true, optional: true },
    ],
  },
];

const PALETTES = {
  light: {
    card: "#faf9f6",
    border: "#c6c0b7",
    text: "#19232c",
    detail: "#454b52",
    line: "#77716a",
    approval: "#fff0e3",
    approvalBorder: "#ae542a",
    approvalText: "#783515",
  },
  dark: {
    card: "#23262a",
    border: "#5d6269",
    text: "#f2f3f4",
    detail: "#c6c8cc",
    line: "#9399a1",
    approval: "#38271e",
    approvalBorder: "#c47b50",
    approvalText: "#ffd3ad",
  },
};

const MAIN_WIDTH = 552;
const MARGIN = 8;
const LEFT = 34;
const WIDTH = LEFT + MAIN_WIDTH + MARGIN;
const CENTER = LEFT + MAIN_WIDTH / 2;
const ROW_GAP = 20;
const BRANCH_GAP = 20;
const BRANCH_WIDTH = (MAIN_WIDTH - BRANCH_GAP) / 2;

function layout() {
  let y = 34;
  return FLOW.map(row => {
    const boxes = row.choices
      ? row.choices.map((choice, index) => ({
        ...choice,
        x: LEFT + index * (BRANCH_WIDTH + BRANCH_GAP),
        width: BRANCH_WIDTH,
      }))
      : [{ ...row, x: LEFT, width: MAIN_WIDTH }];
    const height = row.choices ? 60 : 41 + row.lines.length * 20;
    const position = { boxes, y, height };
    y += height + ROW_GAP;
    return position;
  });
}

function connect(from, to) {
  const start = from.y + from.height;
  const end = to.y - 1;
  const middle = (start + end) / 2;
  const centers = row => row.boxes.map(({ x, width }) => x + width / 2);
  const starts = centers(from);
  const ends = centers(to);
  const rail = starts.length === 2 ? starts : ends;
  const trunk = rail.length === 2
    ? `<path d="M${rail[0]} ${middle}H${rail[1]}"/>`
    : "";
  const inputs = starts.map(x => `<path d="M${x} ${start}V${middle}"/>`).join("");
  const outputs = ends.map((x, i) => {
    const dash = to.boxes[i].optional ? ' stroke-dasharray="3 3"' : "";
    return `<path d="M${x} ${middle}V${end}"${dash}/>`;
  }).join("");
  const arrows = ends.map(x => `<path d="M${x - 3.5} ${end - 4.5}L${x} ${end}l3.5 -4.5"/>`).join("");
  return `<g>${trunk}${inputs}${outputs}${arrows}</g>`;
}

function drawRow({ boxes, y, height }, p) {
  return boxes.map(({ x, width, title, lines, mode, action, operator, optional }) => {
    const border = operator ? p.approvalBorder : p.border;
    const fill = operator ? p.approval : p.card;
    const text = operator ? p.approvalText : p.text;
    const dash = optional ? ' stroke-dasharray="4 3"' : "";
    const content = mode
      ? `<text y="24" font-size="15" fill="${operator ? text : p.detail}">${escapeText(mode)}</text>
    <text y="46" font-size="18" font-weight="700" fill="${text}">${escapeText(action)}</text>`
      : `<text y="27" font-size="21" font-weight="700" fill="${text}">${escapeText(title)}</text>
    ${lines.map((line, index) => `<text y="${48 + index * 20}" font-size="16" fill="${p.detail}">${escapeText(line)}</text>`).join("\n    ")}`;
    return `
  <g transform="translate(${x} ${y})">
    <rect width="${width}" height="${height}" rx="8" fill="${fill}" stroke="${border}"${dash}/>
    <g transform="translate(${width / 2} 0)" text-anchor="middle">
    ${content}
    </g>
  </g>`;
  }).join("");
}

function render(p) {
  const rows = layout();
  const first = rows[0];
  const last = rows.at(-1);
  const loopStart = last.y + last.height / 2;
  const loopEnd = first.y + first.height / 2;
  const nextRequestEdge = LEFT + BRANCH_WIDTH + 1;
  const releaseEdge = LEFT + BRANCH_WIDTH + BRANCH_GAP;
  const footer = last.y + last.height + 25;
  const height = footer + 10;
  const links = rows.slice(1).map((to, i) => connect(rows[i], to)).join("\n    ");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}" width="${WIDTH}" height="${height}" role="img" aria-labelledby="title desc" font-family="Arial, Helvetica, sans-serif">
  <title id="title">From request to delivery</title>
  <desc id="desc">The toolkit tells the agent what to do next and when to wait. The agent scopes, builds, verifies, reviews, and delivers the change. Guided mode asks you to accept the preview. Guided and Final approval ask you to approve shipping. Through delivery proceeds as authorized. The agent saves project decisions and known issues with the change and recalls them when you bring the next request. You can also opt in to a release after delivery.</desc>
  <text x="${CENTER}" y="21" text-anchor="middle" font-size="16" fill="${p.detail}">The toolkit tells the agent what to do next and when to wait.</text>
  <g fill="none" stroke="${p.line}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    ${links}
    <path d="M${releaseEdge} ${loopStart}H${nextRequestEdge}" stroke-dasharray="3 3"/>
    <path d="M${nextRequestEdge + 4.5} ${loopStart - 3.5}L${nextRequestEdge} ${loopStart}l4.5 3.5"/>
  </g>
  <g fill="none" stroke="${p.approvalBorder}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M${LEFT} ${loopStart}H14V${loopEnd}H${LEFT - 1}"/>
    <path d="M${LEFT - 5.5} ${loopEnd - 3.5}L${LEFT - 1} ${loopEnd}l-4.5 3.5"/>
  </g>${rows.map(row => drawRow(row, p)).join("")}
  <text x="${CENTER}" y="${footer}" text-anchor="middle" font-size="16" fill="${p.detail}">The agent revises and rechecks after feedback or failed checks.</text>
</svg>
`;
}

function escapeText(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

for (const [name, palette] of Object.entries(PALETTES)) {
  writeFileSync(new URL(`./lifecycle-${name}.svg`, import.meta.url), render(palette));
}
