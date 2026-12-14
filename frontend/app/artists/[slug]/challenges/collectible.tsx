"use client";
import { useRef,useState } from "react";

export default function Collectible({artist,start,edition,url}:{url:string;artist:string;start:string;edition:string}){
  const art=useRef<SVGSVGElement>(null);
  const [feedback,setFeedback]=useState("");
  async function share(){
    const text="I earned the "+artist+" "+edition+" collectible for the week of "+start+"!";
    try{
      if(navigator.share){
        await navigator.share({text,url});
      }else{
        await navigator.clipboard.writeText(text+" "+url);
        setFeedback("Achievement and link copied");
      }
    }catch(error){
      if(!(error instanceof Error&&error.name==="AbortError"))setFeedback(text+" "+url);
    }
  }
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
    <button className="mt-3 rounded-full border border-white/30 px-4 py-3 sm:ml-2" onClick={share}>Share achievement</button>
    <p className="break-all text-sm" role="status">{feedback}</p>
  </div>;
}
