"use client";
import { useRef } from "react";

export default function Collectible({artist,start,edition}:{artist:string;start:string;edition:string}){
  const art=useRef<SVGSVGElement>(null);
  function download(){
    if(!art.current) return;
    const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(art.current)],{type:"image/svg+xml"}));
    const a=document.createElement("a");
    a.href=url;
    a.download="fan-edition-"+start+".svg";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  return <div>
    <svg ref={art} xmlns="http://www.w3.org/2000/svg" role="img" aria-label={artist+" "+edition+" collectible"} viewBox="0 0 640 320" width="640" height="320" className="h-auto w-full">
      <defs><linearGradient id="vinyl" x2="1" y2="1"><stop stopColor="#431453"/><stop offset="1" stopColor="#110d31"/></linearGradient></defs>
      <rect width="640" height="320" rx="26" fill="url(#vinyl)"/>
      <circle cx="535" cy="155" r="168" fill="#100c23"/>
      {Array.from({length:18},(_,i)=><circle key={i} cx="535" cy="155" r={60+i*6} fill="none" stroke="#917db8" opacity=".35"/>)}
      <circle cx="535" cy="155" r="52" fill="#ffbc83"/><circle cx="535" cy="155" r="10" fill="#100c23"/>
      <g fill="#fff6ea" fontFamily="sans-serif">
        <text x="38" y="55" fontSize="17" letterSpacing="4">FAN ENGAGE PRO</text>
        <text x="36" y="146" fontSize={Math.min(52,540/Math.max(1,artist.length))} fontWeight="bold">{artist}</text>
        <text x="38" y="193" fill="#ffbc83" fontSize="26">{edition}</text>
        <text x="38" y="275" fontSize="18">WEEK OF {start}  /  DIGITAL EDITION</text>
      </g>
    </svg>
    <button onClick={download} className="mt-3 rounded-full bg-amber-200 px-5 py-3 font-semibold text-black">Download collectible · SVG</button>
  </div>;
}
