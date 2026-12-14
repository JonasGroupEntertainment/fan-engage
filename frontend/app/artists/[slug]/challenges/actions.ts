"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { challengeAccess } from "@/lib/challenge-access";
import { voteChoice } from "@/lib/challenge-week";

export async function vote(slug:string,form:FormData){
  const {db,id,root}=await challengeAccess(slug);
  const path=root+"/challenges";
  const selected=voteChoice(form.get("choice"),form.get("day"),new Date());
  if(selected===null) redirect(path+"?status=refresh");
  const {error}=await db.from("artist_daily_votes").insert({community_id:slug,fan_id:id,choice:selected,vote_day:form.get("day")});
  if(error && error.code!=="23505") redirect(path+"?status=error");
  revalidatePath(path);
  revalidatePath("/me/card");
  redirect(path+"?status="+(error?"already":"saved"));
}
