#!/usr/bin/env node
// Release helper for CHANGELOG.md and the app version.
//
//   node scripts/release.mjs prepare <patch|minor|major|X.Y.Z> [--date YYYY-MM-DD]
//       Moves everything under "## [Unreleased]" into a new
//       "## [X.Y.Z] - YYYY-MM-DD" section, updates the compare links at the end
//       of the changelog and sets the version of the desktop app
//       (desktop/package.json and package-lock.json). Prints the new version.
//   node scripts/release.mjs notes <X.Y.Z>
//       Prints the changelog entries of that version (used as release notes).
//   node scripts/release.mjs latest
//       Prints the newest released version in the changelog.
//
// No dependencies, so it runs before `npm ci` and in any workflow step.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHANGELOG = join(ROOT, 'CHANGELOG.md');
const DESKTOP_PKG = join(ROOT, 'desktop', 'package.json');
const LOCKFILE = join(ROOT, 'package-lock.json');
const REPO_URL = 'https://github.com/dendevel/cartella';

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const HEADING = /^## \[([^\]]+)\](?: - (\d{4}-\d{2}-\d{2}))?\s*$/;
const LINK_REF = /^\[[^\]]+\]: \S+\s*$/;

function fail(message) {
  console.error(`release: ${message}`);
  process.exit(1);
}

function compareVersions(a, b) {
  const pa = a.match(SEMVER).slice(1).map(Number);
  const pb = b.match(SEMVER).slice(1).map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

function bump(version, part) {
  const [major, minor, patch] = version.match(SEMVER).slice(1).map(Number);
  if (part === 'major') return `${major + 1}.0.0`;
  if (part === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/**
 * Splits the changelog into the intro, its "## [...]" sections (each with its
 * body lines) and the trailing link reference definitions.
 */
export function parseChangelog(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  while (lines.length && lines.at(-1).trim() === '') lines.pop();

  let end = lines.length;
  while (end > 0 && (LINK_REF.test(lines[end - 1]) || lines[end - 1].trim() === '')) end--;
  const links = lines.slice(end).filter((l) => LINK_REF.test(l));

  const intro = [];
  const sections = [];
  for (const line of lines.slice(0, end)) {
    const m = line.match(HEADING);
    if (m) sections.push({ name: m[1], date: m[2] ?? null, body: [] });
    else if (sections.length) sections.at(-1).body.push(line);
    else intro.push(line);
  }
  return { intro, sections, links };
}

function trimBlank(lines) {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].trim() === '') start++;
  while (end > start && lines[end - 1].trim() === '') end--;
  return lines.slice(start, end);
}

export function renderChangelog({ intro, sections, links }) {
  const out = [...trimBlank(intro), ''];
  for (const s of sections) {
    out.push(s.date ? `## [${s.name}] - ${s.date}` : `## [${s.name}]`, '');
    const body = trimBlank(s.body);
    if (body.length) out.push(...body, '');
  }
  if (links.length) out.push(...links, '');
  return out.join('\n');
}

function releasedVersions(sections) {
  return sections.map((s) => s.name).filter((n) => SEMVER.test(n));
}

function compareLinks(versions) {
  // versions: newest first
  const links = [`[Unreleased]: ${REPO_URL}/compare/v${versions[0]}...HEAD`];
  versions.forEach((v, i) => {
    const prev = versions[i + 1];
    links.push(
      prev
        ? `[${v}]: ${REPO_URL}/compare/v${prev}...v${v}`
        : `[${v}]: ${REPO_URL}/releases/tag/v${v}`,
    );
  });
  return links;
}

export function prepare(text, target, date) {
  const doc = parseChangelog(text);
  const unreleased = doc.sections.find((s) => s.name === 'Unreleased');
  if (!unreleased) fail('CHANGELOG.md has no "## [Unreleased]" section.');
  if (!unreleased.body.some((l) => /^\s*[-*] /.test(l))) {
    fail('"## [Unreleased]" has no entries, nothing to release.');
  }

  const released = releasedVersions(doc.sections);
  const latest = released[0] ?? '0.0.0';
  let version;
  if (['patch', 'minor', 'major'].includes(target)) version = bump(latest, target);
  else if (SEMVER.test(target)) version = target;
  else fail(`"${target}" is neither patch, minor, major nor a version like 1.2.3.`);
  if (compareVersions(version, latest) <= 0) {
    fail(`${version} is not newer than the latest released version ${latest}.`);
  }

  const index = doc.sections.indexOf(unreleased);
  doc.sections.splice(index, 1,
    { name: 'Unreleased', date: null, body: [] },
    { name: version, date, body: unreleased.body },
  );
  doc.links = compareLinks([version, ...released]);
  return { text: renderChangelog(doc), version };
}

export function notes(text, version) {
  const section = parseChangelog(text).sections.find((s) => s.name === version);
  if (!section) fail(`CHANGELOG.md has no section for ${version}.`);
  return trimBlank(section.body).join('\n');
}

function setDesktopVersion(version) {
  const pkg = JSON.parse(readFileSync(DESKTOP_PKG, 'utf8'));
  pkg.version = version;
  writeFileSync(DESKTOP_PKG, `${JSON.stringify(pkg, null, 2)}\n`);

  const lock = JSON.parse(readFileSync(LOCKFILE, 'utf8'));
  if (lock.packages?.desktop) {
    lock.packages.desktop.version = version;
    writeFileSync(LOCKFILE, `${JSON.stringify(lock, null, 2)}\n`);
  }
}

function main(argv) {
  const [command, arg, ...rest] = argv;
  const text = readFileSync(CHANGELOG, 'utf8');

  if (command === 'prepare') {
    if (!arg) fail('usage: release.mjs prepare <patch|minor|major|X.Y.Z> [--date YYYY-MM-DD]');
    const dateIndex = rest.indexOf('--date');
    const date = dateIndex >= 0 ? rest[dateIndex + 1] : new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) fail(`invalid date "${date}".`);
    const result = prepare(text, arg, date);
    writeFileSync(CHANGELOG, result.text);
    setDesktopVersion(result.version);
    console.log(result.version);
  } else if (command === 'notes') {
    if (!arg) fail('usage: release.mjs notes <X.Y.Z>');
    console.log(notes(text, arg.replace(/^v/, '')));
  } else if (command === 'latest') {
    const latest = releasedVersions(parseChangelog(text).sections)[0];
    if (!latest) fail('CHANGELOG.md has no released version yet.');
    console.log(latest);
  } else {
    fail('usage: release.mjs <prepare|notes|latest> ...');
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2));
}
