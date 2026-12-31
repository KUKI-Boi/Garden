import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

import nipplejs from "nipplejs";
import {
  Eye,
  Sun,
  Snowflake,
  Leaf,
  Sprout,
  Coffee,
  Music,
  Ribbon,
  PersonStanding,
  Bike,
  Bell,
  Mouse,
  Volume2,
  VolumeX,
  CircleHelp,
  X,
  ScanSearch,
  RotateCw,
  Check,
  BookOpen,
  Flower2,
  Rotate3D,
  Footprints,
} from "lucide-react";
import flowers from "./data/flowers.json";
import { unlock, pluck, mute, bell } from "./sound";
import { createSession, mount, dismount } from "./session";
import "@fontsource/nunito/800.css";
import "@fontsource/nunito/600.css";
import "@fontsource/fraunces/600.css";
import "./style.css";
import { Welcome, Craft, SocialHUD } from "./Social";
import { connect } from "./room";
import { playRecord, tracks } from "./sound";
import { clear, pathDistance } from "./layout";
import Loading from "./Loading";

const normalize = (x, y) => {
  let n = Math.max(1, Math.hypot(x, y));
  return { x: x / n, y: y / n };
};
function Joystick({ g }) {
  const zone = useRef();
  useEffect(() => {
    const stick = nipplejs.create({
      zone: zone.current,
      mode: "static",
      position: { left: "50%", top: "50%" },
      color: "white",
      restOpacity: 0.72,
      size: 104,
    });
    stick.on(
      "move",
      ({ data: { vector: v } }) => (g.move = normalize(v.x, v.y)),
    );
    stick.on("end", () => (g.move = normalize(0, 0)));
    return () => {
      stick.destroy();
      g.move = normalize(0, 0);
    };
  }, []);
  return <div id="stick" ref={zone} />;
}
const key = "vijaylakshmi.collection.v1";
const seasons = [
  ["Spring", Flower2, "Cherry blossoms and drifting petals", "#a94e64"],
  ["Summer", Sun, "Full green canopies and bright sunlight", "#a5690a"],
  ["Autumn", Leaf, "Copper leaves and golden light", "#b04d26"],
  ["Winter", Snowflake, "Frosted grass and falling snow", "#38688b"],
];
function readSeason() {
  try {
    return Math.max(
      0,
      seasons.findIndex(
        ([name]) => name === localStorage.getItem("garden.season"),
      ),
    );
  } catch {
    return 0;
  }
}
function readIds() {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    return flowers.filter((f) => saved?.includes(f.id)).map((f) => f.id);
  } catch {
    return [];
  }
}
function App() {
  const [g] = useState(createSession),
    [season, changeSeason] = useState(readSeason),
    [ids, collect] = useState(readIds),
    [ride, setRide] = useState(false),
    [eye, setEye] = useState(true),
    [muted, setMuted] = useState(false);
  const [near, setNear] = useState({}),
    [panel, open] = useState(null),
    [progress, setProgress] = useState(12),
    [Scene, setScene] = useState(null),
    [Viewer, setViewer] = useState(null),
    [loading, load] = useState(true);
  const [touch, setTouch] = useState(matchMedia("(pointer: coarse)").matches);
  const [user, enter] = useState(null),
    [network, update] = useState({
      peers: [],
      plants: [],
      music: { track: 0, at: 0 },
    }),
    [sit, seated] = useState(false),
    [bouquet, carry] = useState(null),
    [emote, show] = useState(null),
    [planting, dig] = useState(0);
  const [seasonName, SeasonIcon, , seasonColor] = seasons[season];
  const paused = !!panel || loading || !user;
  const busy = !!planting || sit;
  g.social = { user, basket: ids, ride, sit, bouquet, emote, planting };
  useEffect(() => {
    if (!user) return;
    connect(g, update);
    return () => g.leave?.();
  }, [user]);
  useEffect(() => {
    if (user) g.flush?.();
  }, [ride, ids, sit, bouquet, emote, planting]);
  useEffect(() => playRecord(network.music), [network.music]);
  function express(kind) {
    if (kind === "Bell Ring") bell();
    show({ kind, at: Date.now() });
  }
  function sitDown() {
    if (sit) {
      setEye(g.seatEye);
      g.view = g.seatView;
    } else {
      g.seatEye = eye;
      g.seatView = { ...g.view };
      setEye(false);
      g.view = { yaw: g.player.yaw + 2.46, pitch: 0.28, distance: 3.25 };
      g.player.speed = 0;
      g.velocity = { x: 0, z: 0 };
    }
    seated(!sit);
  }
  function plant() {
    if (busy || ride) return;
    const p = g.player,
      t = Date.now();
    let x = p.x,
      z = p.z;
    for (let j = 0; j < 12; j++) {
      const a = p.yaw + j * 2.4,
        u = p.x - 0.62 * Math.sin(a),
        v = p.z - 0.62 * Math.cos(a);
      if (
        clear(u, v) &&
        pathDistance(u, v) > 1.44 &&
        !network.plants.some((o) => Math.hypot(o.x - u, o.z - v) < 0.36)
      ) {
        x = u;
        z = v;
        p.yaw = a;
        break;
      }
    }
    g.player.speed = 0;
    g.velocity = { x: 0, z: 0 };
    const savedView = { ...g.view };
    g.view = { yaw: p.yaw - 1.18, pitch: 0.38, distance: 3.18 };
    dig(t);
    setEye(false);
    const f = flowers[Math.floor(Math.random() * flowers.length)];
    g.plant({
      x,
      z,
      name: user.name,
      flower: f.id,
      id: t + "-" + Math.random().toString(36).slice(2),
      at: t + 480,
    });
    setTimeout(() => {
      dig(0);
      g.view = savedView;
      setEye(eye);
      pluck(f.pentatonicNote);
    }, 1250);
  }
  function equip(b) {
    if (b.place === "hand") {
      if (ride) bikeAction();
      setEye(false);
    }
    carry(b);
    open(null);
  }
  const bikeAction = () => {
    if (ride) {
      dismount(g);
      setEye(g.previousEye);
    } else if (g.nearBike) {
      g.previousEye = eye;
      mount(g);
      setEye(false);
    } else return;
    setRide(!ride);
  };
  function inspect(f) {
    pluck(f.pentatonicNote);
    if (!ids.includes(f.id)) {
      const next = [...ids, f.id];
      collect(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
    }
    open(f);
  }
  useEffect(() => {
    const media = matchMedia("(pointer: coarse)"),
      change = () => setTouch(media.matches);
    media.addEventListener("change", change);
    window.addEventListener("keydown", unlock, true);
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("touchend", unlock, true);
    return () => {
      media.removeEventListener("change", change);
      window.removeEventListener("keydown", unlock, true);
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("touchend", unlock, true);
    };
  }, []);
  useEffect(() => {
    import("./World").then(async (module) => {
      await module.preparePortrait();
      setProgress(54);
      setViewer(() => module.Viewer);
      setScene(() => module.default);
    });
  }, []);
  useEffect(() => {
    const keys = new Set();
    const reset = () => {
      keys.clear();
      g.move = normalize(0, 0);
      g.drag = null;
      g.brake = false;
    };
    function keyboard(e) {
      const k = e.key.toLowerCase(),
        down = e.type === "keydown";
      if (k === "escape") open(null);
      if (paused || busy || e.repeat || e.ctrlKey || e.metaKey) return;
      if (ride && k === " ") {
        e.preventDefault();
        g.brake = down;
      }
      if (down && k === "v") setEye((v) => !v);
      if (down && k === "e") bikeAction();
      if (down && k === "f" && g.flower) inspect(g.flower);
      if (down && k === "b" && ride) express("Bell Ring");
      if (down) keys.add(k);
      else keys.delete(k);
      const has = (a, b) => Number(keys.has(a) || keys.has(b));
      const controls = ride ? (x, y) => ({ x, y }) : normalize;
      g.move = controls(
        has("d", "arrowright") - has("a", "arrowleft"),
        has("w", "arrowup") - has("s", "arrowdown"),
      );
    }
    window.addEventListener("keydown", keyboard);
    window.addEventListener("keyup", keyboard);
    window.addEventListener("blur", reset);
    return () => {
      reset();
      window.removeEventListener("keydown", keyboard);
      window.removeEventListener("keyup", keyboard);
      window.removeEventListener("blur", reset);
    };
  }, [ride, paused, ids, eye, busy]);
  const stop = (e) => {
    if (g.drag?.id === e.pointerId) g.drag = null;
  };
  const button = (title, Icon, fn, k) => (
    <button className="action" onClick={fn}>
      <Icon size={23} />
      {title}
      {!touch && k && <kbd>{k}</kbd>}
    </button>
  );
  return (
    <main>
      <div
        className="viewport"
        onPointerDown={(e) => {
          if (
            g.drag ||
            paused ||
            (e.pointerType === "touch" && e.clientX < innerWidth / 2)
          )
            return;
          e.currentTarget.setPointerCapture(e.pointerId);
          g.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          const d = g.drag;
          if (d) g.look = 1.6;
          if (d?.id !== e.pointerId) return;
          g.view.yaw -= (e.clientX - d.x) * 0.006;
          g.view.pitch = Math.min(
            1.34,
            Math.max(
              eye ? -0.96 : -0.13,
              g.view.pitch + (e.clientY - d.y) * 0.004,
            ),
          );
          d.x = e.clientX;
          d.y = e.clientY;
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onWheel={(e) =>
          (g.view.distance = Math.min(
            8,
            Math.max(3.1, g.view.distance + e.deltaY * 0.004),
          ))
        }
      >
        {Scene && (
          <Scene
            {...{
              g,
              eye,
              ride,
              ids,
              paused,
              season,
              setProgress,
              panel,
              user,
              sit,
              planting,
              bouquet,
              emote,
              network,
            }}
            onNear={setNear}
          />
        )}
      </div>
      {!user && !loading && Viewer && <Welcome Viewer={Viewer} enter={enter} />}
      {!paused && (
        <>
          <button className="journal" onClick={() => open("journal")}>
            <Flower2 color="#a94e64" size={29} />
            Flower Journal
            <span>
              {ids.length} / {flowers.length}
            </span>
          </button>
          <SocialHUD {...network} emote={express} />
          {emote && eye && (
            <div key={emote.at} className="emoteFlash">
              {
                { Wave: "👋", Heart: "💗", Sparkle: "✨", "Bell Ring": "🔔" }[
                  emote.kind
                ]
              }
            </div>
          )}
          <div className="tools">
            <button
              aria-label={"Choose season, " + seasonName}
              title={seasonName + " · Change season"}
              onClick={() => open("seasons")}
            >
              <SeasonIcon color={seasonColor} />
            </button>
            <button
              aria-label={eye ? "Third-person view" : "First-person view"}
              title={eye ? "Third-person view (V)" : "First-person view (V)"}
              onClick={() => setEye((v) => !v)}
            >
              {eye ? <PersonStanding /> : <Eye />}
            </button>
            <button
              aria-label={muted ? "Enable sound" : "Mute sound"}
              onClick={() => {
                mute(!muted);
                setMuted(!muted);
              }}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <button aria-label="Garden controls" onClick={() => open("help")}>
              <CircleHelp />
            </button>
          </div>
          {busy ? null : touch ? (
            <Joystick g={g} />
          ) : (
            <div className="guide">
              <span>
                {[..."WASD"].map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </span>
              {ride ? "Pedal & steer · Space to brake" : "Move"}
              <i />
              <Mouse size={20} />
              Drag to look
            </div>
          )}
          <div className="actions">
            {!busy &&
              !ride &&
              near.grass &&
              button("Plant Seed", Sprout, plant)}
            {!busy &&
              near.craft &&
              button("Craft Bouquet", Ribbon, () => open("craft"))}
            {!ride &&
              !planting &&
              (near.picnic || sit) &&
              button(sit ? "Stand Up" : "Sit & Relax", Coffee, sitDown)}
            {!ride &&
              !planting &&
              (near.gram || sit) &&
              button("♫ " + tracks[network.music.track], Music, () =>
                g.record((network.music.track + 1) % 4),
              )}
            {ride && button("Ring Bell", Bell, () => express("Bell Ring"), "B")}
            {!busy &&
              (ride || near.nearBike) &&
              button(
                ride ? "Dismount" : "Ride Bike",
                ride ? Footprints : Bike,
                bikeAction,
                "E",
              )}
            {!busy &&
              near.f &&
              button("Inspect", ScanSearch, () => inspect(near.f), "F")}
          </div>
        </>
      )}
      {panel && (
        <div className="cover backdrop" onClick={() => open(null)}>
          <section
            className={panel === "craft" ? "workshop" : ""}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="close"
              aria-label="Close"
              autoFocus
              onClick={() => open(null)}
            >
              <X />
            </button>
            {panel === "seasons" ? (
              <>
                <SeasonIcon color={seasonColor} size={32} />
                <h1>Garden seasons</h1>
                <p>
                  Choose the season for your view. All {flowers.length} flowers
                  stay in bloom.
                </p>
                <div className="seasonChoices">
                  {seasons.map(([name, Icon, detail, color], i) => (
                    <button
                      key={name}
                      aria-pressed={season === i}
                      onClick={() => {
                        changeSeason(i);
                        try {
                          localStorage.setItem("garden.season", name);
                        } catch {}
                        open(null);
                      }}
                    >
                      <Icon color={color} />
                      <span>
                        {name}
                        <small>{detail}</small>
                      </span>
                      {i === season && <Check size={17} />}
                    </button>
                  ))}
                </div>
              </>
            ) : panel === "craft" ? (
              <Craft {...{ ids, Viewer, equip, current: bouquet }} />
            ) : panel === "journal" ? (
              <>
                <BookOpen />
                <h1>Flower Journal</h1>
                <p>
                  {ids.length} of {flowers.length} collected
                </p>
                <div className="grid">
                  {flowers.map((f) => (
                    <button
                      key={f.id}
                      disabled={!ids.includes(f.id)}
                      onClick={() => inspect(f)}
                    >
                      <Viewer flower={f} />
                      <span>
                        {f.name.split(" (")[0]}
                        {f.location && (
                          <small className="where">{f.location}</small>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : panel === "help" ? (
              <>
                <Flower2 color="#a94e64" size={42} />
                <h1>Garden controls</h1>
                <p>
                  {touch
                    ? "Move with the joystick and drag on the right to look around."
                    : "Move with WASD or the arrow keys. Drag to look around and scroll to zoom."}
                </p>
                <p>
                  {touch
                    ? "On the bike, push forward to pedal, tilt sideways to steer and pull back to brake. "
                    : "Ride with W, steer with A and D, brake with Space or hold S to back up. "}
                  Use the view button{!touch && " (V)"} to switch between eye
                  level and the orbit camera.
                </p>
                <p>
                  Approach a glowing flower and choose Inspect{!touch && " (F)"}{" "}
                  to add it to your journal and bicycle basket.
                </p>
                <p>
                  Craft a bouquet with three to five flowers at the greenhouse
                  bench. Plant on grass or visit the cherry tree for tea. Tap
                  the music button there to change records.
                </p>
                <p>
                  Follow the stone path past the greenhouse and through the
                  arches. Cross the green bridge over the lily pond to reach the
                  outer woodland loop.
                </p>
                <p>
                  Find the bicycle by the gate. Choose Ride Bike
                  {!touch && " (E)"} to mount, Ring Bell
                  {!touch && " (B)"} to chime, and Dismount{!touch && " (E)"} to
                  walk again.
                </p>
              </>
            ) : (
              <>
                <div className="illustration">
                  <Viewer flower={panel} size={186} interactive />
                  <small>
                    <Rotate3D size={15} /> Drag to rotate
                  </small>
                </div>
                <small>
                  <Check size={15} /> Collected
                </small>
                <h1>{panel.name}</h1>
                <em>{panel.scientificName}</em>
                <p>{panel.description}</p>
                <dl>
                  {["origin", "meaning", "scent"].map((k) => (
                    <React.Fragment key={k}>
                      <dt>{k}</dt>
                      <dd>{panel[k]}</dd>
                    </React.Fragment>
                  ))}
                </dl>
                <button className="link" onClick={() => open("journal")}>
                  <BookOpen size={17} />
                  Flower Journal
                </button>
              </>
            )}
          </section>
        </div>
      )}
      {loading && <Loading progress={progress} finish={load} />}
      <div className="cover rotate">
        <RotateCw size={54} />
        <h2>Turn your device sideways</h2>Explore the garden in landscape mode.
      </div>
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
