import { useEffect, useState } from "react";
import type { Channel } from "../api";

export function ChannelEmblem({
  channel,
  size = "md",
}: {
  channel: Pick<Channel, "id" | "name" | "logoUrl" | "emblemCode" | "emblemColor" | "isHd">;
  size?: "sm" | "md" | "lg";
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const src = channel.logoUrl
    ? `/api/logo/${encodeURIComponent(channel.id)}`
    : "";

  useEffect(() => {
    setImgFailed(false);
  }, [channel.id, channel.logoUrl]);

  const dims =
    size === "sm"
      ? "h-10 w-10 text-[11px]"
      : size === "lg"
        ? "h-16 w-16 text-sm"
        : "h-14 w-14 text-xs";

  const pad = size === "sm" ? "p-1" : "p-1.5";

  if (src && !imgFailed) {
    return (
      <div
        className={`${dims} ${pad} rounded-lg bg-[#f4f6f9] border border-[var(--border)] shrink-0 flex items-center justify-center overflow-hidden`}
      >
        <img
          src={src}
          alt={channel.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  const code = (channel.emblemCode || channel.name.slice(0, 3)).toUpperCase();
  const bg = channel.emblemColor || "#334155";

  return (
    <div
      className={`${dims} rounded-lg relative flex items-center justify-center font-bold tracking-tight text-white shrink-0 select-none overflow-hidden border border-black/15 dark:border-white/10`}
      style={{
        background: `linear-gradient(145deg, ${bg} 0%, color-mix(in srgb, ${bg} 68%, #000000) 100%)`,
        fontFamily: "var(--font-display)",
      }}
      aria-hidden="true"
    >
      <span className="leading-none">{code}</span>
      {channel.isHd && size !== "sm" && (
        <span className="absolute bottom-1 right-1 text-[8px] font-mono font-semibold leading-none tracking-wider text-white/85">
          HD
        </span>
      )}
    </div>
  );
}
