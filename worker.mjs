import net from "node:net";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { browser } from "./collect.mjs";
import { cities, keys, read, save, ingest } from "./state.mjs";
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
    const queue = Object.keys(cities)
      .filter((c) => !process.env.EPI_CITY || process.env.EPI_CITY === c)
      .flatMap((city) => keys.map((key) => ({ city, key, tries: 0 })));
    if (!queue.length) throw Error("Unknown city");
    for (const job of queue) {
      const { city, key, tries } = job;
      try {
        const d = await b.query(city, key);
        ingest(state, city, key, d);
        console.log("refreshed", city, key, d.time, d.results.length);
      } catch (e) {
        console.error("unavailable", city, key, e.message.slice(0, 110));
        if (state[city]?.[key]) state[city][key].failed = true;
        if (tries < 1) queue.push({ city, key, tries: tries + 1 });
      }
      save(state);
      await wait(2600);
    }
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
