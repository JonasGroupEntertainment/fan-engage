import { US_STATE_CODES } from "./geo/us-cities.ts";
import { resolveCityCoords } from "./geo/resolve.ts";
import { FAN_FIELD_LIMITS } from "./fan-field-limits.ts";

export function cityUpdate(rawCity:unknown,rawState:unknown) {
  if(typeof rawCity!=="string" || typeof rawState!=="string") return null;
  const city=rawCity.trim().replace(/\s+/g," ");
  const state=rawState.trim().toLowerCase();
  if(!US_STATE_CODES.has(state) || city.length>FAN_FIELD_LIMITS.city ||
    !/^[\p{L}][\p{L}\p{M} .’'\-]*$/u.test(city)) return null;
  const match=resolveCityCoords(city,state);
  return {city,home_region:state.toUpperCase(),home_lat:match?.lat??null,home_lng:match?.lng??null};
}

export function campaignOptions(fan:{city:string|null;home_region:string|null;email_opted_in:boolean|null;email_consent_at:string|null}){
  return {
    location:!fan.city?.trim() || !fan.home_region?.trim(),
    // Keep previous unsubscribes and legacy confirmation prompts in notification settings.
    email:fan.email_opted_in===false && !fan.email_consent_at,
  };
}
