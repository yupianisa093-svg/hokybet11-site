const json = (value, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" }
  });

const html = (value, status = 200) =>
  new Response(value, {
    status,
    headers: { "content-type": "text/html; charset=utf-8" }
  });

async function nexus(env, method, params = {}) {
  if (!env.VPS_API_URL) throw new Error("VPS_API_URL is not configured");
  const body = {
    method,
    agent_code: env.AGENT_CODE,
    agent_token: env.AGENT_TOKEN,
    ...params
  };
  const response = await fetch(env.VPS_API_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`NexusGGR HTTP ${response.status}`);
  const data = await response.json();
  if (data?.status !== 1) {
    throw new Error(data?.message || data?.msg || "NexusGGR request failed");
  }
  return data;
}

function lobbyPage() {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Lobby Game | Hokybet11</title>
  <style>
    :root{--bg:#160e0c;--panel:#24110d;--gold:#e5b94f;--gold-pale:#fff1b0;--text:#fff;--muted:#c9b9b3}
    *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:Inter,Arial,sans-serif}
    header{height:64px;display:flex;align-items:center;gap:16px;padding:0 20px;border-bottom:1px solid #94682c}
    header a{color:var(--gold-pale);text-decoration:none}main{max-width:1100px;margin:auto;padding:24px 20px}
    h1{margin:0 0 18px;color:var(--gold-pale)}.toolbar{display:flex;gap:10px;margin-bottom:16px}
    select,button{border:1px solid #94682c;border-radius:10px;background:#24110d;color:white;padding:10px 12px}
    .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
    .game{border:1px solid #94682c;border-radius:12px;padding:12px;background:var(--panel);cursor:pointer}
    .game strong{display:block;margin-bottom:8px}.game small{color:var(--muted)}
    #player{position:fixed;inset:0;background:#050505;z-index:20;display:none}
    #player iframe{width:100%;height:100%;border:0}#close{position:absolute;right:12px;top:12px;z-index:21}
  </style>
</head>
<body>
  <header><a href="/">Hokybet11</a><strong>Lobby Game</strong></header>
  <main>
    <h1>Pilih Permainan</h1>
    <div class="toolbar"><select id="provider" aria-label="Provider"><option value="">Semua provider</option></select></div>
    <div id="games" class="grid"></div>
  </main>
  <div id="player"><button id="close" type="button">Tutup</button><iframe id="frame" title="Permainan" allow="fullscreen"></iframe></div>
  <script>
    const provider=document.querySelector("#provider"),games=document.querySelector("#games"),player=document.querySelector("#player"),frame=document.querySelector("#frame");
    async function loadProviders(){
      const r=await fetch("/api/providers"),d=await r.json();
      if(!r.ok) throw new Error(d.message||"Gagal memuat provider");
      for(const p of d.data||d.providers||[]){
        const code=p.provider_code||p.code||p.id,name=p.provider_name||p.name||code;
        provider.add(new Option(name,code));
      }
    }
    async function loadGames(){
      games.textContent="Memuat...";
      const url=provider.value?"/api/games?provider="+encodeURIComponent(provider.value):"/api/games";
      const r=await fetch(url),d=await r.json();
      if(!r.ok){games.textContent=d.message||"Gagal memuat game";return}
      const list=d.data||d.games||[];
      games.innerHTML="";
      for(const g of list){
        const code=g.game_code||g.code||g.game_id,name=g.game_name||g.name||code;
        const card=document.createElement("button");card.type="button";card.className="game";
        card.innerHTML="<strong></strong><small></small>";card.querySelector("strong").textContent=name;card.querySelector("small").textContent=code;
        card.onclick=()=>launch(code);games.append(card);
      }
    }
    async function launch(gameCode){
      const r=await fetch("/api/launch",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({game_code:gameCode,provider_code:provider.value,lang:"id",user_id:"guest"})});
      const d=await r.json();if(!r.ok||d.status!==1){alert(d.message||"Gagal meluncurkan game");return}
      frame.src=d.url;player.style.display="block";
    }
    provider.onchange=loadGames;document.querySelector("#close").onclick=()=>{player.style.display="none";frame.src="about:blank"};
    loadProviders().catch(e=>alert(e.message));loadGames();
  </script>
</body>
</html>`;
}

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

async function handleWallet(env, payload) {
  const method = payload?.method;
  if (!method) return json({ status: 0, message: "method is required" }, 400);
  if (payload.agent_secret !== env.AGENT_SECRET || payload.agent_code !== env.AGENT_CODE) {
    return json({ status: 0, message: "Unauthorized" }, 401);
  }

  const userId = String(payload.user_id || payload.username || payload.player_id || "");
  if (!userId) return json({ status: 0, message: "user_id is required" }, 400);

  if (method === "user_balance") {
    const row = await env.DB.prepare(
      "SELECT balance FROM players WHERE user_id = ?"
    ).bind(userId).first();
    if (!row) await env.DB.prepare(
      "INSERT INTO players (user_id, balance) VALUES (?, 0)"
    ).bind(userId).run();
    return json({ status: 1, balance: row?.balance ?? 0 });
  }

  if (method === "transaction") {
    const txnId = String(payload.txn_id || payload.transaction_id || "");
    if (!txnId) return json({ status: 0, message: "txn_id is required" }, 400);

    const stored = await env.DB.prepare(
      "SELECT balance_after FROM wallet_callbacks WHERE txn_id = ?"
    ).bind(txnId).first();
    if (stored) return json({ status: 1, balance: stored.balance_after });

    const kind = String(payload.type || payload.transaction_type || "bet").toLowerCase();
    const amount = Number(payload.amount);
    if (!Number.isFinite(amount)) return json({ status: 0, message: "amount is invalid" }, 400);

    await env.DB.prepare(
      "INSERT OR IGNORE INTO players (user_id, balance) VALUES (?, 0)"
    ).bind(userId).run();
    const player = await env.DB.prepare(
      "SELECT balance FROM players WHERE user_id = ?"
    ).bind(userId).first();
    const before = Number(player?.balance || 0);
    const creditKinds = new Set(["settle", "win", "credit", "refund", "rollback"]);
    const delta = creditKinds.has(kind) ? amount : -amount;
    const after = before + delta;
    if (after < 0) return json({ status: 0, message: "Insufficient balance", balance: before }, 400);

    const reservation = await env.DB.prepare(
      "INSERT OR IGNORE INTO wallet_callbacks (txn_id, method, payload, balance_after) VALUES (?, ?, ?, ?)"
    ).bind(txnId, method, JSON.stringify(payload), after).run();
    if (!reservation.meta.changes) {
      const repeated = await env.DB.prepare(
        "SELECT balance_after FROM wallet_callbacks WHERE txn_id = ?"
      ).bind(txnId).first();
      return json({ status: 1, balance: repeated?.balance_after ?? before });
    }
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE players SET balance = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?"
      ).bind(after, userId),
      env.DB.prepare(
        "INSERT INTO transactions (txn_id, user_id, kind, amount, balance_before, balance_after) VALUES (?, ?, ?, ?, ?, ?)"
      ).bind(txnId, userId, kind, amount, before, after)
    ]);
    return json({ status: 1, balance: after });
  }

  return json({ status: 0, message: "Unsupported wallet method" }, 400);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/api/providers" && request.method === "GET") {
      try {
        const data = await nexus(env, "provider_list");
        return json({ status: 1, data: data.data || data.providers || [] });
      } catch (error) {
        return json({ status: 0, message: error.message }, 502);
      }
    }

    if (path === "/api/games" && request.method === "GET") {
      const provider = url.searchParams.get("provider");
      if (!provider) return json({ status: 0, message: "provider_code is required" }, 400);
      try {
        const data = await nexus(env, "game_list", { provider_code: provider });
        return json({ status: 1, data: data.data || data.games || [] });
      } catch (error) {
        return json({ status: 0, message: error.message }, 502);
      }
    }

    if (path === "/api/launch" && request.method === "POST") {
      const payload = await readJson(request);
      if (!payload) return json({ status: 0, message: "Invalid JSON" }, 400);
      const gameCode = payload.game_code || payload.game_id;
      if (!gameCode) return json({ status: 0, message: "game_code is required" }, 400);
      try {
        const data = await nexus(env, "game_launch", {
          game_code: gameCode,
          provider_code: payload.provider_code,
          lang: payload.lang || "id",
          user_id: payload.user_id
        });
        return json({ status: 1, url: data.url || data.game_url });
      } catch (error) {
        return json({ status: 0, message: error.message }, 502);
      }
    }

    if (path === "/gold_api" && request.method === "POST") {
      const payload = await readJson(request);
      if (!payload) return json({ status: 0, message: "Invalid JSON" }, 400);
      return handleWallet(env, payload);
    }

    if (path === "/lobby" && request.method === "GET") {
      return html(lobbyPage());
    }

    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("Not Found", { status: 404 });
  }
};
