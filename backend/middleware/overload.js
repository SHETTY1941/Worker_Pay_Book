// Keeps the server responsive when more work arrives than it can handle.
// Instead of slowing every request down until all of them time out (and the host
// restarts the server), extra requests get a quick "503 busy, try again" answer,
// which the app retries automatically after a short wait.
const { monitorEventLoopDelay } = require('perf_hooks');

// Main guard: how many requests are worked on at once. Beyond it, extra requests get "busy" at once,
// so the admitted ones finish quickly instead of everything slowing down together.
const MAX_IN_FLIGHT = Number(process.env.MAX_IN_FLIGHT_REQUESTS) || 100;
// Last resort: if the server has been frozen for this long, it refuses new work until it recovers.
const MAX_LAG_MS = Number(process.env.MAX_EVENT_LOOP_LAG_MS) || 1000;

const lag = monitorEventLoopDelay({ resolution: 20 });
lag.enable();
let overloaded = false;
setInterval(() => {
  overloaded = lag.mean / 1e6 > MAX_LAG_MS;
  lag.reset();
}, 500).unref();

let inFlight = 0;

function busy(res) {
  res.set('Retry-After', '2');
  return res.status(503).json({ success: false, code: 'SERVER_BUSY', message: 'The server is busy. Please try again in a moment.' });
}

/** Use on /api. The health check is always answered, so the host never restarts a busy but healthy server. */
function shedLoad(req, res, next) {
  if (req.path === '/health') return next();
  if (overloaded || inFlight >= MAX_IN_FLIGHT) return busy(res);
  inFlight += 1;
  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      inFlight -= 1;
    }
  };
  res.on('finish', release);
  res.on('close', release);
  next();
}

/** Heavy work (Excel export): at most `max` at a time, and one per account. */
function limitConcurrency(max) {
  const running = new Set();
  return (req, res, next) => {
    const who = String(req.user?._id || req.ip);
    if (running.has(who)) {
      return res.status(429).json({ success: false, code: 'ALREADY_RUNNING', message: 'Your previous download is still being prepared. Please wait.' });
    }
    if (running.size >= max) return busy(res);
    running.add(who);
    let done = false;
    const release = () => {
      if (!done) {
        done = true;
        running.delete(who);
      }
    };
    res.on('finish', release);
    res.on('close', release);
    next();
  };
}

module.exports = { shedLoad, limitConcurrency, stats: () => ({ inFlight, overloaded }) };
