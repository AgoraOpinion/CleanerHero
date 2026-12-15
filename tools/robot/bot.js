/* Robot de test de Cleaner Hero.
   Injecté dans la page par tools/robot/run.py. Il pilote le joueur comme un humain
   (joystick virtuel, arrêt près des points à traiter, badge sur la borne) et
   simule une journée en accéléré en appelant update(dt) sans passer par l'affichage.

   Deux profils :
   - debutant : ne connaît pas les couloirs de service, ne fait pas de prévention,
                hésite avant chaque décision, se déplace un peu moins vite
   - expert   : prend les raccourcis, fait la prévention, réagit vite
*/
(function () {
  const PROFILES = {
    debutant: { svc: false, prev: false, delay: 1.2, mag: 0.85 },
    expert: { svc: true, prev: true, delay: 0.3, mag: 1 },
  };
  const okNovice = v => v === PUB || v === WCF || v === BRK || v === DOOR;

  function makeBot(profile) {
    const P = PROFILES[profile];
    const fields = new Map();
    const ok = P.svc ? allOk : okNovice;
    const fieldTo = (x, y) => {
      const k = x + ',' + y;
      let f = fields.get(k);
      if (!f) {
        f = bfs([[x, y]], ok);
        if (f[(pl.y | 0) * W + (pl.x | 0)] < 0) f = bfs([[x, y]], allOk); // repli si inaccessible
        fields.set(k, f);
      }
      return f;
    };
    const st = { goal: null, think: 0, checked: {}, stuckT: 0, lastPos: [0, 0], badgeT: 0 };

    // Déplacement vers un point (coordonnées monde) : renvoie true une fois arrivé
    function goTo(tx, ty, tol) {
      const d = Math.hypot(tx - pl.x, ty - pl.y);
      if (d < tol) { joy = null; return true; }
      const cx = pl.x | 0, cy = pl.y | 0, gx = tx | 0, gy = ty | 0;
      let ux, uy;
      if (cx === gx && cy === gy) { ux = tx - pl.x; uy = ty - pl.y; }
      else {
        const f = fieldTo(gx, gy);
        const n = stepToward(f, cx, cy, false);
        if (n) { ux = n[0] + 0.5 - pl.x; uy = n[1] + 0.5 - pl.y; }
        else { ux = tx - pl.x; uy = ty - pl.y; }
      }
      // anti-blocage : petite poussée aléatoire si on n'avance plus
      if (st.stuckT > 1.2) { ux += (Math.random() - 0.5) * 2; uy += (Math.random() - 0.5) * 2; if (st.stuckT > 2) st.stuckT = 0; }
      const n = Math.hypot(ux, uy) || 1;
      joy = { x: (ux / n) * 30 * P.mag, y: (uy / n) * 30 * P.mag, ox: 0, oy: 0 };
      return false;
    }

    const zoneWcs = z => WCS.filter(w => w.zone === z);
    const needBadge = w => w.pend.length || w.prev > 0 || !!roundFor(w);
    const fixSpots = w => spotsOf(w).filter(s => s.need || P.prev);

    // Choix de l'objectif courant, comme le ferait un joueur qui lit ses missions
    function decide() {
      // 1. un sanitaire où l'on est déjà : finir le travail
      const here = G.here;
      if (here) {
        const s = fixSpots(here);
        if (s.length) { s.sort((a, b) => Math.hypot(a.x - pl.x, a.y - pl.y) - Math.hypot(b.x - pl.x, b.y - pl.y)); return { k: 'spot', w: here, sp: s[0] }; }
      }
      // 2. du travail fait à valider : badger
      const toBadge = WCS.filter(needBadge);
      if (toBadge.length) {
        toBadge.sort((a, b) => Math.hypot(a.pad[0] - pl.x, a.pad[1] - pl.y) - Math.hypot(b.pad[0] - pl.x, b.pad[1] - pl.y));
        return { k: 'badge', w: toBadge[0] };
      }
      // 3. missions à traiter (les plus importantes d'abord, puis la plus proche)
      const todo = G.missions.filter(m => m.state === 'todo' && m.type !== 'round');
      if (todo.length) {
        todo.sort((a, b) => b.imp - a.imp || Math.hypot(a.wc.dc[0] - pl.x, a.wc.dc[1] - pl.y) - Math.hypot(b.wc.dc[0] - pl.x, b.wc.dc[1] - pl.y));
        const m = todo[0];
        if (m.kind === 'zone') {
          // mission vague : on visite les sanitaires de la zone jusqu'à trouver le bon
          const seen = st.checked[m.id] || (st.checked[m.id] = new Set());
          let cand = zoneWcs(m.wc.zone).filter(w => !seen.has(w.id));
          if (!cand.length) { seen.clear(); cand = zoneWcs(m.wc.zone); }
          cand.sort((a, b) => Math.hypot(a.dc[0] - pl.x, a.dc[1] - pl.y) - Math.hypot(b.dc[0] - pl.x, b.dc[1] - pl.y));
          return { k: 'visit', w: cand[0], m };
        }
        return { k: 'visit', w: m.wc, m };
      }
      // 4. rien à faire : aller voir le responsable pour avoir une consigne
      return { k: 'mgr' };
    }

    function tick(dt) {
      if (G.state !== 'play') { joy = null; return; }
      const moved = Math.hypot(pl.x - st.lastPos[0], pl.y - st.lastPos[1]);
      st.stuckT = joy && moved < 0.01 ? st.stuckT + dt : 0;
      st.lastPos = [pl.x, pl.y];
      if (pl.busy) { joy = null; return; }
      if (st.think > 0) { st.think -= dt; joy = null; return; }
      const g = decide();
      const changed = !st.goal || st.goal.k !== g.k || st.goal.w !== g.w || (g.sp && st.goal.sp && g.sp.k !== st.goal.sp.k);
      if (changed && st.goal) { st.goal = g; st.think = P.delay * (0.6 + Math.random() * 0.8); joy = null; return; }
      st.goal = g;
      if (g.k === 'spot') {
        if (goTo(g.sp.x, g.sp.y, 0.95)) joy = null; // l'arrêt déclenche le travail (auto après 0,2 s)
      } else if (g.k === 'badge') {
        if (goTo(g.w.pad[0], g.w.pad[1], 0.45)) {
          if (G.term === g.w && !G.tagged) { st.badgeT += dt; if (st.badgeT > 0.25) { doBadge(g.w); st.badgeT = 0; } }
        }
      } else if (g.k === 'visit') {
        // entrer dans le sanitaire (centre de la pièce)
        const c = loc(g.w, g.w.Wd / 2, g.w.D / 2);
        if (goTo(c[0], c[1], 0.8)) {
          if (g.m.kind === 'zone') (st.checked[g.m.id] || (st.checked[g.m.id] = new Set())).add(g.w.id);
        }
      } else {
        goTo(BOARD[0], BOARD[1] + 0.8, 1.2);
      }
    }
    return { tick };
  }

  window.__makeBot = makeBot;
  // essais d'équilibrage : modifie les réglages du jeu (TUNE) pour la suite des mesures
  window.__tune = o => (typeof TUNE !== 'undefined' ? Object.assign(TUNE, o) : null);

  // Simule une journée complète en accéléré et renvoie les mesures
  window.__runDay = function (day, profile, dt) {
    dt = dt || 1 / 30;
    const bot = makeBot(profile);
    G.day = day; G.score = 0; G.weekSat = []; startDay();
    const startScore = G.score;
    const m = { day: day + 1, profile, idle: 0, noReal: 0, busy3: 0, maxActive: 0, firstMission: null, firstRush: null, delivered: 0, blocked: 0, steps: 0 };
    const uid0 = G.uid;
    const seen = new Set(), seenIs = new Set();
    m.issues = []; // problèmes apparus : [seconde, sanitaire, type]
    m.timeline = new Array(8).fill(0); // missions réelles reçues par tranche de 15 s
    let t = 0;
    while (G.state === 'play' && t < 400) {
      bot.tick(dt);
      update(dt);
      t += dt; m.steps++;
      const act = active();
      const pend = WCS.some(w => w.pend.length || w.prev > 0);
      if (!act && !pend && !G.queue.length) m.idle += dt;
      if (!G.missions.some(x => x.state !== 'done' && x.type !== 'round') && !G.queue.some(x => x.type !== 'round')) m.noReal += dt;
      if (act >= 3) m.busy3 += dt;
      if (act > m.maxActive) m.maxActive = act;
      if (m.firstMission === null && G.missions.some(x => !x.first && x.type !== 'round')) m.firstMission = t;
      if (m.firstRush === null && act >= 2) m.firstRush = t;
      if (G.wait) m.blocked += dt;
      for (const w of WCS) for (const ty in w.is) { const is = w.is[ty]; if (!seenIs.has(is)) { seenIs.add(is); m.issues.push([Math.round(t), w.id, ty]); } }
      for (const x of G.missions) if (x.type !== 'round' && !x.first && !seen.has(x.id)) { seen.add(x.id); m.timeline[Math.min(7, Math.floor(t / 15))]++; }
    }
    m.realSeconds = Math.round(t);
    m.outcome = G.state; // 'sum' (journée finie) ou 'over' (game over)
    m.overAt = G.state === 'over' ? clockStr(G.time) : null;
    m.sat = satPct(G.votes);
    m.minSat = G.minSat;
    m.dayScore = G.score - startScore;
    m.done = G.stats.done; m.late = G.stats.late; m.pro = G.stats.pro;
    m.missionsCreated = G.uid - uid0;
    m.stars = m.sat >= 82 ? 3 : m.sat >= 68 ? 2 : m.sat >= 50 ? 1 : 0;
    m.idle = Math.round(m.idle); m.noReal = Math.round(m.noReal); m.busy3 = Math.round(m.busy3); m.blocked = Math.round(m.blocked);
    m.firstMission = m.firstMission === null ? null : Math.round(m.firstMission);
    m.firstRush = m.firstRush === null ? null : Math.round(m.firstRush);
    return m;
  };
})();
