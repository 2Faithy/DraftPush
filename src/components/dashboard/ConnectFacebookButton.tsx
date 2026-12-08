
"use client";

export default function ConnectFacebookButton({
  label = "Connect Facebook",
}: {
  label?: string;
}) {
  return (
    <button
      onClick={() => {
        window.location.href = "/api/facebook/auth";
      }}
      className="inline-block bg-[#1877F2] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#166FE5] transition"
    >
      {label}
    </button>
  );
}
