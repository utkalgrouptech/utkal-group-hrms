// Slows down password guessing. Wrong passwords are counted per account and
// address, and per address across all accounts, for 15 minutes. Counts are kept
// in memory, so a restart clears them.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_ACCOUNT = 5;
const MAX_PER_ADDRESS = 50;

const failures = new Map(); // key -> { count, until }

const keysFor = (req) => {
  const email = String(req.body?.email || "").trim().toLowerCase().slice(0, 200);
  return [
    { key: `${req.ip}|${email}`, max: MAX_PER_ACCOUNT },
    { key: req.ip, max: MAX_PER_ADDRESS },
  ];
};

const current = (key) => {
  const entry = failures.get(key);
  if (entry && entry.until <= Date.now()) {
    failures.delete(key);
    return null;
  }
  return entry;
};

export const loginLimiter = (req, res, next) => {
  const keys = keysFor(req);
  const blocked = keys
    .map(({ key, max }) => ({ entry: current(key), max }))
    .find(({ entry, max }) => entry && entry.count >= max);

  if (blocked) {
    const minutes = Math.ceil((blocked.entry.until - Date.now()) / 60000);
    return res.status(429).json({
      success: false,
      message: `Too many wrong passwords. Please try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    });
  }

  // Count the attempt before checking the password, so many at once cannot slip
  // through. A correct password takes it off again.
  for (const { key } of keys) {
    const entry = current(key);
    if (entry) entry.count += 1;
    else failures.set(key, { count: 1, until: Date.now() + WINDOW_MS });
  }

  // Forget expired entries so the list cannot grow without end.
  if (failures.size > 5000) [...failures.keys()].forEach(current);

  next();
};

export const clearFailedLogins = (req) => {
  const [account, address] = keysFor(req);
  failures.delete(account.key);

  const entry = current(address.key);
  if (entry) entry.count -= 1;
};
