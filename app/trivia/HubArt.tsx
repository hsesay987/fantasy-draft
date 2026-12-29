export type HubArtId = "pinpoint" | "pecking" | "thread" | "npat" | "degrees" | "swap";

/** Pixel scenes for the trivia hub panels of games that have no world map: Pinpoint, Pecking Order, Common Thread, NPAT, Six Degrees and Letter Swap. */
export function HubArt({ art, title }: { art: HubArtId; title: string }) {
  return (
    <figure className="px-world m-0">
      <svg viewBox="0 0 160 90" className="block h-auto w-full" shapeRendering="crispEdges" role="img" aria-label={title}>
        {art === "pinpoint" ? <Pinpoint /> : art === "pecking" ? <Pecking /> : art === "npat" ? <Notepad /> : art === "degrees" ? <Degrees /> : art === "swap" ? <Flaps /> : <Thread />}
      </svg>
    </figure>
  );
}

/** A dark grid with guesses closing in on a pulsing target. */
function Pinpoint() {
  const lines = Array.from({ length: 9 }, (_, i) => i);
  const guesses = [{ x: 22, y: 66, c: "#ff4d6d" }, { x: 46, y: 22, c: "#ff9f1c" }, { x: 116, y: 70, c: "#ffd23f" }, { x: 92, y: 36, c: "#3ddc97" }];
  return (
    <>
      <rect width="160" height="90" fill="#0b1f1a" />
      {lines.map((i) => <rect key={`v${i}`} x={i * 20} y="0" width="1" height="90" fill="#123b30" />)}
      {lines.slice(0, 5).map((i) => <rect key={`h${i}`} x="0" y={i * 20 + 5} width="160" height="1" fill="#123b30" />)}
      {guesses.map((g, i) => (
        <g key={i}>
          <path d={`M${g.x + 2} ${g.y + 2} L82 46`} stroke={g.c} strokeOpacity=".35" strokeDasharray="2 3" fill="none" />
          <rect x={g.x} y={g.y} width="5" height="5" fill={g.c} />
        </g>
      ))}
      <g className="hub-pulse" style={{ transformOrigin: "82px 46px" }}>
        <rect x="70" y="45" width="25" height="2" fill="#f2b84b" />
        <rect x="81" y="34" width="2" height="25" fill="#f2b84b" />
        <rect x="74" y="38" width="17" height="17" fill="none" stroke="#f2b84b" strokeWidth="2" />
      </g>
      <rect x="80" y="44" width="4" height="4" fill="#fff0b8" />
    </>
  );
}

/** A ranked ladder at dusk with three birds perched on different rungs, the gold one at the top. */
function Pecking() {
  const rungs = Array.from({ length: 7 }, (_, i) => 14 + i * 11);
  const birds = [{ x: 64, rung: 0, c: "#ffd23f", w: "#e0a800" }, { x: 84, rung: 3, c: "#4cc9f0", w: "#2a8fb5" }, { x: 68, rung: 5, c: "#ff4d6d", w: "#c22f4b" }];
  return (
    <>
      <rect width="160" height="90" fill="#1b1838" />
      <rect y="60" width="160" height="30" fill="#24204a" />
      {[[14, 12], [36, 30], [130, 18], [148, 44], [22, 52], [118, 6]].map(([x, y], i) => <rect key={i} x={x} y={y} width="2" height="2" fill="#6d64b8" />)}
      <rect x="58" y="4" width="3" height="86" fill="#8a5a2b" />
      <rect x="99" y="4" width="3" height="86" fill="#8a5a2b" />
      {rungs.map((y, i) => (
        <g key={y}>
          <rect x="61" y={y} width="38" height="3" fill="#b07a3e" />
          <rect x="104" y={y} width="9" height="5" fill="#0006" />
          <text x="106" y={y + 4} fontSize="5" fill="#9b90d6" fontFamily="var(--font-press), monospace">{i + 1}</text>
        </g>
      ))}
      {birds.map((b, i) => {
        const y = rungs[b.rung]!;
        return (
          <g key={i}>
            <rect x={b.x - 3} y={y - 7} width="4" height="2" fill={b.w} />
            <rect x={b.x} y={y - 7} width="9" height="6" fill={b.c} />
            <rect x={b.x + 2} y={y - 6} width="4" height="3" fill={b.w} />
            <rect x={b.x + 6} y={y - 11} width="5" height="5" fill={b.c} />
            <rect x={b.x + 9} y={y - 10} width="1" height="1" fill="#000" />
            <rect x={b.x + 11} y={y - 9} width="3" height="2" fill="#ff9f1c" />
            <rect x={b.x + 3} y={y - 1} width="1" height="1" fill="#ff9f1c" />
            <rect x={b.x + 6} y={y - 1} width="1" height="1" fill="#ff9f1c" />
          </g>
        );
      })}
      <rect x="70" y="0" width="1" height="2" fill="#ffd23f" />
      <rect x="72" y="0" width="1" height="2" fill="#ffd23f" />
      <rect x="74" y="0" width="1" height="2" fill="#ffd23f" />
    </>
  );
}

/** A cork board with clue cards joined by red string. */
function Thread() {
  const cards = [{ x: 12, y: 12 }, { x: 62, y: 46 }, { x: 108, y: 10 }, { x: 128, y: 52 }];
  const pins = cards.map((c) => ({ x: c.x + 10, y: c.y + 3 }));
  return (
    <>
      <rect width="160" height="90" fill="#8a5a2b" />
      {Array.from({ length: 40 }, (_, i) => <rect key={i} x={(i * 37) % 157} y={(i * 23) % 87} width="2" height="2" fill="#6d4420" />)}
      {cards.map((c, i) => (
        <g key={i}>
          <rect x={c.x + 2} y={c.y + 2} width="22" height="26" fill="#0005" />
          <rect x={c.x} y={c.y} width="22" height="26" fill="#f4ead2" />
          <rect x={c.x + 4} y={c.y + 8} width="14" height="9" fill="#c9b994" />
          <rect x={c.x + 4} y={c.y + 20} width="14" height="2" fill="#9c8b68" />
        </g>
      ))}
      <path className="hub-thread" d={pins.map((p, i) => `${i ? "L" : "M"}${p.x} ${p.y}`).join(" ")} stroke="#e62e38" strokeWidth="2" fill="none" />
      {pins.map((p, i) => <rect key={i} x={p.x - 2} y={p.y - 2} width="4" height="4" fill="#c9202b" />)}
    </>
  );
}

/** A ruled notepad on a dark desk: a stamped letter, four answer lines (three filled in) and a pencil. */
function Notepad() {
  const lines = [30, 44, 58, 72];
  const ink = [{ w: 40, c: "#1d2433" }, { w: 28, c: "#1d2433" }, { w: 46, c: "#1d2433" }];
  const ticks = ["#2f7a5b", "#2f6fb0", "#c4307a"];
  return (
    <>
      <rect width="160" height="90" fill="#111a2c" />
      {[[12, 10], [140, 20], [20, 70], [146, 78], [132, 50]].map(([x, y], i) => <rect key={i} x={x} y={y} width="2" height="2" fill="#2c3e63" />)}
      <rect x="40" y="6" width="80" height="82" fill="#0007" />
      <rect x="36" y="3" width="80" height="82" fill="#f6f1e1" />
      <rect x="36" y="3" width="80" height="6" fill="#e2483d" />
      {[44, 56, 68, 80, 92, 104].map((x) => <rect key={x} x={x} y="1" width="3" height="5" fill="#9aa3b5" />)}
      <rect x="50" y="9" width="2" height="76" fill="#e2483d" fillOpacity=".55" />
      {lines.map((y, i) => (
        <g key={y}>
          <rect x="38" y={y} width="76" height="1" fill="#a9c4e6" />
          <rect x="40" y={y - 7} width="8" height="1" fill="#e2483d" fillOpacity=".7" />
          {ink[i] && <rect x="55" y={y - 5} width={ink[i].w} height="3" fill={ink[i].c} />}
          {ink[i] && <rect x={57 + ink[i].w} y={y - 6} width="5" height="5" fill={ticks[i]} />}
        </g>
      ))}
      <rect x="55" y="66" width="2" height="5" fill="#1d2433" className="hub-pulse" style={{ transformOrigin: "56px 68px" }} />
      <rect x="54" y="12" width="13" height="13" fill="#1d2433" />
      <rect x="56" y="14" width="9" height="9" fill="#f6f1e1" />
      <rect x="58" y="15" width="2" height="7" fill="#e2483d" />
      <rect x="60" y="15" width="3" height="2" fill="#e2483d" />
      <rect x="60" y="18" width="3" height="2" fill="#e2483d" />
      <rect x="63" y="16" width="1" height="2" fill="#e2483d" />
      <g>
        <rect x="122" y="30" width="6" height="40" fill="#f5c84c" />
        <rect x="122" y="30" width="2" height="40" fill="#e0a800" />
        <rect x="122" y="26" width="6" height="4" fill="#9aa3b5" />
        <rect x="122" y="22" width="6" height="4" fill="#e2483d" />
        <rect x="123" y="70" width="4" height="4" fill="#e9c49a" />
        <rect x="124" y="74" width="2" height="3" fill="#1d2433" />
      </g>
    </>
  );
}

/** Two players under a night sky, four of the six stars between them already lit. */
function Degrees() {
  const stars = [[35, 40], [53, 25], [71, 18], [89, 18], [107, 25], [125, 40]] as const;
  const lit = stars.slice(0, 4);
  return (
    <>
      <rect width="160" height="90" fill="#081726" /><rect y="54" width="160" height="36" fill="#10304a" />
      {Array.from({ length: 26 }, (_, i) => <rect key={i} x={(i * 47 + 5) % 158} y={(i * 19) % 52} width="1" height="1" fill={i % 3 ? "#4d7f9c" : "#bfe9ff"} />)}
      {[[0, 18, 8], [30, 12, 14], [50, 22, 7], [78, 10, 17], [94, 20, 9], [122, 12, 14], [142, 18, 8]].map(([x, w, h]) => <rect key={x} x={x} y={90 - h!} width={w} height={h} fill="#050f1a" />)}
      {[[54, 84], [81, 77], [100, 84], [126, 80]].map(([x, y]) => <rect key={x} x={x} y={y} width="2" height="2" fill="#ffb35c" />)}
      <path d={`M20 58 ${stars.map(([x, y]) => `L${x} ${y}`).join(" ")} L140 58`} stroke="#3c6d8a" strokeWidth="1" strokeDasharray="2 3" fill="none" />
      <path d={`M20 58 ${lit.map(([x, y]) => `L${x} ${y}`).join(" ")}`} stroke="#ff9a3d" strokeWidth="2" fill="none" />
      {stars.map(([x, y], i) => (
        <g key={x} className={i === 4 ? "hub-pulse" : ""} style={{ transformOrigin: `${x}px ${y}px` }} fill={i < 4 ? "#ffd23f" : "#3c6d8a"}>
          <rect x={x - 4} y={y - 1} width="8" height="3" /><rect x={x - 1} y={y - 4} width="3" height="8" /><rect x={x - 1} y={y - 1} width="3" height="3" fill={i < 4 ? "#fff6d0" : "#6fa3c0"} />
        </g>
      ))}
      {([[20, "#ff9a3d", "#8a4a12"], [140, "#58d6ff", "#17607a"]] as const).map(([x, shirt, dark]) => (
        <g key={x}>
          <rect x={x - 4} y="56" width="9" height="8" fill="#e9b98a" /><rect x={x - 4} y="54" width="9" height="3" fill="#2a1a12" />
          <rect x={x - 7} y="64" width="15" height="13" fill={shirt} /><rect x={x - 2} y="67" width="5" height="6" fill="#fff" /><rect x={x - 6} y="77" width="13" height="6" fill={dark} />
          <rect x={x - 5} y="83" width="4" height="5" fill="#e9b98a" /><rect x={x + 2} y="83" width="4" height="5" fill="#e9b98a" />
        </g>
      ))}
    </>
  );
}

/** A split-flap departure board halfway through a ladder: the changed letter lit in each word, the next tile mid-flip. */
function Flaps() {
  const rows = [["COLD", -1], ["CORD", 2], ["CARD", 1], ["WARD", 0]] as const;
  return (
    <>
      <rect width="160" height="90" fill="#171310" /><rect y="80" width="160" height="10" fill="#463829" /><rect y="80" width="160" height="2" fill="#7a4a1e" />
      <rect x="44" y="0" width="3" height="6" fill="#463829" /><rect x="113" y="0" width="3" height="6" fill="#463829" />
      <rect x="34" y="6" width="92" height="70" fill="#0a0806" /><rect x="37" y="9" width="86" height="64" fill="#2b3237" /><rect x="39" y="11" width="82" height="60" fill="#0f1214" />
      {rows.map(([word, lit], r) => [...word].map((c, i) => (
        <g key={`${r}${i}`}>
          <rect x={47 + i * 17} y={13 + r * 14.5} width="15" height="13" fill="#262c30" /><rect x={47 + i * 17} y={19 + r * 14.5} width="15" height="1" fill="#050607" />
          <text x={54.5 + i * 17} y={23 + r * 14.5} fontSize="8" textAnchor="middle" fill={i === lit ? "#ffc53d" : "#fff4df"} fontFamily="var(--font-press), monospace">{c}</text>
        </g>
      )))}
      <rect className="hub-pulse" style={{ transformOrigin: "105px 63px" }} x="97" y="55.5" width="17" height="15" fill="none" stroke="#ffc53d" strokeWidth="2" />
      {[[12, "#c9703c"], [140, "#58a6c9"]].map(([x, c]) => <g key={x}><rect x={Number(x)} y="60" width="8" height="7" fill="#e9b98a" /><rect x={Number(x) - 2} y="67" width="12" height="11" fill={String(c)} /><rect x={Number(x)} y="78" width="3" height="5" fill="#0a0806" /><rect x={Number(x) + 5} y="78" width="3" height="5" fill="#0a0806" /></g>)}
    </>
  );
}
