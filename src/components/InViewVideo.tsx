import { useEffect, useRef, type VideoHTMLAttributes } from "react";

/** Downloads and plays a muted video only while it is on screen, and never by itself under reduced motion. */
export const InViewVideo = (props: VideoHTMLAttributes<HTMLVideoElement>) => {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let pausedByVisitor = false;
    let onScreen = false;
    const onPause = () => { if (onScreen) pausedByVisitor = true; };
    video.addEventListener("pause", onPause);
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (!onScreen) video.pause();
      else if (!pausedByVisitor) video.play().catch(() => { /* autoplay blocked: the controls still work */ });
    }, { threshold: 0.25 });
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.removeEventListener("pause", onPause);
    };
  }, []);

  return <video ref={ref} muted loop playsInline controls preload="none" {...props} />;
};
