export function clalitQueue(cities, state, attempts, since) {
  // Share each run between the two package groups, even after a partial outage.
  const queues = ["cl1", "cl2"].map(key => cities
    .filter(city => !since || !(state[city]?.[key]?.time >= since))
    .map(city => ({ city, key, tries: 0,
      last: attempts[city]?.[key] || state[city]?.[key]?.time || "" }))
    .sort((a, b) => a.last.localeCompare(b.last)));
  queues.sort((a, b) => (a[0]?.last ?? "~").localeCompare(b[0]?.last ?? "~"));
  const jobs = [];
  for (let i = 0; i < Math.max(...queues.map(q => q.length)); i++) {
    for (const q of queues) if (q[i]) jobs.push(q[i]);
  }
  return jobs;
}
