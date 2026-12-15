'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFile} = require('node:child_process');
const {once} = require('node:events');
const {promisify} = require('node:util');
const {Profile} = require('./profiles');

const offsets = Array.from({length: 11}, (_, i) => 32 + 2 * i);
const runFile = promisify(execFile);

// Prepare each case from independently read stock tables and a fresh save folder.
// "stock" disables mods; "sham" exercises the same overlay reader as a trial.
function prepare(root, slot, offset, endpoint) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= 145)
    throw Error('Choose a standard-team player slot (0 through 144)');
  const control = offset === 'stock' || offset === 'sham';
  if (!control && (!offsets.includes(offset) || !['low', 'high'].includes(endpoint)))
    throw Error('Choose an even rating offset from 32 through 52 and a low or high endpoint');

  const privateDir = path.join(root, 'private');
  fs.mkdirSync(privateDir, {recursive: true});
  if (fs.lstatSync(privateDir).isSymbolicLink()) throw Error('Linked private directory');
  const base = fs.mkdtempSync(path.join(privateDir, 'rating-study-'));
  const profile = new Profile(root, offset === 'stock' ? 'original' : 'sandbox', base);
  const [players, teams] = profile.tables();
  const {rows, version} = profile.roster();
  const reference = Buffer.from(players);
  let before, after;
  if (offset === 'sham') {
    profile.change(dir => {
      const db = path.join(dir, 'database');
      fs.mkdirSync(db, {recursive: true});
      fs.writeFileSync(path.join(db, 'xdbplyr.adf'), players);
    });
  } else if (!control) {
    const column = rows.map(row => row.fields[offset / 2]);
    before = rows[slot].fields[offset / 2];
    after = endpoint === 'low' ? Math.min(...column) : Math.max(...column);
    if (before === after) throw Error('That endpoint equals stock. Use the other endpoint.');
    profile.ratingTrial({slot, offset, value: after, version});
    reference.writeUInt16LE(after, rows[slot].offset + offset);
  }
  const [actualPlayers, actualTeams] = profile.tables();
  assert.ok(actualPlayers.equals(reference), 'Unexpected change elsewhere in the player table');
  assert.ok(actualTeams.equals(teams), 'Unexpected team change');
  return {profile, slot, offset, before, after, stockVersion: version};
}

async function measure(trial, referenceHome) {
  const {profile} = trial;
  const child = profile.launch(true, false, {waitAtTitle: true});
  await once(child, 'spawn');
  const exit = once(child, 'exit');
  let exitCode;
  try {
    await runFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
      path.join(__dirname, 'rating-screen.ps1'), '-GameId', String(child.pid),
      '-ProfileHome', profile.home, '-ReferenceHome', referenceHome, '-CloseOnExit'], {timeout: 150000, windowsHide: true});
  } finally {
    const timer = setTimeout(() => child.kill(), 10000);
    try { [exitCode] = await exit; }
    finally { clearTimeout(timer); }
  }
  assert.equal(exitCode, 0, 'Development game exited abnormally');
  const log = fs.readFileSync(path.join(profile.home, 'logs', 'session.log'), 'utf8');
  assert.ok(/D3D11\] back end up/.test(log), 'Missing native renderer');
  assert.ok(!/Failed to resolve|start-up failed|APU FAILED/.test(log), 'Runtime diagnostics failed');
  const marker = trial.offset === 'stock' ? /every mod off/ : /\[MODS\].*xdbplyr\.adf from Studio/i;
  assert.ok(marker.test(log), 'Expected mod state was not confirmed');
  const panel = JSON.parse(fs.readFileSync(path.join(profile.home, 'selection.json'), 'utf8').replace(/^\uFEFF/, ''));
  const [family, given] = profile.roster().rows[trial.slot].names;
  const name = (given + family).toLowerCase().replace(/[^a-z]/g, '');
  assert.ok(panel.home.player.replace(/[^a-z]/g, '') === name, 'Home player differs from the edited slot');
  return panel;
}

async function run() {
  const requested = process.argv.slice(2).map(Number);
  if (requested.some(offset => !offsets.includes(offset)) || new Set(requested).size !== requested.length)
    throw Error('Supply distinct even offsets from 32 through 52, or omit for the full study');
  const root = path.resolve(__dirname, '../../..');
  const slot = 100; // Highlighted home player on the calibrated pickup route.
  const stock = prepare(root, slot, 'stock');
  const reference = await measure(stock, stock.profile.home);
  const results = [];
  const report = path.join(stock.profile.home, 'comparisons.json');
  const {createHash} = require('node:crypto');
  const executable = fs.readFileSync(path.join(root, 'port', 'build-check', 'gamebreaker.exe'));
  fs.writeFileSync(path.join(stock.profile.home, 'study.json'), JSON.stringify({
    slot, offsets: requested.length ? requested : offsets, tablesSHA256: stock.stockVersion,
    executableSHA256: createHash('sha256').update(executable).digest('hex'),
  }, null, 2));
  console.log('Stock panel measured. Private results directory:', stock.profile.home);
  const rows = stock.profile.roster().rows;
  async function compare(offset, endpoint) {
    const trial = prepare(root, slot, offset, endpoint);
    assert.equal(trial.stockVersion, stock.stockVersion, 'Base tables changed during the study');
    const panel = await measure(trial, stock.profile.home);
    assert.ok(panel.teammate.player === reference.teammate.player, 'Unedited teammate differs from stock');
    assert.deepEqual(panel.teammate.bars, reference.teammate.bars, 'Teammate meters differ from stock');
    const changes = {};
    for (const [label, baseline] of Object.entries(reference.home.bars)) {
      const observed = panel.home.bars[label];
      if (observed !== baseline) changes[label] = [baseline, observed];
    }
    if (offset === 'sham' || offset === 'stock') assert.deepEqual(changes, {}, 'Control differs from stock');
    const row = {offset, endpoint, before: trial.before, after: trial.after, changes};
    results.push({...row, profile: path.relative(path.join(root, 'private'), trial.profile.home)});
    fs.writeFileSync(report + '.tmp', JSON.stringify(results, null, 2));
    fs.renameSync(report + '.tmp', report);
    console.log(JSON.stringify(row));
    return changes;
  }
  await compare('sham');
  for (const offset of requested.length ? requested : offsets) {
    const column = rows.map(row => row.fields[offset / 2]);
    const value = column[slot];
    const low = Math.min(...column), high = Math.max(...column);
    const endpoint = value - low >= high - value ? 'low' : 'high';
    let tested = endpoint;
    let changes = await compare(offset, tested);
    if (!Object.keys(changes).length && value !== low && value !== high) {
      tested = endpoint === 'low' ? 'high' : 'low';
      changes = await compare(offset, tested);
    }
    if (Object.keys(changes).length) assert.deepEqual(await compare(offset, tested), changes, 'Repeat differs');
  }
  await compare('stock');
}

if (require.main === module) run().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = {offsets, prepare};
