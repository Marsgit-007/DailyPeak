const {mkdirSync,writeFileSync,readFileSync,existsSync}=require("node:fs");
const {resolve}=require("node:path");
const {execFileSync}=require("node:child_process");
const {chromium}=require(process.env.DAILYPEAK_PLAYWRIGHT||"playwright");
const folder=process.env.DAILYPEAK_PROFILE_DIR ? resolve(process.env.DAILYPEAK_PROFILE_DIR) : __dirname;
const scratch=resolve(process.env.DAILYPEAK_TRACE_DIR||".perf-tools/traces");
const chrome=process.env.DAILYPEAK_CHROME||"C:/Program Files/Google/Chrome/Application/chrome.exe";
const seeds={seed:"04192",hz:60};
const settings={
  desktop:{viewport:{width:1440,height:900},deviceScaleFactor:1,cpu:1,quality:"high"},
  mobile:{viewport:{width:390,height:844},screen:{width:390,height:844},deviceScaleFactor:3,hasTouch:true,isMobile:true,cpu:4,quality:"balanced"},
};
const scenarios=["clear","lighting","rain","snow","valley","camera","wildlife-wind","combined","journey"];
const buttons={rain:"Trigger rainfall",snow:"Trigger snowfall",valley:"Trigger valley fog",flock:"Force Wildlife Event",clear:"Clear all effects",fog:"Force Fog Bank",gust:"Trigger wind gust"};
const fill=(p,id,v)=>p.locator("#"+id).fill(String(v));
const choose=(p,id,v)=>(id==="playback-speed"?p.getByLabel("Playback speed"):p.locator("#"+id)).selectOption(String(v));
const press=(p,label)=>p.locator("button").filter({hasText:new RegExp("^"+label+"$")}).evaluate(el=>el.click());
const clean=(p)=>press(p,"Hide controls");
const section=async(p,title)=>{
  const summary=p.locator("summary").filter({hasText:title}).first();
  if(!await summary.evaluate(el=>el.parentElement.open))await summary.evaluate(el=>el.click());
};
async function setup(browser,port,device,scenario,mode, disable=[]){
  const {cpu,quality,...viewport}=settings[device];
  const p=await browser.newPage(viewport);
  p.setDefaultTimeout(15000);
  await p.addInitScript(()=>{
    window.__dailyReact=[];
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__={
      supportsFiber:true, renderers:new Map(), inject(renderer){const id=this.renderers.size+1;this.renderers.set(id,renderer);return id;}, onCommitFiberUnmount:()=>{},
      onCommitFiberRoot(_renderer,root){window.__dailyReact.push([performance.now(),root.current.actualDuration??null]);}
    };
  });
  const client=await p.context().newCDPSession(p);
  if(cpu!==1)await client.send("Emulation.setCPUThrottlingRate",{rate:cpu});
  await client.send("Performance.enable");
  await p.goto("http://localhost:"+port+(process.env.DAILYPEAK_QUERY||""),{waitUntil:"domcontentloaded",timeout:90000});
  await p.waitForFunction(()=>document.querySelector(".landscape")?.dataset.quality); await choose(p,"journey","fullDay");
  if (process.env.DAILYPEAK_MOUNTAIN) {
    await section(p, "Main Mountain");
    if (process.env.DAILYPEAK_MOUNTAIN === "off") await p.locator("#mountain-visible").uncheck();
    else await choose(p, "mountain-framing", process.env.DAILYPEAK_MOUNTAIN);
    if (process.env.DAILYPEAK_ALPINE_TREATMENT) await choose(p, "mountain-treatment", process.env.DAILYPEAK_ALPINE_TREATMENT);
    await p.getByText("Main Mountain", { exact: true }).evaluate(el => { el.closest("details").open = false; });
  }
  await fill(p,"weather-duration",0);await fill(p,"time-of-day",970);
  await section(p,"Terrain"); await fill(p,"seed",seeds.seed);
  await section(p,"Effect visibility"); await choose(p,"weather-quality",quality);
  await section(p,"Weather");await section(p,"Spatial fog");await section(p,"Wind & living details");
  await section(p,"Diagnostics & test effects");
  if(scenario==="clear"||scenario==="lighting"||scenario==="wildlife-wind"){
    await press(p,buttons.clear);await fill(p,"environment-intensity",50);
  }
  if(scenario==="lighting"){
    await fill(p,"time-of-day",968);await choose(p,"playback-speed",4);
  }
  if(scenario==="rain"||scenario==="snow"){
    await press(p,buttons[scenario]);await fill(p,"environment-intensity",100);
  }
  if(scenario==="valley"){await press(p,buttons.valley);await fill(p,"environment-intensity",100);}
  if(scenario==="camera"){
    await press(p,buttons.clear);await fill(p,"time-of-day",437);
    await fill(p,"environment-intensity",100);await fill(p,"camera-fog-near",100);await fill(p,"camera-fog-coverage",94);
  }
  if(scenario==="wildlife-wind"){
    await fill(p,"weather-windSpeed",92);await fill(p,"weather-gust",87);await fill(p,"weather-direction",38);
  }
  if(scenario==="combined"){
    await press(p,buttons.rain);await fill(p,"environment-intensity",100);await fill(p,"weather-snow",85);
    await fill(p,"camera-fog-near",70);await fill(p,"camera-fog-foreground",58);await fill(p,"camera-fog-coverage",79);
    await fill(p,"weather-cover",85);await fill(p,"weather-fog",60);await fill(p,"weather-windSpeed",65);
    // Leave the transition moving so paint and particles are both exercised.
    await choose(p,"playback-speed",2);
  }
  if(scenario==="journey"){
    await choose(p,"environment-journey","frozen");await choose(p,"playback-speed",4);
  }
  for(const label of disable){
    const button=p.getByRole("switch",{name:label,exact:true});
    if(await button.isChecked())await button.uncheck();
  }
  await p.evaluate((view)=>{
    document.activeElement?.blur();
    const sc=document.querySelector(".inspector-scroll");
    if(view==="inspector"){
      const diagnostic=document.querySelector("[data-weather-diagnostics]");
      sc.scrollTop+=diagnostic.getBoundingClientRect().top-sc.getBoundingClientRect().top-40;
    }
  },mode);
  if(mode==="preview")await clean(p);
  if (process.env.DAILYPEAK_FREEZE_MOUNTAIN === "1") await p.evaluate(() => {
    const set = SVGElement.prototype.setAttribute;
    SVGElement.prototype.setAttribute = function (name, value) {
      if (this.hasAttribute("data-mountain-paint")) return;
      set.call(this, name, value);
    };
  });
  if (process.env.DAILYPEAK_HIDE_FRONT_CLOUDS === "1") await p.addStyleTag({
    content: "[data-mountain-front-clouds] { visibility: hidden }",
  });
  await p.waitForTimeout(250);
  return {p,client,cpu,quality};
}
async function start(p,scenario){
  if(scenario==="wildlife-wind")await press(p,buttons.flock);
  if(["lighting","combined","journey"].includes(scenario))await press(p,"Play");
}
function percentile(values,q){const a=[...values].sort((a,b)=>a-b);return a[Math.min(a.length-1,Math.floor(q*a.length))]||0;}
function round(n){return Number(n.toFixed(3));}
async function traceStop(client){
  const completed=new Promise(resolve=>client.once("Tracing.tracingComplete",resolve));
  await client.send("Tracing.end");
  const {stream}=await completed;
  let raw="";
  for(;;){const x=await client.send("IO.read",{handle:stream});raw+=x.data;if(x.eof)break;}
  await client.send("IO.close",{handle:stream});
  return JSON.parse(raw).traceEvents;
}
const categories=["devtools.timeline","toplevel","blink.user_timing","disabled-by-default-devtools.timeline","disabled-by-default-devtools.timeline.frame","v8","cc"];
function digest(events,markA,markB){
  const a=events.find(e=>e.name===markA),b=events.find(e=>e.name===markB&&e.ts>(a?.ts||0));
  if(!a||!b)throw Error("Missing trace fences "+markA);
  const span=(b.ts-a.ts)/1000, buckets={},counts={};
  const add=(name,d)=>{buckets[name]=(buckets[name]||0)+d;counts[name]=(counts[name]||0)+1;};
  let longTasks=0, mainTasks=0;
  for(const e of events){
    if(e.ph!=="X"||!e.dur||e.ts>=b.ts||e.ts+e.dur<=a.ts||e.pid!==a.pid)continue;
    const duration=(Math.min(b.ts,e.ts+e.dur)-Math.max(a.ts,e.ts))/1000;
    const main=e.tid===a.tid;
    if(main&&e.name==="RunTask"){mainTasks+=duration;if(e.dur>=50000)longTasks++;}
    if(e.name==="Paint"&&main)add("paint",duration);
    if(e.name==="PrePaint"&&main)add("prepaint",duration);
    if(e.name==="RasterTask")add("raster",duration);
    if(["Commit","LayerTreeHost::DoUpdateLayers"].includes(e.name)&&main)add("mainCommit",duration);
    if(e.name==="LocalFrameView::RunPaintLifecyclePhase"&&main)add("paintLifecycle",duration);
    if(e.name==="MinorGC"&&main)add("minorGC",duration);
    if(e.name==="MajorGC"&&main)add("majorGC",duration);
  }
  return {span:round(span),mainUtilPct:round(mainTasks/span*100),longTasks,
    perSecond:Object.fromEntries(Object.entries(buckets).map(([k,v])=>[k,round(v/span*1000)])),counts};
}
async function one(browser,label,port,device,scenario,mode,disable=[]){
  const {p,client,cpu,quality}=await setup(browser,port,device,scenario,mode,disable);
  try{
    const duration=scenario==="journey"?8800:2900;
    const traceName=[label,device,scenario,mode].join("-");
    await client.send("Tracing.start",{categories:categories.join(","),transferMode:"ReturnAsStream"});
    await start(p,scenario);
    const before=await client.send("Performance.getMetrics");
    const sample=await p.evaluate(({duration,traceName,scenario})=>new Promise(resolve=>{
      const times=[];let last,start,long=0,peaks=0;
      const input=[];
      const svg=document.querySelector(".landscape");
      const visual=scenario==="rain"||scenario==="combined"?'[data-particles="rain"]':scenario==="snow"?'[data-particles="snow"]'
        :scenario==="camera"?'[data-fog-bank="4"]':scenario==="valley"?'[data-weather-fog="3"]':scenario==="wildlife-wind"?'[data-wildlife="near"],[data-wildlife]:last-child':null;
      let poses=0, oldValue=null, nextPoll=0;
      const observe=new PerformanceObserver(list=>{for(const e of list.getEntries()){long++;peaks=Math.max(peaks,e.duration);}});
      if(PerformanceObserver.supportedEntryTypes.includes("longtask"))observe.observe({type:"longtask"});
      window.__dailyReact.length=0;
      performance.mark(traceName+"-start");
      const tick=t=>{
        if(start===undefined)start=t;
        if(last!==undefined)times.push(t-last);
        last=t;
        if(visual){
          const element=svg.querySelector(visual);const canvas=document.querySelector("[data-particle-plane]");
          const value=canvas&&["rain","snow","combined"].includes(scenario)?null:element?.getAttribute("d")??element?.getAttribute("transform");
          if(value!==oldValue){poses++;oldValue=value;}
        }
        if(t>nextPoll){
          let count=0;
          const counters=[...document.querySelectorAll("[data-particle-count]")];
          if(counters.length)count=counters.reduce((sum,el)=>sum+(Number(el.getAttribute("data-particle-count"))||0),0);
          else count=[...document.querySelectorAll("[data-particles]")].reduce((sum,el)=>sum+((el.getAttribute("d")||"").match(/M/g)||[]).length,0);
          input.push(count);nextPoll=t+450;
        }
        if(t-start>=duration){
          performance.mark(traceName+"-end");observe.disconnect();
          return resolve({times, span:t-start, long, peaks, particles:Math.max(0,...input),quality:svg.dataset.quality, dpr:devicePixelRatio,
            poses, react:[...window.__dailyReact], nodes:document.querySelectorAll("*").length,
            svgNodes:svg.querySelectorAll("*").length,paintFps:svg.dataset.paintFps??null});
        }
        requestAnimationFrame(tick);
      };requestAnimationFrame(tick);
    }),{duration,traceName,scenario});
    const after=await client.send("Performance.getMetrics");
    const events=await traceStop(client);
    const from=Object.fromEntries(before.metrics.map(m=>[m.name,m.value]));
    const to=Object.fromEntries(after.metrics.map(m=>[m.name,m.value]));
    const deltas={};
    for(const key of ["ScriptDuration","LayoutDuration","RecalcStyleDuration","TaskDuration"])
      deltas[key]=round(((to[key]||0)-(from[key]||0))*1e6/sample.span);
    const reactMeasured=sample.react.map(t=>t[1]).filter(Number.isFinite);
    const output={label,device,scenario,mode,seed:seeds.seed,cpu,requestedQuality:quality,
      actualQuality:sample.quality,dpr:sample.dpr,sampleMs:round(sample.span),
      fps:round(sample.times.length*1000/sample.span), median:round(percentile(sample.times,.5)),
      p95:round(percentile(sample.times,.95)),p99:round(percentile(sample.times,.99)),
      missed60:sample.times.reduce((s,t)=>s+Math.max(0,Math.round(t/(1000/60))-1),0),
      artworkChanges:sample.poses, paintFps:sample.paintFps,
      longObserver:sample.long,maxLong:sample.peaks,reactCommits:sample.react.length,
      reactActualMs:reactMeasured.length?round(reactMeasured.reduce((a,b)=>a+b,0)):null,
      heapStartMiB:round(from.JSHeapUsedSize/1048576),heapEndMiB:round(to.JSHeapUsedSize/1048576),
      nodes:sample.nodes,svgNodes:sample.svgNodes,particles:sample.particles,mainMsPerSec:deltas,
      trace:digest(events,traceName+"-start",traceName+"-end"),disable};
    if(scenario==="combined"&&mode==="preview"){
      mkdirSync(scratch,{recursive:true});
      writeFileSync(resolve(scratch,traceName+".json"),JSON.stringify({traceEvents:events}));
    }
    return output;
  }finally{await p.close();}
}
async function record(browser,label,port,device){
  const {p,client}=await setup(browser,port,device,"combined","inspector");
  try{
    await p.addStyleTag({content:"#environment-controls,.preview-button,.masthead,.scene-caption,.scene-meta{opacity:0!important}"});
    const frames=[];
    client.on("Page.screencastFrame",({data,metadata,sessionId})=>{
      frames.push({data,time:metadata.timestamp});client.send("Page.screencastFrameAck",{sessionId}).catch(()=>{});
    });
    await client.send("Page.startScreencast",{format:"jpeg",quality:88,maxWidth:1280,maxHeight:844,everyNthFrame:1});
    await p.waitForTimeout(360);await start(p,"combined");await press(p,buttons.fog);await p.waitForTimeout(10100);
    await client.send("Page.stopScreencast");
    const list=[];const dir=resolve(scratch,label+"-"+device+"-record");
    mkdirSync(dir,{recursive:true});
    frames.filter(f=>Number.isFinite(f.time)).forEach((frame,i,all)=>{
      const filename=String(i).padStart(5,"0")+".jpg";
      writeFileSync(resolve(dir,filename),Buffer.from(frame.data,"base64"));
      list.push("file "+filename,"duration "+Math.max(.009,(all[i+1]?.time-frame.time)||.35).toFixed(6));
    });
    if(list.length<80)throw Error("Insufficient captured frames: "+list.length/2);
    list.push(list.at(-2));
    writeFileSync(resolve(dir,"clip.txt"),["ffconcat version 1.0",...list].join("\n")+"\n");
    const fps = device === "desktop" ? 60 : 30;
    execFileSync("ffmpeg",["-v","error","-y","-f","concat","-safe","1","-i",resolve(dir,"clip.txt"),"-vf",`fps=${fps},format=yuv420p`,"-c:v","libx264","-crf","19","-movflags","+faststart","-an",resolve(folder,label+"-"+device+".mp4")],{stdio:"inherit"});
    console.log("Recorded",label,device,frames.length,"new screencast frames");
  }finally{await p.close();}
}
async function inputTest(browser,label,port,device){
  const {p}=await setup(browser,port,device,"combined","inspector");
  try {
    await start(p,"combined");
    await p.evaluate(()=>{
      const el=document.createElement("input");
      el.id="perf-typing";
      el.setAttribute("aria-label","Performance sample input");
      el.style.cssText="position:fixed;z-index:30;left:16px;top:16px;width:180px;font-size:16px";
      const samples=[];
      el.addEventListener("input",ev=>{
        const started=ev.timeStamp;
        requestAnimationFrame(()=>samples.push(performance.now()-started));
      });
      window.__inputSamples=samples;
      document.body.append(el);
      el.focus();
    });
    const text="DailyPeak environment performance ".repeat(3);
    await p.keyboard.type(text,{delay:45});
    await p.waitForTimeout(130);
    const result=await p.evaluate(()=>({samples:window.__inputSamples,actual:document.querySelector("#perf-typing").value}));
    if(result.actual!==text||result.samples.length!==text.length)throw Error("Input lost characters");
    const summary={label,device,keystrokes:result.samples.length,medianMs:round(percentile(result.samples,.50)),
      p95Ms:round(percentile(result.samples,.95)),p99Ms:round(percentile(result.samples,.99)),maxMs:round(Math.max(...result.samples))};
    writeFileSync(resolve(folder,label+"-"+device+"-input.json"),JSON.stringify(summary,null,2)+"\n");
    console.log("Input",summary);
  }finally{await p.close();}
}
async function soak(browser,label,port,device){
  const {p,client}=await setup(browser,port,device,"journey","inspector");
  try {
    await p.getByRole("button",{name:"Loop preview"}).click();
    await clean(p);
    await start(p,"journey");
    const duration=Math.max(12,Number(process.env.DAILYPEAK_SOAK_SECONDS)||150);
    const results=[];
    const metric=index=>client.send("Performance.getMetrics").then(x=>{
      const values=Object.fromEntries(x.metrics.map(m=>[m.name,m.value]));
      return {heapMiB:round(values.JSHeapUsedSize/1048576),nodes:values.Nodes,listeners:values.JSEventListeners,index};
    });
    await p.evaluate(() => {
      const probe = { intervals: new Float32Array(6000), count: 0, previous: 0 };
      window.__dailyPeakSoak = probe;
      function sample(now) {
        if (probe.previous && probe.count < probe.intervals.length) {
          probe.intervals[probe.count++] = now - probe.previous;
        }
        probe.previous = now;
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
    const started=Date.now();
    for(let sample=0;sample<=5;sample++){
      await p.waitForTimeout(Math.max(0,started+duration*200*sample-Date.now()));
      const pacing = await p.evaluate(() => {
        const { intervals, count } = window.__dailyPeakSoak;
        if (!count) return null;
        const sorted = intervals.slice(0, count).sort();
        const percentile = percent => sorted[Math.ceil(count * percent) - 1];
        const rounded = value => Math.round(value * 10) / 10;
        return {
          fps: rounded(count * 1000 / sorted.reduce((sum, interval) => sum + interval, 0)),
          p95: rounded(percentile(0.95)), p99: rounded(percentile(0.99)), count,
        };
      });
      const live=await metric("live");
      await client.send("HeapProfiler.collectGarbage");
      const settled=await metric("settled");
      await p.evaluate(() => {
        window.__dailyPeakSoak.count = 0;
        window.__dailyPeakSoak.previous = 0;
      });
      results.push({elapsedSec:round((Date.now()-started)/1000),live,settled,pacing});
      console.log("Soak",{device, ...results.at(-1)});
    }
    writeFileSync(resolve(folder,label+"-"+device+"-soak.json"),JSON.stringify({duration,results},null,2)+"\n");
  }finally{await p.close();}
}
async function still(browser,label,port,device) {
  const {p}=await setup(browser,port,device,"combined","preview");
  try {
    await p.emulateMedia({reducedMotion:"reduce"});
    await press(p,"Force Fog Bank");
    await p.waitForTimeout(220);
    await p.screenshot({path:resolve(folder,label+"-"+device+".png"),
      style:"#environment-controls,.preview-button,.masthead,.scene-caption,.scene-meta{visibility:hidden!important}",scale:"css"});
  }finally{await p.close();}
}
async function run(){
  const [command,label,portArg,deviceArg,scenariosArg]=process.argv.slice(2);
  const port=Number(portArg)||3000;
  const browser=await chromium.launch({executablePath:chrome,args:["--no-sandbox","--disable-dev-shm-usage","--disable-backgrounding-occluded-windows"]});
  try{
    for(const device of deviceArg==="both"?["desktop","mobile"]:[deviceArg||"desktop"]){
      if(command==="record"){await record(browser,label,port,device);continue;}
      if(command==="input"){await inputTest(browser,label,port,device);continue;}
      if(command==="soak"){await soak(browser,label,port,device);continue;}
      if(command==="still"){await still(browser,label,port,device);continue;}
      const disable=process.env.DAILYPEAK_DISABLE?.split(",")??[];
      const file=resolve(folder,label+"-"+device+".json");
      const rows=existsSync(file)?JSON.parse(readFileSync(file,"utf8")):[];
      const cases=scenariosArg?scenariosArg.split(","):scenarios;
      const modes=(process.env.DAILYPEAK_MODES||"preview,inspector").split(",");
      for(const scenario of cases)for(const mode of modes){
        if(process.env.DAILYPEAK_RESUME==="1"&&rows.some(r=>r.scenario===scenario&&r.mode===mode))continue;
        const result=await one(browser,label,port,device,scenario,mode,disable);
        const prev=rows.findIndex(r=>r.scenario===scenario&&r.mode===mode);
        if(prev>=0)rows.splice(prev,1);
        rows.push(result);
        writeFileSync(file,JSON.stringify(rows,null,2)+"\n");
        console.log(label,device,scenario,mode,"fps",result.fps,"p95",result.p95,"p99",result.p99,"script",result.mainMsPerSec.ScriptDuration,"paint",result.trace.perSecond.paint??0,"raster",result.trace.perSecond.raster??0,"commits",result.reactCommits);
      }
    }
  }finally{await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});




