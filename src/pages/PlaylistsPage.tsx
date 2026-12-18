import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { M3uBuilder } from "../components/M3uBuilder";

export function PlaylistsPage() {
  const [copiedXml, setCopiedXml] = useState(false);
  const xmltvUrl = `${window.location.origin}/epg.xml`;

  const copyXml = async () => {
    try {
      await navigator.clipboard.writeText(xmltvUrl);
      setCopiedXml(true);
      setTimeout(() => setCopiedXml(false), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div className="max-w-5xl 2xl:max-w-6xl mx-auto p-3.5 sm:p-6 space-y-5 sm:space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Playlists &amp; XMLTV</h1>
        <p className="text-sm text-[var(--muted)] mt-1">
          Export tailored M3U playlists and XMLTV programme guides for external players across your local network.
        </p>
      </div>

      <M3uBuilder />

      <div className="surface-panel">
        <h2 className="text-lg font-semibold">XMLTV Programme Guide</h2>
        <p className="text-sm text-[var(--muted)] mt-1">
          Direct XMLTV endpoint served from this instance for players that configure EPG separately from the M3U header.
        </p>
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 mt-4">
          <input
            className="input font-mono text-xs w-full sm:flex-1 sm:min-w-[220px]"
            readOnly
            value={xmltvUrl}
            onFocus={(e) => e.target.select()}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary flex-1 sm:flex-none" onClick={copyXml}>
              {copiedXml ? (
                <Check size={15} className="text-[var(--success)]" />
              ) : (
                <Copy size={15} />
              )}
              <span>{copiedXml ? "Copied" : "Copy URL"}</span>
            </button>
            <a className="btn-secondary flex-1 sm:flex-none" href="/epg.xml" download="jtv-epg.xml">
              <Download size={15} />
              <span>Download .xml</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
