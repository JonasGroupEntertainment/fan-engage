import type { Kind } from "@/lib/store";
const art = {
  bundle:
    "M113 61H207L219 157H101Z M140 70V49A20 20 0 0 1 180 49V70 M160 85L167 100L183 102L171 114L174 130L160 122L146 130L149 114L137 102L153 100Z",
  merch:
    "M128 40L85 65L104 98L122 89V151H198V89L216 98L235 65L192 40Q160 82 128 40Z",
  vip: "M75 58H245V78A15 15 0 0 0 245 108V128H75V108A15 15 0 0 0 75 78Z M202 60V126 M105 94H120L128 77L139 110L150 82L159 94H177",
  digital:
    "M111 32H184L209 57V151H111Z M184 32V57H209 M160 69V121L141 102M160 121L179 102 M136 135H184",
};
export function EditionArt({ kind }: { kind: Kind }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 180"
      className={
        "w-full rounded-xl bg-gradient-to-br " +
        {
          bundle: "from-rose-900 to-orange-950",
          vip: "from-indigo-700 to-purple-950",
          digital: "from-teal-700 to-blue-950",
          merch: "from-amber-800 to-red-950",
        }[kind]
      }
    >
      <g fill="none" stroke="#fff1c7">
        {[62, 72, 82, 92, 102, 112, 122, 132, 142, 152].map((r) => (
          <circle key={r} cx="160" cy="90" r={r} opacity=".13" />
        ))}
        <path
          d={art[kind]}
          strokeWidth="3"
          strokeLinejoin="round"
          strokeLinecap="round"
          fill="#140f29"
          fillOpacity=".6"
        />
        <path d="M53 36v22m-11-11h22m201 78v18m-9-9h18" strokeWidth="2" />
      </g>
    </svg>
  );
}
