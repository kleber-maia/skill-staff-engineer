import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

import { readJson } from "../lib/fs-safe.mjs";
import { INTERNAL_SKILLS, OWNED_MARKER, SKILLS_DIR, skillPath } from "../lib/skills.mjs";
import { cleanup, commitAll, git, installInto, makeTempDir, makeTempRepo, REPO_ROOT, runCli, writeFiles } from "../lib/test-helpers.mjs";

function sessionPath(dir) {
  return join(dir, ".git", "staff-engineer", "session.json");
}

async function installedProject() {
  const dir = makeTempRepo({ files: { "README.md": "# demo\n" } });
  await installInto(dir);
  commitAll(dir, "install toolkit");
  return dir;
}

function toolkitRepository(version) {
  const parent = makeTempDir("staff-engineer-source-");
  const dir = join(parent, "toolkit");
  cpSync(REPO_ROOT, dir, {
    recursive: true,
    filter(source) {
      const rel = relative(REPO_ROOT, source);
      return ![".git", "node_modules"].includes(rel.split(/[\\/]/)[0]);
    },
  });
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const plugin = JSON.parse(readFileSync(join(dir, ".claude-plugin", "plugin.json"), "utf8"));
  writeFiles(dir, {
    "package.json": `${JSON.stringify({ ...pkg, version }, null, 2)}\n`,
    ".claude-plugin/plugin.json": `${JSON.stringify({ ...plugin, version }, null, 2)}\n`,
  });
  git(dir, "init", "--quiet", "--initial-branch=main");
  git(dir, "config", "user.email", "test@example.com");
  git(dir, "config", "user.name", "Test");
  git(dir, "config", "commit.gpgsign", "false");
  commitAll(dir, `toolkit ${version}`);
  git(dir, "tag", `v${version}`);
  return { parent, dir };
}

function releaseServices(version = "9.9.9") {
  return { latestRelease: async () => ({ tag: `v${version}`, version }) };
}

test("updating retires managed public guides, keeps project skills, and saves the migration", async () => {
  const dir = await installedProject();
  try {
    const manifestPath = ".staff-engineer/skills.json";
    const { skills } = readJson(join(dir, manifestPath));
    const foreign = `${SKILLS_DIR}/solid/SKILL.md`;
    const foreignText = "# The project's own SOLID skill\n";
    const owned = INTERNAL_SKILLS.filter((name) => name !== "solid");
    writeFiles(dir, {
      [manifestPath]: JSON.stringify({ version: "0.13.0", skills }),
      ".staff-engineer/VERSION": "0.13.0\n",
      [foreign]: foreignText,
      ...Object.fromEntries(owned.flatMap((name) => [
        [`${SKILLS_DIR}/${name}/${OWNED_MARKER}`, "0.13.0\n"],
        [`${SKILLS_DIR}/${name}/SKILL.md`, `# Old ${name} instructions\n`],
      ])),
    });
    commitAll(dir, "Simulate a legacy install with a project-owned skill");

    const dryRun = await runCli(["update", "--from", REPO_ROOT, "--dry-run", "--json"], { cwd: dir });
    assert.equal(dryRun.code, 0, dryRun.stderr);
    assert.deepEqual(dryRun.json.data.actions.filter(({ kind }) => kind === "remove").map(({ path }) => path), owned.map((name) => `${SKILLS_DIR}/${name}`));
    assert.equal(git(dir, "status", "--short"), "");

    const result = await runCli(["update", "--from", REPO_ROOT, "--json"], { cwd: dir });
    assert.equal(result.code, 0, result.stderr);
    assert.ok(result.json.data.saved.commit);
    assert.equal(git(dir, "status", "--short"), "");
    assert.equal(readFileSync(join(dir, foreign), "utf8"), foreignText);
    const manifest = readJson(join(dir, manifestPath));
    const backups = join(dir, ".staff-engineer/backups");
    for (const name of INTERNAL_SKILLS) {
      assert.ok(manifest.skills.includes(name), "older updaters read skills to stage the deletions");
      assert.ok(existsSync(join(dir, skillPath(name))));
    }
    for (const name of owned) {
      const old = `${SKILLS_DIR}/${name}/SKILL.md`;
      assert.ok(!existsSync(join(dir, old)));
      const stamp = readdirSync(backups).find((entry) => existsSync(join(backups, entry, old)));
      assert.ok(stamp, `${old} was backed up`);
      assert.equal(readFileSync(join(backups, stamp, old), "utf8"), `# Old ${name} instructions\n`);
    }
    const doctor = await runCli(["doctor", "--json"], { cwd: dir });
    assert.equal(doctor.json.data.checks.find(({ name }) => name === "skills")?.status, "ok");
    writeFiles(dir, { [foreign]: "# Updated project guidance\n" });
    assert.equal((await runCli(["save-toolkit", "--json"], { cwd: dir })).json.data.saved, null);
    assert.match(git(dir, "status", "--short"), /\.agents\/skills\/solid\/SKILL\.md/);
  } finally {
    cleanup(dir);
  }
});

test("default updates install the published tag, ignore unreleased commits, and never downgrade", async () => {
  const dir = await installedProject();
  const source = toolkitRepository("9.8.0");
  try {
    const releasedCommit = git(source.dir, "rev-parse", "HEAD");
    writeFiles(source.dir, { "package.json": `${JSON.stringify({ ...readJson(join(source.dir, "package.json")), version: "9.9.0" }, null, 2)}\n` });
    commitAll(source.dir, "unreleased work on main");
    const manifestPath = join(dir, ".staff-engineer", "install.json");
    const manifest = readJson(manifestPath);
    writeFiles(dir, { ".staff-engineer/install.json": `${JSON.stringify({ ...manifest, source: { dir: null, url: pathToFileURL(source.dir).href } }, null, 2)}\n` });
    commitAll(dir, "record release repository");

    let result = await runCli(["update", "--json"], { cwd: dir, services: releaseServices("9.8.0") });
    assert.equal(result.code, 0, result.stderr || result.stdout);
    assert.equal(result.json.data.version, "9.8.0");
    assert.equal(result.json.data.release, "v9.8.0");
    assert.equal(readJson(manifestPath).source.commit, releasedCommit);
    const installed = readFileSync(manifestPath, "utf8");
    for (const services of [releaseServices("9.8.0"), releaseServices("0.1.0"), { latestRelease: async () => null }]) {
      result = await runCli(["update", "--json"], { cwd: dir, services });
      assert.equal(result.code, 0, result.stderr || result.stdout);
      assert.equal(result.json.data.updated, false);
      assert.equal(readFileSync(manifestPath, "utf8"), installed);
      assert.equal(git(dir, "status", "--short"), "");
    }
  } finally {
    cleanup(dir);
    cleanup(source.parent);
  }
});

test("a mismatched release tag is rejected before installation", async () => {
  const dir = await installedProject();
  const source = toolkitRepository("9.8.0");
  try {
    git(source.dir, "tag", "v9.9.0");
    const manifestPath = join(dir, ".staff-engineer", "install.json");
    const manifest = readJson(manifestPath);
    writeFiles(dir, { ".staff-engineer/install.json": `${JSON.stringify({ ...manifest, source: { dir: null, url: pathToFileURL(source.dir).href } }, null, 2)}\n` });
    commitAll(dir, "record release repository");
    const before = readFileSync(join(dir, ".staff-engineer", "VERSION"), "utf8");
    const result = await runCli(["update", "--json"], { cwd: dir, services: releaseServices("9.9.0") });
    assert.equal(result.code, 2, result.stderr || result.stdout);
    assert.match(result.json.operator, /release tag does not match/i);
    assert.equal(readFileSync(join(dir, ".staff-engineer", "VERSION"), "utf8"), before);
    assert.equal(git(dir, "status", "--short"), "");
  } finally {
    cleanup(dir);
    cleanup(source.parent);
  }
});

test("begin checks for updates before it creates the session, then current versions start normally", async () => {
  const dir = await installedProject();
  let checked = false;
  try {
    let result = await runCli(["begin", "Ordered start", "--json"], {
      cwd: dir,
      services: {
        updateToolkit: async () => {
          assert.equal(existsSync(sessionPath(dir)), false, "the updater runs before session creation");
          checked = true;
          return { data: { updated: false } };
        },
      },
    });
    assert.equal(result.code, 0, result.stderr || result.stdout);
    assert.equal(checked, true);
    assert.equal(existsSync(sessionPath(dir)), true);

    result = await runCli(["abort", "--json"], { cwd: dir });
    assert.equal(result.code, 0);
    result = await runCli(["begin", "Current toolkit starts", "--json"], { cwd: dir });
    assert.equal(result.code, 0, result.stderr || result.stdout);
    assert.equal(result.json.data.concern, "Current toolkit starts");
  } finally {
    cleanup(dir);
  }
});

test("an upgrade over unsaved toolkit edits opens no session and requires a fresh begin", async () => {
  const dir = await installedProject();
  const stale = toolkitRepository("0.1.0");
  const latest = toolkitRepository("9.9.9");
  try {
    const manifestPath = join(dir, ".staff-engineer", "install.json");
    const manifest = readJson(manifestPath);
    writeFiles(dir, {
      ".staff-engineer/install.json": `${JSON.stringify({ ...manifest, source: { dir: stale.dir, url: pathToFileURL(latest.dir).href } }, null, 2)}\n`,
    });

    let result = await runCli(["begin", "Use fresh workflow", "--json"], { cwd: dir, services: releaseServices() });
    assert.equal(result.code, 1, result.stderr || result.stdout);
    assert.match(result.json.operator, /updated to version 9\.9\.9/i);
    assert.equal(result.json.data.sessionOpened, false);
    assert.equal(result.json.data.restartRequired, true);
    assert.equal(existsSync(sessionPath(dir)), false);
    assert.equal(readFileSync(join(dir, ".staff-engineer", "VERSION"), "utf8").trim(), "9.9.9");
    assert.equal(readJson(manifestPath).source.url, pathToFileURL(latest.dir).href, "recorded URL wins over the stale local directory");

    const restarted = spawnSync(process.execPath, [join(dir, ".staff-engineer", "cli.mjs"), "begin", "Use fresh workflow", "--json"], { cwd: dir, encoding: "utf8", windowsHide: true });
    assert.equal(restarted.status, 0, restarted.stderr || restarted.stdout);
    assert.equal(JSON.parse(restarted.stdout).data.concern, "Use fresh workflow");
  } finally {
    cleanup(dir);
    cleanup(stale.parent);
    cleanup(latest.parent);
  }
});

test("an upstream lookup failure fails closed and leaves no session", async () => {
  const dir = await installedProject();
  try {
    const manifestPath = join(dir, ".staff-engineer", "install.json");
    const manifest = readJson(manifestPath);
    writeFiles(dir, {
      ".staff-engineer/install.json": `${JSON.stringify({ ...manifest, source: { dir: REPO_ROOT, url: pathToFileURL(join(dir, "missing-upstream.git")).href } }, null, 2)}\n`,
    });
    const before = readFileSync(join(dir, ".staff-engineer", "VERSION"), "utf8");
    await runCli(["settings", "set", "updates.offline", "fail"], { cwd: dir });
    const result = await runCli(["begin", "Cannot start offline", "--json"], { cwd: dir, services: releaseServices() });
    assert.equal(result.code, 2);
    assert.match(result.json.operator, /could not check its upstream repository/i);
    assert.equal(result.json.data.sessionOpened, false);
    assert.equal(existsSync(sessionPath(dir)), false);
    assert.equal(readFileSync(join(dir, ".staff-engineer", "VERSION"), "utf8"), before);
  } finally {
    cleanup(dir);
  }
});

test("explicit update --from a local path still works and is idempotent", async () => {
  const dir = await installedProject();
  const latest = toolkitRepository("8.8.8");
  try {
    let result = await runCli(["update", "--from", latest.dir, "--json"], { cwd: dir });
    assert.equal(result.code, 0, result.stderr || result.stdout);
    assert.equal(result.json.data.updated, true);
    assert.equal(readFileSync(join(dir, ".staff-engineer", "VERSION"), "utf8").trim(), "8.8.8");

    result = await runCli(["update", "--from", latest.dir, "--json"], { cwd: dir });
    assert.equal(result.code, 0, result.stderr || result.stdout);
    assert.equal(result.json.data.updated, false);
  } finally {
    cleanup(dir);
    cleanup(latest.parent);
  }
});

test("update checks do not run during an open concern or later lifecycle commands", async () => {
  const dir = await installedProject();
  let checks = 0;
  const services = {
    updateToolkit: async () => {
      checks += 1;
      return { data: { updated: false } };
    },
  };
  try {
    let result = await runCli(["begin", "One check only", "--json"], { cwd: dir, services });
    assert.equal(result.code, 0);
    result = await runCli(["brief", "--outcome", "Keep checks at the start.", "--accept", "Observe one lookup", "--json"], { cwd: dir, services });
    assert.equal(result.code, 0);
    result = await runCli(["status", "--json"], { cwd: dir, services });
    assert.equal(result.code, 0);
    result = await runCli(["begin", "Do not update mid-concern", "--json"], { cwd: dir, services });
    assert.equal(result.code, 1);
    assert.equal(checks, 1, "a second begin during active work refuses before checking upstream");
  } finally {
    cleanup(dir);
  }
});

test("a pinned revision is installed reproducibly and its resolved commit is recorded", async () => {
  const dir = await installedProject();
  const source = toolkitRepository("7.7.1");
  try {
    const pinned = git(source.dir, "rev-parse", "HEAD");
    const pkg = JSON.parse(readFileSync(join(source.dir, "package.json"), "utf8"));
    const plugin = JSON.parse(readFileSync(join(source.dir, ".claude-plugin", "plugin.json"), "utf8"));
    writeFiles(source.dir, {
      "package.json": `${JSON.stringify({ ...pkg, version: "7.7.2" }, null, 2)}\n`,
      ".claude-plugin/plugin.json": `${JSON.stringify({ ...plugin, version: "7.7.2" }, null, 2)}\n`,
    });
    commitAll(source.dir, "toolkit 7.7.2");

    const manifestPath = join(dir, ".staff-engineer", "install.json");
    const manifest = readJson(manifestPath);
    const configPath = join(dir, ".staff-engineer", "config.json");
    const config = readJson(configPath);
    config.updates.revision = pinned;
    writeFiles(dir, {
      ".staff-engineer/install.json": `${JSON.stringify({ ...manifest, source: { dir: null, url: pathToFileURL(source.dir).href, commit: manifest.source.commit } }, null, 2)}\n`,
      ".staff-engineer/config.json": `${JSON.stringify(config, null, 2)}\n`,
    });

    let result = await runCli(["begin", "Use pinned toolkit", "--json"], { cwd: dir, services: {} });
    assert.equal(result.code, 1, result.stderr || result.stdout);
    assert.equal(readFileSync(join(dir, ".staff-engineer", "VERSION"), "utf8").trim(), "7.7.1");
    assert.equal(readJson(manifestPath).source.commit, pinned);
    assert.equal(readJson(configPath).updates.revision, pinned, "the pin survives installation");

    result = await runCli(["begin", "Use pinned toolkit", "--json"], { cwd: dir, services: {} });
    assert.equal(result.code, 0, result.stderr || result.stdout);
  } finally {
    cleanup(dir);
    cleanup(source.parent);
  }
});

test("offline allow policy opens work with the installed toolkit", async () => {
  const dir = await installedProject();
  try {
    const manifestPath = join(dir, ".staff-engineer", "install.json");
    const manifest = readJson(manifestPath);
    const configPath = join(dir, ".staff-engineer", "config.json");
    const config = readJson(configPath);
    config.updates.offline = "allow";
    writeFiles(dir, {
      ".staff-engineer/install.json": `${JSON.stringify({ ...manifest, source: { dir: null, url: pathToFileURL(join(dir, "missing-upstream.git")).href } }, null, 2)}\n`,
      ".staff-engineer/config.json": `${JSON.stringify(config, null, 2)}\n`,
    });
    const result = await runCli(["begin", "Work intentionally offline", "--json"], { cwd: dir, services: releaseServices() });
    assert.equal(result.code, 0, result.stderr || result.stdout);
    assert.equal(result.json.data.concern, "Work intentionally offline");
  } finally {
    cleanup(dir);
  }
});

test("failed and timed-out installers restore toolkit-owned destinations", async () => {
  const dir = await installedProject();
  const broken = toolkitRepository("9.8.7");
  const hanging = makeTempDir("staff-engineer-hanging-");
  try {
    const versionPath = join(dir, ".staff-engineer", "VERSION");
    const agentsPath = join(dir, "AGENTS.md");
    const before = { version: readFileSync(versionPath, "utf8"), agents: readFileSync(agentsPath, "utf8") };
    rmSync(join(broken.dir, "rules"), { recursive: true, force: true });
    let result = await runCli(["update", "--from", broken.dir, "--json"], { cwd: dir });
    assert.equal(result.code, 2, result.stderr || result.stdout);
    assert.equal(readFileSync(versionPath, "utf8"), before.version);
    assert.equal(readFileSync(agentsPath, "utf8"), before.agents);

    writeFiles(hanging, { "scripts/cli.mjs": [
      "import { writeFileSync } from 'node:fs';",
      "import { join } from 'node:path';",
      "const args = process.argv.slice(2);",
      "const target = args[args.indexOf('--target') + 1];",
      "writeFileSync(join(target, '.staff-engineer', 'VERSION'), 'partial-timeout\\n');",
      "setTimeout(() => {}, 10000);",
    ].join("\n") });
    const configPath = join(dir, ".staff-engineer", "config.json");
    const config = readJson(configPath);
    config.updates.timeoutMs = 1000;
    writeFiles(dir, { ".staff-engineer/config.json": `${JSON.stringify(config, null, 2)}\n` });
    const expectedConfig = readFileSync(configPath, "utf8");
    result = await runCli(["update", "--from", hanging, "--json"], { cwd: dir });
    assert.equal(result.code, 2, result.stderr || result.stdout);
    assert.equal(readFileSync(versionPath, "utf8"), before.version);
    assert.equal(readFileSync(configPath, "utf8"), expectedConfig);
  } finally {
    cleanup(dir);
    cleanup(broken.parent);
    cleanup(hanging);
  }
});

test("a clean upgrade is saved as its own change and the refreshed toolkit opens the session", async () => {
  const latest = toolkitRepository("9.9.9");
  const dir = makeTempRepo({ files: { "README.md": "# demo\n" } });
  try {
    await installInto(dir);
    const manifestPath = join(dir, ".staff-engineer", "install.json");
    const manifest = readJson(manifestPath);
    writeFiles(dir, { ".staff-engineer/install.json": `${JSON.stringify({ ...manifest, source: { dir: null, url: pathToFileURL(latest.dir).href } }, null, 2)}\n` });
    commitAll(dir, "install toolkit");

    const result = await runCli(["begin", "Use fresh workflow", "--lane", "trivial", "--json"], { cwd: dir, services: releaseServices() });
    assert.equal(result.code, 0, result.stderr || result.stdout);
    assert.equal(result.json.data.concern, "Use fresh workflow");
    assert.equal(result.json.data.lane, "trivial");
    assert.equal(result.json.data.toolkitUpgrade.version, "9.9.9");
    assert.match(git(dir, "log", "-1", "--format=%B"), /Upgrade the staff-engineer toolkit to 9\.9\.9[\s\S]*Toolkit-Upgrade: .* -> 9\.9\.9/);
    assert.equal(git(dir, "status", "--short"), "", "the upgrade commit leaves nothing pending");
    assert.equal(readJson(sessionPath(dir)).baseCommit, git(dir, "rev-parse", "HEAD"), "the session starts after the upgrade commit");
  } finally {
    cleanup(dir);
    cleanup(latest.parent);
  }
});

test("upstream checks are throttled by the local check interval", async () => {
  const dir = await installedProject();
  let checks = 0;
  const services = { updateToolkit: async () => { checks += 1; return { data: { updated: false } }; } };
  try {
    await runCli(["begin", "First concern here"], { cwd: dir, services });
    await runCli(["abort"], { cwd: dir, services });
    await runCli(["begin", "Second concern here"], { cwd: dir, services });
    await runCli(["abort"], { cwd: dir, services });
    assert.equal(checks, 1, "the default interval skips a second check the same day");
    await runCli(["settings", "set", "updates.checkEveryHours", "0"], { cwd: dir });
    await runCli(["begin", "Third concern here"], { cwd: dir, services });
    assert.equal(checks, 2, "an interval of zero checks every time");
  } finally {
    cleanup(dir);
  }
});

test("toolkit maintenance saves itself and never runs inside a concern", async () => {
  const latest = toolkitRepository("7.7.7");
  const dir = makeTempRepo({ files: { "README.md": "# demo\n", "src/app.mjs": "export const a = 1;\n" } });
  try {
    await installInto(dir);
    await runCli(["config", "set", "gates.test", "null"], { cwd: dir });
    writeFiles(dir, { "src/app.mjs": "export const a = 2;\n" });
    let result = await runCli(["save-toolkit", "--json"], { cwd: dir });
    assert.equal(result.code, 0, result.stderr || result.stdout);
    assert.match(git(dir, "show", "--name-only", "--format=%s", "HEAD"), /Set up the staff-engineer toolkit[\s\S]*\.staff-engineer\/config\.json/);
    assert.match(git(dir, "status", "--short"), /src\/app\.mjs/, "product files are never swept into a toolkit save");
    assert.equal((await runCli(["save-toolkit", "--json"], { cwd: dir })).json.data.saved, null);

    git(dir, "checkout", "--", "src/app.mjs");
    await runCli(["begin", "Some product change", "--json"], { cwd: dir, services: { updateToolkit: async () => ({ data: { updated: false } }) } });
    assert.equal((await runCli(["update", "--from", latest.dir, "--json"], { cwd: dir })).code, 1, "no upgrade in the middle of a concern");
    assert.equal((await runCli(["save-toolkit", "--json"], { cwd: dir })).code, 1);
    await runCli(["abort"], { cwd: dir });

    result = await runCli(["update", "--from", latest.dir, "--json"], { cwd: dir });
    assert.equal(result.code, 0, result.stderr || result.stdout);
    assert.ok(result.json.data.saved?.commit, "a manual update commits itself");
    assert.match(git(dir, "log", "-1", "--format=%B"), /Upgrade the staff-engineer toolkit to 7\.7\.7[\s\S]*Toolkit-Upgrade/);
    assert.equal(git(dir, "status", "--short"), "");
  } finally {
    cleanup(dir);
    cleanup(latest.parent);
  }
});
