const config=window.MYTT;let singlesPlayers=[],doublesTeams=[],doublesTeamMaster=[],playerDb=[],matchResults=[],doublesMatchResults=[],activePlayers=[],activeDoublesTeams=[];let playerDbLoaded=false,playerDbAvatarSignature="",activePlayersLoaded=false,activePlayersError=false,activeDoublesTeamsLoaded=false,activeDoublesTeamsError=false;
// MYTT official rank tiers (single source of truth for profiles and Rank Journey).
// Keep this order and the existing badge filenames aligned with the published rank rules.
const TIERS=[
  {min:-Infinity,name:"Novice",icon:"🌿",cls:"tier-novice",badge:"v22-novice.webp",next:1500},
  {min:1500,name:"Rookie",icon:"🌱",cls:"tier-rookie",badge:"1500-rookie-v64.webp",next:1600},
  {min:1600,name:"Challenger",icon:"⚔️",cls:"tier-challenger",badge:"1600-challenger-v64.webp",next:1700},
  {min:1700,name:"Elite",icon:"⭐",cls:"tier-elite",badge:"1700-elite-v64.webp",next:1800},
  {min:1800,name:"Master",icon:"🔥",cls:"tier-master",badge:"1800-master-v64.webp",next:1900},
  {min:1900,name:"Grandmaster",icon:"🔥",cls:"tier-grandmaster",badge:"1900-grandmaster-v64.webp",next:2000},
  {min:2000,name:"MYTT Champion",icon:"🏆",cls:"tier-champion",badge:"2000-champion-v64.webp",next:2100},
  {min:2100,name:"Legend",icon:"👑",cls:"tier-legend",badge:"2100-legend-v64.webp",next:2200},
  {min:2200,name:"Immortal",icon:"🏆",cls:"tier-immortal",badge:"2200-immortal-v64.webp",next:2300},
  {min:2300,name:"Hall of Fame",icon:"🌟",cls:"tier-hof",badge:"2300-hall-of-fame-v64.webp",next:null}
];
function getTier(r){const rating=Number(r)||0;let t=TIERS[0];for(const tier of TIERS){if(rating>=tier.min)t=tier}return t}
function rankBadgeUrl(t){return `rank-badges/${t.badge}`}
function tierHTML(r){const t=getTier(r);return `<span class="tier-pill ${t.cls}"><img class="tier-badge-img" src="${rankBadgeUrl(t)}" alt="" aria-hidden="true">${t.name}</span>`}
function leaderboardTierIconHTML(r){const t=getTier(r);return `<img class="leaderboard-mobile-tier ${t.cls}" src="${rankBadgeUrl(t)}" alt="" aria-hidden="true" title="${t.name}" loading="lazy">`}
function progressTierHTML(t,label){if(!t)return `<span>${label||"Top Tier"}</span>`;return `<span><img class="profile-progress-badge" src="${rankBadgeUrl(t)}" alt="" aria-hidden="true">${label||t.name}</span>`}
function progressHTML(r){const rating=Number(r)||0;const t=getTier(rating);if(!t.next)return `<div class="tier-progress"><div class="tier-progress-top">${progressTierHTML(t)}<span>Top Tier</span></div><div class="progress-track"><div class="progress-fill" style="width:100%"></div></div><div class="progress-note">You have reached ${t.name} tier.</div></div>`;const base=t.min===-Infinity?1400:t.min;const pct=Math.max(0,Math.min(100,((rating-base)/(t.next-base))*100));const next=TIERS.find(x=>x.min===t.next);return `<div class="tier-progress"><div class="tier-progress-top">${progressTierHTML(t)}${progressTierHTML(next)}</div><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div><div class="progress-note">${rating} / ${t.next} · ${t.next-rating} pts to ${next.name}</div></div>`}
function rankJourneyHTML(r){const rating=Number(r)||0;const currentTier=getTier(rating);const nextTier=currentTier.next?TIERS.find(t=>t.min===currentTier.next):null;const heading=nextTier?`<h3>Progress to ${nextTier.name}</h3>`:`<h3>${currentTier.name}</h3>`;const ratingValue=nextTier?"":`<strong>${rating}</strong>`;const nodes=TIERS.filter(t=>t.min>=1500).map(t=>`<div class="profile-rank-detail-node ${rating>=t.min?"reached":""} ${currentTier.name===t.name?"current":""}"><img class="profile-rank-detail-badge" src="${rankBadgeUrl(t)}" alt="" aria-hidden="true" loading="lazy" decoding="async" fetchpriority="low"><strong>${t.name}</strong><small>${t.min}</small></div>`).join("");return `<div class="profile-rank-compact"><div class="profile-rank-compact-head"><div><small>MYTT RANK JOURNEY</small>${heading}</div>${ratingValue}</div>${progressHTML(rating)}<details class="profile-rank-details"><summary>View Full Rank Journey</summary><div class="profile-rank-details-road">${nodes}</div></details></div>`}
function syncHomeRankBadges(){const tiers=TIERS.filter(t=>t.min>=1500);const nodes=document.querySelectorAll('.homepage-rank-road .home-rank-node');nodes.forEach((node,index)=>{const t=tiers[index];const orb=node.querySelector('.home-rank-orb');if(!t||!orb)return;orb.textContent='';orb.style.setProperty('background-image',`url("${rankBadgeUrl(t)}")`,'important');node.dataset.rankTier=t.name})}

function parseCSV(t){const r=[];let row=[],cell="",q=false;for(let i=0;i<t.length;i++){const c=t[i],n=t[i+1];if(c=='"'&&q&&n=='"'){cell+='"';i++}else if(c=='"'){q=!q}else if(c==","&&!q){row.push(cell.trim());cell=""}else if((c=="\n"||c=="\r")&&!q){if(cell||row.length){row.push(cell.trim());r.push(row);row=[];cell=""}if(c=="\r"&&n=="\n")i++}else cell+=c}if(cell||row.length){row.push(cell.trim());r.push(row)}return r}
function cleanRows(rows){return rows.filter(row=>row.some(cell=>String(cell).trim()!="")).slice(1)}
async function fetchRows(csvUrl,onHeaders){const url=csvUrl+(csvUrl.includes("?")?"&":"?")+"t="+Date.now();const res=await fetch(url);if(!res.ok)throw new Error("Unable to load CSV");const table=parseCSV(await res.text());if(onHeaders)onHeaders(table.find(row=>row.some(cell=>String(cell).trim()))||[]);return cleanRows(table)}
function slug(s){return String(s||"").toLowerCase().replace(/[^a-z0-9]+/g,"").trim()}
function rowToLb(row,type){return{type,rank:row[0]||"-",name:row[1]||"-",rating:row[2]||"-",record:row[3]||"-",winRate:row[4]||"-",peak:row[5]||"-"}}
function rowToDb(row,regionIndex=10,clubIndex=-1){return{id:row[0]||"",name:row[1]||"",grip:row[2]||"",hand:row[3]||"",blade:row[4]||"",fh:row[5]||"",bh:row[6]||"",photo:row[7]||"",status:row[8]||"",joined:row[9]||"",region:row[regionIndex]||"",club:clubIndex>=0?(row[clubIndex]||"Independent Player"):"Independent Player"}}

function rowToMatch(row){return{timestamp:row[0]||"",matchDate:row[1]||"",playerA:row[2]||"",playerB:row[3]||"",winner:row[4]||"",score:row[5]||"",playerABefore:row[6]||"",playerAAfter:row[7]||"",playerBBefore:row[8]||"",playerBAfter:row[9]||"",ratingChange:row[10]||""}}
function rowToDoublesMatch(row){
  return{
    timestamp:row[0]||"",
    matchDate:row[1]||"",
    teamA:row[2]||"",
    teamB:row[3]||"",
    winner:row[4]||"",
    score:row[5]||"",
    submissionId:row[6]||"",
    teamAId:row[7]||"",
    teamBId:row[8]||"",
    winnerId:row[9]||"",
    matchId:row[10]||"",
    teamABefore:row[12]||"",
    teamAAfter:row[13]||"",
    teamBBefore:row[14]||"",
    teamBAfter:row[15]||""
  };
}
function rowToDoublesTeamMaster(row,regionIndex){
  return{
    name:row[0]||"",
    rating:row[1]||"",
    wins:row[2]||"0",
    losses:row[3]||"0",
    matches:row[4]||"0",
    peak:row[5]||"",
    teamId:row[6]||"",
    player1Id:row[7]||"",
    player2Id:row[8]||"",
    region:String(row[regionIndex]||"").trim(),
    status:row[9]||""
  };
}function samePlayer(a,b){return slug(a)===slug(b)}
function displayDate(value){const text=String(value||"").trim();if(!text)return"-";const d=new Date(text);if(!isNaN(d.getTime()))return d.toLocaleDateString([],{day:"2-digit",month:"short",year:"numeric"});return text}
function playerMatches(name){return matchResults.filter(m=>samePlayer(m.playerA,name)||samePlayer(m.playerB,name))}
function opponentOf(match,name){if(samePlayer(match.playerA,name))return match.playerB;if(samePlayer(match.playerB,name))return match.playerA;return""}
function isWin(match,name){return samePlayer(match.winner,name)}
function beforeAfter(match,name){if(samePlayer(match.playerA,name))return{before:match.playerABefore,after:match.playerAAfter};if(samePlayer(match.playerB,name))return{before:match.playerBBefore,after:match.playerBAfter};return{before:"",after:""}}
function deltaOf(match,name){const ba=beforeAfter(match,name);const before=Number(ba.before),after=Number(ba.after);if(ba.before!==""&&ba.after!==""&&!isNaN(before)&&!isNaN(after))return after-before;const ch=Number(match.ratingChange);if(match.ratingChange!==""&&!isNaN(ch))return isWin(match,name)?ch:-ch;return null}
function opponentAvatarHTML(opponent){const db=findDbByName(opponent);const src=avatarUrl(db);return `<div class="match-avatar">${src?`<img src="${src}" alt="${opponent}" loading="lazy" decoding="async" fetchpriority="low" onerror="this.parentElement.textContent='👤'">`:"👤"}</div>`}
function recentMatchesHTML(name){const matches=playerMatches(name).slice().reverse().slice(0,10);if(!matches.length)return`<div class="profile-panel"><h3>🕒 Recent Matches</h3><p class="muted">No match history yet.</p></div>`;return`<div class="profile-panel recent-matches-panel"><h3>🕒 Recent Matches</h3><div class="match-list">${matches.map(m=>{const win=isWin(m,name),opp=opponentOf(m,name),ba=beforeAfter(m,name),delta=deltaOf(m,name),deltaText=delta===null?"—":(delta>0?"+"+delta:String(delta)),deltaCls=delta===null?"":(delta>=0?"match-delta-up":"match-delta-down");return`<div class="match-card ${win?"match-win":"match-loss"}"><div class="match-left">${opponentAvatarHTML(opp)}</div><div class="match-body"><div class="match-result">${win?"🟢 Win":"🔴 Loss"}</div><div class="match-main">vs <span data-player="${encodeURIComponent(opp)}" class="match-opponent">${opp}</span></div><div class="match-score">🏓 ${m.score||"-"}</div><div class="match-rating"><span class="${deltaCls}">${deltaText} Rating</span>${ba.before&&ba.after?` · ${ba.before} → ${ba.after}`:""}</div><div class="match-date">${displayDate(m.matchDate||m.timestamp)}</div></div></div>`}).join("")}</div></div>`}
function ratingHistoryHTML(name){
 const list=playerMatches(name)
  .map((match,index)=>({match,index,ba:beforeAfter(match,name)}))
  .filter(item=>item.ba.before!==""&&item.ba.before!==null&&item.ba.before!==undefined&&item.ba.after!==""&&item.ba.after!==null&&item.ba.after!==undefined)
  .sort((a,b)=>{
   const ta=new Date(a.match.timestamp||a.match.matchDate||0).getTime();
   const tb=new Date(b.match.timestamp||b.match.matchDate||0).getTime();
   if(Number.isFinite(ta)&&Number.isFinite(tb)&&ta!==tb)return ta-tb;
   return a.index-b.index;
  })
  .map(item=>({...item,before:Number(item.ba.before),after:Number(item.ba.after)}))
  .filter(item=>Number.isFinite(item.before)&&Number.isFinite(item.after));

 if(!list.length)return`<section class="profile-panel doubles-rating-history-panel">
  <div class="doubles-rating-history-heading"><div><h3>📈 Rating History</h3><p>Recorded from accepted singles matches</p></div><span class="doubles-rating-history-tag">LIVE HISTORY</span></div>
  <div class="doubles-rating-empty"><span class="doubles-rating-empty-icon">📊</span><strong>Rating history starts here</strong><p>The chart will appear after this player has a match with recorded before-and-after ratings.</p></div>
 </section>`;

 const points=[{rating:list[0].before,label:"Starting rating"}];
 list.forEach((item,index)=>{
  const previous=points[points.length-1].rating;
  if(item.before!==previous)points.push({rating:item.before,label:`Before match ${index+1}`});
  points.push({rating:item.after,label:`Match ${index+1}`});
 });
 const values=points.map(point=>point.rating);
 const actualMin=Math.min(...values),actualMax=Math.max(...values);
 const baseRange=Math.max(40,actualMax-actualMin);
 const minRating=Math.floor((actualMin-baseRange*.15)/10)*10;
 const maxRating=Math.ceil((actualMax+baseRange*.15)/10)*10;
 const range=Math.max(1,maxRating-minRating);
 const width=640,height=230,padLeft=54,padRight=18,padTop=18,padBottom=34;
 const plotWidth=width-padLeft-padRight,plotHeight=height-padTop-padBottom;
 const xAt=index=>padLeft+(points.length===1?plotWidth/2:index/(points.length-1)*plotWidth);
 const yAt=value=>padTop+((maxRating-value)/range)*plotHeight;
 const grid=Array.from({length:5},(_,index)=>{
  const value=maxRating-range*index/4,y=padTop+plotHeight*index/4;
  return `<g class="doubles-rating-grid-row"><line x1="${padLeft}" y1="${y}" x2="${width-padRight}" y2="${y}"/><text x="${padLeft-10}" y="${y+4}" text-anchor="end">${Math.round(value)}</text></g>`;
 }).join("");
 const coordinates=points.map((point,index)=>`${xAt(index)},${yAt(point.rating)}`).join(" ");
 const dots=points.map((point,index)=>`<circle class="doubles-rating-dot" cx="${xAt(index)}" cy="${yAt(point.rating)}" r="${index===points.length-1?5:3.5}"><title>${point.label}: ${point.rating}</title></circle>`).join("");
 const first=points[0].rating,last=points[points.length-1].rating,delta=last-first;
 const deltaText=(delta>0?"+":"")+delta,deltaClass=delta>0?"up":delta<0?"down":"flat";
 const peak=Math.max(...values);
 const firstDate=displayDate(list[0].match.matchDate||list[0].match.timestamp);
 const lastDate=displayDate(list[list.length-1].match.matchDate||list[list.length-1].match.timestamp);
 return `<section class="profile-panel doubles-rating-history-panel">
  <div class="doubles-rating-history-heading"><div><h3>📈 Rating History</h3><p>Recorded from accepted singles matches</p></div><span class="doubles-rating-history-tag">LIVE HISTORY</span></div>
  <div class="doubles-rating-chart-wrap"><svg class="doubles-rating-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Singles rating history from ${first} to ${last}">${grid}<polyline class="doubles-rating-line" points="${coordinates}"/>${dots}</svg></div>
  <div class="doubles-rating-chart-dates"><span>${firstDate}</span><span>${lastDate}</span></div>
  <div class="doubles-rating-chart-summary">
   <div><small>Starting Rating</small><strong>${first}</strong></div>
   <div><small>Latest Recorded</small><strong>${last}</strong></div>
   <div><small>Net Change</small><strong class="doubles-rating-delta ${deltaClass}">${deltaText}</strong></div>
   <div><small>Recorded Peak</small><strong>${peak}</strong></div>
  </div>
 </section>`;
}
function headToHeadHTML(name){const map={};playerMatches(name).forEach(m=>{const opp=opponentOf(m,name);if(!opp)return;const key=slug(opp);if(!map[key])map[key]={opp,w:0,l:0,total:0};if(isWin(m,name))map[key].w++;else map[key].l++;map[key].total++});const rows=Object.values(map).sort((a,b)=>b.total-a.total).slice(0,6);if(!rows.length)return`<div class="profile-panel"><h3>🤝 Head to Head</h3><p class="muted">No head-to-head data yet.</p></div>`;return`<div class="profile-panel"><h3>🤝 Head to Head</h3><div class="h2h-list">${rows.map(r=>`<div class="h2h-row"><span data-player="${encodeURIComponent(r.opp)}">${r.opp}</span><strong>${r.w}-${r.l}</strong><small>${r.total} matches</small></div>`).join("")}</div></div>`}
function rankLabel(rank){const v=String(rank||"").trim();if(v=="1")return"🥇 1";if(v=="2")return"🥈 2";if(v=="3")return"🥉 3";return v||"-"}
function avatarUrl(db){if(!db?.id)return"";return `avatars/${db.id}.jpg`}
function avatarHTML(db,cls="avatar"){
  const src=avatarUrl(db);
  const kind=String(cls||"");
  const profile=kind.includes("profile-avatar");
  const loading=profile?"eager":"lazy";
  const priority=profile?"high":"low";
  return `<div class="${cls}">${src?`<img src="${src}" alt="${db?.name||"Player"}" loading="${loading}" decoding="async" fetchpriority="${priority}" onerror="this.parentElement.textContent='👤'">`:"👤"}</div>`;
}
function findDbByName(name){const s=slug(name);return playerDb.find(p=>slug(p.name)===s)||playerDb.find(p=>slug(p.name).includes(s)||s.includes(slug(p.name)))}
function findLbByName(name){const s=slug(name);return singlesPlayers.find(p=>slug(p.name)===s)||singlesPlayers.find(p=>slug(p.name).includes(s)||s.includes(slug(p.name)))||{rating:"1500",peak:"1500",rank:"-",record:"0-0",winRate:"-"}}
function parseRecord(record){
  const m=String(record||"0-0").match(/(\d+)\s*-\s*(\d+)/);
  return {wins:m?Number(m[1]):0, losses:m?Number(m[2]):0};
}
function currentStreak(name){
  const list=playerMatches(name).slice().reverse();
  if(!list.length)return "-";
  const firstWin=isWin(list[0],name);
  let count=0;
  for(const m of list){ if(isWin(m,name)===firstWin)count++; else break; }
  return (firstWin?"🔥 W":"L")+count;
}
function achievementHTML(lb,name){
  const rec=parseRecord(lb.record);
  const rank=Number(lb.rank);
  const matches=rec.wins+rec.losses;
  const wins=rec.wins;
  const list=[];
  if(wins>0)list.push(["🥇","First Win"]);
  if(wins>=5)list.push(["🔥","5 Wins"]);
  if(matches>=10)list.push(["💯","10 Matches"]);
  if(rank>0&&rank<=3)list.push(["🏆","Top 3"]);
  if(rank===1)list.push(["👑","Rank #1"]);
  const upset=playerMatches(name).some(m=>{
    const ba=beforeAfter(m,name), before=Number(ba.before);
    const opp=opponentOf(m,name);
    const oba=beforeAfter(m,opp), ob=Number(oba.before);
    return isWin(m,name)&&!isNaN(before)&&!isNaN(ob)&&(ob-before)>=80;
  });
  if(upset)list.push(["⚡","Giant Killer"]);
  if(!list.length)list.push(["🌱","New Player"]);
  return `<div class="profile-panel achievements-panel"><h3>🏅 Achievements</h3><div class="achievement-grid">${list.map(a=>`<div class="achievement"><span>${a[0]}</span><strong>${a[1]}</strong></div>`).join("")}</div></div>`;
}
function careerSummaryHTML(lb,name){
  const rec=parseRecord(lb.record);
  const matches=rec.wins+rec.losses;

  return `<div class="profile-panel career-panel">
    <h3>📜 Career Summary</h3>
    <div class="career-grid career-grid-compact">
      <div><small>Matches</small><strong>${matches}</strong></div>
      <div><small>Wins</small><strong>${rec.wins}</strong></div>
      <div><small>Losses</small><strong>${rec.losses}</strong></div>
      <div><small>Current Streak</small><strong>${currentStreak(name)}</strong></div>
    </div>
  </div>`;
}
function profileStatCard(label,value,icon){return `<div class="stat pro-stat"><span>${icon}</span><small>${label}</small><strong>${value}</strong></div>`}

function splitTeamName(teamName){
  const text = String(teamName || "");
  const parts = text
    .split(/\s*(?:\/|&|\+|,| and )\s*/i)
    .map(p => p.trim())
    .filter(Boolean);
  return parts.length ? parts : [text];
}

function teamCellHTML(teamName,tierIconHtml=""){
  const members=splitTeamName(teamName);

  const masterTeam=doublesTeamMaster.find(team=>
    slug(team.name)===slug(teamName)
  );

  const teamId=masterTeam?.teamId||"";

  if(members.length<2){
    const db=findDbByName(teamName);

    return `
      <div class="team-cell"
        ${teamId ? `data-doubles-team="${encodeURIComponent(teamId)}"` : ""}>
        
        <div class="player-cell">
          ${avatarHTML(db,"row-avatar")}
          <div class="leaderboard-name-wrap">
            <span class="leaderboard-name-text">${teamName}</span>
            ${tierIconHtml}
          </div>
        </div>

        ${teamId ? `<span class="team-id-link">${teamId} ↗</span>` : ""}
      </div>
    `;
  }

  return `
    <div class="team-cell"
      ${teamId ? `data-doubles-team="${encodeURIComponent(teamId)}"` : ""}>

      <div class="team-members" style="display:flex;align-items:center;gap:10px;flex-wrap:nowrap;">        ${members.map(member=>{
          const db=findDbByName(member);

          return `
            <div class="team-member"
              data-player="${encodeURIComponent(member)}">
              ${avatarHTML(db,"row-avatar")}
             
<span class="mytt-member-name" title="${member}">${member}</span>

            </div>
          `;
        }).join('<span class="team-plus">+</span>')}
      </div>

      ${teamId ? `<span class="team-id-link">${teamId} ↗</span>` : ""}

      ${tierIconHtml}
    </div>
  `;
}
function makeRow(item){const db=findDbByName(item.name);const tr=document.createElement("tr");tr.className="rank-"+String(item.rank||"").trim();const mobileTierIcon=leaderboardTierIconHTML(item.rating);const nameHtml=item.type==="doubles"?teamCellHTML(item.name,mobileTierIcon):`<div class="player-cell">${avatarHTML(db,"row-avatar")}<div class="leaderboard-name-wrap">
<span class="leaderboard-name-text">${item.name} ↗</span>
${item.type==="singles" && String(item.name||"").trim()==="Fan Zhendong"
  ? `<span class="reference-badge">REFERENCE</span>`
  : ""}
${mobileTierIcon}</div></div>`;tr.innerHTML=`<td><span class="rank-badge">${rankLabel(item.rank)}</span></td><td class="name" ${item.type==="doubles"?"":`data-player="${encodeURIComponent(item.name)}"`}>${nameHtml}</td><td>${tierHTML(item.rating)}</td><td class="rating">${item.rating}</td><td>${item.record}</td><td>${item.winRate}</td><td>${item.peak}</td>`;
  return tr;
}
const LEADERBOARD_INITIAL_COUNT=10;
const LEADERBOARD_STEP=10;

const leaderboardVisibleCount={
  singles:LEADERBOARD_INITIAL_COUNT,
  doubles:LEADERBOARD_INITIAL_COUNT
};
const leaderboardView={singles:"region",doubles:"region"};
const leaderboardFilterVisible={singles:true,doubles:true};
const leaderboardFilterState={
  singles:{region:"All Malaysia",club:"all"},
  doubles:{region:"All Malaysia",club:"all"}
};

// MYTT Phase 1 region ranking. Klang Valley intentionally combines
// Selangor + Kuala Lumpur, while legacy Ipoh records are treated as Perak.
// All Malaysia includes only the regions selected for Phase 1.
const MYTT_MALAYSIAN_REGIONS=new Set([
  "Klang Valley","Johor","Kedah","Kelantan","Melaka","Negeri Sembilan",
  "Pahang","Penang","Perak","Terengganu"
]);
const MYTT_JOIN_REGION_OPTIONS=[
  "Klang Valley","Johor","Kedah","Kelantan","Melaka","Negeri Sembilan",
  "Pahang","Penang","Perak","Terengganu","Australia"
];
const MYTT_CLUB_OPTIONS=[
  "Jomnittaku Jom365dayPingPong Center",
  "HTT Sports Center",
  "SEQ Seniors Table Tennis Challenge Series"
];
const MYTT_CLUB_DISPLAY_NAMES={
  "Jomnittaku Jom365dayPingPong Center":"Jom Nittaku",
  "HTT Sports Center":"HTT Sports Center",
  "SEQ Seniors Table Tennis Challenge Series":"SEQ Seniors Table Tennis Challenge Series"
};
function displayClubName(name){
  return MYTT_CLUB_DISPLAY_NAMES[name]||name;
}
function normalizeLeaderboardRegion(value){
  const raw=String(value||"").trim();
  if(!raw)return "";
  const key=raw.toLowerCase().replace(/[()]/g," ").replace(/[&]/g," and ").replace(/\s+/g," ").trim();
  const aliases={
    "ipoh":"Perak",
    "perak":"Perak",
    "pulau pinang":"Penang",
    "penang":"Penang",
    "malacca":"Melaka",
    "melaka":"Melaka",
    "selangor":"Klang Valley",
    "kuala lumpur":"Klang Valley",
    "kl":"Klang Valley",
    "selangor and kuala lumpur":"Klang Valley",
    "kuala lumpur and selangor":"Klang Valley",
    "klang valley":"Klang Valley",
    "klang valley selangor and kuala lumpur":"Klang Valley"
  };
  if(aliases[key])return aliases[key];
  return MYTT_JOIN_REGION_OPTIONS.find(region=>region.toLowerCase()===key)
    ||[...MYTT_MALAYSIAN_REGIONS].find(region=>region.toLowerCase()===key)
    ||raw;
}
function leaderboardRegion(type){
  return leaderboardFilterState[type]?.region
    ||document.getElementById(type+"RegionFilter")?.value
    ||"All Malaysia";
}
function leaderboardClub(type){
  return leaderboardFilterState[type]?.club||"";
}
function matchesLeaderboardRegion(region,selected){
  const normalized=normalizeLeaderboardRegion(region);
  if(selected==="All Malaysia")return MYTT_MALAYSIAN_REGIONS.has(normalized);
  return normalized===normalizeLeaderboardRegion(selected);
}
function doublesTeamRegion(teamName){
  const key=value=>String(value||"").trim().replace(/\s+/g," ").toLowerCase();
  const matches=doublesTeamMaster.filter(team=>key(team.name)===key(teamName));
  return matches.length===1 ? matches[0].region : "";
}
function getLeaderboardItems(type){
  const selected=leaderboardRegion(type);
  const items=type==="doubles" ? doublesTeams : singlesPlayers;
  if(selected==="all")return items;
  return items.filter(item=>{
    if(type==="singles")return matchesLeaderboardRegion(findDbByName(item.name)?.region,selected);
    return matchesLeaderboardRegion(doublesTeamRegion(item.name),selected);
  }).map((item,index)=>({...item,rank:String(index+1)}));
}

function normalizeClubName(value){
  const raw=String(value||"").trim();
  if(!raw||raw.toLowerCase()==="independent player")return "";
  return MYTT_CLUB_OPTIONS.find(name=>name.toLowerCase()===raw.toLowerCase())||"";
}
function ratingValue(value){
  const number=Number(String(value??"").replace(/,/g,"").trim());
  return Number.isFinite(number)?number:null;
}
function getClubRankingItems(type){
  const buckets=new Map(MYTT_CLUB_OPTIONS.map(name=>[name,[]]));

  if(type==="singles"){
    singlesPlayers.forEach(item=>{
      const db=findDbByName(item.name);
      const club=normalizeClubName(db?.club);
      const rating=ratingValue(item.rating);
      if(!club||rating===null)return;
      buckets.get(club).push({name:item.name,rating:rating});
    });
  }else{
    const playersById=new Map(playerDb.map(player=>[String(player.id||"").trim(),player]));
    const teamsByName=new Map(doublesTeamMaster.map(team=>[slug(team.name),team]));
    doublesTeams.forEach(item=>{
      const team=teamsByName.get(slug(item.name));
      if(!team||!team.player1Id||!team.player2Id)return;
      if(String(team.status||"").trim().toUpperCase()!=="ACTIVE")return;
      const player1=playersById.get(String(team.player1Id).trim());
      const player2=playersById.get(String(team.player2Id).trim());
      if(!player1||!player2)return;
      const club1=normalizeClubName(player1.club);
      const club2=normalizeClubName(player2.club);
      if(!club1||club1!==club2)return;
      const rating=ratingValue(item.rating);
      if(rating===null)return;
      buckets.get(club1).push({name:item.name,rating:rating});
    });
  }

  const ranked=[...buckets.entries()].map(([name,entries])=>{
    entries.sort((a,b)=>b.rating-a.rating);
    const topEntries=entries.slice(0,5);
    if(topEntries.length<5)return null;
    const average=topEntries.reduce((sum,item)=>sum+item.rating,0)/5;
    return{name,entries,topEntries,count:entries.length,qualified:true,average,rank:null};
  }).filter(Boolean).sort((a,b)=>b.average-a.average||a.name.localeCompare(b.name));

  ranked.forEach((item,index)=>{item.rank=index+1;});
  const selectedClub=leaderboardClub(type);
  if(!selectedClub)return [];
  return selectedClub==="all" ? ranked : ranked.filter(item=>item.name===selectedClub);
}
function escapeClubHTML(value){
  return String(value||"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function updateLeaderboardViewUI(type){
  const mode=leaderboardView[type]||"region";
  document.querySelectorAll(`[data-leaderboard-type="${type}"]`).forEach(button=>{
    const active=button.dataset.leaderboardMode===mode;
    button.classList.toggle("active",active);
    button.setAttribute("aria-selected",String(active));
  });

  const toolbar=document.getElementById(type+"RegionToolbar");
  if(!toolbar)return;

  const label=toolbar.querySelector("label");
  const select=toolbar.querySelector("select");
  if(!select)return;

  if(!select.dataset.regionOptions){
    select.dataset.regionOptions=select.innerHTML;
  }

  // Keep the leaderboard visible. Only reveal its filter after a mode button is tapped.
  toolbar.classList.toggle("is-hidden",!leaderboardFilterVisible[type]);

  if(mode==="club"){
    if(label)label.textContent="CLUB";
    const options=[
      {value:"all",label:"All Clubs"},
      ...MYTT_CLUB_OPTIONS.map(name=>({value:name,label:displayClubName(name)}))
    ];
    select.innerHTML=options.map(option=>
      `<option value="${escapeClubHTML(option.value)}">${escapeClubHTML(option.label)}</option>`
    ).join("");
    select.setAttribute("aria-label",`Filter ${type} club ranking by club`);
    select.dataset.pickerMode="club";
    select.value=leaderboardClub(type)||"all";
    if(!select.value)select.value="all";
    leaderboardFilterState[type].club=select.value;
  }else{
    if(label)label.textContent=type==="doubles"?"TEAM REGION":"REGION";
    select.innerHTML=select.dataset.regionOptions;
    select.setAttribute("aria-label",`Filter ${type} ranking by region`);
    select.dataset.pickerMode="region";
    select.value=leaderboardRegion(type)||"All Malaysia";
  }

  select.dispatchEvent(new Event("mytt:refresh-picker-options"));
}
function renderClubLeaderboardRows(type){
  const body=document.getElementById(leaderboardBodyId(type));
  const head=document.getElementById(type+"Head");
  const controls=document.getElementById(leaderboardControlsId(type));
  const boardCard=body?.closest(".board-card");
  if(!body)return;

  if(boardCard)boardCard.style.display="";
  const selectedClub=leaderboardClub(type)||"all";
  body.innerHTML="";

  if(head){
    head.innerHTML=type==="doubles"
      ?`<tr><th>Rank</th><th>Club</th><th>Eligible Teams</th><th>Top 5 Avg Rating</th></tr>`
      :`<tr><th>Rank</th><th>Club</th><th>Rated Players</th><th>Top 5 Avg Rating</th></tr>`;
  }

  const clubs=getClubRankingItems(type);
  if(!clubs.length){
    if(controls){
      controls.innerHTML=`<div class="leaderboard-showing">No qualified club rankings yet. A minimum of 5 ${type==="doubles"?"eligible teams":"approved rated players"} is required per club.</div>`;
    }
    updateLeaderboardViewUI(type);
    return;
  }

  const visibleClubs=selectedClub==="all"
    ?clubs
    :clubs.filter(item=>item.name===selectedClub);

  if(!visibleClubs.length){
    const selectedName=displayClubName(selectedClub);
    if(controls){
      controls.innerHTML=`<div class="leaderboard-showing">${escapeClubHTML(selectedName)} has no qualified ranking yet.</div>`;
    }
    updateLeaderboardViewUI(type);
    return;
  }

  visibleClubs.forEach(item=>{
    const tr=document.createElement("tr");
    const countLabel=type==="doubles"?`${item.count} teams`:`${item.count} players`;
    tr.innerHTML=`<td>#${item.rank}</td><td class="name"><strong>${escapeClubHTML(displayClubName(item.name))}</strong></td><td>${countLabel}<small class="club-ranking-subtext">Top 5 used</small></td><td class="rating">${Math.round(item.average).toLocaleString()}</td>`;
    body.appendChild(tr);
  });

  if(controls){
    const note=type==="doubles"
      ?"Top 5 average rating · Minimum 5 eligible teams · Both partners must belong to the same club."
      :"Top 5 average rating · Minimum 5 approved rated players.";
    controls.innerHTML=`<div class="leaderboard-showing">${note}</div>`;
  }
  updateLeaderboardViewUI(type);
}

function leaderboardBodyId(type){
  return type==="doubles" ? "doublesBody" : "singlesBody";
}

function leaderboardControlsId(type){
  return type==="doubles"
    ? "doublesLeaderboardControls"
    : "singlesLeaderboardControls";
}

function renderLeaderboardControls(type){
  const controls=document.getElementById(leaderboardControlsId(type));
  if(!controls)return;

  if(leaderboardView[type]==="club"){
    controls.innerHTML=`<div class="leaderboard-showing">Top 5 average rating · Minimum 5 eligible ${type==="doubles"?"teams":"rated players"}.</div>`;
    return;
  }

  const items=getLeaderboardItems(type);
  const total=items.length;
  const noun=type==="doubles" ? "teams" : "players";

  if(!total){
    controls.innerHTML="";
    return;
  }

  const visible=Math.min(
    leaderboardVisibleCount[type]||LEADERBOARD_INITIAL_COUNT,
    total
  );

  if(total<=LEADERBOARD_INITIAL_COUNT){
    controls.innerHTML=`
      <div class="leaderboard-showing">
        Showing all ${total} ${noun}
      </div>
    `;
    return;
  }

  const allShown=visible>=total;

  controls.innerHTML=`
    <button
      type="button"
      class="leaderboard-expand-btn"
      data-leaderboard-toggle="${type}"
      data-leaderboard-action="${allShown?"less":"more"}"
    >
      <span class="leaderboard-expand-icon">${allShown?"↑":"↓"}</span>
      ${allShown?"Show Less":`Show More ${type==="doubles"?"Teams":"Players"}`}
    </button>

    <div class="leaderboard-showing">
      Showing ${visible} of ${total} ${noun}
    </div>
  `;
}

function renderLeaderboardRows(type){
  const body=document.getElementById(leaderboardBodyId(type));
  if(!body)return;

  if(leaderboardView[type]==="club"){
    renderClubLeaderboardRows(type);
    return;
  }

  const boardCard=body.closest(".board-card");
  if(boardCard)boardCard.style.display="";
  const head=document.getElementById(type+"Head");
  if(head){
    head.innerHTML=type==="doubles"
      ?`<tr><th>Rank</th><th>Team</th><th>Tier</th><th>Rating</th><th>W-L</th><th>Win %</th><th>Peak</th></tr>`
      :`<tr><th>Rank</th><th>Player</th><th>Tier</th><th>Rating</th><th>W-L</th><th>Win %</th><th>Peak</th></tr>`;
  }
  updateLeaderboardViewUI(type);
  const items=getLeaderboardItems(type);
  body.innerHTML="";

  if(!items.length){
    const selectedRegion=leaderboardRegion(type);
    const emptyMessage=selectedRegion==="all" ? "No data yet."
      : type==="doubles" ? "No teams match this region yet." : `No players assigned to ${selectedRegion} yet.`;
    body.innerHTML=`<tr><td colspan="7" class="loading">${emptyMessage}</td></tr>`;
    renderLeaderboardControls(type);
    return;
  }

  const visible=Math.min(
    leaderboardVisibleCount[type]||LEADERBOARD_INITIAL_COUNT,
    items.length
  );

  items.slice(0,visible).forEach((item,index)=>{
    const row=makeRow(item);
    body.appendChild(row);

    // Load the avatars users are most likely to see first.
    // Keep rank badges and below-the-fold rows lazy so they do not compete
    // with the player photos for the browser's limited high-priority slots.
    row.querySelectorAll(".row-avatar img").forEach(img=>{
      img.loading=index<5?"eager":"lazy";
      img.fetchPriority=index<2?"high":"low";
    });
  });

  renderLeaderboardControls(type);
}

function changeLeaderboardVisible(type,action){
  const items=getLeaderboardItems(type);
  if(!items.length)return;

  if(action==="less"){
    leaderboardVisibleCount[type]=LEADERBOARD_INITIAL_COUNT;
  }else{
    leaderboardVisibleCount[type]=Math.min(
      (leaderboardVisibleCount[type]||LEADERBOARD_INITIAL_COUNT)+LEADERBOARD_STEP,
      items.length
    );
  }

  renderLeaderboardRows(type);

  if(action==="less"){
    document.getElementById(type)?.scrollIntoView({
      behavior:"smooth",
      block:"start"
    });
  }
}

async function loadLeaderboard(csvUrl,bodyId,statusId,type,label){
  const body=document.getElementById(bodyId);
  const status=document.getElementById(statusId);

  try{
    const rows=await fetchRows(csvUrl);
    const items=rows.map(row=>rowToLb(row,type));

    if(type==="singles")singlesPlayers=items;
    if(type==="doubles")doublesTeams=items;

    if(!items.length){
      if(!leaderboardView[type]){
        renderLeaderboardRows(type);
      }else if(leaderboardView[type]==="club"){
        renderClubLeaderboardRows(type);
      }else{
        body.innerHTML=`<tr><td colspan="7" class="loading">No data yet.</td></tr>`;
        renderLeaderboardControls(type);
      }
      status.textContent="No data";
      return;
    }

    renderLeaderboardRows(type);

    status.textContent=
      "Updated "+
      new Date().toLocaleTimeString([],{
        hour:"2-digit",
        minute:"2-digit"
      });

    renderSearch();
    renderPlayers();

  }catch(e){
    console.error(e);
    body.innerHTML=`<tr><td colspan="7" class="loading">Failed to load ${label} leaderboard.</td></tr>`;
    status.textContent="Load failed";

    const controls=document.getElementById(leaderboardControlsId(type));
    if(controls)controls.innerHTML="";
  }
}

function refreshLeaderboardAvatarRowsIfNeeded(){
  const signature=playerDb
    .map(p=>[
      String(p.id||"").trim(),
      slug(p.name),
      String(p.region||"").trim().toLowerCase(),
      String(p.club||"").trim().toLowerCase()
    ].join(":"))
    .sort()
    .join("|");

  if(signature===playerDbAvatarSignature)return;

  playerDbAvatarSignature=signature;

  if(singlesPlayers.length){
    renderLeaderboardRows("singles");
  }

  if(doublesTeams.length){
    renderLeaderboardRows("doubles");
  }
}
async function loadPlayerDb(){
  try{
    let regionIndex=10;
    let clubIndex=-1;
    const rows=await fetchRows(config.playerDbCsv,headers=>{
      const keys=headers.map(value=>String(value||"").trim().toLowerCase());
      const detectedRegion=keys.indexOf("region");
      const detectedClub=keys.indexOf("club");
      if(detectedRegion>=0)regionIndex=detectedRegion;
      if(detectedClub>=0)clubIndex=detectedClub;
    });
    // Never publish Pending, Rejected or unreviewed player profiles, even if
    // there are temporarily no Approved rows (fail closed).
    playerDb=rows.map(row=>rowToDb(row,regionIndex,clubIndex)).filter(p=>
      p.id && p.name && String(p.status||"").trim().toLowerCase()==="approved"
    );
    playerDbLoaded=true;
    refreshLeaderboardAvatarRowsIfNeeded();
    renderPlayers();
    renderEventRegistrationPlayerPicker(document.activeElement?.id==="eventRegistrationPlayerName");
  }catch(e){
    console.error(e);
    // A failed refresh must not expose stale/unreviewed player data.
    playerDb=[];
    playerDbLoaded=true;
    refreshLeaderboardAvatarRowsIfNeeded();
    renderPlayers();
    renderEventRegistrationPlayerPicker(document.activeElement?.id==="eventRegistrationPlayerName");
  }
}
function playerItem(name){const db=findDbByName(name);const lb=findLbByName(db?.name||name);return{db,lb,name:db?.name||name}}
function openProfile(name){
    const decodedName=decodeURIComponent(name||"");

  if(decodedName==="Fan Zhendong"){
    const lb=singlesPlayers.find(p=>
      String(p.name||"").trim()==="Fan Zhendong"
    ) || {
      rating:"2300",
      peak:"2300",
      rank:"1",
      record:"0-0",
      winRate:"-"
    };

    document.getElementById("profileContent").innerHTML=`
      <section class="profile-hero-pro">
        <div class="profile-hero-bg"></div>

        <div class="profile-hero-main">
          <div class="profile-avatar profile-avatar-pro">★</div>

          <div class="profile-identity">
            <p class="profile-kicker">REFERENCE PLAYER</p>

            <h3>Fan Zhendong</h3>

            <div class="profile-badges">
              <span class="id-pill">REFERENCE</span>
              ${tierHTML(lb.rating)}
              <span class="rank-pill">Rank #${lb.rank||"1"}</span>
            </div>
          </div>
        </div>
      </section>

      <div class="profile-stats profile-stats-pro profile-stats-core">
        ${profileStatCard("Reference Rating",lb.rating||"2300","📊")}
        ${profileStatCard("Peak Rating",lb.peak||"2300","🚀")}
        ${profileStatCard("Status","REFERENCE","⭐")}
      </div>

      <div class="profile-panel">
        <h3>⭐ Reference Benchmark</h3>

        <p style="line-height:1.7;margin:0;">
          This player is included for rating comparison only and is not an official MYTT participant.
        </p>
      </div>

      <div class="profile-panel">
        <h3>🏓 Official MYTT Match History</h3>

        <div class="equipment-row">
          <small>Match History</small>
          <strong>No official MYTT matches</strong>
        </div>
      </div>
    `;

    document.getElementById("profileModal").classList.remove("hidden");
    return;
  }
  const {db,lb,name:playerName}=playerItem(decodeURIComponent(name));
  const rec=parseRecord(lb.record);
  const matches=rec.wins+rec.losses;

  document.getElementById("profileContent").innerHTML=`
    <section class="profile-hero-pro">
      <div class="profile-hero-bg"></div>

      <div class="profile-hero-main">
        ${avatarHTML(db,"profile-avatar profile-avatar-pro")}

        <div class="profile-identity">
          <p class="profile-kicker">MYTT Player Profile</p>
          <h3>${playerName}</h3>

          <div class="profile-badges">
            <span class="id-pill">${db?.id||"MYTT Player"}</span>
            ${tierHTML(lb.rating)}
            <span class="rank-pill">Rank #${lb.rank||"-"}</span>
          </div>
        </div>
      </div>
    </section>

    <div class="profile-stats profile-stats-pro profile-stats-core">
      ${profileStatCard("Current Rating",lb.rating,"📊")}
      ${profileStatCard("Peak Rating",lb.peak,"🚀")}
      ${profileStatCard("Win Rate",lb.winRate,"🎯")}
    </div>

    ${rankJourneyHTML(lb.rating)}
    ${careerSummaryHTML(lb,playerName)}

    <div class="profile-panel">
      <h3>🏓 Player Info</h3>

      <div class="equipment-row">
        <small>Grip</small>
        <strong>${db?.grip||"-"}</strong>
      </div>

      <div class="equipment-row">
        <small>Hand</small>
        <strong>${db?.hand||"-"}</strong>
      </div>

      <div class="equipment-row">
        <small>Blade</small>
        <strong>${db?.blade||"-"}</strong>
      </div>

      <div class="equipment-row">
        <small>FH Rubber</small>
        <strong>${db?.fh||"-"}</strong>
      </div>

      <div class="equipment-row">
        <small>BH Rubber</small>
        <strong>${db?.bh||"-"}</strong>
      </div>

      <div class="equipment-row">
        <small>Member Since</small>
        <strong>${db?.joined||"-"}</strong>
      </div>
    </div>

    ${recentMatchesHTML(playerName)}
    ${ratingHistoryHTML(playerName)}
    ${headToHeadHTML(playerName)}
    ${achievementHTML(lb,playerName)}
  `;

  document.getElementById("profileModal").classList.remove("hidden");
}
function doublesRatingHistoryHTML(teamId){
  const normalizedId=String(teamId||"").trim().toUpperCase();
  const recordedMatches=doublesMatchResults
    .map((match,index)=>({match,index}))
    .filter(item=>{
      const m=item.match;
      return String(m.teamAId||"").trim().toUpperCase()===normalizedId ||
        String(m.teamBId||"").trim().toUpperCase()===normalizedId;
    })
    // Rating history follows the order in which the rating engine processed matches,
    // not a potentially back-dated match date.
    .sort((a,b)=>{
      const ta=new Date(a.match.timestamp||a.match.matchDate||0).getTime();
      const tb=new Date(b.match.timestamp||b.match.matchDate||0).getTime();
      if(Number.isFinite(ta)&&Number.isFinite(tb)&&ta!==tb)return ta-tb;
      return a.index-b.index;
    })
    .map(item=>{
      const m=item.match;
      const isA=String(m.teamAId||"").trim().toUpperCase()===normalizedId;
      const beforeRaw=isA?m.teamABefore:m.teamBBefore;
      const afterRaw=isA?m.teamAAfter:m.teamBAfter;
      // Empty legacy cells must stay missing; Number("") would become 0
      // and incorrectly fabricate a pre-upgrade rating point.
      const before=beforeRaw===""||beforeRaw===null||beforeRaw===undefined?NaN:Number(beforeRaw);
      const after=afterRaw===""||afterRaw===null||afterRaw===undefined?NaN:Number(afterRaw);
      return {match:m,before,after};
    })
    .filter(item=>Number.isFinite(item.before)&&Number.isFinite(item.after));

  if(!recordedMatches.length){
    return `<section class="profile-panel doubles-rating-history-panel">
      <div class="doubles-rating-history-heading">
        <h3>📈 Rating History</h3>
        <span class="doubles-rating-history-tag">TRACKING ENABLED</span>
      </div>
      <div class="doubles-rating-empty">
        <span class="doubles-rating-empty-icon">📊</span>
        <strong>Rating history starts here</strong>
        <p>The chart will appear after this team completes its first accepted rating match following this upgrade. Previous matches are kept, but their ratings are not reconstructed.</p>
      </div>
    </section>`;
  }

  const points=[{rating:recordedMatches[0].before,label:"Starting rating"}];
  recordedMatches.forEach((item,index)=>{
    const previous=points[points.length-1].rating;
    // Keep a visible step if a team rating was manually adjusted between matches.
    if(item.before!==previous){
      points.push({rating:item.before,label:`Before match ${index+1}`});
    }
    points.push({rating:item.after,label:`Match ${index+1}`});
  });

  const values=points.map(point=>point.rating);
  const actualMin=Math.min(...values);
  const actualMax=Math.max(...values);
  const baseRange=Math.max(40,actualMax-actualMin);
  const minRating=Math.floor((actualMin-baseRange*.15)/10)*10;
  const maxRating=Math.ceil((actualMax+baseRange*.15)/10)*10;
  const range=Math.max(1,maxRating-minRating);
  const width=640,height=230,padLeft=54,padRight=18,padTop=18,padBottom=34;
  const plotWidth=width-padLeft-padRight;
  const plotHeight=height-padTop-padBottom;
  const xAt=index=>padLeft+(points.length===1?plotWidth/2:(index/(points.length-1))*plotWidth);
  const yAt=value=>padTop+((maxRating-value)/range)*plotHeight;
  const grid=Array.from({length:5},(_,index)=>{
    const value=maxRating-(range*index/4);
    const y=padTop+(plotHeight*index/4);
    return `<g class="doubles-rating-grid-row"><line x1="${padLeft}" y1="${y}" x2="${width-padRight}" y2="${y}"/><text x="${padLeft-10}" y="${y+4}" text-anchor="end">${Math.round(value)}</text></g>`;
  }).join("");
  const coordinates=points.map((point,index)=>`${xAt(index)},${yAt(point.rating)}`).join(" ");
  const dots=points.map((point,index)=>`<circle class="doubles-rating-dot" cx="${xAt(index)}" cy="${yAt(point.rating)}" r="${index===points.length-1?5:3.5}"><title>${point.label}: ${point.rating}</title></circle>`).join("");
  const first=points[0].rating;
  const last=points[points.length-1].rating;
  const delta=last-first;
  const deltaText=(delta>0?"+":"")+delta;
  const deltaClass=delta>0?"up":delta<0?"down":"flat";
  const peak=Math.max(...values);
  const firstDate=displayDate(recordedMatches[0].match.matchDate||recordedMatches[0].match.timestamp);
  const lastMatch=recordedMatches[recordedMatches.length-1].match;
  const lastDate=displayDate(lastMatch.matchDate||lastMatch.timestamp);

  return `<section class="profile-panel doubles-rating-history-panel">
    <div class="doubles-rating-history-heading">
      <div><h3>📈 Rating History</h3><p>Recorded from the first match after this upgrade</p></div>
      <span class="doubles-rating-history-tag">LIVE HISTORY</span>
    </div>
    <div class="doubles-rating-chart-wrap">
      <svg class="doubles-rating-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Doubles team rating history from ${first} to ${last}">
        ${grid}
        <polyline class="doubles-rating-line" points="${coordinates}"/>
        ${dots}
      </svg>
    </div>
    <div class="doubles-rating-chart-dates"><span>${firstDate}</span><span>${lastDate}</span></div>
    <div class="doubles-rating-chart-summary">
      <div><small>Starting Rating</small><strong>${first}</strong></div>
      <div><small>Latest Recorded</small><strong>${last}</strong></div>
      <div><small>Net Change</small><strong class="doubles-rating-delta ${deltaClass}">${deltaText}</strong></div>
      <div><small>Recorded Peak</small><strong>${peak}</strong></div>
    </div>
  </section>`;
}

function openDoublesTeamProfile(teamId){
  const id=decodeURIComponent(teamId||"");

  const team=doublesTeamMaster.find(t=>
    String(t.teamId||"").toUpperCase()===
    String(id).toUpperCase()
  );

  if(!team){
    console.error("Doubles team not found:",id);
    return;
  }

  const lb=doublesTeams.find(t=>
    slug(t.name)===slug(team.name)
  );

  const members=splitTeamName(team.name);

  const currentRating=
    lb?.rating ||
    team.rating ||
    "-";

  const peakRating=
    lb?.peak ||
    team.peak ||
    team.highestRating ||
    currentRating;

  const winRate=
    lb?.winRate ||
    "-";

  const history=doublesMatchResults
    .filter(m=>
      String(m.teamAId||"").toUpperCase()===
      String(team.teamId||"").toUpperCase() ||
      String(m.teamBId||"").toUpperCase()===
      String(team.teamId||"").toUpperCase()
    )
    .sort((a,b)=>{
      const da=new Date(a.matchDate||a.timestamp||0);
      const db=new Date(b.matchDate||b.timestamp||0);
      return db-da;
    });

  const historyHTML=history.length
    ? history.map(match=>{
        const isA=String(match.teamAId||"").toUpperCase()===String(team.teamId||"").toUpperCase();
        const opponent=isA?match.teamB:match.teamA;
        const opponentId=isA?match.teamBId:match.teamAId;
        const won=String(match.winnerId||"").toUpperCase()===String(team.teamId||"").toUpperCase();
        const beforeRaw=isA?match.teamABefore:match.teamBBefore;
        const afterRaw=isA?match.teamAAfter:match.teamBAfter;
        const before=beforeRaw===""||beforeRaw===null||beforeRaw===undefined?NaN:Number(beforeRaw);
        const after=afterRaw===""||afterRaw===null||afterRaw===undefined?NaN:Number(afterRaw);
        const delta=Number.isFinite(before)&&Number.isFinite(after)?after-before:null;
        const deltaText=delta===null?"—":(delta>0?`+${delta}`:String(delta));
        const deltaCls=delta===null?"":delta>=0?"match-delta-up":"match-delta-down";
        const ratingLine=Number.isFinite(before)&&Number.isFinite(after)?`${before} → ${after}`:"Rating change not recorded";
        const opponentMembers=splitTeamName(opponent||"");
        const opponentDb=opponentMembers.length?findDbByName(opponentMembers[0]):null;
        const opponentAvatar=opponentDb?avatarHTML(opponentDb,"match-avatar"):`<div class="match-avatar">🏓</div>`;
        return `<div class="match-card ${won?"match-win":"match-loss"}">
          <div class="match-left">${opponentAvatar}</div>
          <div class="match-body">
            <div class="match-result">${won?"🟢 Win":"🔴 Loss"}</div>
            <div class="match-main">vs <span class="match-opponent">${opponent||"Unknown team"}${opponentId?` (${opponentId})`:""}</span></div>
            <div class="match-score">🏓 ${match.score||"-"}</div>
            <div class="match-rating"><span class="${deltaCls}">${deltaText} Rating</span> · ${ratingLine}</div>
            <div class="match-date">${displayDate(match.matchDate||match.timestamp)}${match.matchId?` · ${match.matchId}`:""}</div>
          </div>
        </div>`;
      }).join("")
    : `<div class="profile-panel"><p class="muted">No doubles match history yet.</p></div>`;

  document.getElementById("profileContent").innerHTML=`
    <section class="profile-hero-pro">
      <div class="profile-hero-bg"></div>

      <div class="profile-hero-main">
        <div class="profile-identity">

          <p class="profile-kicker">
            MYTT Doubles Team
          </p>

          <div class="doubles-hero-members">
            ${members.map(member=>{
              const db=findDbByName(member);

              return `
                <button
                  type="button"
                  class="doubles-hero-player"
                  data-player="${encodeURIComponent(member)}"
                >
                  ${avatarHTML(db,"doubles-hero-avatar")}
                 <span class="team-player-name" title="${member}" style="font-size:15px!important;font-weight:900!important;line-height:1.1!important;white-space:nowrap!important;">
  ${member}
</span>                </button>
              `;
            }).join('<span class="doubles-hero-plus">+</span>')}
          </div>

          <h3>${team.name}</h3>

          <div class="profile-badges">
            <span class="id-pill">${team.teamId}</span>
            ${tierHTML(currentRating)}
            <span class="rank-pill">
              Rank #${lb?.rank||"-"}
            </span>
          </div>

        </div>
      </div>
    </section>

    <div class="profile-stats profile-stats-pro profile-stats-core">
      ${profileStatCard("Current Rating",currentRating,"📊")}
      ${profileStatCard("Peak Rating",peakRating,"🚀")}
      ${profileStatCard("Win Rate",winRate,"🎯")}
    </div>

    ${doublesRatingHistoryHTML(team.teamId)}

    <div class="profile-panel doubles-history-panel">
      <h3>🏓 Doubles Match History</h3>
      <div class="match-list">${historyHTML}</div>
    </div>
  `;

  document
    .getElementById("profileModal")
    .classList.remove("hidden");
}

function closeProfile(){
  const modal = document.getElementById("profileModal");
  if(modal) modal.classList.add("hidden");
  document.body.classList.remove("modal-open","profile-open","no-scroll");
}
const PLAYERS_PER_PAGE=12;
let playersCurrentPage=1;

function getPlayerList(){
  const map=new Map();

  singlesPlayers.forEach(p=>{
    map.set(slug(p.name),{
      source:"leaderboard",
      db:findDbByName(p.name),
      lb:p,
      name:p.name
    });
  });

  playerDb.forEach(db=>{
    const k=slug(db.name);
    if(!map.has(k)){
      map.set(k,{
        source:"approved",
        db,
        lb:findLbByName(db.name),
        name:db.name
      });
    }else{
      map.get(k).db=db;
    }
  });

  return [...map.values()];
}

function sortPlayers(list,sort){
  const items=[...list];

  const byName=(a,b)=>String(a.name||"").localeCompare(
    String(b.name||""),
    undefined,
    {sensitivity:"base",numeric:true}
  );

  if(sort==="name-desc"){
    return items.sort((a,b)=>-byName(a,b));
  }

  if(sort==="rating-desc"){
    return items.sort((a,b)=>
      (Number(b.lb?.rating)||0)-(Number(a.lb?.rating)||0) || byName(a,b)
    );
  }

  if(sort==="rating-asc"){
    return items.sort((a,b)=>
      (Number(a.lb?.rating)||0)-(Number(b.lb?.rating)||0) || byName(a,b)
    );
  }

  if(sort==="rank-asc"){
    return items.sort((a,b)=>{
      const ar=Number(a.lb?.rank)||Number.MAX_SAFE_INTEGER;
      const br=Number(b.lb?.rank)||Number.MAX_SAFE_INTEGER;
      return ar-br || byName(a,b);
    });
  }

  return items.sort(byName);
}

function playerPageButton(label,page,active=false,disabled=false,extraClass=""){
  return `<button type="button"
    class="players-page-btn ${active?"active":""} ${extraClass}"
    data-player-page="${page}"
    ${disabled?"disabled":""}>${label}</button>`;
}

function renderPlayersPagination(totalItems,totalPages,startIndex,endIndex){
  const pagination=document.getElementById("playersPagination");
  if(!pagination)return;

  if(!totalItems){
    pagination.innerHTML="";
    return;
  }

  const buttons=[];

  if(totalPages>1){
    buttons.push(
      playerPageButton("‹ Prev",playersCurrentPage-1,false,playersCurrentPage===1,"wide")
    );

    const pages=new Set([1,totalPages,playersCurrentPage]);

    for(
      let p=Math.max(1,playersCurrentPage-1);
      p<=Math.min(totalPages,playersCurrentPage+1);
      p++
    ){
      pages.add(p);
    }

    const sorted=[...pages].sort((a,b)=>a-b);
    let previous=0;

    sorted.forEach(page=>{
      if(previous && page-previous>1){
        buttons.push(`<span class="players-page-ellipsis">…</span>`);
      }
      buttons.push(
        playerPageButton(String(page),page,page===playersCurrentPage)
      );
      previous=page;
    });

    buttons.push(
      playerPageButton("Next ›",playersCurrentPage+1,false,playersCurrentPage===totalPages,"wide")
    );
  }

  pagination.innerHTML=`
    <div class="players-page-summary">
      Showing ${startIndex+1}–${endIndex} of ${totalItems} players
    </div>

    <div class="players-page-controls">
      ${buttons.join("")}
    </div>

    <div class="players-page-size">
      ${PLAYERS_PER_PAGE} per page
    </div>
  `;
}

function renderPlayers(){
  const grid=document.getElementById("playersGrid");
  if(!grid)return;

  const q=(document.getElementById("playersSearch")?.value||"")
    .trim()
    .toLowerCase();

  const filter=document.getElementById("playersFilter")?.value||"all";
  const sort=document.getElementById("playersSort")?.value||"name-asc";

  let list=getPlayerList();

  if(filter==="approved"){
    list=list.filter(x=>x.db);
  }

  if(filter==="leaderboard"){
    list=list.filter(x=>x.source==="leaderboard");
  }

  if(q){
    list=list.filter(x=>{
      const name=String(x.name||"").toLowerCase();
      const id=String(x.db?.id||"").toLowerCase();
      return name.includes(q)||id.includes(q);
    });
  }

  list=sortPlayers(list,sort);

  if(!list.length){
    grid.innerHTML=`<p class="loading">No players found.</p>`;
    renderPlayersPagination(0,0,0,0);
    return;
  }

  const totalPages=Math.max(
    1,
    Math.ceil(list.length/PLAYERS_PER_PAGE)
  );

  playersCurrentPage=Math.min(
    Math.max(1,playersCurrentPage),
    totalPages
  );

  const start=(playersCurrentPage-1)*PLAYERS_PER_PAGE;
  const end=Math.min(
    start+PLAYERS_PER_PAGE,
    list.length
  );

  const pageItems=list.slice(start,end);

  grid.innerHTML=pageItems.map(x=>{
    const tier=getTier(Number(x.lb.rating)||0);

    return `
    <article class="player-card player-card-neon player-card-icon-tier" data-player="${encodeURIComponent(x.name)}">
      <div class="player-card-neon-glow" aria-hidden="true"></div>

      <div class="player-card-rank-icon" data-tier-icon="${tier.name}" title="${tier.name}" aria-label="${tier.name} tier">
        <img class="player-card-rank-img" src="${rankBadgeUrl(tier)}" alt="" aria-hidden="true">
      </div>

      <div class="player-card-top player-card-top-neon">
        <div class="player-card-avatar-wrap">
          ${avatarHTML(x.db,"avatar")}
          <span class="player-card-avatar-ring" aria-hidden="true"></span>
        </div>

        <div class="player-card-identity">
          <h3>${x.name}</h3>
          <p class="player-card-id">${x.db?.id||"Leaderboard Player"}</p>
        </div>
      </div>

      <div class="mini-stats mini-stats-neon">
        <div class="mini-stat mini-stat-rating">
          <small>Rating</small>
          <strong>${x.lb.rating}</strong>
        </div>
        <div class="mini-stat">
          <small>Peak</small>
          <strong>${x.lb.peak}</strong>
        </div>
        <div class="mini-stat">
          <small>Rank</small>
          <strong>${x.lb.rank && x.lb.rank!=="-" ? "#"+x.lb.rank : "#-"}</strong>
        </div>
      </div>

      <div class="player-card-meta">
        <span>🏓 ${x.db?.grip||"-"}</span>
        <span class="player-card-meta-dot">•</span>
        <span>${x.db?.hand||"-"}</span>
      </div>
    </article>
  `;
  }).join("");

  renderPlayersPagination(
    list.length,
    totalPages,
    start,
    end
  );
}

function renderSearch(){const input=document.getElementById("globalSearch"),results=document.getElementById("searchResults");if(!input||!results)return;const q=input.value.trim().toLowerCase();if(!q){results.innerHTML=`<p class="muted">Type a player name to view rating, tier and profile.</p>`;return}const items=getPlayerList().filter(i=>i.name.toLowerCase().includes(q)).slice(0,8);if(!items.length){results.innerHTML=`<p class="muted">No player found.</p>`;return}results.innerHTML=items.map(i=>`<div class="search-result" data-player="${encodeURIComponent(i.name)}"><div class="search-rank">${rankLabel(i.lb.rank)}</div><div><div class="search-name">${i.name}</div><div class="search-meta">${tierHTML(i.lb.rating)} · W-L ${i.lb.record} · Peak ${i.lb.peak}</div></div><div class="search-rating">${i.lb.rating}</div></div>`).join("")}


/* MYTT Singles Result — Active Players controlled native web form */
let singlesFormSubmitted=false;
let singlesStatusPollToken=0;

function todayLocalISO(){
  const d=new Date();
  d.setMinutes(d.getMinutes()-d.getTimezoneOffset());
  return d.toISOString().slice(0,10);
}


function formEls(){
  return{
    modal:document.getElementById("singlesFormModal"),
    form:document.getElementById("singlesResultForm"),
    closed:document.getElementById("singlesClosedState"),
    closedTitle:document.getElementById("singlesClosedTitle"),
    closedText:document.getElementById("singlesClosedText"),
    date:document.getElementById("singlesMatchDate"),
    submissionId:document.getElementById("singlesSubmissionId"),
    aSearch:document.getElementById("playerASearch"),
    aValue:document.getElementById("playerAValue"),
    aMenu:document.getElementById("playerAMenu"),
    bSearch:document.getElementById("playerBSearch"),
    bValue:document.getElementById("playerBValue"),
    bMenu:document.getElementById("playerBMenu"),
    winner:document.getElementById("winnerValue"),
    winnerChoices:document.getElementById("winnerChoices"),
    score:document.getElementById("scoreValue"),
    status:document.getElementById("singlesFormStatus"),
    submit:document.getElementById("singlesSubmitButton"),
    frame:document.getElementById("singlesSubmitFrame"),
    cta:document.getElementById("singlesSubmitCta"),
    ctaText:document.getElementById("singlesSubmitCtaText")
  };
}

function canonicalPlayerName(name){
  const s=slug(name);
  const item=getPlayerList().find(x=>slug(x.name)===s);
  return item?.name||String(name||"").trim();
}

function uniqueActiveNames(rows){
  const seen=new Set(),out=[];
  for(const raw of rows){
    const name=canonicalPlayerName(raw);
    const k=slug(name);
    if(!k||seen.has(k))continue;
    seen.add(k);
    out.push(name);
  }
  return out;
}

function isActivePlayer(name){
  const k=slug(name);
  return !!k&&activePlayers.some(n=>slug(n)===k);
}

function activePlayerItems(exclude=""){
  const ex=slug(exclude);
  return activePlayers
    .filter(name=>slug(name)!==ex)
    .map(name=>{
      const db=findDbByName(name);
      const lb=findLbByName(name);
      return {source:"active",db,lb,name:canonicalPlayerName(name)};
    });
}

function updateSinglesSessionUI(){
  const e=formEls();
  if(!e.cta)return;

  e.cta.classList.remove("session-open","session-closed","session-checking");
  e.cta.removeAttribute("aria-disabled");

  if(!activePlayersLoaded){
    e.cta.classList.add("session-checking");
    if(e.ctaText)e.ctaText.textContent="Checking active match session…";
  }else if(activePlayersError){
    e.cta.classList.add("session-closed");
    e.cta.setAttribute("aria-disabled","true");
    if(e.ctaText)e.ctaText.textContent="Session unavailable";
  }else if(!activePlayers.length){
    e.cta.classList.add("session-closed");
    e.cta.setAttribute("aria-disabled","true");
    if(e.ctaText)e.ctaText.textContent="Result submission closed";
  }else{
    e.cta.classList.add("session-open");
    if(e.ctaText)e.ctaText.textContent=`Open · ${activePlayers.length} active player${activePlayers.length===1?"":"s"}`;
  }

  syncSinglesSessionModal();
}

function syncSinglesSessionModal(){
  const e=formEls();
  if(!e.form||!e.closed)return;

  if(!activePlayersLoaded){
    e.form.classList.add("result-session-hidden");
    e.closed.classList.remove("result-session-hidden");
    if(e.closedTitle)e.closedTitle.textContent="Checking Match Session";
    if(e.closedText)e.closedText.textContent="MYTT is checking the current Active Players list…";
    return;
  }

  if(activePlayersError){
    e.form.classList.add("result-session-hidden");
    e.closed.classList.remove("result-session-hidden");
    if(e.closedTitle)e.closedTitle.textContent="Session Unavailable";
    if(e.closedText)e.closedText.textContent="MYTT could not verify the Active Players list. Result submission remains locked for safety.";
    return;
  }

  if(!activePlayers.length){
    e.form.classList.add("result-session-hidden");
    e.closed.classList.remove("result-session-hidden");
    if(e.closedTitle)e.closedTitle.textContent="Result Submission Closed";
    if(e.closedText)e.closedText.textContent="There are no players in the current Active Players session. Please wait for the next official MYTT match session.";
    return;
  }

  e.closed.classList.add("result-session-hidden");
  e.form.classList.remove("result-session-hidden");
}

function pickerElements(which){
  const e=formEls();
  return which==="A"
    ?{search:e.aSearch,value:e.aValue,menu:e.aMenu,other:e.bValue}
    :{search:e.bSearch,value:e.bValue,menu:e.bMenu,other:e.aValue};
}

function pickerOptionHTML(x,which){
  const rating=x.lb?.rating&&x.lb.rating!=="-"?x.lb.rating:"New";
  return `<button type="button" class="player-picker-option" data-pick-player="${encodeURIComponent(x.name)}" data-pick-side="${which}"><strong>${x.name}</strong><small>${rating}</small></button>`;
}

function renderPlayerPicker(which){
  const {search,menu,other}=pickerElements(which);
  if(!search||!menu)return;

  if(!activePlayersLoaded||activePlayersError||!activePlayers.length){
    menu.innerHTML=`<div class="player-picker-empty">Result submission is currently closed.</div>`;
    menu.classList.remove("hidden");
    return;
  }

  const q=search.value.trim().toLowerCase();
  let list=activePlayerItems(other?.value||"");

  if(q){
    list=list.filter(x=>x.name.toLowerCase().includes(q)||slug(x.name).includes(slug(q)));
  }

  menu.innerHTML=list.length
    ?`<div class="player-picker-label">${q?"Active Player Search":"Active Players"}</div>${list.map(x=>pickerOptionHTML(x,which)).join("")}`
    :`<div class="player-picker-empty">${q?"No active player found.":"No eligible opponent available."}</div>`;

  menu.classList.remove("hidden");
}

function closePlayerMenus(){
  const e=formEls();
  e.aMenu?.classList.add("hidden");
  e.bMenu?.classList.add("hidden");
}

function syncWinnerChoices(){
  const e=formEls(),a=e.aValue?.value||"",b=e.bValue?.value||"";
  if(!e.winnerChoices)return;

  if(!a||!b){
    e.winner.value="";
    e.winnerChoices.innerHTML=`<p class="result-hint">Select Player A and Player B first.</p>`;
    return;
  }

  if(e.winner.value&&!samePlayer(e.winner.value,a)&&!samePlayer(e.winner.value,b))e.winner.value="";
  e.winnerChoices.innerHTML=[a,b]
    .map(n=>`<button type="button" class="result-choice ${samePlayer(e.winner.value,n)?"active":""}" data-winner="${encodeURIComponent(n)}">${n}</button>`)
    .join("");
}

function chooseFormPlayer(which,name){
  const e=formEls(),p=pickerElements(which);
  const canonical=canonicalPlayerName(decodeURIComponent(name));

  if(!isActivePlayer(canonical)){
    if(e.status)e.status.textContent="That player is not in the current Active Players session.";
    return;
  }

  p.value.value=canonical;
  p.search.value=canonical;
  p.menu.classList.add("hidden");

  if(which==="A"&&e.bValue&&samePlayer(e.bValue.value,canonical)){
    e.bValue.value="";
    e.bSearch.value="";
  }
  if(which==="B"&&e.aValue&&samePlayer(e.aValue.value,canonical)){
    e.aValue.value="";
    e.aSearch.value="";
  }

  e.winner.value="";
  syncWinnerChoices();
  if(e.status)e.status.textContent="";
}

function resetSinglesResultForm(){
  const e=formEls();
  if(!e.form)return;
  e.form.reset();
  e.date.value=todayLocalISO();
  e.aValue.value="";
  e.bValue.value="";
  e.winner.value="";
  e.score.value="";
  document.querySelectorAll("#singlesFormModal .result-choice.active").forEach(x=>x.classList.remove("active"));
  syncWinnerChoices();
  closePlayerMenus();
  e.status.textContent="";
  e.status.classList.remove("success");
  e.submit.disabled=false;
  e.submit.textContent="Submit Result";
}

function prepareNextSinglesResult(){
  const e=formEls();
  if(!e.form)return;

  const savedDate=e.date?.value||todayLocalISO();

  if(e.aSearch)e.aSearch.value="";
  if(e.bSearch)e.bSearch.value="";
  if(e.aValue)e.aValue.value="";
  if(e.bValue)e.bValue.value="";
  if(e.winner)e.winner.value="";
  if(e.score)e.score.value="";
  if(e.submissionId)e.submissionId.value="";
  if(e.date)e.date.value=savedDate;

  document
    .querySelectorAll("#singlesFormModal .result-choice.active")
    .forEach(x=>x.classList.remove("active"));

  syncWinnerChoices();
  closePlayerMenus();

  setTimeout(()=>e.aSearch?.focus(),120);
}

function openSinglesResultForm(){
  const e=formEls();
  if(!e.modal)return;
  if(!e.date.value)e.date.value=todayLocalISO();
  syncSinglesSessionModal();
  e.modal.classList.remove("hidden");
  e.modal.setAttribute("aria-hidden","false");
  document.body.classList.add("result-modal-open");

  const focusWhenReady=()=>{
    if(!e.modal.classList.contains("hidden")&&activePlayersLoaded&&!activePlayersError&&activePlayers.length){
      setTimeout(()=>e.aSearch?.focus(),80);
    }
  };

  if(!activePlayersLoaded){
    loadActivePlayers().then(focusWhenReady);
  }else{
    focusWhenReady();
  }
}

function closeSinglesResultForm(){
  const e=formEls();
  if(!e.modal)return;
  e.modal.classList.add("hidden");
  e.modal.setAttribute("aria-hidden","true");
  closeEventRegistrationPlayerPicker();
  document.body.classList.remove("result-modal-open");
  closePlayerMenus();
}

function validateSinglesResultForm(){
  const e=formEls();
  const a=e.aValue.value,b=e.bValue.value,w=e.winner.value,s=e.score.value,d=e.date.value;
  let msg="";

  if(!activePlayersLoaded||activePlayersError||!activePlayers.length)msg="Result submission is currently closed.";
  else if(!d)msg="Please select a valid match date.";
  else if(!a)msg="Please select Player A from the current Active Players list.";
  else if(!b)msg="Please select Player B from the current Active Players list.";
  else if(!isActivePlayer(a)||!isActivePlayer(b))msg="Both players must be in the current Active Players session.";
  else if(samePlayer(a,b))msg="Player A and Player B cannot be the same player.";
  else if(!w||(!samePlayer(w,a)&&!samePlayer(w,b)))msg="Please select the winner.";
  else if(!["3-0","3-1","3-2"].includes(s))msg="Please select the final score.";

  e.status.classList.remove("success");
  e.status.textContent=msg;
  return !msg;
}

function handleSinglesServerResult(data){
  if(!data||data.source!=="MYTT_SINGLES_WEB_APP")return false;

  const fe=formEls();
  singlesFormSubmitted=false;
  singlesStatusPollToken++;
  fe.submit.disabled=false;
  fe.status.classList.remove("success","error","rejected","closed");

  const status=String(data.status||"error").toLowerCase();
  const message=String(data.message||"MYTT could not process this result.");

  if(status==="pending")return false;

  if(status==="accepted"){
    fe.status.textContent="✓ Result accepted and ratings updated. Ready for the next result.";
    fe.status.classList.add("success");
    fe.submit.textContent="Submit Another Result";
    prepareNextSinglesResult();
    setTimeout(()=>refreshAfterSinglesSubmission(),700);
    return true;
  }

  if(status==="rejected"){
    fe.status.textContent="✕ "+message;
    fe.status.classList.add("rejected");
    fe.submit.textContent="Submit Result";
    setTimeout(()=>refreshAfterSinglesSubmission(),700);
    return true;
  }

  if(status==="closed"){
    fe.status.textContent="🔒 "+message;
    fe.status.classList.add("closed");
    fe.submit.textContent="Submit Result";
    setTimeout(()=>loadActivePlayers(),500);
    return true;
  }

  fe.status.textContent="⚠ "+message;
  fe.status.classList.add("error");
  fe.submit.textContent="Submit Result";
  return true;
}

function makeSinglesSubmissionId(){
  return "mytt_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,10);
}

function requestSinglesSubmissionStatus(submissionId,token,attempt){
  if(token!==singlesStatusPollToken)return;

  const fe=formEls();
  const maxAttempts=20;

  if(attempt>maxAttempts){
    singlesFormSubmitted=false;
    fe.submit.disabled=false;
    fe.submit.textContent="Submit Result";
    fe.status.classList.add("error");
    fe.status.textContent="⚠ MYTT could not confirm the final status automatically. Please check Match Results or Rejected Matches before trying again.";
    return;
  }

  const callbackName="__myttStatus_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,7);
  const script=document.createElement("script");
  let finished=false;

  function cleanup(){
    if(finished)return;
    finished=true;
    try{delete window[callbackName]}catch(_){window[callbackName]=undefined}
    script.remove();
  }

  window[callbackName]=data=>{
    cleanup();
    if(token!==singlesStatusPollToken)return;

    const status=String(data?.status||"pending").toLowerCase();
    if(status==="pending"){
      setTimeout(()=>requestSinglesSubmissionStatus(submissionId,token,attempt+1),900);
      return;
    }

    handleSinglesServerResult(data);
  };

  script.onerror=()=>{
    cleanup();
    if(token!==singlesStatusPollToken)return;
    setTimeout(()=>requestSinglesSubmissionStatus(submissionId,token,attempt+1),1100);
  };

  const base=config.singlesWebAppUrl;
  script.src=
    base+
    "?action=status&id="+encodeURIComponent(submissionId)+
    "&callback="+encodeURIComponent(callbackName)+
    "&_="+Date.now();

  document.body.appendChild(script);

  setTimeout(()=>{
    if(finished||token!==singlesStatusPollToken)return;
    cleanup();
    setTimeout(()=>requestSinglesSubmissionStatus(submissionId,token,attempt+1),700);
  },3500);
}

function startSinglesSubmissionStatusPolling(submissionId){
  singlesStatusPollToken++;
  const token=singlesStatusPollToken;
  setTimeout(()=>requestSinglesSubmissionStatus(submissionId,token,1),700);
}

function bindSinglesFormEvents(){
  const e=formEls();
  if(!e.modal)return;
  if(e.date&&!e.date.value)e.date.value=todayLocalISO();

  /* Keep postMessage as a fast-path if the browser happens to allow it. */
  window.addEventListener("message",event=>{
    const data=event.data;
    if(!data||data.source!=="MYTT_SINGLES_WEB_APP")return;
    handleSinglesServerResult(data);
  });
}

async function loadActivePlayers(){
  activePlayersLoaded=false;
  activePlayersError=false;
  updateSinglesSessionUI();

  if(!config.activePlayersCsv){
    activePlayers=[];
    activePlayersLoaded=true;
    activePlayersError=true;
    updateSinglesSessionUI();
    return;
  }

  try{
    const rows=await fetchRows(config.activePlayersCsv);
    activePlayers=uniqueActiveNames(rows.map(row=>row[0]).filter(Boolean));
    activePlayersError=false;
  }catch(err){
    console.error("Failed to load Active Players",err);
    activePlayers=[];
    activePlayersError=true;
  }finally{
    activePlayersLoaded=true;
    updateSinglesSessionUI();
  }
}



/* MYTT Join — native player registration form */
let joinFormSubmitted=false;
let joinStatusPollToken=0;

function joinFormEls(){
  return{
    modal:document.getElementById("joinFormModal"),
    form:document.getElementById("joinMyttForm"),
    name:document.getElementById("joinPlayerName"),
    email:document.getElementById("joinEmail"),
    region:document.getElementById("joinRegion"),
    grip:document.getElementById("joinGripStyle"),
    hand:document.getElementById("joinPlayingHand"),
    blade:document.getElementById("joinBlade"),
    fh:document.getElementById("joinForehandRubber"),
    bh:document.getElementById("joinBackhandRubber"),
    consent:document.getElementById("joinConsent"),
    submissionId:document.getElementById("joinSubmissionId"),
    photoInput:document.getElementById("joinProfilePhoto"),
    photoData:document.getElementById("joinPhotoData"),
    photoName:document.getElementById("joinPhotoName"),
    photoType:document.getElementById("joinPhotoType"),
    photoLabel:document.getElementById("joinPhotoLabel"),
    photoPreviewWrap:document.getElementById("joinPhotoPreviewWrap"),
    photoPreview:document.getElementById("joinPhotoPreview"),
    removePhoto:document.getElementById("joinRemovePhoto"),
    status:document.getElementById("joinFormStatus"),
    submit:document.getElementById("joinSubmitButton"),
    success:document.getElementById("joinSuccessState"),
    successText:document.getElementById("joinSuccessText"),
    another:null
  };
}

function openJoinForm(){
  const e=joinFormEls();
  if(!e.modal)return;
  e.modal.classList.remove("hidden");
  e.modal.setAttribute("aria-hidden","false");
  document.body.classList.add("result-modal-open");
  setTimeout(()=>e.name?.focus(),80);
}

function closeJoinForm(){
  const e=joinFormEls();
  if(!e.modal)return;
  e.modal.classList.add("hidden");
  e.modal.setAttribute("aria-hidden","true");
  document.body.classList.remove("result-modal-open");
}

function makeJoinSubmissionId(){
  return "mytt_join_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,10);
}

function clearJoinPhoto(){
  const e=joinFormEls();
  if(e.photoInput)e.photoInput.value="";
  if(e.photoData)e.photoData.value="";
  if(e.photoName)e.photoName.value="";
  if(e.photoType)e.photoType.value="";
  if(e.photoPreview)e.photoPreview.removeAttribute("src");
  if(e.photoPreviewWrap)e.photoPreviewWrap.classList.add("hidden");
  if(e.photoLabel)e.photoLabel.textContent="Choose profile photo";
}

function resetJoinForm(){
  const e=joinFormEls();
  if(!e.form)return;
  e.form.reset();
  clearJoinPhoto();
  if(e.submissionId)e.submissionId.value="";
  if(e.status){
    e.status.textContent="";
    e.status.classList.remove("success","error","rejected","closed");
  }
  if(e.submit){
    e.submit.disabled=false;
    e.submit.textContent="Submit Registration";
  }
  e.form.classList.remove("hidden");
  e.success?.classList.add("hidden");
  setTimeout(()=>e.name?.focus(),80);
}

function validateJoinForm(){
  const e=joinFormEls();
  let msg="";

  const email=String(e.email?.value||"").trim();

  if(!e.name?.value.trim())
    msg="Please enter your Player Name.";

  else if(!email)
    msg="Please enter your Email Address.";

  else if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(email))
    msg="Please enter a valid Email Address.";

  else if(!MYTT_JOIN_REGION_OPTIONS.includes(String(e.region?.value||"")))
    msg="Please select a region.";

  else if(!["Shakehand","Penhold"].includes(String(e.grip?.value||"")))
    msg="Please select Shakehand or Penhold.";

  else if(!["Right-handed","Left-handed"].includes(String(e.hand?.value||"")))
    msg="Please select Right-handed or Left-handed.";

  else if(!e.blade?.value.trim())
    msg="Please enter your Blade. If you don't know the exact model, enter the brand name.";

  else if(!e.fh?.value.trim())
    msg="Please enter your Forehand Rubber. If you don't know the exact model, enter the brand name.";

  else if(!e.bh?.value.trim())
    msg="Please enter your Backhand Rubber. If you don't know the exact model, enter the brand name.";

  else if(!e.photoData?.value)
    msg="Please upload a clear and authentic Profile Photo.";

  else if(!e.consent?.checked)
    msg="Please agree to the MYTT publication consent before submitting.";

  if(e.status){
    e.status.classList.remove("success","error","rejected","closed");
    e.status.textContent=msg;
  }

  return !msg;
}

function readJoinPhoto(file){
  const e=joinFormEls();

  if(!file){
    clearJoinPhoto();
    return Promise.resolve(true);
  }

  const allowed=["image/jpeg","image/png","image/webp"];
  if(!allowed.includes(file.type)){
    e.photoInput.value="";
    e.status.textContent="Profile photo must be JPG, PNG or WebP.";
    e.status.classList.add("error");
    return Promise.resolve(false);
  }

  if(file.size>8*1024*1024){
    e.photoInput.value="";
    e.status.textContent="Profile photo must be 8 MB or smaller.";
    e.status.classList.add("error");
    return Promise.resolve(false);
  }

  e.status.textContent="Preparing profile photo…";
  e.status.classList.remove("error");

  return new Promise(resolve=>{
    const reader=new FileReader();

    reader.onload=()=>{
      const sourceUrl=String(reader.result||"");
      const img=new Image();

      img.onload=()=>{
        try{
          const maxSide=1200;
          let width=img.naturalWidth||img.width;
          let height=img.naturalHeight||img.height;

          if(width>maxSide||height>maxSide){
            const scale=Math.min(maxSide/width,maxSide/height);
            width=Math.round(width*scale);
            height=Math.round(height*scale);
          }

          const canvas=document.createElement("canvas");
          canvas.width=width;
          canvas.height=height;

          const ctx=canvas.getContext("2d");
          if(!ctx)throw new Error("Canvas unavailable");

          // White background also normalizes transparent PNG/WebP photos.
          ctx.fillStyle="#ffffff";
          ctx.fillRect(0,0,width,height);
          ctx.drawImage(img,0,0,width,height);

          const compressedUrl=canvas.toDataURL("image/jpeg",0.82);
          const comma=compressedUrl.indexOf(",");

          if(comma<0)throw new Error("Invalid compressed photo");

          e.photoData.value=compressedUrl.slice(comma+1);
          e.photoName.value=(file.name||"profile-photo").replace(/\.[^.]+$/,"")+".jpg";
          e.photoType.value="image/jpeg";
          e.photoLabel.textContent=file.name||"Profile photo selected";
          e.photoPreview.src=compressedUrl;
          e.photoPreviewWrap.classList.remove("hidden");
          e.status.textContent="";
          e.status.classList.remove("error");
          resolve(true);
        }catch(err){
          console.error("Join photo compression failed",err);
          e.status.textContent="Could not prepare this profile photo.";
          e.status.classList.add("error");
          resolve(false);
        }
      };

      img.onerror=()=>{
        e.status.textContent="Could not read this profile photo.";
        e.status.classList.add("error");
        resolve(false);
      };

      img.src=sourceUrl;
    };

    reader.onerror=()=>{
      e.status.textContent="Could not read this profile photo.";
      e.status.classList.add("error");
      resolve(false);
    };

    reader.readAsDataURL(file);
  });
}

function handleJoinServerResult(data){
  if(!data||data.source!=="MYTT_JOIN_WEB_APP")return false;

  const e=joinFormEls();
  joinFormSubmitted=false;
  joinStatusPollToken++;

  if(e.submit){
    e.submit.disabled=false;
  }

  const status=String(data.status||"error").toLowerCase();
  const message=String(data.message||"MYTT could not process this registration.");

  if(status==="pending")return false;

  if(status==="accepted"){
    e.status.textContent="";
    e.status.classList.remove("error","rejected","closed");
    e.form.classList.add("hidden");
    e.success.classList.remove("hidden");
    return true;
  }

  e.status.textContent="⚠ "+message;
  e.status.classList.add("error");
  e.submit.textContent="Submit Registration";
  return true;
}

function requestJoinSubmissionStatus(submissionId,token,attempt){
  if(token!==joinStatusPollToken)return;

  const e=joinFormEls();
  const maxAttempts=35;

  if(attempt>maxAttempts){
    joinFormSubmitted=false;
    e.submit.disabled=false;
    e.submit.textContent="Submit Registration";
    e.status.classList.add("error");
    e.status.textContent="⏳ Your registration is being processed. Please wait for MYTT admin review and approval. There is no need to submit again.";
    return;
  }

  const callbackName="__myttJoinStatus_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,7);
  const script=document.createElement("script");
  let finished=false;

  function cleanup(){
    if(finished)return;
    finished=true;
    try{delete window[callbackName]}catch(_){window[callbackName]=undefined}
    script.remove();
  }

  window[callbackName]=data=>{
    cleanup();
    if(token!==joinStatusPollToken)return;

    const status=String(data?.status||"pending").toLowerCase();
    if(status==="pending"){
      setTimeout(()=>requestJoinSubmissionStatus(submissionId,token,attempt+1),900);
      return;
    }

    handleJoinServerResult(data);
  };

  script.onerror=()=>{
    cleanup();
    if(token!==joinStatusPollToken)return;
    setTimeout(()=>requestJoinSubmissionStatus(submissionId,token,attempt+1),1100);
  };

  script.src=
    config.joinWebAppUrl+
    "?action=status&id="+encodeURIComponent(submissionId)+
    "&callback="+encodeURIComponent(callbackName)+
    "&_="+Date.now();

  document.body.appendChild(script);

  setTimeout(()=>{
    if(finished||token!==joinStatusPollToken)return;
    cleanup();
    setTimeout(()=>requestJoinSubmissionStatus(submissionId,token,attempt+1),700);
  },3500);
}

function startJoinSubmissionStatusPolling(submissionId){
  joinStatusPollToken++;
  const token=joinStatusPollToken;
  setTimeout(()=>requestJoinSubmissionStatus(submissionId,token,1),700);
}

function bindJoinFormEvents(){
  const e=joinFormEls();
  if(!e.modal)return;

  e.photoInput?.addEventListener("change",async()=>{
    await readJoinPhoto(e.photoInput.files?.[0]||null);
  });

  e.removePhoto?.addEventListener("click",()=>{
    clearJoinPhoto();
  });

  window.addEventListener("message",event=>{
    const data=event.data;
    if(!data||data.source!=="MYTT_JOIN_WEB_APP")return;
    handleJoinServerResult(data);
  });
}

/* MYTT Doubles Result — Active Doubles Teams controlled native web form */
let doublesFormSubmitted=false;
let doublesStatusPollToken=0;

function doublesFormEls(){
  return{
    modal:document.getElementById("doublesFormModal"),
    form:document.getElementById("doublesResultForm"),
    closed:document.getElementById("doublesClosedState"),
    closedTitle:document.getElementById("doublesClosedTitle"),
    closedText:document.getElementById("doublesClosedText"),
    date:document.getElementById("doublesMatchDate"),
    submissionId:document.getElementById("doublesSubmissionId"),
    aSearch:document.getElementById("teamASearch"),
    aValue:document.getElementById("teamAValue"),
    aMenu:document.getElementById("teamAMenu"),
    bSearch:document.getElementById("teamBSearch"),
    bValue:document.getElementById("teamBValue"),
    bMenu:document.getElementById("teamBMenu"),
    winner:document.getElementById("doublesWinnerValue"),
    winnerChoices:document.getElementById("doublesWinnerChoices"),
    score:document.getElementById("doublesScoreValue"),
    status:document.getElementById("doublesFormStatus"),
    submit:document.getElementById("doublesSubmitButton"),
    frame:document.getElementById("doublesSubmitFrame"),
    cta:document.getElementById("doublesSubmitCta"),
    ctaText:document.getElementById("doublesSubmitCtaText")
  };
}

function canonicalDoublesTeamName(name){
  const s=slug(name);
  const item=doublesTeams.find(x=>slug(x.name)===s);
  return item?.name||String(name||"").trim();
}

function uniqueActiveDoublesNames(rows){
  const seen=new Set(),out=[];
  for(const raw of rows){
    const name=canonicalDoublesTeamName(raw);
    const k=slug(name);
    if(!k||seen.has(k))continue;
    seen.add(k);
    out.push(name);
  }
  return out;
}

function isActiveDoublesTeam(name){
  const k=slug(name);
  return !!k&&activeDoublesTeams.some(n=>slug(n)===k);
}

function activeDoublesTeamItems(exclude=""){
  const ex=slug(exclude);
  return activeDoublesTeams
    .filter(name=>slug(name)!==ex)
    .map(name=>{
      const lb=doublesTeams.find(x=>slug(x.name)===slug(name))||{rating:"-"};
      return {name:canonicalDoublesTeamName(name),lb};
    });
}

function updateDoublesSessionUI(){
  const e=doublesFormEls();
  if(!e.cta)return;

  e.cta.classList.remove("session-open","session-closed","session-checking");
  e.cta.removeAttribute("aria-disabled");

  if(!activeDoublesTeamsLoaded){
    e.cta.classList.add("session-checking");
    if(e.ctaText)e.ctaText.textContent="Checking active doubles session…";
  }else if(activeDoublesTeamsError){
    e.cta.classList.add("session-closed");
    e.cta.setAttribute("aria-disabled","true");
    if(e.ctaText)e.ctaText.textContent="Session unavailable";
  }else if(!activeDoublesTeams.length){
    e.cta.classList.add("session-closed");
    e.cta.setAttribute("aria-disabled","true");
    if(e.ctaText)e.ctaText.textContent="Result submission closed";
  }else{
    e.cta.classList.add("session-open");
    if(e.ctaText)e.ctaText.textContent=`Open · ${activeDoublesTeams.length} active team${activeDoublesTeams.length===1?"":"s"}`;
  }

  syncDoublesSessionModal();
}

function syncDoublesSessionModal(){
  const e=doublesFormEls();
  if(!e.form||!e.closed)return;

  if(!activeDoublesTeamsLoaded){
    e.form.classList.add("result-session-hidden");
    e.closed.classList.remove("result-session-hidden");
    if(e.closedTitle)e.closedTitle.textContent="Checking Doubles Session";
    if(e.closedText)e.closedText.textContent="MYTT is checking the current Active Doubles Teams list…";
    return;
  }

  if(activeDoublesTeamsError){
    e.form.classList.add("result-session-hidden");
    e.closed.classList.remove("result-session-hidden");
    if(e.closedTitle)e.closedTitle.textContent="Session Unavailable";
    if(e.closedText)e.closedText.textContent="MYTT could not verify the Active Doubles Teams list. Result submission remains locked for safety.";
    return;
  }

  if(!activeDoublesTeams.length){
    e.form.classList.add("result-session-hidden");
    e.closed.classList.remove("result-session-hidden");
    if(e.closedTitle)e.closedTitle.textContent="Result Submission Closed";
    if(e.closedText)e.closedText.textContent="There are no teams in the current Active Doubles Teams session. Please wait for the next official MYTT Doubles match session.";
    return;
  }

  e.closed.classList.add("result-session-hidden");
  e.form.classList.remove("result-session-hidden");
}

function doublesPickerElements(which){
  const e=doublesFormEls();
  return which==="A"
    ?{search:e.aSearch,value:e.aValue,menu:e.aMenu,other:e.bValue}
    :{search:e.bSearch,value:e.bValue,menu:e.bMenu,other:e.aValue};
}

function doublesPickerOptionHTML(x,which){
  const rating=x.lb?.rating&&x.lb.rating!=="-"?x.lb.rating:"New";
  return `<button type="button" class="player-picker-option" data-pick-team="${encodeURIComponent(x.name)}" data-pick-team-side="${which}"><strong>${x.name}</strong><small>${rating}</small></button>`;
}

function renderDoublesTeamPicker(which){
  const {search,menu,other}=doublesPickerElements(which);
  if(!search||!menu)return;

  if(!activeDoublesTeamsLoaded||activeDoublesTeamsError||!activeDoublesTeams.length){
    menu.innerHTML=`<div class="player-picker-empty">Result submission is currently closed.</div>`;
    menu.classList.remove("hidden");
    return;
  }

  const q=search.value.trim().toLowerCase();
  let list=activeDoublesTeamItems(other?.value||"");

  if(q){
    list=list.filter(x=>x.name.toLowerCase().includes(q)||slug(x.name).includes(slug(q)));
  }

  menu.innerHTML=list.length
    ?`<div class="player-picker-label">${q?"Active Team Search":"Active Doubles Teams"}</div>${list.map(x=>doublesPickerOptionHTML(x,which)).join("")}`
    :`<div class="player-picker-empty">${q?"No active team found.":"No eligible opponent team available."}</div>`;

  menu.classList.remove("hidden");
}

function closeDoublesTeamMenus(){
  const e=doublesFormEls();
  e.aMenu?.classList.add("hidden");
  e.bMenu?.classList.add("hidden");
}

function syncDoublesWinnerChoices(){
  const e=doublesFormEls(),a=e.aValue?.value||"",b=e.bValue?.value||"";
  if(!e.winnerChoices)return;

  if(!a||!b){
    e.winner.value="";
    e.winnerChoices.innerHTML=`<p class="result-hint">Select Team A and Team B first.</p>`;
    return;
  }

  if(e.winner.value&&!samePlayer(e.winner.value,a)&&!samePlayer(e.winner.value,b))e.winner.value="";
  e.winnerChoices.innerHTML=[a,b]
    .map(n=>`<button type="button" class="result-choice ${samePlayer(e.winner.value,n)?"active":""}" data-doubles-winner="${encodeURIComponent(n)}">${n}</button>`)
    .join("");
}

function chooseDoublesTeam(which,name){
  const e=doublesFormEls(),p=doublesPickerElements(which);
  const canonical=canonicalDoublesTeamName(decodeURIComponent(name));

  if(!isActiveDoublesTeam(canonical)){
    if(e.status)e.status.textContent="That team is not in the current Active Doubles Teams session.";
    return;
  }

  p.value.value=canonical;
  p.search.value=canonical;
  p.menu.classList.add("hidden");

  if(which==="A"&&e.bValue&&samePlayer(e.bValue.value,canonical)){
    e.bValue.value="";
    e.bSearch.value="";
  }
  if(which==="B"&&e.aValue&&samePlayer(e.aValue.value,canonical)){
    e.aValue.value="";
    e.aSearch.value="";
  }

  e.winner.value="";
  syncDoublesWinnerChoices();
  if(e.status)e.status.textContent="";
}

function resetDoublesResultForm(){
  const e=doublesFormEls();
  if(!e.form)return;
  e.form.reset();
  e.date.value=todayLocalISO();
  e.aValue.value="";
  e.bValue.value="";
  e.winner.value="";
  e.score.value="";
  document.querySelectorAll("#doublesFormModal .result-choice.active").forEach(x=>x.classList.remove("active"));
  syncDoublesWinnerChoices();
  closeDoublesTeamMenus();
  e.status.textContent="";
  e.status.classList.remove("success","error","rejected","closed");
  e.submit.disabled=false;
  e.submit.textContent="Submit Result";
}

function prepareNextDoublesResult(){
  const e=doublesFormEls();
  if(!e.form)return;

  const savedDate=e.date?.value||todayLocalISO();

  if(e.aSearch)e.aSearch.value="";
  if(e.bSearch)e.bSearch.value="";
  if(e.aValue)e.aValue.value="";
  if(e.bValue)e.bValue.value="";
  if(e.winner)e.winner.value="";
  if(e.score)e.score.value="";
  if(e.submissionId)e.submissionId.value="";
  if(e.date)e.date.value=savedDate;

  document
    .querySelectorAll("#doublesFormModal .result-choice.active")
    .forEach(x=>x.classList.remove("active"));

  syncDoublesWinnerChoices();
  closeDoublesTeamMenus();

  setTimeout(()=>e.aSearch?.focus(),120);
}

function openDoublesResultForm(){
  const e=doublesFormEls();
  if(!e.modal)return;
  if(!e.date.value)e.date.value=todayLocalISO();
  syncDoublesSessionModal();
  e.modal.classList.remove("hidden");
  e.modal.setAttribute("aria-hidden","false");
  document.body.classList.add("result-modal-open");

  const focusWhenReady=()=>{
    if(!e.modal.classList.contains("hidden")&&activeDoublesTeamsLoaded&&!activeDoublesTeamsError&&activeDoublesTeams.length){
      setTimeout(()=>e.aSearch?.focus(),80);
    }
  };

  if(!activeDoublesTeamsLoaded){
    Promise.allSettled([ensureDoublesData(),loadActiveDoublesTeams()]).then(focusWhenReady);
  }else{
    focusWhenReady();
  }
}

function closeDoublesResultForm(){
  const e=doublesFormEls();
  if(!e.modal)return;
  e.modal.classList.add("hidden");
  e.modal.setAttribute("aria-hidden","true");
  document.body.classList.remove("result-modal-open");
  closeDoublesTeamMenus();
}

function validateDoublesResultForm(){
  const e=doublesFormEls();
  const a=e.aValue.value,b=e.bValue.value,w=e.winner.value,s=e.score.value,d=e.date.value;
  let msg="";

  if(!activeDoublesTeamsLoaded||activeDoublesTeamsError||!activeDoublesTeams.length)msg="Result submission is currently closed.";
  else if(!d)msg="Please select a valid match date.";
  else if(!a)msg="Please select Team A from the current Active Doubles Teams list.";
  else if(!b)msg="Please select Team B from the current Active Doubles Teams list.";
  else if(!isActiveDoublesTeam(a)||!isActiveDoublesTeam(b))msg="Both teams must be in the current Active Doubles Teams session.";
  else if(samePlayer(a,b))msg="Team A and Team B cannot be the same team.";
  else if(!w||(!samePlayer(w,a)&&!samePlayer(w,b)))msg="Please select the winner.";
  else if(!["2-0","2-1","3-0","3-1","3-2"].includes(s))msg="Please select the final score.";

  e.status.classList.remove("success","error","rejected","closed");
  e.status.textContent=msg;
  return !msg;
}

function handleDoublesServerResult(data){
  if(!data||data.source!=="MYTT_DOUBLES_WEB_APP")return false;

  const fe=doublesFormEls();
  doublesFormSubmitted=false;
  doublesStatusPollToken++;
  fe.submit.disabled=false;
  fe.status.classList.remove("success","error","rejected","closed");

  const status=String(data.status||"error").toLowerCase();
  const message=String(data.message||"MYTT could not process this result.");

  if(status==="pending")return false;

  if(status==="accepted"){
    fe.status.textContent="✓ Result accepted and ratings updated. Ready for the next result.";
    fe.status.classList.add("success");
    fe.submit.textContent="Submit Another Result";
    prepareNextDoublesResult();
    setTimeout(()=>refreshAfterDoublesSubmission(),700);
    return true;
  }

  if(status==="rejected"){
    fe.status.textContent="✕ "+message;
    fe.status.classList.add("rejected");
    fe.submit.textContent="Submit Result";
    setTimeout(()=>refreshAfterDoublesSubmission(),700);
    return true;
  }

  if(status==="closed"){
    fe.status.textContent="🔒 "+message;
    fe.status.classList.add("closed");
    fe.submit.textContent="Submit Result";
    setTimeout(()=>loadActiveDoublesTeams(),500);
    return true;
  }

  fe.status.textContent="⚠ "+message;
  fe.status.classList.add("error");
  fe.submit.textContent="Submit Result";
  return true;
}

function makeDoublesSubmissionId(){
  return "mytt_d_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,10);
}

function requestDoublesSubmissionStatus(submissionId,token,attempt){
  if(token!==doublesStatusPollToken)return;

  const fe=doublesFormEls();
  const maxAttempts=20;

  if(attempt>maxAttempts){
    doublesFormSubmitted=false;
    fe.submit.disabled=false;
    fe.submit.textContent="Submit Result";
    fe.status.classList.add("error");
    fe.status.textContent="⚠ MYTT could not confirm the final status automatically. Please check Match Results or Rejected Matches before trying again.";
    return;
  }

  const callbackName="__myttDoublesStatus_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,7);
  const script=document.createElement("script");
  let finished=false;

  function cleanup(){
    if(finished)return;
    finished=true;
    try{delete window[callbackName]}catch(_){window[callbackName]=undefined}
    script.remove();
  }

  window[callbackName]=data=>{
    cleanup();
    if(token!==doublesStatusPollToken)return;

    const status=String(data?.status||"pending").toLowerCase();
    if(status==="pending"){
      setTimeout(()=>requestDoublesSubmissionStatus(submissionId,token,attempt+1),900);
      return;
    }

    handleDoublesServerResult(data);
  };

  script.onerror=()=>{
    cleanup();
    if(token!==doublesStatusPollToken)return;
    setTimeout(()=>requestDoublesSubmissionStatus(submissionId,token,attempt+1),1100);
  };

  const base=config.doublesWebAppUrl;
  script.src=
    base+
    "?action=status&id="+encodeURIComponent(submissionId)+
    "&callback="+encodeURIComponent(callbackName)+
    "&_="+Date.now();

  document.body.appendChild(script);

  setTimeout(()=>{
    if(finished||token!==doublesStatusPollToken)return;
    cleanup();
    setTimeout(()=>requestDoublesSubmissionStatus(submissionId,token,attempt+1),700);
  },3500);
}

function startDoublesSubmissionStatusPolling(submissionId){
  doublesStatusPollToken++;
  const token=doublesStatusPollToken;
  setTimeout(()=>requestDoublesSubmissionStatus(submissionId,token,1),700);
}

function bindDoublesFormEvents(){
  const e=doublesFormEls();
  if(!e.modal)return;
  if(e.date&&!e.date.value)e.date.value=todayLocalISO();

  window.addEventListener("message",event=>{
    const data=event.data;
    if(!data||data.source!=="MYTT_DOUBLES_WEB_APP")return;
    handleDoublesServerResult(data);
  });
}

async function loadActiveDoublesTeams(){
  activeDoublesTeamsLoaded=false;
  activeDoublesTeamsError=false;
  updateDoublesSessionUI();

  if(!config.activeDoublesTeamsCsv){
    activeDoublesTeams=[];
    activeDoublesTeamsLoaded=true;
    activeDoublesTeamsError=true;
    updateDoublesSessionUI();
    return;
  }

  try{
    const rows=await fetchRows(config.activeDoublesTeamsCsv);
    activeDoublesTeams=uniqueActiveDoublesNames(rows.map(row=>row[0]).filter(Boolean));
    activeDoublesTeamsError=false;
  }catch(err){
    console.error("Failed to load Active Doubles Teams",err);
    activeDoublesTeams=[];
    activeDoublesTeamsError=true;
  }finally{
    activeDoublesTeamsLoaded=true;
    updateDoublesSessionUI();
  }
}


/* =========================================================
   MYTT Upcoming Events + Native Event Registration
   ========================================================= */

let upcomingEvents=[];
let eventRegistrationSubmitted=false;
let eventRegistrationStatusPollToken=0;
let eventRegistrationListRequestNo=0;

function eventEscapeHtml(value){
  return String(value??"")
    .replace(/&/g,"&amp;")
    .replace(/</g,"&lt;")
    .replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;")
    .replace(/'/g,"&#039;");
}

function eventFormEls(){
  return{
    modal:document.getElementById("eventRegistrationModal"),
    form:document.getElementById("eventRegistrationForm"),
    submissionId:document.getElementById("eventRegistrationSubmissionId"),
    eventId:document.getElementById("eventRegistrationEventId"),
    title:document.getElementById("eventRegistrationTitle"),
    eventName:document.getElementById("eventRegistrationEventName"),
    date:document.getElementById("eventRegistrationDate"),
    venue:document.getElementById("eventRegistrationVenue"),
    playerName:document.getElementById("eventRegistrationPlayerName"),
    playerNameValue:document.getElementById("eventRegistrationPlayerNameValue"),
    playerMenu:document.getElementById("eventRegistrationPlayerMenu"),
    playerSelection:document.getElementById("eventRegistrationPlayerSelection"),
    myttId:document.getElementById("eventRegistrationMyttId"),
    status:document.getElementById("eventRegistrationFormStatus"),
    submit:document.getElementById("eventRegistrationSubmitButton"),
    success:document.getElementById("eventRegistrationSuccessState"),
    successText:document.getElementById("eventRegistrationSuccessText"),
    registrationList:document.getElementById("eventRegistrationList"),
    registrationCount:document.getElementById("eventRegistrationCount"),
    registrationListStatus:document.getElementById("eventRegistrationListStatus"),
    registrationListItems:document.getElementById("eventRegistrationListItems"),
    registrationListEmpty:document.getElementById("eventRegistrationListEmpty"),
    registrationRefresh:document.getElementById("eventRegistrationRefreshButton")
  };
}

function findUpcomingEvent(eventId){
  const key=String(eventId||"").trim().toLowerCase();
  return upcomingEvents.find(x=>String(x.eventId||"").trim().toLowerCase()===key)||null;
}

function eventStatusPresentation(event){
  const raw=String(event?.effectiveStatus||"Upcoming");
  const remaining=Number(event?.spotsRemaining);

  if(raw==="Open" && Number.isFinite(remaining) && remaining>0 && remaining<=3){
    return{label:"Almost Full",cls:"almost-full",icon:"🟠"};
  }
  if(raw==="Open")return{label:"Registration Open",cls:"open",icon:"🟢"};
  if(raw==="Full")return{label:"Full",cls:"full",icon:"🔴"};
  if(raw==="Closed")return{label:"Registration Closed",cls:"closed",icon:"🔒"};
  if(raw==="Completed")return{label:"Completed",cls:"completed",icon:"✓"};
  return{label:"Registration Opens Soon",cls:"upcoming",icon:"⏳"};
}

function parseEventDateOnly(value){
  const text=String(value||"").trim();
  const m=text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m)return null;
  return new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));
}

function eventDeadlineText(event){
  const d=parseEventDateOnly(event?.registrationDeadline);
  if(!d)return event?.registrationDeadlineDisplay
    ? "Registration closes "+event.registrationDeadlineDisplay
    : "";

  const now=new Date();
  const today=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const days=Math.ceil((d.getTime()-today.getTime())/86400000);

  if(days<0)return "Registration deadline passed";
  if(days===0)return "Registration closes today";
  if(days===1)return "Registration closes tomorrow";
  return "Registration closes in "+days+" days";
}

function eventCapacityHTML(event){
  const capacity=Number(event?.capacity)||0;
  const filled=Number(event?.spotsFilled)||0;

  if(capacity<=0){
    return `<div class="event-capacity event-capacity-unlimited">
      <div class="event-capacity-head">
        <span>Registration</span>
        <strong>${filled} registered</strong>
      </div>
    </div>`;
  }

  const pct=Math.max(0,Math.min(100,(filled/capacity)*100));
  const remaining=Math.max(0,capacity-filled);

  return `<div class="event-capacity">
    <div class="event-capacity-head">
      <span>Spots Filled</span>
      <strong>${filled} / ${capacity}</strong>
    </div>
    <div class="event-capacity-track"><span style="width:${pct}%"></span></div>
    <small>${remaining>0 ? remaining+" spot"+(remaining===1?"":"s")+" remaining" : "No spots remaining"}</small>
  </div>`;
}

function eventDateParts(event){
  const d=parseEventDateOnly(event?.date);
  if(d){
    const months=["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
    const weekdays=["SUNDAY","MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY"];
    return{
      date:`${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`,
      weekday:weekdays[d.getDay()]
    };
  }
  return{date:String(event?.dateDisplay||event?.date||"TBA").toUpperCase(),weekday:""};
}

function eventTitleParts(name){
  const clean=String(name||"MYTT Event").trim();
  const words=clean.split(/\s+/);
  if(words.length<=1)return{top:"MYTT",main:clean.toUpperCase()};
  if(words[0].toUpperCase()==="MYTT")return{top:"MYTT",main:words.slice(1).join(" ").toUpperCase()};
  return{top:words[0].toUpperCase(),main:words.slice(1).join(" ").toUpperCase()};
}

function eventSafeAssetUrl(value){
  const text=String(value||"").trim();
  if(!text)return"";
  if(/^https?:\/\//i.test(text) || /^(?:\.\/|\/)?[a-z0-9_./-]+\.(?:png|jpe?g|webp|svg)$/i.test(text))return eventEscapeHtml(text);
  return"";
}
function eventSafeExternalUrl(value){
  const text=String(value||"").trim();
  return /^https:\/\//i.test(text)?eventEscapeHtml(text):"";
}

function eventPartnerLogoUrl(event){
  const explicit=eventSafeAssetUrl(event?.partnerLogo);
  if(explicit)return explicit;
  const identity=[
    event?.partnerName,
    event?.venue,
    event?.eventName,
    event?.description
  ].map(value=>String(value||"").toLowerCase()).join(" ");
  if(identity.includes("jom nittaku") || identity.includes("jomnittaku") || identity.includes("nittaku")){
    return "assets/jom-nittaku-logo.png";
  }
  if(identity.includes("htt sports") || identity.includes("htt sport") || /\bhtt\b/.test(identity)){
    return "assets/htt-sports-centre-logo.png";
  }
  return "";
}

function eventWhatsAppGroupUrl(event){
  // Use an event-specific group when the sheet explicitly supplies one.
  const explicit=eventSafeExternalUrl(event?.whatsappGroupUrl);
  if(explicit)return explicit;
  const identity=[
    event?.partnerName,
    event?.venue,
    event?.eventName,
    event?.description
  ].map(value=>String(value||"").toLowerCase()).join(" ");
  if(identity.includes("jom nittaku") || identity.includes("jomnittaku") || identity.includes("nittaku")){
    return "https://chat.whatsapp.com/IdCLz8q5teB62awcd212Lm?mode=gi_t";
  }
  if(identity.includes("htt sports") || identity.includes("htt sport") || /\bhtt\b/.test(identity)){
    return "https://chat.whatsapp.com/HIGs3RTvRwfCiC0lYSuzVl?mode=gi_t";
  }
  return "";
}

function eventCardHTML(event){
  const status=eventStatusPresentation(event);
  const isOpen=String(event?.effectiveStatus)==="Open";
  const eventId=eventEscapeHtml(event?.eventId);
  const name=String(event?.eventName||"MYTT Event");
  const title=eventTitleParts(name);
  const dateParts=eventDateParts(event);
  const dateMain=eventEscapeHtml(dateParts.date);
  const weekday=eventEscapeHtml(dateParts.weekday);
  const time=eventEscapeHtml(event?.time||"TBA");
  const venue=eventEscapeHtml(event?.venue||"Venue TBA");
  const format=eventEscapeHtml(event?.format||"MYTT Event");
  const description=eventEscapeHtml(event?.description||"Official MYTT rating matches.");
  const whatsappGroupUrl=eventWhatsAppGroupUrl(event);
  const partnerLogoUrl=eventPartnerLogoUrl(event);
  const capacity=Number(event?.capacity)||0;
  const filled=Number(event?.spotsFilled)||0;
  const remaining=capacity>0?Math.max(0,capacity-filled):filled;
  const pct=capacity>0?Math.max(0,Math.min(100,(filled/capacity)*100)):0;

  let registerButton;
  let mobileRegisterButton;
  if(isOpen){
    registerButton=`<button class="target-register-button" type="button" data-register-event="${eventId}">
      <span>REGISTER NOW</span><b>→</b>
    </button>`;
    mobileRegisterButton=`<button class="me5-register" type="button" data-register-event="${eventId}">
      <span>REGISTER NOW</span><b>→</b>
    </button>`;
  }else{
    const label=status.cls==="full"?"EVENT FULL":status.cls==="closed"?"REGISTRATION CLOSED":"OPENS SOON";
    registerButton=`<button class="target-register-button disabled" type="button" disabled><span>${eventEscapeHtml(label)}</span></button>`;
    mobileRegisterButton=`<button class="me5-register disabled" type="button" disabled><span>${eventEscapeHtml(label)}</span></button>`;
  }

  return `<article class="target-event-shell">
   
<!-- MYTT mobile Events card: dedicated responsive layout -->
<section class="mytt-event-v5" aria-label="${eventEscapeHtml(name)}">
  <article class="mytt-event-card-compact">
    <div class="mytt-event-partner-banner">
      <div class="mytt-event-brand">
        <img src="assets/mytt-rating-logo.png" alt="MYTT Malaysia Table Tennis Rating System" loading="lazy">
      </div>
      <span class="mytt-event-partner-cross" aria-hidden="true">×</span>
      <div class="mytt-event-partner">
        ${partnerLogoUrl ? `<img src="${partnerLogoUrl}" alt="${eventEscapeHtml(event?.partnerName||"Event partner")}" loading="lazy">` : `<span class="mytt-partner-placeholder">${eventEscapeHtml((event?.partnerName||"MYTT EVENT").slice(0,16))}</span>`}
      </div>
    </div>
    <div class="mytt-event-card-content">
      <div class="mytt-event-card-title-row">
        <h3>${eventEscapeHtml(name)}</h3>
        ${event?.myttRated ? `<span class="mytt-rated-badge">♜ MYTT RATED</span>` : ``}
      </div>
      <div class="mytt-event-meta">
        <div class="mytt-event-date-row"><span class="mytt-event-meta-icon mytt-event-date-icon">▦</span><strong class="mytt-event-date-time">${dateMain}${weekday ? ` · ${weekday}` : ``} · ${time}</strong></div>
        <div class="mytt-event-venue-format-row"><span class="mytt-event-meta-icon mytt-event-location-icon">📍</span><strong class="mytt-event-venue">${venue}</strong><span class="mytt-event-info-divider" aria-hidden="true"></span><small class="mytt-event-format"><span class="mytt-event-format-icon">▤</span><span>${format}</span></small></div>
      </div>
      ${description && description !== "Official MYTT rating matches." ? `<p class="mytt-event-card-description">${description}</p>` : ``}
      <div class="mytt-event-card-footer">
        <div class="mytt-event-card-spots">
          <strong>${capacity > 0 ? remaining : "∞"}</strong>
          <div><span>${capacity > 0 ? "SPOTS LEFT" : "OPEN CAPACITY"}</span><small>${capacity > 0 ? `${filled} / ${capacity} registered` : `${filled} registered`}</small></div>
        </div>
        <div class="me5-register-wrap">${whatsappGroupUrl ? `<a class="me5-register mytt-whatsapp-register" href="${whatsappGroupUrl}" target="_blank" rel="noopener noreferrer"><span>☏ &nbsp; JOIN REGISTRATION GROUP</span></a>` : mobileRegisterButton}</div>
      </div>
    </div>
  </article>
</section>

<!-- Existing desktop event layout is preserved. -->


    <section class="target-event-hero">
      <div class="target-paddle-art" aria-hidden="true"></div>

      <div class="target-hero-content">
        <div class="target-event-title">
          <span>${eventEscapeHtml(title.top)}</span>
          <strong>${eventEscapeHtml(title.main)}</strong>
        </div>

        <div class="target-event-summary">
          <div class="target-summary-item target-date-summary">
            <span class="target-summary-icon target-calendar-icon">▦</span>
            <div><strong>${dateMain}</strong><small>${weekday}</small></div>
          </div>
          <i></i>
          <div class="target-summary-item target-status-summary ${status.cls}">
            <span class="target-live-dot"></span>
            <div><strong>${eventEscapeHtml(status.label)}</strong><small>${isOpen?"OPEN FOR REGISTRATION":"MYTT EVENT STATUS"}</small></div>
          </div>
          <i></i>
          <div class="target-summary-item target-spots-summary">
            <span class="target-people-icon">♟</span>
            <b>${remaining}</b>
            <div><strong>SPOTS REMAINING</strong><small>${capacity>0?"LIMITED SLOTS AVAILABLE":"OPEN REGISTRATION"}</small></div>
          </div>
        </div>
      </div>

      <div class="target-hero-action">${registerButton}</div>
    </section>

    <section class="target-event-details">
      <div class="target-details-heading">
        <div class="target-details-title"><span>//</span><strong>OFFICIAL EVENT DETAILS</strong></div>
        <div class="target-details-line"></div>
        <span class="target-event-id">${eventId}</span>
      </div>

      <div class="target-tech-grid">
        <div class="target-tech-card">
          <div class="target-tech-icon target-clock">◷</div>
          <div><small>TIME</small><strong>${time}</strong></div>
        </div>
        <div class="target-tech-card">
          <div class="target-tech-icon target-pin">●</div>
          <div><small>VENUE</small><strong>${venue}</strong></div>
        </div>
        <div class="target-tech-card">
          <div class="target-tech-icon target-ping">🏓</div>
          <div><small>FORMAT</small><strong>${format}</strong></div>
        </div>
        <div class="target-tech-card">
          <div class="target-tech-icon target-team">♟</div>
          <div><small>TOTAL SPOTS</small><strong>${capacity>0?capacity:"OPEN"}</strong></div>
        </div>
      </div>

      <div class="target-progress-panel">
        <div class="target-progress-head"><span>SPOTS FILLED</span><strong>${capacity>0?`${filled} / ${capacity}`:`${filled} REGISTERED`}</strong></div>
        <div class="target-progress-track"><span style="width:${pct}%"></span></div>
        <div class="target-progress-footer">
          <div class="target-description"><span>✓</span><p>${description}</p></div>
        </div>
      </div>
    </section>
  </article>`;
}

let myttEventView="upcoming";
let myttEventRegion="all";

function eventViewFor(event){
  const raw=String(event?.effectiveStatus||"").toLowerCase();
  if(raw==="completed")return"completed";
  if(raw==="live")return"live";
  const date=publishedEventDateObject(event?.date);
  const today=new Date();today.setHours(0,0,0,0);
  if(date && date.getTime()===today.getTime())return"live";
  return"upcoming";
}

function filteredMyttEvents(){
  return upcomingEvents.filter(event=>{
    const view=eventViewFor(event);
    const regionOk=myttEventRegion==="all" || String(event.region||"").toLowerCase()===myttEventRegion.toLowerCase();
    return view===myttEventView && regionOk;
  });
}

function renderMyttEventFilters(){
  const region=document.getElementById("myttEventRegion");
  if(!region)return;
  const regions=[...new Set(upcomingEvents.map(e=>String(e.region||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const previous=myttEventRegion;
  region.innerHTML='<option value="all">All Regions</option>'+regions.map(r=>`<option value="${eventEscapeHtml(r)}">${eventEscapeHtml(r)}</option>`).join("");
  if(regions.some(r=>r.toLowerCase()===previous.toLowerCase()))region.value=previous;
  else{myttEventRegion="all";region.value="all";}
}

function bindMyttEventFilters(){
  if(window.__myttEventFiltersBound)return;
  window.__myttEventFiltersBound=true;
  document.querySelectorAll("[data-mytt-event-view]").forEach(button=>{
    button.addEventListener("click",()=>{
      myttEventView=button.dataset.myttEventView||"upcoming";
      document.querySelectorAll("[data-mytt-event-view]").forEach(item=>{
        const active=item===button;
        item.classList.toggle("active",active);
        item.setAttribute("aria-pressed",active?"true":"false");
      });
      renderUpcomingEvents();
    });
  });
  document.getElementById("myttEventRegion")?.addEventListener("change",event=>{
    myttEventRegion=event.target.value||"all";
    renderUpcomingEvents();
  });
}

function renderUpcomingEvents(){
  const grid=document.getElementById("eventsGrid");
  const status=document.getElementById("eventsStatus");
  if(!grid)return;

  grid.classList.remove("events-count-0","events-count-1","events-count-2","events-count-many");

  bindMyttEventFilters();
  renderMyttEventFilters();
  const visibleEvents=window.innerWidth<=768?filteredMyttEvents():upcomingEvents.filter(event=>eventViewFor(event)!=="completed");
  if(!visibleEvents.length){
    grid.classList.add("events-count-0");
    const label=myttEventView==="live"?"live":myttEventView==="completed"?"completed":"upcoming";
    grid.innerHTML=`<div class="event-empty-state"><span>🏓</span><strong>No ${label} MYTT events found.</strong><small>Events will appear here when they are published.</small></div>`;
    if(status)status.textContent="0 events";
    return;
  }

  if(visibleEvents.length===1)grid.classList.add("events-count-1");
  else if(visibleEvents.length===2)grid.classList.add("events-count-2");
  else grid.classList.add("events-count-many");

  grid.innerHTML=visibleEvents.map(eventCardHTML).join("");
  if(status)status.textContent=visibleEvents.length===1?"1 event":visibleEvents.length+" events";
}

function normalizePublishedEventDate(value){
  const text=String(value||"").trim();
  if(!text)return"";

  let m=text.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
  if(m){
    const y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]);
    return `${y}-${String(mo).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
  }

  m=text.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/);
  if(m){
  
const mo=Number(m[1]),d=Number(m[2]),y=Number(m[3]);
 
    return `${y}-${String(mo).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
  }

  const parsed=new Date(text);
  if(!isNaN(parsed.getTime())){
    return `${parsed.getFullYear()}-${String(parsed.getMonth()+1).padStart(2,"0")}-${String(parsed.getDate()).padStart(2,"0")}`;
  }

  return text;
}

function publishedEventDateObject(value){
  const normalized=normalizePublishedEventDate(value);
  const m=normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m)return null;
  const d=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));
  return isNaN(d.getTime())?null:d;
}

function publishedEventDateDisplay(value){
  const d=publishedEventDateObject(value);
  if(!d)return String(value||"");
  return d.toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short",year:"numeric"});
}

function publishedEventStatus(manualStatus,eventDate,deadline,capacity,filled){
  const raw=String(manualStatus||"").trim().toLowerCase();
  const todayNow=new Date();
  const today=new Date(todayNow.getFullYear(),todayNow.getMonth(),todayNow.getDate());
  const eventDay=publishedEventDateObject(eventDate);
  const deadlineDay=publishedEventDateObject(deadline);

  if(raw==="completed")return"Completed";
  if(eventDay&&eventDay.getTime()<today.getTime())return"Completed";
  if(raw==="closed")return"Closed";
  if(deadlineDay&&deadlineDay.getTime()<today.getTime())return"Closed";
  if(raw==="full")return"Full";
  if(capacity>0&&filled>=capacity)return"Full";
  if(raw==="open")return"Open";
  if(raw==="upcoming"||raw==="coming soon")return"Upcoming";
  return"Upcoming";
}

function publishedRowsToEvents(rows){
  const events=[];

  rows.forEach(row=>{
    const eventId=String(row[0]||"").trim();
    const eventName=String(row[1]||"").trim();
    if(!eventId||!eventName)return;

    const date=normalizePublishedEventDate(row[2]);
    const deadline=normalizePublishedEventDate(row[7]);
    const capacity=Math.max(0,Number(String(row[6]||"").replace(/,/g,""))||0);
    const filled=Math.max(0,Number(String(row[10]||"").replace(/,/g,""))||0);
    const effectiveStatus=publishedEventStatus(row[8],date,deadline,capacity,filled);

    if(effectiveStatus==="Completed")return;

    events.push({
      eventId,
      eventName,
      date,
      dateDisplay:publishedEventDateDisplay(date),
      time:String(row[3]||"").trim(),
      venue:String(row[4]||"").trim(),
      format:String(row[5]||"").trim(),
      capacity,
      spotsFilled:filled,
      spotsRemaining:capacity>0?Math.max(0,capacity-filled):null,
      registrationDeadline:deadline,
      registrationDeadlineDisplay:publishedEventDateDisplay(deadline).replace(/^[A-Za-z]{3},\s*/,""),
      manualStatus:String(row[8]||"").trim(),
      effectiveStatus,
      description:String(row[9]||"").trim()
    });
  });

  events.sort((a,b)=>{
    const da=publishedEventDateObject(a.date);
    const db=publishedEventDateObject(b.date);
    return (da?da.getTime():Number.MAX_SAFE_INTEGER)-(db?db.getTime():Number.MAX_SAFE_INTEGER);
  });

  return events;
}

function sanitizeCachedUpcomingEvents(events){
  if(!Array.isArray(events))return[];

  return events
    .map(event=>{
      if(!event || typeof event!=="object")return null;

      const date=normalizePublishedEventDate(event.date);
      const deadline=normalizePublishedEventDate(
        event.registrationDeadline || event.deadline
      );
      const capacity=Math.max(0,Number(event.capacity)||0);
      const filled=Math.max(
        0,
        Number(
          event.spotsFilled ??
          event.filled ??
          event.registered ??
          0
        ) || 0
      );

      const effectiveStatus=publishedEventStatus(
        event.manualStatus || event.status || event.effectiveStatus,
        date,
        deadline,
        capacity,
        filled
      );

      if(effectiveStatus==="Completed")return null;

      return {
        ...event,
        date,
        dateDisplay:event.dateDisplay || publishedEventDateDisplay(date),
        registrationDeadline:deadline,
        registrationDeadlineDisplay:
          event.registrationDeadlineDisplay ||
          publishedEventDateDisplay(deadline).replace(/^[A-Za-z]{3},\s*/,""),
        capacity,
        spotsFilled:filled,
        spotsRemaining:
          capacity>0 ? Math.max(0,capacity-filled) : null,
        effectiveStatus
      };
    })
    .filter(Boolean)
    .sort((a,b)=>{
      const da=publishedEventDateObject(a.date);
      const db=publishedEventDateObject(b.date);
      return (da?da.getTime():Number.MAX_SAFE_INTEGER)-
             (db?db.getTime():Number.MAX_SAFE_INTEGER);
    });
}

function readCachedUpcomingEvents(){
  try{
    const raw=localStorage.getItem("mytt_upcoming_events_cache_v2");
    if(!raw)return[];

    const parsed=JSON.parse(raw);
    if(!parsed||!Array.isArray(parsed.events))return[];

    const sanitized=sanitizeCachedUpcomingEvents(parsed.events);

    // Refresh the stored copy too, so expired events disappear permanently
    // even if the device remains offline.
    if(sanitized.length!==parsed.events.length){
      localStorage.setItem(
        "mytt_upcoming_events_cache_v2",
        JSON.stringify({
          savedAt:Date.now(),
          events:sanitized
        })
      );
    }

    return sanitized;
  }catch(_){
    return[];
  }
}

function cacheUpcomingEvents(events){
  try{
    localStorage.setItem("mytt_upcoming_events_cache_v2",JSON.stringify({
      savedAt:Date.now(),
      events:Array.isArray(events)?events:[]
    }));
  }catch(_){}
}

function eventGvizDateValue(value){
  if(value instanceof Date && !isNaN(value.getTime())){
    return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,"0")}-${String(value.getDate()).padStart(2,"0")}`;
  }
  return value;
}

function eventGvizCellValue(cell){
  if(!cell)return"";
  const raw=eventGvizDateValue(cell.v);
  if(raw instanceof Date)return eventGvizDateValue(raw);
  if(cell.v instanceof Date)return eventGvizDateValue(cell.v);
  if(cell.f!==undefined && cell.f!==null && String(cell.f).trim()!==""){
    // For dates use the actual Date value so day/month cannot be reversed.
    if(cell.v instanceof Date)return eventGvizDateValue(cell.v);
    return String(cell.f).trim();
  }
  return raw===undefined||raw===null?"":raw;
}

function eventGvizResponseToRows(response){
  if(!response || response.status!=="ok" || !response.table || !Array.isArray(response.table.rows)){
    const msg=response?.errors?.[0]?.message || "Invalid Google Sheets response";
    throw new Error(msg);
  }
  return response.table.rows.map(row=>{
    const cells=Array.isArray(row?.c)?row.c:[];
    const out=[];
    for(let i=0;i<16;i++)out.push(eventGvizCellValue(cells[i]));
    return out;
  }).filter(row=>row.some(value=>String(value??"").trim()!==""));
}

function bundledUpcomingEvents(){
  try{
    const rows=Array.isArray(config.eventsFallbackRows)?config.eventsFallbackRows:[];
    return publishedRowsToEvents(rows);
  }catch(err){
    console.warn("Bundled MYTT event fallback could not be parsed",err);
    return[];
  }
}

let eventGvizRequestNo=0;
function loadEventsViaGviz(timeoutMs=18000){
  return new Promise((resolve,reject)=>{
    if(!config.eventsGvizUrl){
      reject(new Error("Events GViz URL is missing"));
      return;
    }

    const requestNo=++eventGvizRequestNo;
    const callbackName=`__myttEventsGviz_${Date.now()}_${requestNo}`;
    const script=document.createElement("script");
    let settled=false;

    const cleanup=()=>{
      if(script.parentNode)script.parentNode.removeChild(script);
      try{delete window[callbackName]}catch(_){window[callbackName]=undefined}
    };

    const finish=(fn,value)=>{
      if(settled)return;
      settled=true;
      clearTimeout(timer);
      cleanup();
      fn(value);
    };

    window[callbackName]=(response)=>{
      try{
        finish(resolve,eventGvizResponseToRows(response));
      }catch(err){
        finish(reject,err);
      }
    };

    script.async=true;
    script.onerror=()=>finish(reject,new Error("Google Sheets script request failed"));
    const sep=config.eventsGvizUrl.includes("?")?"&":"?";
    const tqx=encodeURIComponent(`out:json;responseHandler:${callbackName}`);
    script.src=`${config.eventsGvizUrl}${sep}headers=1&tqx=${tqx}&_=${Date.now()}`;

    const timer=setTimeout(()=>finish(reject,new Error("Google Sheets script request timed out")),timeoutMs);
    document.head.appendChild(script);
  });
}

let eventWebAppReadRequestNo=0;
function loadEventsViaWebApp(timeoutMs=18000){
  return new Promise((resolve,reject)=>{
    if(!config.eventsWebAppUrl){
      reject(new Error("Events Web App URL is missing"));
      return;
    }

    const requestNo=++eventWebAppReadRequestNo;
    const callbackName=`__myttEventsApi_${Date.now()}_${requestNo}`;
    const script=document.createElement("script");
    let settled=false;

    const cleanup=()=>{
      if(script.parentNode)script.parentNode.removeChild(script);
      try{delete window[callbackName]}catch(_){window[callbackName]=undefined}
    };

    const finish=(fn,value)=>{
      if(settled)return;
      settled=true;
      clearTimeout(timer);
      cleanup();
      fn(value);
    };

    window[callbackName]=(data)=>{
      if(!data || data.source!=="MYTT_EVENTS_WEB_APP" || String(data.status||"").toLowerCase()!=="ok"){
        finish(reject,new Error(String(data?.message||"Invalid MYTT Events API response")));
        return;
      }
      finish(resolve,Array.isArray(data.events)?data.events:[]);
    };

    script.async=true;
    script.onerror=()=>finish(reject,new Error("MYTT Events API script request failed"));
    script.src=config.eventsWebAppUrl+
      "?action=events"+
      "&callback="+encodeURIComponent(callbackName)+
      "&_="+Date.now();

    const timer=setTimeout(()=>finish(reject,new Error("MYTT Events API request timed out")),timeoutMs);
    document.head.appendChild(script);
  });
}

async function loadUpcomingEvents(options={}){
  const status=document.getElementById("eventsStatus");
  const maxAttempts=Math.max(1,Number(options.maxAttempts)||2);
  const timeoutMs=Math.max(7000,Number(options.timeoutMs)||18000);

  // Never make the event section blank while a cross-origin request is pending.
  // Prefer a previously successful live copy; otherwise use the bundled current-event snapshot.
  const cached=readCachedUpcomingEvents();
  const bundled=bundledUpcomingEvents();
  const initial=cached.length?cached:bundled;
  if(!upcomingEvents.length && initial.length){
    upcomingEvents=initial;
    renderUpcomingEvents();
  }

  let lastError=null;

  // Primary live source: original Spreadsheet ID through Google Visualization JSONP.
  if(config.eventsGvizUrl){
    for(let attempt=1;attempt<=maxAttempts;attempt++){
      try{
        if(status)status.textContent=attempt>1?"Refreshing events…":"Checking events...";
        const rows=await loadEventsViaGviz(timeoutMs);
        const liveEvents=publishedRowsToEvents(rows);
        upcomingEvents=liveEvents;
        cacheUpcomingEvents(liveEvents);
        renderUpcomingEvents();
        return liveEvents;
      }catch(err){
        lastError=err;
        console.warn(`Upcoming MYTT Events GViz attempt ${attempt} failed`,err);
        if(attempt<maxAttempts)await new Promise(resolve=>setTimeout(resolve,650*attempt));
      }
    }
  }

  // Secondary live source: existing public Apps Script JSONP endpoint.
  try{
    if(status)status.textContent="Refreshing events…";
    const apiEventsRaw=await loadEventsViaWebApp(timeoutMs);
    const apiEvents=sanitizeCachedUpcomingEvents(apiEventsRaw);
    upcomingEvents=apiEvents;
    cacheUpcomingEvents(apiEvents);
    renderUpcomingEvents();
    return apiEvents;
  }catch(err){
    lastError=err;
    console.warn("Upcoming MYTT Events Apps Script fallback failed",err);
  }

  // Hard fallback: show a usable event card instead of an empty failure state.
  const fallback=readCachedUpcomingEvents();
  const safeEvents=fallback.length?fallback:bundledUpcomingEvents();
  upcomingEvents=safeEvents;
  renderUpcomingEvents();

  if(status){
    if(upcomingEvents.length===1)status.textContent="1 upcoming event";
    else if(upcomingEvents.length>1)status.textContent=upcomingEvents.length+" upcoming events";
    else status.textContent="No upcoming events";
  }

  if(lastError)console.warn("Live MYTT Events unavailable; using safe fallback",lastError);
  return upcomingEvents;
}

function eventRegistrationPlayerRecords(){
  const seen=new Set();
  return (Array.isArray(playerDb)?playerDb:[])
    .filter(p=>p&&String(p.id||"").trim()&&String(p.name||"").trim())
    .map(p=>({id:String(p.id).trim(),name:String(p.name).trim()}))
    .filter(p=>{
      const key=slug(p.id)+"|"+slug(p.name);
      if(seen.has(key))return false;
      seen.add(key);
      return true;
    })
    .sort((a,b)=>a.name.localeCompare(b.name));
}

function eventRegistrationPlayerOptionHTML(player){
  return `<button type="button" class="player-picker-option" role="option" aria-selected="false" data-event-pick-player="${encodeURIComponent(player.name)}" data-event-pick-id="${encodeURIComponent(player.id)}"><strong>${eventEscapeHtml(player.name)}</strong><small>${eventEscapeHtml(player.id)}</small></button>`;
}

function renderEventRegistrationPlayerPicker(forceOpen=false){
  const e=eventFormEls();
  if(!e.playerName||!e.playerMenu)return;
  if(!forceOpen&&document.activeElement!==e.playerName)return;

  const query=String(e.playerName.value||"").trim();
  // Keep the player list hidden until the user has entered at least one character.
  if(!query){
    closeEventRegistrationPlayerPicker();
    return;
  }
  const querySlug=slug(query);
  let list=eventRegistrationPlayerRecords();
  if(query){
    list=list.filter(p=>
      p.name.toLowerCase().includes(query.toLowerCase())||
      p.id.toLowerCase().includes(query.toLowerCase())||
      slug(p.name).includes(querySlug)||
      slug(p.id).includes(querySlug)
    );
  }
  list=list.slice(0,30);

  if(!playerDbLoaded){
    e.playerMenu.innerHTML='<div class="player-picker-empty">Loading official MYTT players…</div>';
  }else if(!playerDb.length){
    e.playerMenu.innerHTML='<div class="player-picker-empty">The official player list is temporarily unavailable. Please try again later.</div>';
  }else if(list.length){
    const heading=query?"Search Results":"Official MYTT Players";
    e.playerMenu.innerHTML=`<div class="player-picker-label">${heading}${list.length===30?" · showing first 30":""}</div>${list.map(eventRegistrationPlayerOptionHTML).join("")}`;
  }else{
    e.playerMenu.innerHTML='<div class="player-picker-empty">No official player found. Search by player name or MYTT ID.</div>';
  }

  e.playerMenu.classList.remove("hidden");
  e.playerName.setAttribute("aria-expanded","true");
}

function closeEventRegistrationPlayerPicker(){
  const e=eventFormEls();
  e.playerMenu?.classList.add("hidden");
  e.playerName?.setAttribute("aria-expanded","false");
}

function selectEventRegistrationPlayer(name,id){
  const e=eventFormEls();
  const selected=eventRegistrationPlayerRecords().find(p=>slug(p.name)===slug(name)&&slug(p.id)===slug(id));
  if(!selected){
    if(e.status){
      e.status.classList.add("error");
      e.status.textContent="Please select a valid player from the official MYTT list.";
    }
    return;
  }

  if(e.playerName)e.playerName.value=selected.name;
  if(e.playerNameValue)e.playerNameValue.value=selected.name;
  if(e.myttId)e.myttId.value=selected.id;
  if(e.playerName)e.playerName.dataset.selectedPlayer=slug(selected.name);
  if(e.playerSelection){
    e.playerSelection.textContent="✓ Official MYTT player selected.";
    e.playerSelection.classList.add("is-selected");
  }
  closeEventRegistrationPlayerPicker();
  if(e.status){
    e.status.textContent="";
    e.status.classList.remove("success","error","rejected","closed");
  }
}

function renderEventPlayerSuggestions(){
  // Do not open the list on page load or when the registration modal first opens.
  // Re-render only when a non-empty query is still focused in the event player field.
  const e=eventFormEls();
  if(!e.playerName||document.activeElement!==e.playerName||!String(e.playerName.value||"").trim()){
    closeEventRegistrationPlayerPicker();
    return;
  }
  renderEventRegistrationPlayerPicker(true);
}

function syncEventMyttIdFromName(){
  const e=eventFormEls();
  if(!e.playerName)return;

  // Typing invalidates the previous selection. Only choosing a dropdown result
  // can populate the hidden playerName and MYTT ID submitted to the backend.
  if(e.playerNameValue)e.playerNameValue.value="";
  if(e.myttId)e.myttId.value="";
  if(e.playerName)delete e.playerName.dataset.selectedPlayer;
  if(e.playerSelection){
    e.playerSelection.textContent="Search and select your official player profile.";
    e.playerSelection.classList.remove("is-selected");
  }
  renderEventRegistrationPlayerPicker(true);
}

function resetEventRegistrationList(message="Choose an event to view registrations."){
  const e=eventFormEls();
  eventRegistrationListRequestNo++;
  if(e.registrationCount)e.registrationCount.textContent="0 PLAYERS";
  if(e.registrationListStatus){
    e.registrationListStatus.textContent=message;
    e.registrationListStatus.classList.remove("hidden","error");
  }
  if(e.registrationListItems)e.registrationListItems.innerHTML="";
  if(e.registrationListEmpty){
    e.registrationListEmpty.classList.add("hidden");
    e.registrationListEmpty.hidden=true;
    e.registrationListEmpty.style.display="none";
  }
}

function renderEventRegistrationList(registrations){
  const e=eventFormEls();
  const rows=(Array.isArray(registrations)?registrations:[]).filter(row=>
    row&&String(row.playerName||"").trim()
  );

  if(e.registrationCount){
    const count=rows.length;
    e.registrationCount.textContent=count+" "+(count===1?"PLAYER":"PLAYERS");
  }

  if(e.registrationListStatus){
    e.registrationListStatus.textContent="";
    e.registrationListStatus.classList.add("hidden");
    e.registrationListStatus.classList.remove("error");
  }

  if(e.registrationListItems){
    e.registrationListItems.innerHTML=rows.map((row,index)=>{
      const name=String(row.playerName||"").trim();
      const myttId=String(row.myttId||"").trim();
      return `<li class="event-registration-list-item">
        <span class="event-registration-list-number">${index+1}</span>
        <span class="event-registration-list-player">
          <strong>${eventEscapeHtml(name)}</strong>
          ${myttId?`<small>${eventEscapeHtml(myttId)}</small>`:""}
        </span>
        <span class="event-registration-list-check" aria-label="Confirmed" title="Confirmed">✓</span>
      </li>`;
    }).join("");
  }

  if(e.registrationListEmpty){
    const hasRows=rows.length>0;
    e.registrationListEmpty.classList.toggle("hidden",hasRows);
    e.registrationListEmpty.hidden=hasRows;
    e.registrationListEmpty.style.display=hasRows?"none":"block";
  }
}

function loadEventRegistrationList(eventId){
  const e=eventFormEls();
  const cleanId=String(eventId||"").trim();
  if(!e.registrationList||!e.registrationListItems)return;

  const requestNo=++eventRegistrationListRequestNo;
  e.registrationListItems.innerHTML="";
  if(e.registrationListEmpty){
    e.registrationListEmpty.classList.add("hidden");
    e.registrationListEmpty.hidden=true;
    e.registrationListEmpty.style.display="none";
  }
  if(e.registrationCount)e.registrationCount.textContent="— PLAYERS";
  if(e.registrationListStatus){
    e.registrationListStatus.textContent="Loading registered players…";
    e.registrationListStatus.classList.remove("hidden","error");
  }

  if(!cleanId){
    if(e.registrationListStatus)e.registrationListStatus.textContent="Select an event to view registrations.";
    if(e.registrationCount)e.registrationCount.textContent="0 PLAYERS";
    return;
  }

  if(!config.eventsWebAppUrl){
    if(e.registrationListStatus){
      e.registrationListStatus.textContent="The registration list is temporarily unavailable. Please try again.";
      e.registrationListStatus.classList.add("error");
    }
    return;
  }

  const callbackName=`__myttEventRegistrations_${Date.now()}_${requestNo}`;
  const script=document.createElement("script");
  let settled=false;
  let timer=null;

  const cleanup=()=>{
    if(settled)return;
    settled=true;
    if(timer)clearTimeout(timer);
    if(script.parentNode)script.parentNode.removeChild(script);
    try{delete window[callbackName]}catch(_){window[callbackName]=undefined}
  };

  const showError=message=>{
    if(requestNo!==eventRegistrationListRequestNo)return;
    if(e.registrationListStatus){
      e.registrationListStatus.textContent=message||"Could not load registered players. Please tap Refresh.";
      e.registrationListStatus.classList.remove("hidden");
      e.registrationListStatus.classList.add("error");
    }
    if(e.registrationCount)e.registrationCount.textContent="— PLAYERS";
  };

  window[callbackName]=data=>{
    cleanup();
    if(requestNo!==eventRegistrationListRequestNo)return;
    if(!data||data.source!=="MYTT_EVENTS_WEB_APP"||String(data.status||"").toLowerCase()!=="ok"){
      showError(String(data?.message||"Could not load registered players. Please tap Refresh."));
      return;
    }
    if(data.eventId&&slug(data.eventId)!==slug(cleanId))return;
    renderEventRegistrationList(data.registrations);
  };

  script.async=true;
  script.onerror=()=>{
    cleanup();
    showError("Could not load registered players. Please tap Refresh.");
  };
  script.src=config.eventsWebAppUrl+
    "?action=registrations"+
    "&eventId="+encodeURIComponent(cleanId)+
    "&callback="+encodeURIComponent(callbackName)+
    "&_="+Date.now();

  timer=setTimeout(()=>{
    cleanup();
    showError("Loading the registration list timed out. Please tap Refresh.");
  },12000);
  document.head.appendChild(script);
}

function resetEventRegistrationForm(){
  const e=eventFormEls();
  if(!e.form)return;

  e.form.reset();
  if(e.submissionId)e.submissionId.value="";
  if(e.eventId)e.eventId.value="";
  if(e.playerNameValue)e.playerNameValue.value="";
  if(e.myttId)e.myttId.value="";
  if(e.playerName)delete e.playerName.dataset.selectedPlayer;
  closeEventRegistrationPlayerPicker();
  if(e.playerSelection){
    e.playerSelection.textContent="Search and select your official player profile.";
    e.playerSelection.classList.remove("is-selected");
  }
  if(e.status){
    e.status.textContent="";
    e.status.classList.remove("success","error","rejected","closed");
  }
  if(e.submit){
    e.submit.disabled=false;
    e.submit.textContent="Confirm Registration";
  }
  e.form.classList.remove("hidden");
  e.success?.classList.add("hidden");
  resetEventRegistrationList();
}

function openEventRegistration(eventId){
  const event=findUpcomingEvent(eventId);
  if(!event || String(event.effectiveStatus)!=="Open")return;

  const e=eventFormEls();
  if(!e.modal)return;

  resetEventRegistrationForm();

  e.eventId.value=String(event.eventId||"");
  e.title.textContent="Register — "+String(event.eventName||"MYTT Event");
  e.eventName.textContent=String(event.eventName||"MYTT Event");
  e.date.textContent="📅 "+[event.dateDisplay||event.date||"TBA",event.time||""].filter(Boolean).join(" · ");
  e.venue.textContent="📍 "+String(event.venue||"Venue TBA");

  // Open the form without showing player suggestions or auto-opening the mobile keyboard.
  closeEventRegistrationPlayerPicker();

  e.modal.classList.remove("hidden");
  e.modal.setAttribute("aria-hidden","false");
  document.body.classList.add("result-modal-open");

  loadEventRegistrationList(event.eventId);
}

function closeEventRegistration(){
  const e=eventFormEls();
  if(!e.modal)return;

  e.modal.classList.add("hidden");
  e.modal.setAttribute("aria-hidden","true");
  document.body.classList.remove("result-modal-open");
}

function makeEventRegistrationSubmissionId(){
  return "mytt_event_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,10);
}

function validateEventRegistrationForm(){
  const e=eventFormEls();
  let msg="";

  const event=findUpcomingEvent(e.eventId?.value);
  const selectedName=String(e.playerNameValue?.value||"").trim();
  const selectedId=String(e.myttId?.value||"").trim();
  const official=eventRegistrationPlayerRecords().find(p=>
    slug(p.name)===slug(selectedName)&&slug(p.id)===slug(selectedId)
  );

  if(!event)msg="The selected MYTT event could not be found.";
  else if(String(event.effectiveStatus)!=="Open")msg="Registration for this event is not currently open.";
  else if(!selectedName||!selectedId||!official||slug(e.playerName?.value)!==slug(selectedName)){
    msg="Please search for and select your official Player Name from the MYTT list.";
    renderEventRegistrationPlayerPicker(true);
  }

  if(e.status){
    e.status.classList.remove("success","error","rejected","closed");
    e.status.textContent=msg;
    if(msg)e.status.classList.add("error");
  }

  return !msg;
}

function handleEventRegistrationServerResult(data){
  if(!data||data.source!=="MYTT_EVENTS_WEB_APP")return false;

  const e=eventFormEls();
  eventRegistrationSubmitted=false;
  eventRegistrationStatusPollToken++;

  if(e.submit)e.submit.disabled=false;

  const status=String(data.status||"error").toLowerCase();
  const message=String(data.message||"MYTT could not process this registration.");

  if(status==="pending")return false;

  if(status==="accepted"){
    if(e.status)e.status.textContent="";
    e.form?.classList.add("hidden");
    e.success?.classList.remove("hidden");

    // Event registration is instant-confirmation. Older backend deployments
    // may still return legacy wording such as "pending admin review" even
    // though an accepted registration has already been recorded. Never show
    // that stale wording to the player after an accepted response.
    const legacyPendingCopy=/pending|admin\s*(?:review|approval)|review\s*(?:and\s*)?approval/i.test(message);
    const confirmedMessage=legacyPendingCopy
      ? "Your registration is confirmed and your place has been reserved for this event."
      : (message||"Your registration is confirmed and your place has been reserved for this event.");

    if(e.successText)e.successText.textContent=confirmedMessage;
    if(e.submit)e.submit.textContent="Confirm Registration";

    // Update the visible event immediately from the authoritative server
    // response, so Spots Remaining changes without waiting for Sheet publish.
    const confirmedEventId=String(data.eventId||e.eventId?.value||"").trim();
    loadEventRegistrationList(confirmedEventId);
    const serverFilled=Number(data.spotsFilled);
    const serverCapacity=Number(data.capacity);
    const localEvent=upcomingEvents.find(item=>String(item?.eventId||"").trim()===confirmedEventId);

    if(localEvent&&Number.isFinite(serverFilled)){
      localEvent.spotsFilled=Math.max(0,serverFilled);
      if(Number.isFinite(serverCapacity)&&serverCapacity>=0)localEvent.capacity=serverCapacity;
      if(Number(localEvent.capacity)>0){
        localEvent.spotsRemaining=Math.max(0,Number(localEvent.capacity)-localEvent.spotsFilled);
        if(localEvent.spotsRemaining===0)localEvent.effectiveStatus="Full";
      }
      cacheUpcomingEvents(upcomingEvents);
      renderUpcomingEvents();
    }

    // Then sync from the Events Web App, whose counts are calculated directly
    // from Event Registrations. Fall back to the normal loader if needed.
    setTimeout(async()=>{
      try{
        const apiEventsRaw=await loadEventsViaWebApp(12000);
        const apiEvents=sanitizeCachedUpcomingEvents(apiEventsRaw);
        upcomingEvents=apiEvents;
        cacheUpcomingEvents(apiEvents);
        renderUpcomingEvents();
      }catch(err){
        console.warn("Post-registration Events API refresh failed",err);
        loadUpcomingEvents({maxAttempts:1,timeoutMs:12000});
      }
    },650);
    return true;
  }

  if(e.status){
    e.status.textContent="⚠ "+message;
    e.status.classList.add("error");
  }
  if(e.submit)e.submit.textContent="Confirm Registration";
  return true;
}

function requestEventRegistrationStatus(submissionId,token,attempt){
  if(token!==eventRegistrationStatusPollToken)return;

  const e=eventFormEls();
  const maxAttempts=35;

  if(attempt>maxAttempts){
    eventRegistrationSubmitted=false;
    if(e.submit){
      e.submit.disabled=false;
      e.submit.textContent="Confirm Registration";
    }
    if(e.status){
      e.status.classList.add("error");
      e.status.textContent="⏳ Your registration is being processed. Please do not submit it again yet.";
    }
    return;
  }

  const callbackName="__myttEventStatus_"+Date.now().toString(36)+"_"+Math.random().toString(36).slice(2,7);
  const script=document.createElement("script");
  let finished=false;

  function cleanup(){
    if(finished)return;
    finished=true;
    try{delete window[callbackName]}catch(_){window[callbackName]=undefined}
    script.remove();
  }

  window[callbackName]=data=>{
    cleanup();
    if(token!==eventRegistrationStatusPollToken)return;

    const status=String(data?.status||"pending").toLowerCase();
    if(status==="pending"){
      setTimeout(()=>requestEventRegistrationStatus(submissionId,token,attempt+1),900);
      return;
    }

    handleEventRegistrationServerResult(data);
  };

  script.onerror=()=>{
    cleanup();
    if(token!==eventRegistrationStatusPollToken)return;
    setTimeout(()=>requestEventRegistrationStatus(submissionId,token,attempt+1),1100);
  };

  script.src=
    config.eventsWebAppUrl+
    "?action=status&id="+encodeURIComponent(submissionId)+
    "&callback="+encodeURIComponent(callbackName)+
    "&_="+Date.now();

  document.body.appendChild(script);

  setTimeout(()=>{
    if(finished||token!==eventRegistrationStatusPollToken)return;
    cleanup();
    setTimeout(()=>requestEventRegistrationStatus(submissionId,token,attempt+1),700);
  },3500);
}

function startEventRegistrationStatusPolling(submissionId){
  eventRegistrationStatusPollToken++;
  const token=eventRegistrationStatusPollToken;
  setTimeout(()=>requestEventRegistrationStatus(submissionId,token,1),700);
}

function bindEventRegistrationEvents(){
  const e=eventFormEls();
  if(!e.modal)return;

  window.addEventListener("message",event=>{
    const data=event.data;
    if(!data||data.source!=="MYTT_EVENTS_WEB_APP")return;
    handleEventRegistrationServerResult(data);
  });

  e.registrationRefresh?.addEventListener("click",()=>{
    loadEventRegistrationList(e.eventId?.value);
  });
}


function bindEvents(){
  document.addEventListener("input",e=>{
    if(e.target.id==="globalSearch")renderSearch();
    if(e.target.id==="playersSearch"){playersCurrentPage=1;renderPlayers();}
    if(e.target.id==="eventRegistrationPlayerName")syncEventMyttIdFromName();
    if(e.target.id==="playerASearch"){document.getElementById("playerAValue").value="";document.getElementById("winnerValue").value="";syncWinnerChoices();renderPlayerPicker("A")}
    if(e.target.id==="playerBSearch"){document.getElementById("playerBValue").value="";document.getElementById("winnerValue").value="";syncWinnerChoices();renderPlayerPicker("B")}
    if(e.target.id==="teamASearch"){document.getElementById("teamAValue").value="";document.getElementById("doublesWinnerValue").value="";syncDoublesWinnerChoices();renderDoublesTeamPicker("A")}
    if(e.target.id==="teamBSearch"){document.getElementById("teamBValue").value="";document.getElementById("doublesWinnerValue").value="";syncDoublesWinnerChoices();renderDoublesTeamPicker("B")}
  });
  document.addEventListener("focusin",e=>{if(e.target.id==="eventRegistrationPlayerName")renderEventRegistrationPlayerPicker(true);if(e.target.id==="playerASearch")renderPlayerPicker("A");if(e.target.id==="playerBSearch")renderPlayerPicker("B");if(e.target.id==="teamASearch")renderDoublesTeamPicker("A");if(e.target.id==="teamBSearch")renderDoublesTeamPicker("B")});
  document.addEventListener("change",e=>{
    if(e.target.id==="playersFilter"||e.target.id==="playersSort"){playersCurrentPage=1;renderPlayers();}
  });
  document.addEventListener("click",e=>{
    const rankingNav=e.target.closest('a[data-v14-target="singles"],a[data-v14-target="doubles"]');
    if(rankingNav){
      const type=rankingNav.dataset.v14Target;
      leaderboardView[type]="region";
      // Every entry to a leaderboard starts with the All Malaysia filter selected.
      leaderboardFilterState[type].region="All Malaysia";
      leaderboardFilterVisible[type]=true;
      leaderboardVisibleCount[type]=LEADERBOARD_INITIAL_COUNT;
      updateLeaderboardViewUI(type);
      renderLeaderboardRows(type);
    }

    const leaderboardMode=e.target.closest("[data-leaderboard-mode]");
    if(leaderboardMode){
      e.preventDefault();
      const type=leaderboardMode.dataset.leaderboardType;
      const mode=leaderboardMode.dataset.leaderboardMode;
      if((type!=="singles"&&type!=="doubles")||(mode!=="region"&&mode!=="club"))return;
      leaderboardView[type]=mode;
      leaderboardFilterVisible[type]=true;
      leaderboardVisibleCount[type]=LEADERBOARD_INITIAL_COUNT;
      updateLeaderboardViewUI(type);
      if(type==="doubles"&&mode==="club"){
        Promise.allSettled([ensureDoublesData(),loadDoublesTeamMaster()])
          .then(()=>renderLeaderboardRows("doubles"));
      }else{
        renderLeaderboardRows(type);
      }
      return;
    }

    const eventPlayerPick=e.target.closest("[data-event-pick-player]");
    if(eventPlayerPick){
      e.preventDefault();
      selectEventRegistrationPlayer(
        decodeURIComponent(eventPlayerPick.dataset.eventPickPlayer||""),
        decodeURIComponent(eventPlayerPick.dataset.eventPickId||"")
      );
      return;
    }
    const registerEvent=e.target.closest("[data-register-event]");if(registerEvent){e.preventDefault();openEventRegistration(registerEvent.dataset.registerEvent);return}
    const closeEvent=e.target.closest("[data-close-event-registration]");if(closeEvent){e.preventDefault();closeEventRegistration();return}
    const openJoin=e.target.closest("[data-open-join-form]");if(openJoin){e.preventDefault();openJoinForm();return}
    const closeJoin=e.target.closest("[data-close-join-form]");if(closeJoin){e.preventDefault();closeJoinForm();return}
    const open=e.target.closest("[data-open-singles-form]");if(open){e.preventDefault();openSinglesResultForm();return}
    const close=e.target.closest("[data-close-singles-form]");if(close){e.preventDefault();closeSinglesResultForm();return}
    const openD=e.target.closest("[data-open-doubles-form]");if(openD){e.preventDefault();openDoublesResultForm();return}
    const closeD=e.target.closest("[data-close-doubles-form]");if(closeD){e.preventDefault();closeDoublesResultForm();return}
    const pick=e.target.closest("[data-pick-player]");if(pick){e.preventDefault();chooseFormPlayer(pick.dataset.pickSide,pick.dataset.pickPlayer);return}
    const pickTeam=e.target.closest("[data-pick-team]");if(pickTeam){e.preventDefault();chooseDoublesTeam(pickTeam.dataset.pickTeamSide,pickTeam.dataset.pickTeam);return}
    const winner=e.target.closest("[data-winner]");if(winner){const fe=formEls();fe.winner.value=decodeURIComponent(winner.dataset.winner);syncWinnerChoices();fe.status.textContent="";return}
    const winnerD=e.target.closest("[data-doubles-winner]");if(winnerD){const fe=doublesFormEls();fe.winner.value=decodeURIComponent(winnerD.dataset.doublesWinner);syncDoublesWinnerChoices();fe.status.textContent="";return}
    const score=e.target.closest("[data-score]");if(score){const fe=formEls();fe.score.value=score.dataset.score;document.querySelectorAll("#singlesFormModal [data-score]").forEach(x=>x.classList.toggle("active",x===score));fe.status.textContent="";return}
    const scoreD=e.target.closest("[data-doubles-score]");if(scoreD){const fe=doublesFormEls();fe.score.value=scoreD.dataset.doublesScore;document.querySelectorAll("#doublesFormModal [data-doubles-score]").forEach(x=>x.classList.toggle("active",x===scoreD));fe.status.textContent="";return}
    const leaderboardToggle=e.target.closest("[data-leaderboard-toggle]");
    if(leaderboardToggle){
      e.preventDefault();
      changeLeaderboardVisible(
        leaderboardToggle.dataset.leaderboardToggle,
        leaderboardToggle.dataset.leaderboardAction
      );
      return;
    }

    const playerPage=e.target.closest("[data-player-page]");
    if(playerPage&&!playerPage.disabled){
      e.preventDefault();
      playersCurrentPage=Number(playerPage.dataset.playerPage)||1;
      renderPlayers();
      document.getElementById("players")?.scrollIntoView({
        behavior:"smooth",
        block:"start"
      });
      return;
    }
    if(!e.target.closest(".player-picker")){closePlayerMenus();closeDoublesTeamMenus();}
    if(!e.target.closest(".event-registration-player-picker"))closeEventRegistrationPlayerPicker();
const p=e.target.closest("[data-player]");

if(p){
  e.stopPropagation();
  openProfile(p.dataset.player);
  return;
}

const doublesTeam=e.target.closest("[data-doubles-team]");

if(doublesTeam){
  e.stopPropagation();
  openDoublesTeamProfile(doublesTeam.dataset.doublesTeam);
  return;
}

if(e.target.matches("[data-close-modal]"))closeProfile();
  });
  document.addEventListener("submit",e=>{if(e.target.id==="eventRegistrationForm"){
    if(!validateEventRegistrationForm()){e.preventDefault();return}

    const fe=eventFormEls();
    const submissionId=makeEventRegistrationSubmissionId();
    fe.submissionId.value=submissionId;

    eventRegistrationSubmitted=true;
    fe.submit.disabled=true;
    fe.submit.textContent="Submitting…";
    fe.status.classList.remove("success","error","rejected","closed");
    fe.status.textContent="MYTT is submitting your event registration…";

    startEventRegistrationStatusPolling(submissionId);
  }});

  document.addEventListener("submit",e=>{if(e.target.id==="singlesResultForm"){
    if(!validateSinglesResultForm()){e.preventDefault();return}

    const fe=formEls();
    const submissionId=makeSinglesSubmissionId();
    fe.submissionId.value=submissionId;

    singlesFormSubmitted=true;
    fe.submit.disabled=true;
    fe.submit.textContent="Submitting…";
    fe.status.classList.remove("success","error","rejected","closed");
    fe.status.textContent="MYTT is validating this result…";

    startSinglesSubmissionStatusPolling(submissionId);
  }});


  document.addEventListener("change",e=>{
    if(["singlesRegionFilter","doublesRegionFilter"].includes(e.target?.id)){
      const type=e.target.id==="doublesRegionFilter" ? "doubles" : "singles";
      const mode=leaderboardView[type]||"region";
      if(mode==="club")leaderboardFilterState[type].club=e.target.value||"";
      else leaderboardFilterState[type].region=e.target.value||"All Malaysia";
      leaderboardVisibleCount[type]=LEADERBOARD_INITIAL_COUNT;
      renderLeaderboardRows(type);
    }
  });

  document.addEventListener("submit",e=>{if(e.target.id==="joinMyttForm"){
    if(!validateJoinForm()){e.preventDefault();return}

    const fe=joinFormEls();
    const submissionId=makeJoinSubmissionId();
    fe.submissionId.value=submissionId;

    joinFormSubmitted=true;
    fe.submit.disabled=true;
    fe.submit.textContent="Submitting…";
    fe.status.classList.remove("success","error","rejected","closed");
    fe.status.textContent="MYTT is submitting your registration…";

    startJoinSubmissionStatusPolling(submissionId);
  }});

  document.addEventListener("submit",e=>{if(e.target.id==="doublesResultForm"){
    if(!validateDoublesResultForm()){e.preventDefault();return}

    const fe=doublesFormEls();
    const submissionId=makeDoublesSubmissionId();
    fe.submissionId.value=submissionId;

    doublesFormSubmitted=true;
    fe.submit.disabled=true;
    fe.submit.textContent="Submitting…";
    fe.status.classList.remove("success","error","rejected","closed");
    fe.status.textContent="MYTT is validating this doubles result…";

    startDoublesSubmissionStatusPolling(submissionId);
  }});

  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"){
      const fe=eventFormEls();
      const pickerFocused=!!e.target?.closest?.(".event-registration-player-picker");
      const pickerOpen=!!fe.playerMenu&&!fe.playerMenu.classList.contains("hidden");
      if(pickerFocused&&pickerOpen){
        e.preventDefault();
        closeEventRegistrationPlayerPicker();
        fe.playerName?.focus();
        return;
      }
    }
    if(e.target?.id==="eventRegistrationPlayerName"){
      const fe=eventFormEls();
      const first=fe.playerMenu?.querySelector("[data-event-pick-player]");
      if(e.key==="ArrowDown"&&first){e.preventDefault();first.focus();return;}
      if(e.key==="Enter"&&!fe.playerMenu?.classList.contains("hidden")){
        const query=slug(fe.playerName?.value||"");
        const options=[...(fe.playerMenu?.querySelectorAll("[data-event-pick-player]")||[])];
        const exact=options.find(button=>slug(decodeURIComponent(button.dataset.eventPickPlayer||""))===query||slug(decodeURIComponent(button.dataset.eventPickId||""))===query);
        if(exact){e.preventDefault();exact.click();return;}
        if(options.length===1){e.preventDefault();options[0].click();return;}
      }
    }
    if(e.key==="Escape"){
    const efm=document.getElementById("eventRegistrationModal");
    const jfm=document.getElementById("joinFormModal");
    const sfm=document.getElementById("singlesFormModal");
    const dfm=document.getElementById("doublesFormModal");
    if(efm&&!efm.classList.contains("hidden"))closeEventRegistration();
    else if(jfm&&!jfm.classList.contains("hidden"))closeJoinForm();
    else if(sfm&&!sfm.classList.contains("hidden"))closeSinglesResultForm();
    else if(dfm&&!dfm.classList.contains("hidden"))closeDoublesResultForm();
    else closeProfile();
    }
  });
}
async function loadMatchResults(){if(!config.matchResultsCsv)return false;try{const rows=await fetchRows(config.matchResultsCsv);matchResults=rows.map(rowToMatch).filter(m=>m.playerA&&m.playerB);return true}catch(e){console.error("Failed to load match results",e);matchResults=[];return false}}
async function loadDoublesMatchResults(){
  if(!config.doublesMatchResultsCsv)return false;

  try{
    const rows=await fetchRows(config.doublesMatchResultsCsv);

    doublesMatchResults=rows
      .map(rowToDoublesMatch)
      .filter(m=>m.teamAId&&m.teamBId);

    return true;
  }catch(e){
    console.error("Failed to load doubles match results",e);
    doublesMatchResults=[];
    return false;
  }
}
async function loadDoublesTeamMaster(){
  if(!config.doublesTeamsCsv){
    doublesTeamMaster=[];
    return false;
  }

  try{
    let regionIndex=-1;
    const rows=await fetchRows(config.doublesTeamsCsv,headers=>{
      const keys=headers.map(h=>h.trim().toLowerCase());
      regionIndex=keys.indexOf("team region");
      if(regionIndex<0)regionIndex=keys.indexOf("region");
    });

    doublesTeamMaster=rows
      .map(row=>rowToDoublesTeamMaster(row,regionIndex))
      .filter(team=>team.name&&team.teamId);

    if(doublesTeams.length){
      renderLeaderboardRows("doubles");
    }

    return true;
  }catch(e){
    console.error("Failed to load Doubles Teams master",e);
    doublesTeamMaster=[];
    return false;
  }
}const myttDataState={
  doublesLoaded:false,
  matchesLoaded:false,
  doublesMatchesLoaded:false
};

let myttDoublesLoadPromise=null;
let myttMatchesLoadPromise=null;
let myttDoublesMatchesLoadPromise=null;
function ensureDoublesData(){
  if(myttDataState.doublesLoaded)return Promise.resolve();
  if(myttDoublesLoadPromise)return myttDoublesLoadPromise;
  myttDoublesLoadPromise=loadLeaderboard(config.doublesCsv,"doublesBody","doublesStatus","doubles","doubles")
    .then(()=>{
      const statusText=String(document.getElementById("doublesStatus")?.textContent||"");
      myttDataState.doublesLoaded=!/load failed/i.test(statusText);
    })
    .finally(()=>{myttDoublesLoadPromise=null;});
  return myttDoublesLoadPromise;
}

function ensureMatchData(){
  if(myttDataState.matchesLoaded)return Promise.resolve();
  if(myttMatchesLoadPromise)return myttMatchesLoadPromise;
  myttMatchesLoadPromise=loadMatchResults()
    .then(ok=>{myttDataState.matchesLoaded=Boolean(ok);})
    .finally(()=>{myttMatchesLoadPromise=null;});
  return myttMatchesLoadPromise;
}
function ensureDoublesMatchData(){
  if(myttDataState.doublesMatchesLoaded)return Promise.resolve();

  if(myttDoublesMatchesLoadPromise){
    return myttDoublesMatchesLoadPromise;
  }

  myttDoublesMatchesLoadPromise=Promise.all([
    loadDoublesMatchResults(),
    loadDoublesTeamMaster()
  ])
    .then(results=>{
      myttDataState.doublesMatchesLoaded=results.every(Boolean);
    })
    .finally(()=>{
      myttDoublesMatchesLoadPromise=null;
    });

  return myttDoublesMatchesLoadPromise;
}
function refreshAfterSinglesSubmission(){
  Promise.allSettled([
    loadLeaderboard(config.singlesCsv,"singlesBody","singlesStatus","singles","singles"),
    loadActivePlayers(),
    loadMatchResults().then(ok=>{myttDataState.matchesLoaded=Boolean(ok);})
  ]);
}

function refreshAfterDoublesSubmission(){
  Promise.allSettled([
    loadLeaderboard(config.doublesCsv,"doublesBody","doublesStatus","doubles","doubles").then(()=>{
      myttDataState.doublesLoaded=!/load failed/i.test(String(document.getElementById("doublesStatus")?.textContent||""));
    }),
    loadActiveDoublesTeams()
  ]);
}

async function loadInitialData(){
  const isPhone=window.innerWidth<=860;
  const essential=[
    loadPlayerDb(),
    loadLeaderboard(config.singlesCsv,"singlesBody","singlesStatus","singles","singles")
  ];

  if(!isPhone){
   essential.push(
  loadActivePlayers(),
  loadActiveDoublesTeams(),
  ensureDoublesData(),
  ensureDoublesMatchData(),
  ensureMatchData()
);  }

  await Promise.allSettled(essential);
  renderPlayers();
  renderSearch();
  renderEventPlayerSuggestions();

  // Phone first paint only waits for Player DB + Singles. Warm match history
  // and the Singles session after paint; Doubles stays fully on-demand.
  if(isPhone){
    const idle=window.requestIdleCallback||((fn)=>setTimeout(fn,1600));
    idle(()=>Promise.allSettled([ensureMatchData(),loadActivePlayers()]),{timeout:3500});
  }
}

async function refreshVisibleData(){
  if(document.visibilityState==="hidden")return;
  const isPhone=window.innerWidth<=860;
  const target=String(location.hash||"#home").replace(/^#/,"")||"home";

  if(!isPhone){
    await Promise.allSettled([
      loadPlayerDb(),
      loadLeaderboard(config.singlesCsv,"singlesBody","singlesStatus","singles","singles"),
      loadLeaderboard(config.doublesCsv,"doublesBody","doublesStatus","doubles","doubles"),
      loadMatchResults(),
      loadActivePlayers(),
      loadActiveDoublesTeams()
    ]);
    myttDataState.doublesLoaded=!/load failed/i.test(String(document.getElementById("doublesStatus")?.textContent||""));
    myttDataState.matchesLoaded=matchResults.length>0 || myttDataState.matchesLoaded;
    return;
  }

  const jobs=[];
  if(target==="home")jobs.push(loadPlayerDb(),loadLeaderboard(config.singlesCsv,"singlesBody","singlesStatus","singles","singles"),loadActivePlayers());
  if(target==="players")jobs.push(loadPlayerDb(),loadLeaderboard(config.singlesCsv,"singlesBody","singlesStatus","singles","singles"),ensureMatchData());
  if(target==="singles")jobs.push(loadLeaderboard(config.singlesCsv,"singlesBody","singlesStatus","singles","singles"),loadActivePlayers());
  if(target==="doubles")jobs.push(
  ensureDoublesData(),
  ensureDoublesMatchData(),
  loadActiveDoublesTeams()
);  if(target==="submit")jobs.push(loadActivePlayers(),loadActiveDoublesTeams());
  if(jobs.length)await Promise.allSettled(jobs);
}

config.ensurePageData=function(target){
  const page=String(target||"");
  if(page==="events")return loadUpcomingEvents({maxAttempts:1,timeoutMs:18000});
  if(page==="doubles")return Promise.allSettled([
  ensureDoublesData(),
  ensureDoublesMatchData(),
  loadActiveDoublesTeams()
]);
  if(page==="players")return Promise.allSettled([ensureMatchData(),loadPlayerDb()]);
  if(page==="singles")return Promise.allSettled([loadActivePlayers()]);
  if(page==="submit")return Promise.allSettled([loadActivePlayers(),loadActiveDoublesTeams()]);
  return Promise.resolve();
};

bindEvents();bindSinglesFormEvents();bindDoublesFormEvents();bindJoinFormEvents();bindEventRegistrationEvents();
// Events remain a first-class fast path; core data now loads in parallel.
loadUpcomingEvents();
loadInitialData();
setInterval(refreshVisibleData,60000);
setInterval(()=>{
  if(document.visibilityState==="hidden")return;
  const isPhone=window.innerWidth<=860;
  const target=String(location.hash||"#home").replace(/^#/,"")||"home";
  if(!isPhone||target==="events")loadUpcomingEvents({maxAttempts:1,timeoutMs:18000});
},60000);

// Mobile resilience: retry when connection returns or the tab becomes active again.
window.addEventListener("online",()=>loadUpcomingEvents({maxAttempts:2,timeoutMs:18000}));
document.addEventListener("visibilitychange",()=>{
  if(document.visibilityState!=="visible")return;
  const eventStatus=document.getElementById("eventsStatus");
  if(!upcomingEvents.length || /failed|unavailable/i.test(eventStatus?.textContent||"")){
    loadUpcomingEvents({maxAttempts:2,timeoutMs:18000});
  }
});

// Tapping the Events nav after a failed load retries immediately.
document.addEventListener("click",e=>{
  const eventsLink=e.target.closest('a[href="#events"]');
  if(!eventsLink)return;
  const eventStatus=document.getElementById("eventsStatus");
  if(!upcomingEvents.length || /failed|unavailable/i.test(eventStatus?.textContent||"")){
    loadUpcomingEvents({maxAttempts:2,timeoutMs:18000});
  }
});

document.addEventListener("click", function(e){
  const target = e.target;
  if(target && target.textContent && target.textContent.trim() === "×"){
    closeProfile();
  }
});

/* =========================================================
   PREMIUM HEADER NAVIGATION
   ========================================================= */
(function initPremiumHeader(){
  function setActiveNav(target){
    document.querySelectorAll(".premium-nav .nav-link").forEach(link=>{
      link.classList.toggle(
        "active",
        link.dataset.target===target
      );
    });
  }

  function closePremiumNav(){
    const header=document.querySelector(".premium-header");
    const toggle=document.querySelector(".premium-mobile-toggle");
    if(!header||!toggle)return;
    header.classList.remove("nav-open");
    toggle.setAttribute("aria-expanded","false");
  }

  document.addEventListener("click",event=>{
    const toggle=event.target.closest(".premium-mobile-toggle");
    if(toggle){
      const header=document.querySelector(".premium-header");
      if(!header)return;
      const isOpen=header.classList.toggle("nav-open");
      toggle.setAttribute("aria-expanded",String(isOpen));
      return;
    }

    const link=event.target.closest(".premium-nav .nav-link, .premium-brand");
    if(link){
      const target=link.dataset.target;
      if(target)setActiveNav(target);
      closePremiumNav();
    }
  });

  window.addEventListener("hashchange",()=>{
    const target=location.hash.replace("#","")||"home";
    setActiveNav(target);
  });

  window.addEventListener("resize",()=>{
    if(window.innerWidth>860)closePremiumNav();
  });

  const initial=location.hash.replace("#","")||"home";
  setActiveNav(initial);
})();


/* Mobile viewport restore stability */
(function(){
  function stabilizeMobileLayout(){
    if(window.innerWidth > 860) return;

    const main=document.getElementById("home");
    if(!main) return;

    // Force a fresh layout calculation after mobile browser toolbar /
    // back-forward-cache viewport restoration.
    main.style.width="100%";
    void main.offsetWidth;

    requestAnimationFrame(()=>{
      main.style.width="";
      void document.documentElement.offsetWidth;
    });
  }

  window.addEventListener("pageshow",()=>{
    setTimeout(stabilizeMobileLayout,60);
    setTimeout(stabilizeMobileLayout,350);
  });

  window.addEventListener("orientationchange",()=>{
    setTimeout(stabilizeMobileLayout,250);
  });

  window.addEventListener("resize",()=>{
    clearTimeout(window.__myttMobileLayoutTimer);
    window.__myttMobileLayoutTimer=setTimeout(stabilizeMobileLayout,120);
  });
})();


/* Mobile fixed-nav state safety */
(function(){
  function resetMobileNavState(){
    if(window.innerWidth>860)return;
    const header=document.querySelector(".premium-header");
    const toggle=document.querySelector(".premium-mobile-toggle");
    if(!header||!toggle)return;

    header.classList.remove("nav-open");
    toggle.setAttribute("aria-expanded","false");
  }

  window.addEventListener("pageshow",()=>{
    setTimeout(resetMobileNavState,80);
  });
})();


/* =========================================================
   MYTT MOBILE ONE-PAGE-PER-NAV MODE — V1
   ========================================================= */
(function initMobilePageMode(){
  const MOBILE_BREAKPOINT=860;
 const PAGE_TARGETS=new Set(["home","events","players","singles","doubles","market","submit","community","rating-rules"]);

  function isMobile(){
    return window.innerWidth<=MOBILE_BREAKPOINT;
  }

  function normalizeTarget(value){
    const raw=String(value||"").replace(/^#/,"");
    return PAGE_TARGETS.has(raw)?raw:"home";
  }

  function getPageNodes(){
    return [...document.querySelectorAll("main#home > .mobile-nav-page")];
  }

  function setHeaderActive(target){
    document.querySelectorAll(".premium-nav .nav-link").forEach(link=>{
      link.classList.toggle("active",link.dataset.target===target);
    });
  }

  function showMobilePage(target,{scroll=true}={}){
    target=normalizeTarget(target);

    if(!isMobile()){
      document.body.classList.remove("mytt-mobile-page-mode");
      getPageNodes().forEach(node=>node.classList.remove("is-mobile-page-active"));
      return;
    }

    document.body.classList.add("mytt-mobile-page-mode");

    const nodes=getPageNodes();
    let matched=false;
    nodes.forEach(node=>{
      const active=node.dataset.mobilePage===target;
      node.classList.toggle("is-mobile-page-active",active);
      if(active)matched=true;
    });

    if(!matched){
      nodes.forEach(node=>node.classList.toggle("is-mobile-page-active",node.dataset.mobilePage==="home"));
      target="home";
    }

    setHeaderActive(target);
    try{ window.MYTT?.ensurePageData?.(target); }catch(err){ console.warn("Deferred MYTT page load failed",err); }

    if(scroll){
      requestAnimationFrame(()=>{
        window.scrollTo({top:0,left:0,behavior:"auto"});
      });
    }
  }

  function currentTargetFromHash(){
    return normalizeTarget(location.hash||"#home");
  }

  document.addEventListener("click",event=>{
    if(!isMobile())return;

    const link=event.target.closest('a[href^="#"]');
    if(!link)return;

    const href=link.getAttribute("href")||"";
    const target=normalizeTarget(link.dataset.target||href);
    const raw=String(link.dataset.target||href).replace(/^#/,"");
    if(!PAGE_TARGETS.has(raw))return;

    event.preventDefault();

    if(location.hash!==`#${target}`){
      history.pushState(null,"",`#${target}`);
    }

    showMobilePage(target,{scroll:true});

    const header=document.querySelector(".premium-header");
    const toggle=document.querySelector(".premium-mobile-toggle");
    if(header)header.classList.remove("nav-open");
    if(toggle)toggle.setAttribute("aria-expanded","false");
  });

  window.addEventListener("popstate",()=>{
    showMobilePage(currentTargetFromHash(),{scroll:true});
  });

  window.addEventListener("hashchange",()=>{
    showMobilePage(currentTargetFromHash(),{scroll:true});
  });

  let lastMobile=isMobile();
  window.addEventListener("resize",()=>{
    const nowMobile=isMobile();
    if(nowMobile!==lastMobile){
      lastMobile=nowMobile;
      showMobilePage(currentTargetFromHash(),{scroll:false});
    }
  });

  function syncMobileSubmitStatus(){
    const srcSingles=document.getElementById("singlesSubmitCtaText");
    const srcDoubles=document.getElementById("doublesSubmitCtaText");
    const mobileSingles=document.getElementById("mobileSinglesSubmitText");
    const mobileDoubles=document.getElementById("mobileDoublesSubmitText");
    if(srcSingles&&mobileSingles)mobileSingles.textContent=srcSingles.textContent||"Open current singles submission";
    if(srcDoubles&&mobileDoubles)mobileDoubles.textContent=srcDoubles.textContent||"Open current doubles submission";
  }

  if(document.readyState==="loading"){
    document.addEventListener("DOMContentLoaded",()=>{
      showMobilePage(currentTargetFromHash(),{scroll:false});
      setInterval(syncMobileSubmitStatus,1000);
    });
  }else{
    showMobilePage(currentTargetFromHash(),{scroll:false});
    setInterval(syncMobileSubmitStatus,1000);
  }
})();


/* =========================================================
   MYTT MOBILE BOTTOM NAV — V15 MORE FIX
   Bottom nav markup appears after app.js in index.html, so
   initialization must wait until the DOM is fully available.
   ========================================================= */
(function(){
  function initMobileBottomNavV15(){
    const nav=document.querySelector('.v14-bottom-nav');
    const moreBtn=document.querySelector('.v14-bottom-more');
    const sheet=document.getElementById('v14MoreSheet');
    const backdrop=document.getElementById('v14MoreBackdrop');
    if(!nav||!moreBtn||!sheet||!backdrop) return;
    if(nav.dataset.v15Ready==='true') return;
    nav.dataset.v15Ready='true';

    const directTargets=new Set(['home','singles','events','doubles']);
   const moreTargets=new Set(['players','market','submit','community']);

    function currentTarget(){
      const raw=String(location.hash||'#home').replace(/^#/,'');
      return raw || 'home';
    }

    function syncActive(){
      const current=currentTarget();
      nav.querySelectorAll('.v14-bottom-item').forEach(item=>{
        const target=item.dataset.v14Target||'';
        const active=(directTargets.has(current)&&target===current) || (target==='more'&&moreTargets.has(current));
        item.classList.toggle('active',active);
      });
    }

    function openMore(){
      sheet.hidden=false;
      backdrop.hidden=false;
      moreBtn.setAttribute('aria-expanded','true');
      moreBtn.classList.add('active');
      document.body.classList.add('v15-more-open');
    }

    function closeMore(){
      sheet.hidden=true;
      backdrop.hidden=true;
      moreBtn.setAttribute('aria-expanded','false');
      document.body.classList.remove('v15-more-open');
      syncActive();
    }

    moreBtn.addEventListener('click',function(event){
      event.preventDefault();
      event.stopPropagation();
      if(sheet.hidden) openMore(); else closeMore();
    });

    backdrop.addEventListener('click',closeMore);
    const closeBtn=sheet.querySelector('.v14-more-close');
    if(closeBtn) closeBtn.addEventListener('click',closeMore);

    nav.querySelectorAll('a[data-v14-target]').forEach(link=>{
      link.addEventListener('click',closeMore);
    });
    sheet.querySelectorAll('a[data-v14-target]').forEach(link=>{
      link.addEventListener('click',closeMore);
    });

    document.addEventListener('keydown',event=>{
      if(event.key==='Escape' && !sheet.hidden) closeMore();
    });

    window.addEventListener('hashchange',syncActive);
    window.addEventListener('popstate',syncActive);
    window.addEventListener('pageshow',syncActive);
    
document.addEventListener('click', event => {
  if (event.target.closest('a[data-v14-target]')) {
    requestAnimationFrame(syncActive);
  }
});
    syncActive();
  }

  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',initMobileBottomNavV15,{once:true});
  }else{
    initMobileBottomNavV15();
  }
})();


/* MYTT mobile ranking filter picker: keeps Region and Club options in sync. */
(function(){
  const filters=["singlesRegionFilter","doublesRegionFilter"];
  const shortLabel=text=>String(text||"").replace(/\s*\(Selangor & Kuala Lumpur\)/i,"");

  function initPicker(select){
    if(!select||select.dataset.mobilePickerReady==="true")return;
    select.dataset.mobilePickerReady="true";

    const wrap=document.createElement("div");
    wrap.className="region-mobile-picker";

    const toggle=document.createElement("button");
    toggle.type="button";
    toggle.className="region-mobile-picker-toggle";
    toggle.style.setProperty("height","38px","important");
    toggle.style.setProperty("min-height","38px","important");
    toggle.style.setProperty("max-height","38px","important");
    toggle.style.setProperty("padding","3px 10px","important");
    toggle.style.setProperty("box-sizing","border-box","important");
    toggle.style.setProperty("line-height","1","important");
    toggle.setAttribute("aria-expanded","false");
    toggle.setAttribute("aria-haspopup","true");

    const caret=document.createElement("span");
    caret.className="region-mobile-picker-caret";
    caret.setAttribute("aria-hidden","true");
    caret.textContent="▾";

    const label=document.createElement("span");
    label.className="region-mobile-picker-current";
    toggle.append(label,caret);

    const panel=document.createElement("div");
    panel.className="region-mobile-picker-panel";
    panel.hidden=true;
    panel.style.setProperty("padding","4px","important");
    panel.style.setProperty("gap","3px","important");
    panel.style.setProperty("max-height","220px","important");
    panel.style.setProperty("box-sizing","border-box","important");
    panel.style.setProperty("overflow-y","auto","important");
    panel.setAttribute("role","group");
    panel.setAttribute("aria-label",select.getAttribute("aria-label")||"Choose filter");

    function close(){
      panel.hidden=true;
      toggle.setAttribute("aria-expanded","false");
      wrap.classList.remove("is-open");
    }

    function sync(){
      const selected=select.options[select.selectedIndex];
      label.textContent=shortLabel(selected?.textContent||"Choose filter");
      panel.querySelectorAll("button[data-region-value]").forEach(button=>{
        const active=button.dataset.regionValue===select.value;
        button.classList.toggle("is-selected",active);
        button.setAttribute("aria-pressed",String(active));
      });
      panel.setAttribute("aria-label",select.getAttribute("aria-label")||"Choose filter");
    }

    function rebuildOptions(){
      panel.replaceChildren();
      Array.from(select.options).filter(option=>!option.disabled).forEach(option=>{
        const button=document.createElement("button");
        button.type="button";
        button.className="region-mobile-picker-option";
        button.dataset.regionValue=option.value;
        button.textContent=shortLabel(option.textContent);
        button.setAttribute("aria-pressed",String(option.value===select.value));
        button.style.setProperty("height","30px","important");
        button.style.setProperty("min-height","30px","important");
        button.style.setProperty("max-height","30px","important");
        button.style.setProperty("padding","2px 7px","important");
        button.style.setProperty("margin","0","important");
        button.style.setProperty("font-size","12px","important");
        button.style.setProperty("line-height","1","important");
        button.style.setProperty("box-sizing","border-box","important");
        button.style.setProperty("display","flex","important");
        button.style.setProperty("align-items","center","important");
        // Apply compact dimensions directly to each generated option to beat legacy/global button rules.
        button.style.setProperty("height","30px","important");
        button.style.setProperty("min-height","30px","important");
        button.style.setProperty("max-height","30px","important");
        button.style.setProperty("padding","2px 7px","important");
        button.style.setProperty("margin","0","important");
        button.style.setProperty("font-size","12px","important");
        button.style.setProperty("line-height","1","important");
        button.style.setProperty("box-sizing","border-box","important");
        button.style.setProperty("display","flex","important");
        button.style.setProperty("align-items","center","important");
        button.addEventListener("click",()=>{
          select.value=option.value;
          select.dispatchEvent(new Event("change",{bubbles:true}));
          sync();
          close();
        });
        panel.appendChild(button);
      });
      sync();
    }

    toggle.addEventListener("click",()=>{
      const opening=panel.hidden;
      panel.hidden=!opening;
      toggle.setAttribute("aria-expanded",String(opening));
      wrap.classList.toggle("is-open",opening);
      if(opening)rebuildOptions();
    });

    select.addEventListener("change",sync);
    select.addEventListener("mytt:refresh-picker-options",()=>{
      wrap.classList.toggle("is-club-picker",select.dataset.pickerMode==="club");
      rebuildOptions();
      close();
    });
    wrap.classList.toggle("is-club-picker",select.dataset.pickerMode==="club");

    wrap.append(toggle,panel);
    select.insertAdjacentElement("afterend",wrap);
    rebuildOptions();
  }

  function init(){
    filters.forEach(id=>initPicker(document.getElementById(id)));
  }

  if(document.readyState==="loading"){
    document.addEventListener("DOMContentLoaded",init,{once:true});
  }else{
    init();
  }

  document.addEventListener("click",event=>{
    document.querySelectorAll(".region-mobile-picker.is-open").forEach(wrap=>{
      if(!wrap.contains(event.target)){
        const panel=wrap.querySelector(".region-mobile-picker-panel");
        const toggle=wrap.querySelector(".region-mobile-picker-toggle");
        if(panel)panel.hidden=true;
        if(toggle)toggle.setAttribute("aria-expanded","false");
        wrap.classList.remove("is-open");
      }
    });
  });
})();

;(()=>{const id="mytt-event-venue-format-row-fix";if(!document.getElementById(id)){const s=document.createElement("style");s.id=id;s.textContent='\n.mytt-event-meta .mytt-event-venue-format-row{\n display:grid!important;\n grid-template-columns:20px minmax(0,1fr) auto!important;\n align-items:center!important;\n column-gap:6px!important;\n width:100%!important;\n min-width:0!important;\n}\n.mytt-event-meta .mytt-event-venue-format-row .mytt-event-meta-icon{grid-column:1!important}\n.mytt-event-meta .mytt-event-venue-format-row .mytt-event-venue{\n grid-column:2!important;min-width:0!important;white-space:nowrap!important;\n overflow:hidden!important;text-overflow:ellipsis!important;\n}\n.mytt-event-meta .mytt-event-venue-format-row .mytt-event-format{\n grid-column:3!important;justify-self:end!important;white-space:nowrap!important;\n text-align:right!important;margin:0!important;\n}\n';document.head.appendChild(s);}})();

;(()=>{const id="mytt-region-picker-default-collapsed";if(!document.getElementById(id)){const s=document.createElement("style");s.id=id;s.textContent='\n/* Region picker: show only the selected value by default; reveal choices after tap. */\n.region-mobile-picker .region-mobile-picker-panel[hidden]{\n  display:none!important;\n}\n.region-mobile-picker:not(.is-open) .region-mobile-picker-panel{\n  display:none!important;\n}\n.region-mobile-picker.is-open .region-mobile-picker-panel{\n  display:flex!important;\n}\n';document.head.appendChild(s);}})();

;(()=>{const id="mytt-region-picker-readable-grid";if(!document.getElementById(id)){const s=document.createElement("style");s.id=id;s.textContent='\n/* MYTT region picker: restore a readable, non-overlapping option grid */\n.region-mobile-picker{\n  position:relative!important;\n  display:block!important;\n  width:100%!important;\n  min-width:0!important;\n  z-index:30!important;\n}\n.region-mobile-picker .region-mobile-picker-toggle{\n  display:flex!important;\n  align-items:center!important;\n  justify-content:space-between!important;\n  gap:12px!important;\n  width:100%!important;\n  min-width:0!important;\n  min-height:54px!important;\n  box-sizing:border-box!important;\n  padding:12px 16px!important;\n  white-space:nowrap!important;\n  text-align:left!important;\n}\n.region-mobile-picker .region-mobile-picker-current{\n  display:block!important;\n  flex:1 1 auto!important;\n  min-width:0!important;\n  overflow:hidden!important;\n  text-overflow:ellipsis!important;\n  white-space:nowrap!important;\n}\n.region-mobile-picker .region-mobile-picker-caret{\n  flex:0 0 auto!important;\n  margin-left:auto!important;\n}\n.region-mobile-picker .region-mobile-picker-panel{\n  position:absolute!important;\n  top:calc(100% + 8px)!important;\n  left:0!important;\n  right:0!important;\n  width:100%!important;\n  max-width:100%!important;\n  max-height:min(52vh,360px)!important;\n  overflow-y:auto!important;\n  overflow-x:hidden!important;\n  box-sizing:border-box!important;\n  padding:10px!important;\n  display:none!important;\n  grid-template-columns:repeat(2,minmax(0,1fr))!important;\n  gap:8px!important;\n  align-items:stretch!important;\n  background:#17191f!important;\n  border:1px solid rgba(255,255,255,.18)!important;\n  border-radius:14px!important;\n  box-shadow:0 12px 28px rgba(0,0,0,.48)!important;\n  z-index:9999!important;\n}\n.region-mobile-picker.is-open .region-mobile-picker-panel{\n  display:grid!important;\n}\n.region-mobile-picker .region-mobile-picker-panel[hidden]{\n  display:none!important;\n}\n.region-mobile-picker .region-mobile-picker-option{\n  display:flex!important;\n  align-items:center!important;\n  justify-content:flex-start!important;\n  width:100%!important;\n  min-width:0!important;\n  min-height:46px!important;\n  box-sizing:border-box!important;\n  margin:0!important;\n  padding:9px 11px!important;\n  border:1px solid rgba(255,255,255,.15)!important;\n  border-radius:10px!important;\n  background:#22252d!important;\n  color:#fff!important;\n  font-size:14px!important;\n  font-weight:600!important;\n  line-height:1.25!important;\n  text-align:left!important;\n  white-space:normal!important;\n  overflow-wrap:anywhere!important;\n  word-break:normal!important;\n}\n.region-mobile-picker .region-mobile-picker-option.is-selected,\n.region-mobile-picker .region-mobile-picker-option[aria-pressed="true"]{\n  border-color:#f04455!important;\n  background:rgba(240,68,85,.18)!important;\n}\n@media(max-width:420px){\n  .region-mobile-picker .region-mobile-picker-panel{\n    grid-template-columns:repeat(2,minmax(0,1fr))!important;\n    gap:7px!important;\n    padding:8px!important;\n  }\n  .region-mobile-picker .region-mobile-picker-option{\n    min-height:44px!important;\n    padding:8px!important;\n    font-size:13px!important;\n  }\n}\n';document.head.appendChild(s);}})();

;(()=>{const id="mytt-region-picker-grid-specificity-hotfix";if(!document.getElementById(id)){const s=document.createElement("style");s.id=id;s.textContent='\n/* FINAL override: the earlier flex display rule had higher specificity.\n   Use a real two-column grid for the region options. */\nhtml body .region-mobile-picker.is-open .region-mobile-picker-panel{\n  display:grid!important;\n  grid-template-columns:repeat(2,minmax(0,1fr))!important;\n  grid-auto-flow:row!important;\n  align-items:stretch!important;\n  justify-items:stretch!important;\n  gap:8px!important;\n  width:100%!important;\n  box-sizing:border-box!important;\n}\nhtml body .region-mobile-picker.is-open .region-mobile-picker-panel > button.region-mobile-picker-option{\n  display:flex!important;\n  position:relative!important;\n  float:none!important;\n  inset:auto!important;\n  transform:none!important;\n  width:100%!important;\n  min-width:0!important;\n  max-width:none!important;\n  height:auto!important;\n  min-height:48px!important;\n  box-sizing:border-box!important;\n  margin:0!important;\n  padding:9px 10px!important;\n  white-space:normal!important;\n  overflow:visible!important;\n  text-overflow:clip!important;\n  line-height:1.25!important;\n  text-align:left!important;\n  justify-content:flex-start!important;\n  align-items:center!important;\n  overflow-wrap:break-word!important;\n}\nhtml body .region-mobile-picker .region-mobile-picker-panel[hidden]{\n  display:none!important;\n}\n@media(max-width:360px){\n  html body .region-mobile-picker.is-open .region-mobile-picker-panel{\n    grid-template-columns:1fr!important;\n  }\n}\n';document.head.appendChild(s);}})();

;(()=>{const id="mytt-region-picker-compact-toggle";if(!document.getElementById(id)){const s=document.createElement("style");s.id=id;s.textContent='\n/* Compact region selector: reduce only the closed selection field height. */\nhtml body .region-mobile-picker .region-mobile-picker-toggle{\n  height:48px!important;\n  min-height:48px!important;\n  max-height:48px!important;\n  padding:8px 14px!important;\n  line-height:1.2!important;\n  box-sizing:border-box!important;\n  border-radius:14px!important;\n}\nhtml body .region-mobile-picker .region-mobile-picker-current{\n  line-height:1.2!important;\n  font-size:15px!important;\n}\nhtml body .region-mobile-picker .region-mobile-picker-caret{\n  line-height:1!important;\n  font-size:14px!important;\n}\n';document.head.appendChild(s);}})();

;(()=>{const id="mytt-region-picker-compact-open-panel";if(!document.getElementById(id)){const s=document.createElement("style");s.id=id;s.textContent='\n/* Compact BOTH the closed selector and the opened region options panel. */\nhtml body .region-mobile-picker .region-mobile-picker-toggle{\n  height:44px!important;\n  min-height:44px!important;\n  max-height:44px!important;\n  padding:6px 12px!important;\n  line-height:1.15!important;\n}\nhtml body .region-mobile-picker .region-mobile-picker-current{\n  font-size:14px!important;\n  line-height:1.15!important;\n}\nhtml body .region-mobile-picker.is-open .region-mobile-picker-panel{\n  padding:7px!important;\n  gap:6px!important;\n  max-height:min(44vh,300px)!important;\n  border-radius:12px!important;\n}\nhtml body .region-mobile-picker.is-open .region-mobile-picker-panel > button.region-mobile-picker-option{\n  min-height:38px!important;\n  padding:6px 8px!important;\n  font-size:13px!important;\n  line-height:1.15!important;\n  border-radius:9px!important;\n}\n@media(max-width:360px){\n  html body .region-mobile-picker.is-open .region-mobile-picker-panel{\n    gap:5px!important;\n    padding:6px!important;\n  }\n  html body .region-mobile-picker.is-open .region-mobile-picker-panel > button.region-mobile-picker-option{\n    min-height:36px!important;\n    padding:5px 7px!important;\n    font-size:12px!important;\n  }\n}\n';document.head.appendChild(s);}})();

;(()=>{const id="mytt-region-picker-extra-tight-sizing";if(!document.getElementById(id)){const s=document.createElement("style");s.id=id;s.textContent='\n/* Extra-tight region picker sizing. Explicit height constraints override older rules. */\nhtml body .region-mobile-picker .region-mobile-picker-toggle{\n  height:40px!important;\n  min-height:40px!important;\n  max-height:40px!important;\n  padding:4px 10px!important;\n  line-height:1!important;\n  box-sizing:border-box!important;\n}\nhtml body .region-mobile-picker .region-mobile-picker-current{\n  font-size:13px!important;\n  line-height:1!important;\n}\nhtml body .region-mobile-picker.is-open .region-mobile-picker-panel{\n  padding:5px!important;\n  gap:4px!important;\n  max-height:260px!important;\n  border-radius:10px!important;\n  overflow-y:auto!important;\n}\nhtml body .region-mobile-picker.is-open .region-mobile-picker-panel > button.region-mobile-picker-option{\n  height:auto!important;\n  min-height:32px!important;\n  max-height:40px!important;\n  padding:4px 7px!important;\n  margin:0!important;\n  font-size:12px!important;\n  line-height:1.05!important;\n  border-radius:7px!important;\n  box-sizing:border-box!important;\n}\n@media(max-width:360px){\n  html body .region-mobile-picker.is-open .region-mobile-picker-panel > button.region-mobile-picker-option{\n    min-height:30px!important;\n    max-height:38px!important;\n    padding:3px 6px!important;\n    font-size:11px!important;\n  }\n}\n';document.head.appendChild(s);}})();

;(()=>{const id="mytt-region-picker-direct-compact-final";if(!document.getElementById(id)){const s=document.createElement("style");s.id=id;s.textContent='html body .region-mobile-picker.is-open .region-mobile-picker-panel{\n  display:grid!important;\n  grid-template-columns:repeat(2,minmax(0,1fr))!important;\n  gap:3px!important;\n  padding:4px!important;\n  max-height:220px!important;\n  overflow-y:auto!important;\n  box-sizing:border-box!important;\n}';document.head.appendChild(s);}})();

;(()=>{const id="mytt-singles-recent-matches-gap-restore";if(!document.getElementById(id)){const s=document.createElement("style");s.id=id;s.textContent='\n/* Restore separation between individual cards in Singles Recent Matches only. */\nhtml body .recent-matches-panel .match-list{\n  display:flex!important;\n  flex-direction:column!important;\n  gap:7px!important;\n  row-gap:7px!important;\n  margin-top:12px!important;\n}\nhtml body .recent-matches-panel .match-list > .match-card{\n  margin:0!important;\n  margin-block:0!important;\n  border:1px solid rgba(255,255,255,.16)!important;\n  border-left:3px solid rgba(239,68,85,.72)!important;\n  border-radius:16px!important;\n  box-shadow:0 5px 14px rgba(0,0,0,.20)!important;\n}\nhtml body .recent-matches-panel .match-list > .match-card + .match-card{\n  margin-top:0!important;\n}\n';document.head.appendChild(s);}})();

;(()=>{const id="mytt-event-time-nowrap-format-icon";if(!document.getElementById(id)){const s=document.createElement("style");s.id=id;s.textContent='\n/* Event card: keep the complete time token together; retain the date/time layout. */\n.mytt-event-meta .mytt-event-date-row .mytt-event-time{\n  display:inline-block!important;\n  white-space:nowrap!important;\n  word-break:keep-all!important;\n  overflow-wrap:normal!important;\n  width:max-content!important;\n  max-width:none!important;\n  flex-shrink:0!important;\n  margin-left:7px!important;\n}\n.mytt-event-meta .mytt-event-date-row{\n  min-width:0!important;\n}\n.mytt-event-meta .mytt-event-format{\n  white-space:nowrap!important;\n  word-break:keep-all!important;\n}\n';document.head.appendChild(s);}})();

;(()=>{const id="mytt-event-card-premium-details-v1";if(!document.getElementById(id)){const s=document.createElement("style");s.id=id;s.textContent='\n/* Premium event card details: one-line date/time and refined venue/format row. */\n.mytt-event-card-content{\n  padding:14px 16px 16px!important;\n}\n.mytt-event-card-title-row h3{\n  font-size:clamp(20px,5.2vw,25px)!important;\n  line-height:1.12!important;\n  letter-spacing:-.35px!important;\n  margin:0 0 12px!important;\n  font-weight:850!important;\n}\n.mytt-event-meta{\n  display:flex!important;\n  flex-direction:column!important;\n  gap:12px!important;\n  width:100%!important;\n}\n.mytt-event-meta .mytt-event-date-row{\n  display:grid!important;\n  grid-template-columns:36px minmax(0,1fr)!important;\n  align-items:center!important;\n  gap:10px!important;\n  min-width:0!important;\n  width:100%!important;\n}\n.mytt-event-date-icon,\n.mytt-event-location-icon,\n.mytt-event-format-icon{\n  display:flex!important;\n  align-items:center!important;\n  justify-content:center!important;\n  width:36px!important;\n  height:36px!important;\n  min-width:36px!important;\n  border-radius:11px!important;\n  background:linear-gradient(145deg,#9f202b,#471116)!important;\n  color:#ff5967!important;\n  font-size:20px!important;\n  line-height:1!important;\n  box-shadow:inset 0 1px 0 rgba(255,255,255,.10)!important;\n}\n.mytt-event-meta .mytt-event-date-time{\n  display:block!important;\n  min-width:0!important;\n  margin:0!important;\n  color:#fff!important;\n  font-size:clamp(12px,3.55vw,16px)!important;\n  font-weight:800!important;\n  line-height:1.2!important;\n  letter-spacing:-.2px!important;\n  white-space:nowrap!important;\n  word-break:keep-all!important;\n  overflow-wrap:normal!important;\n}\n.mytt-event-meta .mytt-event-venue-format-row{\n  display:grid!important;\n  grid-template-columns:36px minmax(0,1fr) 1px 30px auto!important;\n  align-items:center!important;\n  gap:8px!important;\n  width:100%!important;\n  min-width:0!important;\n}\n.mytt-event-meta .mytt-event-location-icon{\n  grid-column:1!important;\n}\n.mytt-event-meta .mytt-event-venue{\n  grid-column:2!important;\n  min-width:0!important;\n  margin:0!important;\n  color:#fff!important;\n  font-size:clamp(13px,3.8vw,17px)!important;\n  font-weight:750!important;\n  line-height:1.15!important;\n  white-space:nowrap!important;\n  overflow:hidden!important;\n  text-overflow:ellipsis!important;\n}\n.mytt-event-meta .mytt-event-info-divider{\n  grid-column:3!important;\n  display:block!important;\n  width:1px!important;\n  height:28px!important;\n  background:rgba(255,255,255,.42)!important;\n}\n.mytt-event-meta .mytt-event-format{\n  grid-column:4 / 6!important;\n  display:flex!important;\n  align-items:center!important;\n  justify-self:end!important;\n  gap:7px!important;\n  min-width:0!important;\n  max-width:100%!important;\n  margin:0!important;\n  padding:0!important;\n  color:#f4f4f6!important;\n  font-size:clamp(11px,3.15vw,14px)!important;\n  font-weight:650!important;\n  line-height:1.15!important;\n  white-space:nowrap!important;\n  text-align:right!important;\n}\n.mytt-event-format-icon{\n  width:30px!important;\n  height:30px!important;\n  min-width:30px!important;\n  border-radius:9px!important;\n  font-size:17px!important;\n}\n@media(max-width:380px){\n  .mytt-event-card-content{padding-left:13px!important;padding-right:13px!important}\n  .mytt-event-meta .mytt-event-date-row{grid-template-columns:32px minmax(0,1fr)!important;gap:8px!important}\n  .mytt-event-date-icon,.mytt-event-location-icon{width:32px!important;height:32px!important;min-width:32px!important}\n  .mytt-event-meta .mytt-event-venue-format-row{grid-template-columns:32px minmax(0,1fr) 1px 26px auto!important;gap:6px!important}\n  .mytt-event-format-icon{width:26px!important;height:26px!important;min-width:26px!important}\n  .mytt-event-meta .mytt-event-format{font-size:10.5px!important;gap:5px!important}\n  .mytt-event-meta .mytt-event-venue{font-size:12.5px!important}\n  .mytt-event-meta .mytt-event-date-time{font-size:12px!important}\n}\n';document.head.appendChild(s);}})();
