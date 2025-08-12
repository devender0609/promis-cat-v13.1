"use client";
import React, { useEffect, useState } from "react";
import { Bar, Line } from "react-chartjs-2";
import jsPDF from "jspdf";
import "chart.js/auto";
import QRCode from "qrcode.react";

const domains = ["Physical Function","Pain Interference","Fatigue","Anxiety","Depression","Ability to Participate in Social Roles"];
const itemBanks = {
  "Physical Function": ["Are you able to walk a mile?","Can you climb one flight of stairs?","Can you carry groceries?","Can you stand for one hour?","Can you bend over and pick up something?","Can you get in and out of a car?","Can you lift 10 pounds?","Can you dress yourself without help?"],
  "Pain Interference": ["How much did pain interfere with your day-to-day activities?","How much did pain interfere with your work around the home?","How much did pain interfere with social activities?","How much did pain interfere with your enjoyment of life?","How much did pain make it hard to concentrate?","How much did pain affect your sleep?","How much did pain affect your mood?"],
  "Fatigue": ["I feel tired.","I have trouble starting things because I am tired.","I feel exhausted.","I feel fatigued when I wake up.","I am too tired to enjoy things I like.","I feel tired even after resting."],
  "Anxiety": ["I felt nervous.","I felt worried.","I felt fearful.","I had difficulty relaxing.","I felt uneasy.","I worried about many things."],
  "Depression": ["I felt sad.","I had trouble enjoying things I used to.","I felt hopeless.","I felt worthless.","I felt like a failure.","I had thoughts that I would be better off dead."],
  "Ability to Participate in Social Roles": ["I am able to do my usual work.","I am able to participate in social activities.","I am satisfied with my social roles.","I am able to do things for my family.","I am able to spend time with friends.","I am able to fulfill my responsibilities."]
};
const responseOptions = ["Never", "Rarely", "Sometimes", "Often", "Always"];
const symptomDomains = new Set(["Fatigue","Pain Interference","Anxiety","Depression"]);
const functionDomains = new Set(["Physical Function","Ability to Participate in Social Roles"]);
const toCentered = (r)=> r-3;
const tFromResponses = (arr)=> Math.round(50 + 10 * (arr.map(toCentered).reduce((a,b)=>a+b,0)/arr.length));
const variance=(vals)=>{ const m=vals.reduce((a,b)=>a+b,0)/vals.length; return vals.reduce((a,b)=>a+Math.pow(b-m,2),0)/vals.length; };
function shuffle(a){ const b=[...a]; for(let i=b.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [b[i],b[j]]=[b[j],b[i]];} return b; }
function Button({children,className="",...props}){ return <button className={`px-5 py-4 rounded-2xl bg-indigo-600 text-white text-lg font-semibold hover:opacity-90 active:opacity-80 focus:outline-none focus:ring-2 focus:ring-indigo-300 transition-transform duration-150 hover:scale-[1.01] ${className}`} {...props}>{children}</button>; }
function categoryFor(domain, t){
  if (symptomDomains.has(domain)){
    if (t < 45) return {label:"None–Mild", color:"bg-emerald-600"};
    if (t <= 55) return {label:"Average", color:"bg-sky-600"};
    if (t <= 65) return {label:"Moderate", color:"bg-amber-600"};
    return {label:"Severe", color:"bg-rose-600"};
  } else {
    if (t >= 60) return {label:"Above Average", color:"bg-emerald-600"};
    if (t >= 55) return {label:"Slightly Above", color:"bg-sky-600"};
    if (t >= 45) return {label:"Average", color:"bg-indigo-600"};
    if (t >= 35) return {label:"Mild Limitation", color:"bg-amber-600"};
    return {label:"Moderate–Severe Limitation", color:"bg-rose-600"};
  }
}
function interpret(domain,t){
  const base="PROMIS T-score (mean 50, SD 10).";
  const dir=symptomDomains.has(domain)?"Higher scores indicate MORE of the symptom/problem.":"Higher scores indicate BETTER function/ability.";
  let band=t<40?"Well below average (≤1 SD)":t<45?"Slightly below average":t<=55?"Average range":t<=60?"Slightly above average":"Well above average (≥1 SD)";
  let meaning;
  if (symptomDomains.has(domain)) meaning=t<45?"fewer/less severe symptoms than most people":t<=55?"symptom levels similar to most people":"more/more severe symptoms than most people";
  else meaning=t<45?"lower function/participation than most people":t<=55?"function/participation similar to most people":"better function/greater participation than most people";
  return `${band}. ${base} ${dir} For ${domain.toLowerCase()}, this suggests ${meaning}.`;
}
function loadTrends(){ try{ return JSON.parse(localStorage.getItem("promis_trends")||"{}"); }catch{ return {}; } }
function saveTrends(data){ localStorage.setItem("promis_trends", JSON.stringify(data)); }

export default function App(){
  const [domainIndex,setDomainIndex]=useState(0);
  const [items,setItems]=useState([]);
  const [i,setI]=useState(0);
  const [answers,setAnswers]=useState([]);
  const [finals,setFinals]=useState([]);
  const [summary,setSummary]=useState(false);
  const [showQR,setShowQR]=useState(false);
  const domain=domains[domainIndex];
  const minQ=4, maxQ=7, stopVar=0.20;

  useEffect(()=>{ setItems(shuffle(itemBanks[domain])); setI(0); setAnswers([]); },[domainIndex]);

  function next(val){
    const newAns=[...answers,val]; setAnswers(newAns);
    const centered=newAns.map(toCentered); const v=variance(centered);
    if(newAns.length>=minQ && (v<=stopVar || newAns.length===maxQ)){
      const t=tFromResponses(newAns);
      const se=Math.round((Math.max(1.8,6-newAns.length))*10)/10;
      const entry={domain,tScore:t,se,ts:Date.now()};
      setFinals(prev=>[...prev,entry]);
      if(domainIndex<domains.length-1) setDomainIndex(d=>d+1); else setSummary(true);
      return;
    }
    setI(x=>x+1);
  }

  useEffect(()=>{
    if(!summary || finals.length===0) return;
    const trends=loadTrends();
    const date=new Date().toISOString().slice(0,10);
    finals.forEach(f=>{
      trends[f.domain]=trends[f.domain]||[];
      trends[f.domain].push({ date, tScore:f.tScore });
    });
    saveTrends(trends);
  },[summary]);

  if(summary){
    const data={ labels: finals.map(f=>f.domain), datasets:[{ label:"T-scores", data: finals.map(f=>f.tScore) }] };
    const trends=loadTrends();
    const lineData = {
      labels: (trends[domains[0]]||[]).map(p=>p.date),
      datasets: domains.map((d)=> ({
        label: d,
        data: (trends[d]||[]).map(p=>p.tScore),
        borderWidth: 2,
        fill: false,
        tension: 0.15
      }))
    };
    return (
      <div className="min-h-screen bg-cover bg-center flex items-center justify-center p-8 text-white" style={{backgroundImage:"url('/clinic.jpg')",backgroundRepeat:"no-repeat"}}>
        <div className="bg-black/60 backdrop-blur-sm p-10 rounded-3xl shadow-2xl w-full max-w-6xl">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
            <div><h2 className="text-4xl sm:text-5xl font-extrabold">Your PROMIS Results</h2><div className="text-lg sm:text-xl italic">Texas Spine and Scoliosis, Austin TX</div></div>
            <img src="/logo.png" alt="Clinic Logo" className="h-16 rounded-xl shadow-md" />
          </div>
          <div className="bg-white rounded-2xl p-6 text-black mb-8"><Bar data={data} /></div>
          <div className="overflow-x-auto mb-8">
            <table className="min-w-full text-left text-white">
              <thead className="uppercase tracking-wide text-indigo-200/90 text-sm">
                <tr><th className="py-3 pr-4">Domain</th><th className="py-3 pr-4">T-score</th><th className="py-3 pr-4">Category</th><th className="py-3">Brief explanation</th></tr>
              </thead>
              <tbody className="text-base">
                {finals.map((e,i)=>{
                  const cat=categoryFor(e.domain,e.tScore);
                  const alert = ( (symptomDomains.has(e.domain) && e.tScore>=65) || (functionDomains.has(e.domain) && e.tScore<35) );
                  return (
                    <tr key={i} className={`border-t border-white/10 ${alert? "bg-rose-900/30":""}`}>
                      <td className="py-4 pr-4 font-semibold">{e.domain}</td>
                      <td className={`py-4 pr-4 font-bold ${alert? "text-rose-300":"text-indigo-300"}`}>{e.tScore}</td>
                      <td className="py-4 pr-4"><span className={`inline-block px-3 py-1 rounded-full text-white text-sm ${cat.color}`}>{cat.label}</span></td>
                      <td className="py-4 opacity-90">{interpret(e.domain,e.tScore)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="bg-white rounded-2xl p-6 text-black mb-8">
            <h3 className="text-xl font-semibold mb-4">Trends over time (this device)</h3>
            <div className="text-sm text-gray-600 mb-4">As you complete future surveys, scores will chart here.</div>
            <Line data={lineData} />
          </div>
          <div className="flex flex-wrap gap-3 justify-center">
            <Button onClick={()=>{
              const doc=new jsPDF();
              doc.setFontSize(18); doc.text("Texas Spine and Scoliosis, Austin TX",20,20);
              doc.setFontSize(14); doc.text("PROMIS Assessment Results",20,30);
              finals.forEach((e,i)=>{
                const y=45+i*24; const cat=categoryFor(e.domain,e.tScore).label;
                doc.setFontSize(12); doc.text(`${e.domain}: T-score ${e.tScore} (${cat}) (SE ${e.se})`,20,y);
                doc.setFontSize(10); doc.text(doc.splitTextToSize(interpret(e.domain,e.tScore),170),20,y+8);
              });
              doc.save("PROMIS_results.pdf");
            }}>Export PDF</Button>
            <Button className="bg-emerald-600" onClick={()=>{
              const subject=encodeURIComponent("PROMIS Results - Texas Spine and Scoliosis");
              const lines=finals.map(e=>{ const cat=categoryFor(e.domain,e.tScore).label; return `${e.domain}: T-score ${e.tScore} (${cat}) — ${interpret(e.domain,e.tScore)}`; });
              const body=encodeURIComponent(lines.join("\n"));
              window.location.href=`mailto:?subject=${subject}&body=${body}`;
            }}>Email Results</Button>
            <Button className="bg-indigo-500" onClick={()=> window.location.href="https://texasspineandscoliosis.com/"}>Submit & Finish</Button>
            <Button className="bg-slate-700" onClick={()=> setShowQR(true)}>Share via QR</Button>
          </div>
          <p className="text-center text-lg mt-8">Thank you for taking the survey.</p>
          {showQR && (
            <div className="fixed inset-0 modal-backdrop flex items-center justify-center p-4 z-50">
              <div className="bg-white rounded-2xl p-6 text-black max-w-md w-full shadow-2xl">
                <div className="flex justify-between items-center mb-4"><h4 className="text-xl font-semibold">Scan to open the survey</h4><button className="text-sm underline" onClick={()=>setShowQR(false)}>Close</button></div>
                <div className="flex justify-center py-4"><QRCode value={typeof window !== "undefined" ? window.location.origin : "https://texasspineandscoliosis.com/"} size={200} /></div>
                <p className="text-sm text-gray-600">Point your phone camera at the code to open the survey on your device.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const totalSteps = maxQ;
  const currentSteps = Math.min(answers.length, totalSteps);
  const pct = currentSteps/totalSteps;
  const ringSize=120, stroke=12, radius=(ringSize-stroke)/2, circumference=2*Math.PI*radius, offset=circumference*(1-pct);

  return (
    <div className="min-h-screen p-8 bg-cover bg-center flex flex-col justify-center items-center text-white" style={{backgroundImage:"url('/clinic.jpg')",backgroundRepeat:"no-repeat"}}>
      <div className="bg-black/50 backdrop-blur-sm p-10 rounded-3xl shadow-2xl w-full max-w-3xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="Logo" className="h-10 rounded-lg shadow" />
            <div><h1 className="text-3xl sm:text-4xl font-extrabold drop-shadow">Health Survey</h1><div className="text-sm sm:text-base italic">Texas Spine and Scoliosis, Austin TX</div></div>
          </div>
          <svg width={ringSize} height={ringSize} viewBox={`0 0 ${ringSize} ${ringSize}`}>
            <circle cx={ringSize/2} cy={ringSize/2} r={radius} stroke="rgba(255,255,255,0.2)" strokeWidth={stroke} fill="none" />
            <circle cx={ringSize/2} cy={ringSize/2} r={radius} stroke="#818cf8" strokeWidth={stroke} fill="none"
              strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round"
              transform={`rotate(-90 ${ringSize/2} ${ringSize/2})`} />
            <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle" fontSize="18" fill="white">{Math.round(pct*100)}%</text>
          </svg>
        </div>
        <div className="text-center mb-4">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 text-indigo-200">
            <span className="text-base">Domain:</span>
            <span className="text-lg font-semibold">{domains[domainIndex]}</span>
          </div>
        </div>
        <div className="bg-white text-gray-900 rounded-2xl p-8 text-center shadow-md">
          <div className="text-2xl font-semibold leading-snug mb-6">{items[i]}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {responseOptions.map((label, idx)=> (
              <Button key={label} onClick={()=> next(idx+1)} className="py-7 w-full shadow-md text-xl">{label}</Button>
            ))}
          </div>
          <div className="text-sm text-gray-500 mt-6">There are no right or wrong answers.</div>
        </div>
      </div>
    </div>
  );
}
