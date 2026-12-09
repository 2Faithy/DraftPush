
"use client";

import { useState } from "react";

export default function ScanDriveButton() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  async function handleScan() {
    setLoading(true);
    setResult(null);

    try {
      const res = await fetch("/api/drive/scan");
      const data = await res.json();

      if (!res.ok) {
        setResult(data.error || "Scan failed. Try again.");
        return;
      }

      const updated = data.updated ?? 0;

      setResult(
        `Found: ${data.found} · Imported: ${data.saved} · Updated: ${updated} · Already imported: ${data.skipped}`
      );

      if (data.saved > 0 || updated > 0) {
        setTimeout(() => window.location.reload(), 2000);
      }
    } catch {
      setResult("Scan failed. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        onClick={handleScan}
        disabled={loading}
        className="rounded-lg bg-[#252B55] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#394477] disabled:opacity-50"
      >
        {loading ? "Scanning..." : "Scan Drive"}
      </button>

      {result && (
        <p className="text-xs text-[#69738C]" aria-live="polite">
          {result}
        </p>
      )}
    </div>
  );
}
