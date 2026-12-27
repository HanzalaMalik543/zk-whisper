import { Suspense } from "react";
import TrackClient from "./track-client";

export default function TrackPage() {
  return (
    <Suspense fallback={<TrackLoading />}>
      <TrackClient />
    </Suspense>
  );
}

function TrackLoading() {
  return (
    <div className="min-h-screen bg-[var(--canvas-bg)] flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-[var(--accent-primary)] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}