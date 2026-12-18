import type { EpgProgram, ServerChannel } from "./serverData.ts";

export interface XmltvSyncResult {
  programsByChannel: Map<string, EpgProgram[]>;
  matchedChannels: number;
  totalXmlChannels: number;
  totalMatchedPrograms: number;
}

const EPG_NAME_ALIASES: Record<string, string[]> = {
  "Star Sports 1 HD": ["Star Sports 1 HD", "Star Sports 1"],
  "Star Sports 2 HD": ["Star Sports 2 Tamil", "Star Sports 2 Hindi HD"],
  "Sony Sports Ten 1 HD": ["Sony Ten 1 HD", "Sony Ten 1", "Sony Sports Ten 1 HD"],
  "Sony Sports Ten 3 Hindi HD": ["Sony Ten 3 HD Hindi", "Sony Ten 3 Hindi", "Sony Sports Ten 3 Hindi HD"],
  "Sony Sports Ten 4 HD": ["Sony Ten 4 HD Tamil", "Sony Sports Ten 4 HD"],
  "Sony Sports Ten 4": ["Sony Ten 4 Tamil", "Sony Sports Ten 4"],
  "Discovery Channel HD": ["Discovery HD English", "Discovery HD World"],
  "Discovery Channel Hindi HD": ["Discovery Hindi"],
  "Discovery Channel Tamil": ["Discovery Channel Tamil", "Discovery Tamil"],
  "History TV18 Hindi HD": ["History TV18 HD Hindi", "History TV18 Hindi"],
  "Sony Entertainment HD": ["Sony Entertainment Television HD", "SET HD"],
  "Star Maa HD": ["Star Maa HD", "Maa HD"],
  "Sony Max HD": ["Sony MAX HD", "Sony Max HD"],
  "Sony PIX HD": ["Sony Pix HD", "Sony PIX HD"],
  "DD News": ["DD News"],
  "NDTV 24x7": ["NDTV", "NDTV 24x7"],
  "Cartoon Network": ["Cartoon Network HD+ English", "Cartoon Network"],
  Pogo: ["Pogo Hindi", "Pogo"],
  "TLC HD": ["TLC HD English", "TLC"],
  "TLC Hindi HD": ["TLC HD Hindi", "TLC Hindi"],
  "MTV Beats HD": ["MTV HD", "MTV Beats"],
  Asianet: ["Asianet HD", "Asianet"],
  "Asianet Movies": ["Asianet Movies HD", "Asianet Movies"],
  "Goodness TV": ["Goodness"],
  "Media One": ["Media One TV", "Media One"],
  "Kairali We": ["Kairali WE TV", "Kairali We"],
  "Shalom TV": ["Shalom"],
  "Harvest TV": ["Harvest TV 24x7", "Harvest TV"],
  "Harvest TV Keralam": ["Harvest TV 24x7"],
  "Star Vijay": ["Star Vijay HD", "Star Vijay"],
  "Puthiya Thalaimurai": ["Puthiya Thalimurai", "Puthiya Thalaimurai"],
  "Malai Murasu TV": ["Malaimurasu Seithigal", "Malai Murasu TV"],
  "Sankara TV": ["Sri Sankara", "Sankara TV"],
  "Raj Musix Tamil": ["Raj Musix", "Raj Musix Tamil"],
  "Tamilan TV": ["Tamilan Television", "Tamilan TV"],
};

function normName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function unescapeXml(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h) => String.fromCharCode(parseInt(h, 16)));
}

export function parseXmltvTimestamp(raw: string): number {
  const m =
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-])(\d{2})(\d{2}))?/.exec(
      raw.trim()
    );
  if (!m) return 0;
  const [, y, mo, d, h, mi, s, sign, tzh, tzm] = m;
  const utc = Date.UTC(
    Number(y),
    Number(mo) - 1,
    Number(d),
    Number(h),
    Number(mi),
    Number(s)
  );
  if (!sign || !tzh || !tzm) return utc;
  const offsetMins = Number(tzh) * 60 + Number(tzm);
  return sign === "+" ? utc - offsetMins * 60_000 : utc + offsetMins * 60_000;
}

function getAttr(tag: string, name: string): string {
  const re = new RegExp(`\\b${name}=["']([^"']*)["']`);
  const m = re.exec(tag);
  return m ? unescapeXml(m[1]) : "";
}

function extractTagText(block: string, tagName: string): string {
  const openRe = new RegExp(`<${tagName}(?:\\s[^>]*)?>`, "i");
  const m = openRe.exec(block);
  if (!m) return "";
  const start = m.index + m[0].length;
  const end = block.indexOf(`</${tagName}>`, start);
  if (end === -1) return "";
  return unescapeXml(block.slice(start, end).replace(/<[^>]+>/g, "").trim());
}

function isDisallowedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === "localhost" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }
  if (/^(127\.|10\.|169\.254\.|192\.168\.|0\.)/.test(h)) return true;
  const m172 = /^172\.(\d+)\./.exec(h);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  if (/^(fc|fd|fe80)/i.test(h)) return true;
  return false;
}

export async function fetchAndParseXmltv(
  feedUrl: string,
  channels: ServerChannel[]
): Promise<XmltvSyncResult> {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(feedUrl.trim());
  } catch {
    throw new Error("Enter a valid http:// or https:// XMLTV URL.");
  }
  if (
    (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") ||
    isDisallowedHost(parsedUrl.hostname)
  ) {
    throw new Error("XMLTV URL host is not permitted.");
  }

  const res = await fetch(parsedUrl.toString(), {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; JTVServer/1.0)",
      Accept: "application/xml, text/xml, application/gzip, */*",
    },
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    throw new Error(`XMLTV download failed with HTTP ${res.status}.`);
  }

  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length === 0) {
    throw new Error("XMLTV feed returned an empty response.");
  }

  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  let xmlText: string;
  if (isGzip) {
    const ds = new DecompressionStream("gzip");
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    xmlText = await new Response(stream).text();
  } else {
    xmlText = new TextDecoder("utf-8").decode(bytes);
  }

  if (!xmlText.includes("<tv") && !xmlText.includes("<programme")) {
    throw new Error("Response is not a valid XMLTV document.");
  }

  // 1. Parse all <channel id="..."> blocks
  const xmlById = new Map<string, string[]>();
  const xmlByNormName = new Map<string, Array<{ id: string; name: string }>>();

  let chPos = 0;
  while (true) {
    const start = xmlText.indexOf("<channel", chPos);
    if (start === -1) break;
    const tagEnd = xmlText.indexOf(">", start);
    if (tagEnd === -1) break;
    const close = xmlText.indexOf("</channel>", tagEnd);
    if (close === -1) break;

    const openTag = xmlText.slice(start, tagEnd + 1);
    const body = xmlText.slice(tagEnd + 1, close);
    const xmlId = getAttr(openTag, "id").trim();

    if (xmlId) {
      const names: string[] = [];
      let dnPos = 0;
      while (true) {
        const dnStart = body.indexOf("<display-name", dnPos);
        if (dnStart === -1) break;
        const dnTagEnd = body.indexOf(">", dnStart);
        const dnClose = body.indexOf("</display-name>", dnTagEnd);
        if (dnTagEnd === -1 || dnClose === -1) break;
        const nameVal = unescapeXml(body.slice(dnTagEnd + 1, dnClose).trim());
        if (nameVal) {
          names.push(nameVal);
          const k = normName(nameVal);
          if (k) {
            const list = xmlByNormName.get(k) ?? [];
            list.push({ id: xmlId, name: nameVal });
            xmlByNormName.set(k, list);
          }
        }
        dnPos = dnClose + 15;
      }
      xmlById.set(xmlId, names);
    }
    chPos = close + 10;
  }

  // 2. Map each catalog channel to its best matching XMLTV channel ID
  const xmlIdToOurIds = new Map<string, string[]>();
  let matchedChannels = 0;

  for (const ch of channels) {
    let matchedXmlId: string | null = null;

    // Priority 1: Explicit name/alias match (prevents accidental numeric ID collisions like 404/501/502)
    const candidates = [
      ch.name,
      ...(EPG_NAME_ALIASES[ch.name] ?? []),
      ch.name.replace(/\bHD\b/gi, "").trim(),
      ch.name.replace(/\bTV\b/gi, "").trim(),
      `${ch.name} HD`,
      `${ch.name} TV`,
    ];
    for (const cand of candidates) {
      const k = normName(cand);
      if (!k) continue;
      const hits = xmlByNormName.get(k);
      if (hits && hits.length > 0) {
        matchedXmlId = hits.find((h) => /^\d+$/.test(h.id))?.id ?? hits[0].id;
        break;
      }
    }

    // Priority 2: Direct channel ID match only if display-name is compatible
    if (!matchedXmlId && xmlById.has(ch.id)) {
      const xmlNames = xmlById.get(ch.id) ?? [];
      const tokens = ch.name
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !["hd", "tv", "channel"].includes(w));
      const compatible =
        xmlNames.length === 0 ||
        tokens.some((t) => xmlNames.some((n) => n.toLowerCase().includes(t)));
      if (compatible) {
        matchedXmlId = ch.id;
      }
    }

    if (matchedXmlId) {
      matchedChannels += 1;
      const list = xmlIdToOurIds.get(matchedXmlId) ?? [];
      list.push(ch.id);
      xmlIdToOurIds.set(matchedXmlId, list);
    }
  }

  // 3. Parse <programme> elements ONLY for matched XMLTV channel IDs
  const programsByChannel = new Map<string, EpgProgram[]>();
  let totalMatchedPrograms = 0;

  let pPos = 0;
  while (true) {
    const start = xmlText.indexOf("<programme", pPos);
    if (start === -1) break;
    const tagEnd = xmlText.indexOf(">", start);
    if (tagEnd === -1) break;

    const openTag = xmlText.slice(start, tagEnd + 1);
    const channelAttr = getAttr(openTag, "channel").trim();
    const close = xmlText.indexOf("</programme>", tagEnd);
    if (close === -1) break;

    const ourIds = xmlIdToOurIds.get(channelAttr);
    if (ourIds && ourIds.length > 0) {
      const startMs = parseXmltvTimestamp(getAttr(openTag, "start"));
      const stopMs = parseXmltvTimestamp(getAttr(openTag, "stop"));
      if (startMs > 0 && stopMs > startMs) {
        const body = xmlText.slice(tagEnd + 1, close);
        const title = extractTagText(body, "title") || "Programme";
        const description = extractTagText(body, "desc");
        for (const ourId of ourIds) {
          const list = programsByChannel.get(ourId) ?? [];
          list.push({
            id: `${ourId}-${startMs}`,
            title,
            description,
            startMs,
            stopMs,
            srno: String(1000 + list.length),
            showId: `${ourId}_${list.length}`,
            showtime: new Date(startMs).toISOString(),
          });
          programsByChannel.set(ourId, list);
          totalMatchedPrograms += 1;
        }
      }
    }

    pPos = close + 12;
  }

  for (const [id, list] of programsByChannel.entries()) {
    list.sort((a, b) => a.startMs - b.startMs);
    programsByChannel.set(id, list);
  }

  return {
    programsByChannel,
    matchedChannels,
    totalXmlChannels: xmlById.size,
    totalMatchedPrograms,
  };
}
