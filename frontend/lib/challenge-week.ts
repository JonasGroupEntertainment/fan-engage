const prompts = [
  ["How should the show open?", "Acoustic intro", "Full band", "Surprise guest"],
  ["Pick a backstage feature", "Soundcheck", "Tour bus tour", "Wardrobe picks"],
  ["Which story would you listen to?", "First gig", "Writing a chorus", "Life on the road"],
  ["Choose a fan meetup", "Listening party", "Live Q&A", "Songwriting demo"],
  ["What belongs in the encore?", "Fan favorite", "Deep cut", "New cover"],
  ["What would you collect?", "Signed poster", "Guitar pick", "Set list"],
  ["Pick a Sunday session", "Piano ballad", "Acoustic duet", "Full band session"],
];
const day=86400000;
export function week(now:Date){
  const index=(now.getUTCDay()+6)%7;
  const [question,...answers]=prompts[index];
  const date=(offset:number)=>new Date(+now+offset*day).toISOString().slice(0,10);
  return {today:date(0),start:date(-index),index,question,answers};
}
export function voteChoice(value:unknown,date:unknown,now:Date){
  return typeof value==="string" && /^[012]$/.test(value) && date===week(now).today ? Number(value) : null;
}
export type Vote={vote_day:string;choice:number;created_at:string};
export function challengeProgress(rows:Vote[],now:Date){
  const {start,today}=week(now);
  const dates=new Set(rows.map(v=>v.vote_day).filter(d=>d<=today));
  const count=[...dates].filter(d=>d>=start).length;
  let streak=0;
  const offset=dates.has(today)?0:1;
  while(dates.has(new Date(+now-(offset+streak)*day).toISOString().slice(0,10))) streak++;
  return {count,streak,choice:rows.find(v=>v.vote_day===today)?.choice,complete:count>=3};
}
export type Board={members:number;players:number;finishers:number;repeaters:number;referrers:number;
  today:number[];cities:{market:string;score:number;voters:number}[]};
