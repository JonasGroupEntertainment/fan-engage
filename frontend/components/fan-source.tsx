"use client";
import {useEffect} from "react";
import {usePathname} from "next/navigation";
export default function FanSource(){
  const path=usePathname();
  useEffect(()=>{void fetch("/api/fan-source",{method:"POST"}).catch(()=>undefined);},[path]);
  return null;
}
