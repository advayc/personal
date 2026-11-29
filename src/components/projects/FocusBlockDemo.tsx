import { useEffect, useState } from "react";

export default function FocusBlockDemo() {
  const [input, setInput] = useState("");
  const [sites, setSites] = useState<string[]>([]);
  const [address, setAddress] = useState("");
  const [visited, setVisited] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [duration, setDuration] = useState(1);
  useEffect(() => {
    if (!seconds) return;
    const timer = window.setInterval(() => setSeconds(s => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [seconds > 0]);
  const domain = (value: string) => value.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0].replace(/^www\./, "");
  const blocked = seconds > 0 && sites.some(site => visited === site || visited.endsWith(`.${site}`));
  return <section className="focus-interactive" aria-labelledby="focus-demo-title">
    <div><p className="demo-eyebrow">INTERACTIVE SIMULATION</p><h2 id="focus-demo-title">See the blocklist in action</h2><p>Add a domain, start a session, then enter it in the demo browser. This simulation stays on this page; it does not block your real browser.</p></div>
    <div className="focus-demo-grid"><div className="focus-controls">
      <label htmlFor="focus-site">Blocked websites</label><form onSubmit={e => { e.preventDefault(); const site = domain(input); if (site && !sites.includes(site)) setSites([...sites, site]); setInput(""); }}><input id="focus-site" placeholder="e.g. youtube.com" value={input} onChange={e => setInput(e.target.value)} /><button>Add</button></form>
      <div className="focus-sites">{sites.length ? sites.map(site => <button type="button" key={site} onClick={() => setSites(sites.filter(s => s !== site))} aria-label={`Remove ${site}`}>{site} ×</button>) : <span>No sites added yet</span>}</div>
      <label htmlFor="focus-duration">Session length</label><select id="focus-duration" value={duration} onChange={e => setDuration(Number(e.target.value))} disabled={seconds > 0}><option value={1}>1 minute</option><option value={5}>5 minutes</option><option value={25}>25 minutes</option></select>
      <button type="button" className="focus-start" disabled={!sites.length || seconds > 0} onClick={() => { setSeconds(duration * 60); setVisited(""); }}> {seconds ? `Session active · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "Start focus session"}</button>
    </div><div className="focus-browser"><div className="focus-browser-bar"><span>● ● ●</span><form onSubmit={e => { e.preventDefault(); setVisited(domain(address)); }}><input aria-label="Demo browser address" placeholder="Enter a website" value={address} onChange={e => setAddress(e.target.value)} /><button>Go</button></form></div><div className="focus-browser-content" aria-live="polite">{visited ? blocked ? <><strong>Site blocked</strong><p>{visited} is on your blocklist until the session ends.</p><span>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")} remaining</span></> : <><strong>Site available</strong><p>{visited} is not blocked {seconds ? "in this session" : "right now"}.</p></> : <><strong>Try visiting a site</strong><p>Your result will appear here.</p></>}</div></div></div>
  </section>;
}
