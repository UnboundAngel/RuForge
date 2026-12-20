// WebKitGTK remote inspector client. With WEBKIT_INSPECTOR_HTTP_SERVER=host:port set, WebKitGTK serves
// a target list over HTTP and the Web Inspector protocol over a WebSocket per page. No WebDriver needed.

const TARGET = /<div class="targetname">([^<]*)<\/div><div class="targeturl">([^<]*)<\/div>.*?\/socket\/(\d+)\/(\d+)\/WebPage/g;

/** Each inspectable webview as { name, url, path }; [] while the server is not up yet. */
export async function listTargets(server) {
  let html;
  try {
    const res = await fetch(`http://${server}/`, { signal: AbortSignal.timeout(2000) });
    html = await res.text();
  } catch {
    return [];
  }
  const out = [];
  for (const m of html.matchAll(TARGET)) {
    out.push({ name: m[1], url: m[2].replaceAll('&amp;', '&'), path: `/socket/${m[3]}/${m[4]}/WebPage` });
  }
  return out;
}

/**
 * One page connection. The socket speaks to the page's target multiplexer, so every command is
 * wrapped in Target.sendMessageToTarget for the "page" target it announces on connect.
 */
export async function connectPage(server, path, timeoutMs = 8000) {
  const ws = new WebSocket(`ws://${server}${path}`);
  const pending = new Map();
  let outer = 0;
  let inner = 0;
  let targetId = null;
  let closed = false;
  const listeners = new Set();
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no page target on ${path}`)), timeoutMs);
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Target.targetCreated' && m.params.targetInfo.type === 'page') {
        targetId = m.params.targetInfo.targetId;
        clearTimeout(timer);
        resolve();
      } else if (m.method === 'Target.dispatchMessageFromTarget') {
        const reply = JSON.parse(m.params.message);
        if (reply.method) for (const fn of listeners) fn(reply);
        const done = pending.get(reply.id);
        if (done) {
          pending.delete(reply.id);
          done(reply);
        }
      }
    };
    ws.onerror = () => reject(new Error(`inspector socket ${path} failed`));
  });
  ws.onclose = () => {
    closed = true;
    for (const done of pending.values()) done({ error: { message: 'inspector socket closed' } });
    pending.clear();
  };
  await ready;

  function send(method, params = {}, ms = 15000) {
    if (closed) return Promise.reject(new Error('inspector socket closed'));
    const id = ++inner;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} timed out`));
      }, ms);
      pending.set(id, (reply) => {
        clearTimeout(timer);
        if (reply.error) reject(new Error(reply.error.message));
        else resolve(reply.result);
      });
      ws.send(JSON.stringify({ id: ++outer, method: 'Target.sendMessageToTarget', params: { targetId, message: JSON.stringify({ id, method, params }) } }));
    });
  }

  function unwrap(r) {
    if (r.wasThrown) {
      const obj = r.result;
      throw new Error(obj.description ?? obj.value ?? 'page threw');
    }
    return r.result.value;
  }

  /** Same contract as Playwright's evaluate of a source string in shot.mjs: promises are awaited, the value comes back as JSON. */
  async function evaluate(src) {
    const r = await send('Runtime.evaluate', { expression: src, emulateUserGesture: true, objectGroup: 'smoke' });
    if (r.wasThrown) return unwrap(r);
    if (r.result.type === 'object' && r.result.className === 'Promise') {
      return unwrap(await send('Runtime.awaitPromise', { promiseObjectId: r.result.objectId, returnByValue: true }));
    }
    if (r.result.type === 'undefined') return undefined;
    // Re-read by value: objects come back as handles from the first call.
    if (r.result.objectId) {
      const v = await send('Runtime.callFunctionOn', { objectId: r.result.objectId, functionDeclaration: 'function () { return this; }', returnByValue: true });
      return unwrap(v);
    }
    return r.result.value;
  }

  return {
    evaluate,
    send,
    /** Protocol events (no id), e.g. Timeline.eventRecorded; returns the unsubscribe. */
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    get closed() {
      return closed;
    },
    close: () => ws.close(),
  };
}
