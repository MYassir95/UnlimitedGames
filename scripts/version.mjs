import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const git = (root, ...args) =>
  execFileSync('git', ['--literal-pathspecs', ...args], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).trim();
const lines = (text) => text.split('\n').filter(Boolean);
const label = ({ major, minor, patch }) => `v${major}.${minor}.${patch}`;

/** This game's version tags in numeric order; other games' tags are ignored. */
function versionTags(root, game, ...filter) {
  const prefix = `${game}-v`;
  return lines(git(root, 'tag', '--list', ...filter))
    .filter((tag) => tag.startsWith(prefix))
    .map((tag) => ({ tag, match: /^(\d+)\.(\d+)\.(\d+)$/.exec(tag.slice(prefix.length)) }))
    .filter(({ match }) => match)
    .map(({ tag, match }) => ({ tag, major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) }))
    .sort((a, b) => a.major - b.major || a.minor - b.minor || a.patch - b.patch);
}

/** Games opt in to versions with a version.json holding their main number. */
function versionedGames(root) {
  return lines(git(root, 'ls-files', 'games'))
    .filter((file) => /^games\/[^/]+\/version\.json$/.test(file))
    .map((file) => {
      const { major } = JSON.parse(readFileSync(path.join(root, file), 'utf8'));
      if (!Number.isInteger(major) || major < 0) throw new Error(`${file} needs a whole number, such as { "major": 0 }.`);
      return { game: file.split('/')[1], major };
    });
}

/** Template files the game loads, found by following relative paths from its own files. */
export function templateFiles(root, game) {
  const isSource = (file) => /\.(m?js|css|html)$/.test(file) && !/\.test\.m?js$/.test(file);
  const queue = lines(git(root, 'ls-files', `games/${game}`)).filter(isSource);
  const found = new Set();
  while (queue.length) {
    const file = queue.pop();
    const source = readFileSync(path.join(root, file), 'utf8');
    for (const [, target] of source.matchAll(/["'`(](\.{1,2}\/[^"'`()\s?#]+)/g)) {
      const resolved = path.posix.join(path.posix.dirname(file), target);
      const absolute = path.join(root, resolved);
      if (!resolved.startsWith('template/') || found.has(resolved)) continue;
      if (!existsSync(absolute) || !statSync(absolute).isFile()) continue;
      found.add(resolved);
      if (isSource(resolved)) queue.push(resolved);
    }
  }
  return [...found].sort();
}

function planGame(root, { game, major }) {
  const current = versionTags(root, game, '--merged', 'HEAD').at(-1);
  if (current) {
    const paths = [`games/${game}`, ...templateFiles(root, game)];
    if (!git(root, 'diff', '--name-only', current.tag, 'HEAD', '--', ...paths)) return { game, version: label(current) };
  }
  // Re-running an old deployment: a later release already includes this commit.
  const [later] = versionTags(root, game, '--contains', 'HEAD');
  if (later) return { game, version: label(later) };

  const latest = versionTags(root, game).at(-1);
  if (latest && major < latest.major) {
    throw new Error(`games/${game}/version.json says ${major}, but ${latest.tag} is already released.`);
  }
  const next = latest?.major === major
    ? { major, minor: latest.minor + 1, patch: 0 }
    : { major, minor: major === 0 ? 1 : 0, patch: 0 };
  const version = label(next);
  return { game, version, release: { game, version, tag: `${game}-${version}`, previousTag: current?.tag ?? null } };
}

/** What each versioned game should show, and which new versions to release once deployed. */
export function planVersions(root) {
  const plans = versionedGames(root).map((game) => planGame(root, game));
  return {
    versions: Object.fromEntries(plans.map(({ game, version }) => [game, version])),
    releases: plans.flatMap(({ release }) => release ?? []),
  };
}

function remoteTags(root) {
  const tags = new Map();
  for (const line of lines(git(root, 'ls-remote', '--tags', 'origin'))) {
    const [commit, ref] = line.split('\t');
    // An annotated tag is followed by a ^{} line holding the commit it points at.
    tags.set(ref.replace('refs/tags/', '').replace('^{}', ''), commit);
  }
  return tags;
}

function isAncestor(root, commit, descendant) {
  try {
    git(root, 'merge-base', '--is-ancestor', commit, descendant);
    return true;
  } catch (error) {
    if (error.status === 1) return false;
    throw error;
  }
}

/** Creates each tag with its GitHub release in one request. Safe to repeat. `command` runs the GitHub CLI; tests replace it. */
export function publishReleases(root, releases, commit, { env = process.env, command = ['gh'] } = {}) {
  const [program, ...prefix] = command;
  const gh = (args, stdio) => execFileSync(program, [...prefix, ...args], { cwd: root, env, stdio });
  for (const { game, version, tag, previousTag } of releases) {
    const tags = remoteTags(root);
    const tagged = tags.get(tag);
    if (tagged && tagged !== commit) {
      if (!isAncestor(root, commit, tagged)) throw new Error(`${tag} already points at ${tagged}, not ${commit}.`);
      console.log(`${tag} was already released from a later commit; nothing to do.`);
      continue;
    }
    if (tagged) {
      try {
        gh(['release', 'view', tag], 'ignore');
        console.log(`${tag} is already released; nothing to do.`);
        continue;
      } catch {
        console.log(`${tag} exists without a release; creating the release.`);
      }
    }
    // With no start tag GitHub compares against the newest release, which may be another game's.
    const notes = previousTag
      ? ['--generate-notes', '--notes-start-tag', previousTag]
      : [...tags.keys()].some((name) => name !== tag)
        ? ['--notes', `First versioned release of ${game}.`]
        : ['--generate-notes'];
    gh(['release', 'create', tag, '--target', commit, '--title', `${game} ${version}`, ...notes], 'inherit');
    console.log(`Released ${tag} at ${commit}.`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  if (process.argv[2] === 'plan') {
    const { versions, releases } = planVersions(root);
    console.log(JSON.stringify({ versions, releases }, null, 2));
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, `versions=${JSON.stringify(versions)}\nreleases=${JSON.stringify(releases)}\n`);
    }
  } else if (process.argv[2] === 'release') {
    publishReleases(root, JSON.parse(process.env.RELEASES), process.env.GITHUB_SHA);
  } else {
    console.error('Usage: node scripts/version.mjs plan|release');
    process.exitCode = 2;
  }
}
