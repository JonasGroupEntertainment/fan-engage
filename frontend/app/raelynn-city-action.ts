"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { cityUpdate } from "@/lib/raelynn-city";

export async function saveRaeLynnCity(_previous:string,form:FormData):Promise<string>{
  const update=cityUpdate(form.get("city"),form.get("state"));
  if(!update) return "Enter only the city name and select a US state. Leave out the ZIP code.";
  const db=await createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user) return "Please sign in again to save your city.";
  const {data:member}=await db.from("fan_community_memberships").select("fan_id")
    .eq("fan_id",user.id).eq("community_id","raelynn").eq("status","active").maybeSingle();
  if(!member) return "We couldn’t verify your RaeLynn membership. Try again from your profile.";
  const {data,error}=await db.from("fans").update(update).eq("id",user.id).select("id").single();
  if(error||!data) return "Couldn’t save your city. Please try again.";
  for(const path of ["/","/me/profile","/me/card","/artists/raelynn"]) revalidatePath(path);
  return "saved";
}
