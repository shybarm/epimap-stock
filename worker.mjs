import net from "node:net";
import fs from "node:fs";
import { clalitQueue } from "./refresh-order.mjs";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { browser } from "./collect.mjs";
import { cities, keys, read, save, ingest, dir } from "./state.mjs";
// Hold one process lock on this host, released by the OS even after a crash.
const lock = net.createServer((socket) => socket.destroy());
lock.listen({ port: 4194, host: "127.0.0.1", exclusive: true });
try {
  await once(lock, "listening");
} catch (error) {
  if (error.code !== "EADDRINUSE") throw error;
  console.error("EpiMap worker already active");
  process.exit(1);
}
async function cycle() {
  let b;
  try {
    const state = read();
    b = await browser();
    const subset = process.env.EPI_CITIES ? JSON.parse(process.env.EPI_CITIES) : Object.keys(cities);
    const selected = subset.filter(c => Object.hasOwn(cities,c)).filter(
      (c) => !process.env.EPI_CITY || process.env.EPI_CITY === c,
    );
    const file = new URL("clalit-attempts.json", dir);
    const attempts = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
    const run = async (sources, ordered) => {
      const queue = ordered ?? sources
        .flatMap((key) => selected.map((city) => ({ city, key, tries: 0 })))
        .filter(
          ({ city, key }) =>
            !process.env.EPI_SINCE ||
            !(state[city]?.[key]?.time >= process.env.EPI_SINCE),
        );
      // Cover the least recently observed cities first during a recovery.
      if (!ordered && process.env.EPI_SINCE) queue.sort((a,b) =>
        (state[a.city]?.[a.key]?.time || "").localeCompare(state[b.city]?.[b.key]?.time || ""));
      let failures = 0;
      if (!selected.length) throw Error("Unknown city");
      for (const job of queue) {
        const { city, key, tries } = job;
        if (ordered) {
          (attempts[city] ??= {})[key] = new Date().toISOString();
          const temp = new URL("clalit-attempts.tmp", dir);
          fs.writeFileSync(temp, JSON.stringify(attempts));
          fs.renameSync(temp, file);
        }
        try {
          const d = await b.query(city, key);
          ingest(state, city, key, d);
          failures = 0;
          console.log("refreshed", city, key, d.time, d.results.length);
        } catch (e) {
          console.error("unavailable", city, key, e.message.slice(0, 110));
          if (state[city]?.[key]) state[city][key].failed = true;
          failures++;
          if (tries < 1) queue.push({ city, key, tries: tries + 1 });
        }
        save(state);
        if (failures >= 4) break;
        await wait(2600);
      }
    };
    const runClalit = () => run(["cl1", "cl2"],
      clalitQueue(selected, state, attempts, process.env.EPI_SINCE));
    if (process.env.EPI_ONLY === "super") await run(["super"]);
    else if (process.env.EPI_ONLY === "clalit") await runClalit();
    else if (process.env.EPI_ONLY) throw Error("Unknown stock source");
    else await Promise.all([runClalit(), run(["super"])]);
  } finally {
    await b?.close();
  }
}
const interval = 3600000;
try {
  if (process.argv.includes("--scheduled-test")) await wait(5000);
  if (process.argv.includes("--resume")) {
    const prior = read();
    const oldest = Math.min(
      ...Object.keys(cities).flatMap((city) =>
        keys.map((k) => Date.parse(prior[city]?.[k]?.time) || 0),
      ),
    );
    const due = Math.max(0, Math.min(interval, oldest + interval - Date.now()));
    console.log("Next refresh", new Date(Date.now() + due).toISOString());
    await wait(due);
  }
  do {
    const start = Date.now();
    await cycle();
    if (
      process.argv.includes("--once") ||
      process.argv.includes("--scheduled-test")
    )
      break;
    await wait(Math.max(60000, interval - (Date.now() - start)));
  } while (true);
} finally {
  lock.close();
}
