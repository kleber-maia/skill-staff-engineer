export const SKILLS_DIR = ".agents/skills";
export const OWNED_MARKER = ".staff-engineer-owned";
export const INTERNAL_SKILLS = ["grill-me", "simplify", "solid", "ui-quality"];

export function skillPath(name, directory = SKILLS_DIR, internal = INTERNAL_SKILLS.includes(name)) {
  return internal ? `${directory}/staff-engineer/references/${name}.md` : `${directory}/${name}/SKILL.md`;
}
