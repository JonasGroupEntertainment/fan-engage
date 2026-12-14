import {parseOrder,validOrder} from "./growth-advisor.ts";

export const failures={
  credits:"The provider reported insufficient credits. Check Anthropic billing.",
  auth:"The provider rejected access. Check the production API key and model permissions.",
  busy:"The provider is rate limited or overloaded. Retry later.",
  model:"The provider could not find the configured model.",
  request:"The provider rejected the ranking request.",
  response:"The response did not contain five distinct allowed priorities.",
  network:"The ranking request timed out or could not connect.",
  storage:"The ranking could not be saved or read back.",
  snapshot:"The weekly metrics could not be loaded.",
  failed:"The ranking is unavailable."
};
export type Failure=keyof typeof failures;
export function failureMessage(code?:string){
  return code && Object.hasOwn(failures,code)?failures[code as Failure]:failures.failed;
}
export function providerFailure(status:number,message:string):Failure{
  if(status===400 && /credit balance|insufficient credits|billing/i.test(message))return "credits";
  if(status===401||status===403)return "auth";
  if(status===404)return "model";
  if(status===429||status===529)return "busy";
  return "request";
}
export function responseOrder(body:unknown,ids:string[]){
  if(!body || typeof body!=="object" || !("content" in body) || !Array.isArray(body.content)) return null;
  const tool=body.content.find(b=>b?.type==="tool_use"&&b.name==="rank_actions");
  if(tool) return validOrder(tool.input?.order,ids)?tool.input.order as string[]:null;
  return parseOrder(body.content.filter(b=>b?.type==="text").map(b=>b.text).join(""),ids);
}
