/**
 * 63 curated original / public-domain texts across QUOTES (18), CODE (16),
 * HINGLISH (14), and NUMBERS (12) + 3 PENDING texts (all 80-400 printable ASCII).
 */

export const SEED_TEXTS = [
  // QUOTES (18)
  { mode: 'QUOTES', title: 'Lights Out', body: 'Five red lights hold the entire paddock in silence until the gantry goes dark and every car surges toward turn one.' },
  { mode: 'QUOTES', title: 'Apex Rhythm', body: 'Smooth hands win long races because rushing into a braking zone costs more exit speed down the following straight than it saves.' },
  { mode: 'QUOTES', title: 'Night Circuit', body: 'Under floodlights on a cool asphalt ribbon, precision feels effortless when your eyes read two words ahead of your fingers.' },
  { mode: 'QUOTES', title: 'Calm Cockpit', body: 'Speed is a byproduct of relaxed shoulders and even breathing rather than pounding the keys as hard as you possibly can.' },
  { mode: 'QUOTES', title: 'Slipstream', body: 'Following another driver down the back straight teaches patience until the exact braking marker arrives under the bridge.' },
  { mode: 'QUOTES', title: 'Wet Track', body: 'When grip fades across painted curbs, deliberate inputs keep the chassis balanced while impatient rivals spin off into gravel.' },
  { mode: 'QUOTES', title: 'Qualifying Lap', body: 'One flying lap leaves zero margin for sloppy corrections; clean accuracy carries momentum from sector one straight to the flag.' },
  { mode: 'QUOTES', title: 'Pit Wall Radio', body: 'Race engineers watch the interval trace climb second by second, trimming noise down to the single number that decides position.' },
  { mode: 'QUOTES', title: 'Sector Two', body: 'High-speed sweepers reward commitment and rhythm, linking left and right apexes into a single continuous arc of motion.' },
  { mode: 'QUOTES', title: 'Drafting Line', body: 'Tucking cleanly behind the gearbox cuts drag by twenty percent before pulling out sharply at the end of the long main straight.' },
  { mode: 'QUOTES', title: 'Checkered Flag', body: 'Nothing matters on the timing tower until the final character locks cleanly and the steward seal turns green on the board.' },
  { mode: 'QUOTES', title: 'Tyre Warmup', body: 'Build cadence slowly during the opening words, let your fingers settle onto home row, and accelerate only once rhythm clicks.' },
  { mode: 'QUOTES', title: 'Braking Point', body: 'Late braking looks dramatic from the grandstands, yet smooth early release carries five extra kilometers per hour onto the straight.' },
  { mode: 'QUOTES', title: 'Chicane Entry', body: 'Heavy kerbs unsettle any car that enters sideways, so square off the entry and straighten the wheel before touching throttle.' },
  { mode: 'QUOTES', title: 'Endurance Stint', body: 'Staying above ninety-seven percent accuracy over forty races beats a reckless burst that crashes into stop-on-error walls.' },
  { mode: 'QUOTES', title: 'Telemetry Trace', body: 'Every keystroke leaves a timestamp footprint on the pit wall chart, revealing whether pace came from flow or blind luck.' },
  { mode: 'QUOTES', title: 'Grid Formation', body: 'Eight drivers line up across four rows with engines humming, waiting for the server timestamp that drops the flag at zero.' },
  { mode: 'QUOTES', title: 'Pure Momentum', body: 'Great typists never fight individual letters; they read entire phrases as chords and glide across punctuation without pausing.' },

  // CODE (16)
  { mode: 'CODE', title: 'Clamp Utility', body: 'export function clamp(value, min, max) {\n  if (value < min) return min;\n  if (value > max) return max;\n  return value;\n}' },
  { mode: 'CODE', title: 'Retry Backoff', body: 'async function retry(fn, attempts = 3) {\n  for (let i = 0; i < attempts; i += 1) {\n    try { return await fn(); } catch (err) { if (i === attempts - 1) throw err; }\n  }\n}' },
  { mode: 'CODE', title: 'Binary Search', body: 'function binarySearch(nums, target) {\n  let lo = 0;\n  let hi = nums.length - 1;\n  while (lo <= hi) {\n    const mid = (lo + hi) >> 1;\n    if (nums[mid] === target) return mid;\n    if (nums[mid] < target) lo = mid + 1;\n    else hi = mid - 1;\n  }\n  return -1;\n}' },
  { mode: 'CODE', title: 'Express Guard', body: 'export const requireRole = (roles) => (req, res, next) => {\n  if (!req.user) return res.status(401).json({ ok: false });\n  if (!roles.includes(req.user.role)) return res.status(403).json({ ok: false });\n  return next();\n};' },
  { mode: 'CODE', title: 'Array GroupBy', body: 'const groupBy = (items, keyFn) => items.reduce((acc, item) => {\n  const key = keyFn(item);\n  acc[key] = acc[key] || [];\n  acc[key].push(item);\n  return acc;\n}, {});' },
  { mode: 'CODE', title: 'Debounce Hook', body: 'function debounce(fn, delayMs) {\n  let timer = null;\n  return (...args) => {\n    clearTimeout(timer);\n    timer = setTimeout(() => fn(...args), delayMs);\n  };\n}' },
  { mode: 'CODE', title: 'Ring Buffer', body: 'class RingBuffer {\n  constructor(cap = 32) { this.cap = cap; this.buf = []; }\n  push(val) {\n    this.buf.push(val);\n    if (this.buf.length > this.cap) this.buf.shift();\n  }\n}' },
  { mode: 'CODE', title: 'SQL Leaderboard', body: 'SELECT user_id, MAX(net_wpm) AS best_wpm, AVG(acc) AS mean_acc\nFROM race_results\nWHERE flagged = false AND dnf = false\nGROUP BY user_id\nHAVING COUNT(*) >= 10\nORDER BY best_wpm DESC;' },
  { mode: 'CODE', title: 'Zod Validator', body: 'const loginSchema = z.object({\n  email: z.string().trim().email(),\n  password: z.string().min(8).max(128),\n});\nconst parsed = loginSchema.safeParse(payload);' },
  { mode: 'CODE', title: 'Promise Pool', body: 'async function mapLimit(items, limit, worker) {\n  const queue = [...items];\n  const runners = Array.from({ length: limit }, async () => {\n    while (queue.length) await worker(queue.shift());\n  });\n  await Promise.all(runners);\n}' },
  { mode: 'CODE', title: 'Median Filter', body: 'function median(values) {\n  const sorted = [...values].sort((a, b) => a - b);\n  const mid = Math.floor(sorted.length / 2);\n  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;\n}' },
  { mode: 'CODE', title: 'LRU Eviction', body: 'function touchCache(map, key, value, max = 64) {\n  if (map.has(key)) map.delete(key);\n  map.set(key, value);\n  if (map.size > max) map.delete(map.keys().next().value);\n}' },
  { mode: 'CODE', title: 'Hash Digest', body: 'import crypto from "node:crypto";\nexport function sha256Hex(input) {\n  return crypto.createHash("sha256").update(String(input)).digest("hex");\n}' },
  { mode: 'CODE', title: 'Vector Lerp', body: 'export function lerp(start, end, alpha) {\n  const t = Math.max(0, Math.min(1, alpha));\n  return start + (end - start) * t;\n}' },
  { mode: 'CODE', title: 'Token Bucket', body: 'function takeToken(bucket, now) {\n  const refill = ((now - bucket.ts) / 1000) * bucket.rate;\n  bucket.tokens = Math.min(bucket.cap, bucket.tokens + refill);\n  bucket.ts = now;\n  if (bucket.tokens < 1) return false;\n  bucket.tokens -= 1;\n  return true;\n}' },
  { mode: 'CODE', title: 'Event Emitter', body: 'const listeners = new Map();\nfunction emit(topic, data) {\n  for (const fn of listeners.get(topic) || []) fn(data);\n}\nexport { emit };' },

  // HINGLISH (14)
  { mode: 'HINGLISH', title: 'Final Lap Josh', body: 'Bhai aaj ke final race mein bilkul steady haath rakhna hai warna last corner par pura lap kharab ho jayega yaar.' },
  { mode: 'HINGLISH', title: 'Chai Aur Code', body: 'Subah garam chai pee ke keyboard par baithe hain aur aaj leaderboard ke top five mein apna naam pakka likhna hai.' },
  { mode: 'HINGLISH', title: 'Galti Se Bachaav', body: 'Tez chalne se zyada zaroori hai ki ek bhi galat button na dabe jab timer zero par aaye aur sab lights band ho jayein.' },
  { mode: 'HINGLISH', title: 'Hostel Challenge', body: 'Raat ko do baje hostel ke saare dost ek private room banake speed check kar rahe hain ki kaun sabse fast likhta hai.' },
  { mode: 'HINGLISH', title: 'Dheere Se Shuru', body: 'Pehle teen shabd bilkul aaram se type karo phir jab rhythm pakad mein aa jaye tab full accelerator daba do mere dost.' },
  { mode: 'HINGLISH', title: 'Viva Tayyari', body: 'Kal subah end-term viva hai aur abhi tak server ke saare tests green karne mein lage hue hain bina ek minute waste kiye.' },
  { mode: 'HINGLISH', title: 'Pit Stop Call', body: 'Engineer bol raha hai ki gap sirf aadha second ka hai isliye agle seedhe raste par bilkul rukna mat aur clean finish kar.' },
  { mode: 'HINGLISH', title: 'Keyboard Sound', body: 'Mechanical switch ki halki si aawaz jab ek saath gunjti hai toh lagta hai poora corridor kisi race track par khada hai.' },
  { mode: 'HINGLISH', title: 'Sahi Focus', body: 'Screen ke upar wali line par nazar rakho aur neeche car kitni tez bhaag rahi hai usko dekh kar distract bilkul mat ho.' },
  { mode: 'HINGLISH', title: 'Naya Record', body: 'Aaj personal best todne ka mood hai bas backspace dabane ki naubat na aaye toh aaram se sau ke paar nikal jayenge.' },
  { mode: 'HINGLISH', title: 'Doston Ki Shart', body: 'Jiski accuracy ninety eight percent se neeche gayi usko aaj shaam canteen mein sabke liye samosa aur cold coffee laani padegi.' },
  { mode: 'HINGLISH', title: 'Raat Ka Practice', body: 'Practice track par ghost car ke peeche bhaag kar apni kamzor keys ko sudharna hi asli champion banne ka sabse seedha rasta hai.' },
  { mode: 'HINGLISH', title: 'Steward Nazar', body: 'Stewards har ek millisecond ka hisaab rakhte hain isliye copy paste karne ka khayal bhi dimaag mein mat laana kabhi.' },
  { mode: 'HINGLISH', title: 'Aakhri Seedha', body: 'Bas aakhri das akshar baaki hain apni saans sambhal ke rakho aur seedha finish line ke paar gaadi nikaal le jao.' },

  // NUMBERS (12)
  { mode: 'NUMBERS', title: 'Sector Splits', body: 'Sector 1: 24.819s | Sector 2: 31.045s | Sector 3: 19.662s | Trap Speed: 328.4 km/h | Fuel Load: 104.2 kg.' },
  { mode: 'NUMBERS', title: 'Telemetry Ports', body: 'Node 10.24.88.14:4000 -> RTT 14.2ms | p95=38.9ms | p99=84.5ms | Batch 60/10Hz | Window 2000ms.' },
  { mode: 'NUMBERS', title: 'Grid Numbers', body: '4829 1039 5847 2210 9938 4012 7751 8392 6104 3375 9082 1456 7721 6640 3189 5502 8814 2903.' },
  { mode: 'NUMBERS', title: 'Lap Deltas', body: 'P1 1:18.402 (+0.000) | P2 1:18.619 (+0.217) | P3 1:19.044 (+0.642) | P4 1:19.881 (+1.479).' },
  { mode: 'NUMBERS', title: 'HTTP Statuses', body: 'Codes: 200 OK, 201 Created, 400 Bad Request, 401 Auth, 403 Forbidden, 404 Missing, 409 Conflict, 429 Limit.' },
  { mode: 'NUMBERS', title: 'Engine Revs', body: 'Gear 1: 8,400 RPM | Gear 4: 11,950 RPM | Gear 8: 12,300 RPM | Oil Temp: 114.6 C | Tyre PSI: 23.5.' },
  { mode: 'NUMBERS', title: 'IST Schedule', body: '2026-12-09 00:00:00 +05:30 | Daily reset 00:00 IST | Weekly reset Mon 00:00 IST | TTL 30d (2592000s).' },
  { mode: 'NUMBERS', title: 'Pin Codes', body: '110001 400001 560001 600001 700001 500001 380001 411001 302001 226001 160001 751001 682001 462001.' },
  { mode: 'NUMBERS', title: 'Brake Temps', body: 'FL: 642 C | FR: 658 C | RL: 519 C | RR: 524 C | Balance: 56.5% Front | ERS Deploy: 88.4%.' },
  { mode: 'NUMBERS', title: 'Checksum Hex', body: 'Digest #01: 9f4c-2a18-77e0 | Digest #02: 3b81-d504-6629 | Digest #03: e10a-94c7-118f | OK=100%.' },
  { mode: 'NUMBERS', title: 'Budget Ledger', body: 'Parts: $14,250.00 | Tyres: $3,890.50 | Aero: $28,400.75 | Telemetry: $6,120.25 | Total: $52,661.50.' },
  { mode: 'NUMBERS', title: 'Countdown Sync', body: 'Probe 1: 18ms | Probe 2: 19ms | Probe 3: 17ms | Probe 4: 21ms | Probe 5: 19ms | Offset: +142ms.' },

  // PENDING (3 texts awaiting steward approval)
  { mode: 'QUOTES', status: 'PENDING', title: 'Pending Quote', body: 'Waiting on steward approval before entering the public rotation across evening matchmaking lobbies.' },
  { mode: 'CODE', status: 'PENDING', title: 'Pending Snippet', body: 'const sum = (xs) => xs.reduce((acc, x) => acc + x, 0);\nexport const avg = (xs) => (xs.length ? sum(xs) / xs.length : 0);' },
  { mode: 'HINGLISH', status: 'PENDING', title: 'Pending Hinglish', body: 'Stewards ke review ke baad yeh naya track sabhi racers ke liye public lobby mein khul jayega jaldi hi.' },
];
