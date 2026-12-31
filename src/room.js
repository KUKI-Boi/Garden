import { limit } from "./layout";
import flowers from "./data/flowers.json";
import { bell } from "./sound";
export const outfits = [
  "#f6ebd6",
  "#a8c7ac",
  "#dca1ab",
  "#9abbd8",
  "#c7b1db",
  "#edbf79",
];
export const crowns = [
  "#ec8796",
  "#ffc348",
  "#ba9bec",
  "#f7f3d9",
  "#ef764d",
  "#81bcdf",
];
export const ribbons = ["#ab445a", "#4e8165", "#80669f", "#ce8e3d", "#517aaa"];
export const papers = ["Kraft", "Pearl", "Blush"];
export const gestures = ["Wave", "Heart", "Sparkle", "Bell Ring"];
const valid = (id) => flowers.some((f) => f.id === id);
const name = (s) => String(s || "Guest").slice(0, 20);
const pick = (list, v) => (list.includes(v) ? v : list[0]);
const num = (n, max = limit) =>
  Number.isFinite(n) ? Math.max(-max, Math.min(max, n)) : 0;
function sanitize(s) {
  if (!s || !Array.isArray(s.m) || !s.user) return;
  const b = s.bouquet,
    ids = Array.isArray(b?.ids) ? b.ids.filter(valid).slice(0, 5) : [];
  return {
    user: {
      name: name(s.user.name),
      outfit: pick(outfits, s.user.outfit),
      crown: pick(crowns, s.user.crown),
    },
    m: s.m.slice(0, 14).map((n) => num(n, 1e6)),
    ride: !!s.ride,
    sit: !!s.sit,
    basket: Array.isArray(s.basket)
      ? s.basket.filter(valid).slice(0, flowers.length)
      : [],
    bouquet:
      ids.length >= 3
        ? {
            ids,
            paper: pick(papers, b.paper),
            ribbon: pick(ribbons, b.ribbon),
            place: b.place === "hand" ? "hand" : "basket",
          }
        : null,
    emote: gestures.includes(s.emote?.kind)
      ? { kind: s.emote.kind, at: num(s.emote.at, 1e14) }
      : null,
    planting: num(s.planting, 1e14),
  };
}
function snapshot(g) {
  const { player: p, bike: b } = g;
  return {
    ...g.social,
    m: [
      p.x,
      p.z,
      p.yaw,
      p.speed,
      b.x,
      b.z,
      b.yaw,
      g.steer,
      g.lean,
      g.spin,
      g.crank,
      g.phase,
      g.support,
      g.frontSpin,
    ].map((n) => Math.round(n * 1000) / 1000),
  };
}
export const loadKit = () => import("playroomkit");
export async function connect(g, notify) {
  const peers = new Map(),
    plants = new Map();
  let kit,
    me,
    channel,
    offline = false,
    room = "",
    music = { track: 0, at: 0 },
    timer,
    cleanup = [],
    closed = false;
  const id = Math.random().toString(36).slice(2);
  function refresh() {
    if (!closed)
      notify({
        peers: [...peers.values()],
        plants: [...plants.values()],
        music,
        room,
        offline,
      });
  }
  function receive(key, data) {
    const s = sanitize(data);
    if (!s || s.m.length !== 14) return;
    const peer = peers.get(key) || { id: key };
    const style = JSON.stringify([
      s.user,
      s.ride,
      s.sit,
      s.bouquet,
      s.basket,
      s.emote,
      s.planting,
    ]);
    if (
      peer.state?.emote?.at !== s.emote?.at &&
      s.emote?.kind === "Bell Ring" &&
      Date.now() - s.emote.at < 2300
    )
      bell();
    peer.state = s;
    peer.seen = Date.now();
    if (style !== peer.style) {
      peer.style = style;
      peers.set(key, peer);
      refresh();
    }
  }
  function add(seed) {
    if (
      !valid(seed?.flower) ||
      typeof seed.id !== "string" ||
      plants.has(seed.id) ||
      !Number.isFinite(seed.x) ||
      !Number.isFinite(seed.z)
    )
      return;
    plants.set(seed.id, {
      id: seed.id,
      x: num(seed.x),
      z: num(seed.z),
      flower: seed.flower,
      name: name(seed.name),
      at: num(seed.at, 1e14),
    });
    refresh();
  }
  function song(v) {
    if (v?.at > music.at && [0, 1, 2, 3].includes(v.track)) {
      music = { track: v.track, at: v.at };
      refresh();
    }
  }
  function slot(i) {
    if (!i || g.social.ride || g.social.sit || g.bike.z !== 16.14) return;
    const side = i % 2 ? 1 : -1,
      row = Math.floor(i / 2);
    g.bike.x = side * (1.23 + row * 0.84);
    g.bike.z = 16.14 + row * 0.69;
    if (Math.hypot(g.player.x, g.player.z - 18.61) < 0.1)
      g.player.x = side * (0.92 + row * 0.62);
    g.bike.yaw = side * 0.115;
  }
  function local() {
    if (offline || closed) return;
    offline = true;
    const link = new URL(location.href);
    link.searchParams.delete("quality");
    link.hash = "";
    const code =
      link.searchParams.get("localGarden") ||
      link.searchParams.get("garden") ||
      id;
    link.searchParams.set("localGarden", code);
    room = link.href;
    peers.clear();
    if ("BroadcastChannel" in window) {
      channel = new BroadcastChannel("garden-" + code);
      channel.onmessage = ({ data }) => {
        if (data.quit) {
          peers.delete(data.id);
          refresh();
          return;
        }
        if (data.hello)
          channel.postMessage({
            id,
            state: snapshot(g),
            seeds: [...plants.values()],
            music,
            welcome: data.id,
          });
        if (data.welcome === id) slot(peers.size + 1);
        receive(data.id, data.state);
        data.seeds?.forEach(add);
        song(data.music);
      };
      channel.postMessage({ id, hello: true });
    }
    refresh();
  }
  const others = new Map();
  // A host can leave before forwarding the other visitors' departure events.
  // Count elapsed time locally, so different device clocks needn't agree.
  const beats = new Map();
  let assigned = false;
  function assign() {
    if (!me) return;
    if (kit.isHost()) {
      const current = kit.getState("parking") || {},
        ids = [me.id, ...others.keys()];
      const map = Object.fromEntries(
        ids
          .filter((id) => Number.isInteger(current[id]))
          .map((id) => [id, current[id]]),
      );
      for (const id of ids)
        if (map[id] === undefined)
          map[id] = [0, 1, 2, 3, 4, 5].find(
            (n) => !Object.values(map).includes(n),
          );
      kit.setState("parking", map, true);
    }
  }
  let previous = "",
    last = 0;
  let bedVersion;
  function tick() {
    const state = snapshot(g);
    if (offline) {
      channel?.postMessage({ id, state });
      for (const [key, p] of peers)
        if (Date.now() - p.seen > 8000) {
          peers.delete(key);
          refresh();
        }
    } else if (me) {
      const parking = kit.getState("parking")?.[me.id];
      if (!assigned && Number.isInteger(parking)) {
        slot(parking);
        assigned = true;
      }
      const serial = JSON.stringify(state),
        reliable = Date.now() - last > 950;
      if (previous !== serial || reliable) {
        me.setState("garden", { ...state, beat: Date.now() }, reliable);
        previous = serial;
        if (reliable) last = Date.now();
      }
      for (const p of others.values()) {
        const message = p.getState("garden");
        const beat = beats.get(p.id);
        if (message?.beat && beat?.value === message.beat) {
          if (Date.now() - beat.time > 15000 && peers.delete(p.id)) refresh();
          continue;
        }
        if (message?.beat)
          beats.set(p.id, { value: message.beat, time: Date.now() });
        receive(p.id, message);
      }
      const bed = kit.getState("seeds");
      if (Array.isArray(bed) && bed.length !== bedVersion) {
        bed.forEach(add);
        bedVersion = bed.length;
      }
      song(kit.getState("record"));
    }
  }
  g.plant = (seed) => {
    add(seed);
    if (offline) channel?.postMessage({ id, seeds: [seed] });
    else if (me) kit.RPC.call("plant", seed, kit.RPC.Mode.HOST).catch(() => {});
  };
  g.record = (track) => {
    song({ track, at: Date.now() });
    if (offline) channel?.postMessage({ id, music });
    else if (me) kit.setState("record", music, true);
  };
  g.flush = () => {
    last = 0;
    tick();
  };
  g.leave = () => {
    closed = true;
    channel?.postMessage({ id, quit: true });
    channel?.close();
    clearInterval(timer);
    cleanup.forEach((fn) => fn?.());
  };
  timer = setInterval(tick, 80);
  const url = new URL(location.href);
  url.searchParams.delete("quality");
  if (url.searchParams.has("localGarden")) return local();
  try {
    kit = await loadKit();
    const code = url.searchParams.get("garden") || undefined;
    const deadline = setTimeout(local, 12000);
    await kit.insertCoin(
      {
        skipLobby: true,
        maxPlayersPerRoom: 6,
        roomCode: code,
        gameId: import.meta.env.VITE_PLAYROOM_GAME_ID || undefined,
      },
      undefined,
      local,
    );
    clearTimeout(deadline);
    if (closed) return;
    if (offline) {
      channel?.close();
      offline = false;
      peers.clear();
    }
    me = kit.myPlayer();
    url.hash = "";
    url.searchParams.set("garden", kit.getRoomCode());
    room = url.href;
    cleanup.push(
      kit.onPlayerJoin((p) => {
        if (p.id === me.id) return;
        others.set(p.id, p);
        assign();
        p.onQuit(() => {
          others.delete(p.id);
          beats.delete(p.id);
          assign();
          peers.delete(p.id);
          refresh();
        });
      }),
    );
    cleanup.push(
      kit.RPC.register("plant", async (seed, sender) => {
        if (!kit.isHost()) return;
        const saved = kit.getState("seeds") || [];
        saved.forEach(add);
        add({
          ...seed,
          name: sender.getState("garden")?.user?.name || seed.name,
        });
        kit.setState("seeds", [...plants.values()], true);
      }),
    );
    assign();
    tick();
    refresh();
    for (const seed of plants.values())
      if (!kit.getState("seeds")?.some((v) => v.id === seed.id)) g.plant(seed);
    if (music.at && !kit.getState("record"))
      kit.setState("record", music, true);
  } catch (error) {
    console.warn("Playroom unavailable", error);
    local();
  }
}
