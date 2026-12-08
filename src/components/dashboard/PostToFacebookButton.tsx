
"use client";

import { useState } from "react";

export default function PostToFacebookButton({
  platformId,
}: {
  platformId: string;
}) {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePost() {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/facebook/post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platformId }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to post");
      }

      setDone(true);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Facebook publishing failed"
      );
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <p className="text-xs text-green-500 mt-2">
        ✓ Posted to Facebook
      </p>
    );
  }

  return (
    <div className="mt-2">
      <button
        onClick={handlePost}
        disabled={loading}
        className="bg-[#1877F2] text-white text-xs px-3 py-1.5 rounded font-medium hover:bg-[#166FE5] transition disabled:opacity-50"
      >
        {loading ? "Posting..." : "Post to Facebook"}
      </button>

      {error && (
        <p className="text-xs text-red-500 mt-1">{error}</p>
      )}
    </div>
  );
}
