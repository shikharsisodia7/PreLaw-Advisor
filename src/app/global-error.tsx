"use client";

export default function GlobalError({
  reset,
}: Readonly<{
  error: Error & { digest?: string };
  reset: () => void;
}>) {
  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          padding: "4rem 1rem",
          textAlign: "center",
          background: "#faf8f5",
          color: "#242424",
        }}
      >
        <h1>PreLaw Advisor is temporarily unavailable</h1>
        <p>Please try again in a moment.</p>
        <button
          onClick={reset}
          style={{
            marginTop: 16,
            padding: "8px 16px",
            background: "#9d2235",
            color: "#fff",
            border: 0,
            borderRadius: 8,
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
