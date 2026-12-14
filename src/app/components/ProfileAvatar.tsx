import { useEffect, useState } from "react";
import { fetchUpload } from "@/lib/apiClient";

type Props = { src?: string | null; name: string; className?: string };

export default function ProfileAvatar({ src, name, className = "h-full w-full" }: Props) {
  const [picture, setPicture] = useState<{ source: string; url: string }>();
  const [failed, setFailed] = useState<string>();
  useEffect(() => {
    setPicture(undefined);
    setFailed(undefined);
    if (!src?.startsWith("/uploads/")) return;
    const controller = new AbortController();
    let url: string | undefined;
    fetchUpload(src, "profile-images", controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setPicture({ source: src, url });
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(src);
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [src]);

  const url = src?.startsWith("blob:") || /^https?:\/\//i.test(src || "")
    ? src : picture?.source === src ? picture?.url : undefined;
  if (!url || failed === src) {
    return <span aria-label="Default avatar" className={className + " inline-flex items-center justify-center rounded-full bg-[#F4E4B7] text-[#08111f]"}>
      {name.trim().split(/\s+/).slice(0, 2).map(part => part.charAt(0)).join("").toUpperCase() || "?"}
    </span>;
  }
  return <img src={url} alt={name || "Profile picture"} onError={() => setFailed(src || undefined)}
    className={className + " rounded-full object-cover"} />;
}
