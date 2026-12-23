// Drawn as SVG because Windows does not display flag emoji.
export function FlagIcon({ locale }: { locale: "en" | "km" }) {
  return (
    <svg
      viewBox="0 0 60 40"
      aria-hidden="true"
      className="h-3.5 w-[21px] shrink-0 rounded-[2px] ring-1 ring-base-content/20"
    >
      {locale === "km" ? <Cambodia /> : <UnitedKingdom />}
    </svg>
  );
}

function Cambodia() {
  return (
    <>
      <path fill="#032ea1" d="M0 0h60v40H0z" />
      <path fill="#e00025" d="M0 10h60v20H0z" />
      <path
        fill="#fff"
        d="M16 28v-2h2v-3h1v-4l2-3 2 3v3h3v-6l1-2 3-4 3 4 1 2v6h3v-3l2-3 2 3v4h1v3h2v2z"
      />
      <path
        stroke="#e00025"
        d="M21 20v5.5M25 23.5v2M30 17v8.5M35 23.5v2M39 20v5.5"
      />
    </>
  );
}

function UnitedKingdom() {
  return (
    <>
      <path fill="#012169" d="M0 0h60v40H0z" />
      <path stroke="#fff" strokeWidth="8" d="m0 0 60 40M60 0 0 40" />
      <path
        fill="#c8102e"
        d="m0 0 30 20h-4.8L0 3.2zM60 40 30 20h4.8L60 36.8zM60 0 30 20v-3.2L55.2 0zM0 40l30-20v3.2L4.8 40z"
      />
      <path stroke="#fff" strokeWidth="13" d="M30 0v40M0 20h60" />
      <path stroke="#c8102e" strokeWidth="8" d="M30 0v40M0 20h60" />
    </>
  );
}
