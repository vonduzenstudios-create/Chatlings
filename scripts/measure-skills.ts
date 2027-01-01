import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { EVENTS } from '../src/engine/sim/events';
import { Sim } from '../src/engine/sim/sim';
import { EVENT_SKILLS, SKILLS, type Skill, type SkilledEvent } from '../src/shared';

/**
 * Plays an event over and over with a few skilled people among beginners, and counts how often one of them wins.
 *
 *   node --import tsx scripts/measure-skills.ts race --level=999 --crowd=60 --rounds=40
 *
 * --heroes=12     how many of the crowd are skilled (1)
 * --skills=Running,Toughness   which skills they have (all), or --skills=main for only those that the event is about
 * Without an event it goes through all of them. "x a fair share" is 1 when skill makes no difference, and
 * "ahead of" is the part of the others that they leave behind on average, 50% when it makes none.
 */
const args = process.argv.slice(2);
const flag = (name: string, or: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? or;
const ids = args.filter((a) => !a.startsWith('--'));
const level = Number(flag('level', '999')), crowd = Number(flag('crowd', '60')), rounds = Number(flag('rounds', '40')), heroes = Number(flag('heroes', '1'));
const some = flag('skills', 'all');
const skillsFor = (id: string) => (some === 'all' ? SKILLS : some === 'main' ? Object.keys(EVENT_SKILLS[id as SkilledEvent]) : some.split(',')) as Skill[];

interface Round { won: number; team: number; ahead: number; seconds: number }

function play(id: string, seed: number): Round {
  const sim = new Sim({ residents: 0, seed });
  const { command } = EVENTS.find((e) => e.id === id)!;
  const say = (i: number, what: string) => sim.hear({ userId: `v${i}`, name: `V${i}`, color: null, command: what as 'birth' });
  for (let i = 0; i < crowd; i++) say(i, 'birth');
  // Spread over those who enter, so that nobody gains from being early.
  const skilled = new Set(Array.from({ length: heroes }, (_, i) => Math.floor((i * crowd) / heroes + seed * 7) % crowd));
  for (const i of skilled) for (const s of skillsFor(id)) sim.characters[i].skills[s] = level;
  const places = new Map<number, number>(), spied = sim as unknown as { award(c: { id: number }, place: number, ...more: unknown[]): string; payTeam(event: string, team: string, winners: { id: number }[], ...more: unknown[]): void };
  const { award, payTeam } = spied;
  let team = 0;
  spied.award = function (c, place, ...more) { places.set(c.id, place); return award.call(this, c, place, ...more); };
  spied.payTeam = function (event, name, winners, ...more) { team = winners.length; for (const c of winners) places.set(c.id, 1); payTeam.call(this, event, name, winners, ...more); };
  sim.schedule.bringForward(id, sim.time + 1);
  sim.tick(2);
  for (let i = 0; i < crowd; i++) say(i, command.slice(1));
  while (!sim.schedule.live) sim.tick(1);
  const from = sim.time;
  while (sim.schedule.live && sim.time - from < 480) sim.tick(0.5);
  let won = 0, ahead = 0;
  for (const i of skilled) {
    const place = places.get(i) ?? crowd;
    if (place === 1) won++;
    ahead += [...Array(crowd).keys()].filter((o) => !skilled.has(o) && (places.get(o) ?? crowd) > place).length / Math.max(1, crowd - heroes) / heroes;
  }
  return { won, team, ahead, seconds: sim.time - from };
}

if (process.send) {
  process.on('message', ([id, seed]: [string, number]) => process.send!([id, play(id, seed)]));
} else {
  const events = ids.length ? ids : EVENTS.map((e) => e.id), todo = events.flatMap((id) => Array.from({ length: rounds }, (_, i): [string, number] => [id, i + 1]));
  const done = new Map<string, Round[]>(events.map((id) => [id, []]));
  for (let k = 0; k < Math.min(availableParallelism(), todo.length); k++) {
    const worker = fork(process.argv[1], args, { execArgv: ['--import', 'tsx'] });
    const next = () => { const job = todo.shift(); if (job) worker.send(job); else worker.disconnect(); };
    worker.on('message', ([id, round]: [string, Round]) => {
      const list = done.get(id)!;
      if (list.push(round) === rounds) report(id, list);
      next();
    });
    next();
  }
}

function report(id: string, list: Round[]) {
  const mean = (of: (r: Round) => number) => list.reduce((n, r) => n + of(r), 0) / list.length;
  const won = mean((r) => r.won), fair = mean((r) => ((r.team || 1) * heroes) / crowd);
  console.log(`${id.padEnd(10)} level ${level}, ${heroes} of ${crowd}: won ${(heroes > 1 && !list[0].team ? won * 100 : (won * 100) / heroes).toFixed(0).padStart(3)}%, ${(won / fair).toFixed(2).padStart(5)} x a fair share, ahead of ${(mean((r) => r.ahead) * 100).toFixed(0)}%, ${mean((r) => r.seconds).toFixed(0)} s`);
}
