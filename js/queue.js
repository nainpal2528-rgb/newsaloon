// CUTSYNC queue engine. Demo state is stored in localStorage.
// Production note: the server must become the source of truth for concurrent bookings.
(function(){
  const KEY="cutsync_demo_v1";
  const seed=()=>({bookings:[],messages:[],activity:[{text:"CUTSYNC demo workspace started.",time:Date.now()}],nextToken:1,selectedCustomer:null,selectedChat:null});
  function load(){try{return JSON.parse(localStorage.getItem(KEY))||seed()}catch(e){return seed()}}
  let state=load();
  function save(){localStorage.setItem(KEY,JSON.stringify(state))}
  function log(text){state.activity.unshift({text,time:Date.now()});state.activity=state.activity.slice(0,30);save()}
  function servicesFor(ids){return ids.map(id=>CUTSYNC_DATA.services.find(s=>s.id===id)).filter(Boolean)}
  function duration(ids){return servicesFor(ids).reduce((n,s)=>n+s.duration,0)}
  function price(ids){return servicesFor(ids).reduce((n,s)=>n+s.price,0)}
  function activeFor(barberId){return state.bookings.filter(b=>b.barberId===barberId&&!["completed","cancelled","noshow"].includes(b.status)).sort((a,b)=>a.createdAt-b.createdAt)}
  function schedule(barberId){
    const list=activeFor(barberId);let cursor=Date.now();const barberState=window.CUTSYNC_RUNTIME?.breaks?.[barberId];
    if(barberState)cursor+=barberState;
    return list.map((b)=>{
      let start, end;
      if(b.status==="in-service"&&b.startedAt){
        start=b.startedAt;
        end=Math.max(Date.now(), b.startedAt+(b.remainingDuration??b.duration)*60000, b.manualEndAt||0);
      } else {
        start=Math.max(cursor,b.earliestAt||0);
        end=start+(b.remainingDuration??b.duration)*60000;
      }
      const item={booking:b,start,end,wait:Math.max(0,Math.ceil((start-Date.now())/60000))};
      cursor=end+CUTSYNC_DATA.settings.bufferMinutes*60000;
      return item;
    });
  }
  function estimate(barberId){
    const list=schedule(barberId);
    return list.length?list[0].start:Date.now();
  }
  function bestBarber(){
    return CUTSYNC_DATA.barbers.map(b=>({id:b.id,eta:estimate(b.id)})).sort((a,b)=>a.eta-b.eta)[0].id;
  }
  function createBooking({name,phone,serviceIds,barberId}){
    const ids=[...new Set(serviceIds)];if(!ids.length)throw Error("Please select at least one service.");
    if(!/^\d{10}$/.test(phone))throw Error("Enter a valid 10-digit mobile number.");
    const assigned=barberId==="auto"?bestBarber():barberId;
    const services=servicesFor(ids);const total=duration(ids);
    const b={id:"bk_"+Date.now()+"_"+Math.random().toString(36).slice(2,7),token:"CS-"+String(state.nextToken++).padStart(3,"0"),name:name.trim()||"Guest",phone,serviceIds:ids,barberId:assigned,duration:total,remainingDuration:total,price:price(ids),status:"waiting",createdAt:Date.now(),earliestAt:Date.now(),startedAt:null,manualEndAt:null,lateCount:0,payment:"Unpaid",notes:""};
    state.bookings.push(b);state.selectedCustomer=b.id;log(`${b.token} booked by ${b.name} with ${CUTSYNC_DATA.barbers.find(x=>x.id===assigned).name}.`);save();return b;
  }
  function getBooking(id){return state.bookings.find(b=>b.id===id)}
  function getSelected(){return getBooking(state.selectedCustomer)}
  function moveToEnd(b,reason){const queue=activeFor(b.barberId).filter(x=>x.id!==b.id);const last=queue.length? schedule(b.barberId).slice(-1)[0]?.end:Date.now();b.status="waiting";b.startedAt=null;b.manualEndAt=null;b.earliestAt=Math.max(Date.now(),last||Date.now());b.lateCount++;log(`${b.token} moved back in queue: ${reason}`);save()}
  function markLate(id,mins){const b=getBooking(id);if(!b)return;const now=Date.now();const list=schedule(b.barberId);const next=list.find(x=>x.booking.id!==id);if(mins<=CUTSYNC_DATA.settings.graceMinutes&&(!next||next.start>Date.now()+mins*60000)){b.earliestAt=now+mins*60000;log(`${b.token} requested ${mins} minutes grace.`)}else{moveToEnd(b,"customer reported late");}save();return b}
  function reschedule(id){const b=getBooking(id);if(!b)return;moveToEnd(b,"reschedule requested");return b}
  function newToken(id){const b=getBooking(id);if(!b)return;moveToEnd(b,"new token requested");b.token="CS-"+String(state.nextToken++).padStart(3,"0");log(`${b.id} received replacement token ${b.token}.`);save();return b}
  function start(id){const b=getBooking(id);if(!b)return;const current=activeFor(b.barberId).find(x=>x.status==="in-service");if(current&&current.id!==id)throw Error("This barber already has an active service.");b.status="in-service";b.startedAt=Date.now();b.remainingDuration=b.duration;b.manualEndAt=null;log(`${b.token} service started.`);save();return b}
  function extend(id,mins){const b=getBooking(id);if(!b||b.status!=="in-service")throw Error("Start a service before adding delay.");b.remainingDuration=(b.remainingDuration||b.duration)+mins;b.manualEndAt=Date.now()+(b.remainingDuration*60000);log(`${b.token} service extended by ${mins} minutes.`);save();return b}
  function complete(id){const b=getBooking(id);if(!b)return;b.status="completed";b.completedAt=Date.now();b.payment="Due at salon";log(`${b.token} service completed. Payment due at salon.`);save();return b}
  function setBreak(id,on){window.CUTSYNC_RUNTIME=window.CUTSYNC_RUNTIME||{breaks:{}};window.CUTSYNC_RUNTIME.breaks[id]=on?30:0;log(`${CUTSYNC_DATA.barbers.find(x=>x.id===id).name} ${on?"started":"ended"} a break.`);save()}
  function sendMessage(bookingId,sender,text){const b=getBooking(bookingId);if(!b)throw Error("No booking selected.");const msg={id:"m_"+Date.now()+Math.random(),bookingId,sender,text:text.trim(),time:Date.now()};state.messages.push(msg);log(`New ${sender==="customer"?"customer":"barber"} message for ${b.token}.`);save();return msg}
  function messagesFor(id){return state.messages.filter(m=>m.bookingId===id)}
  function all(){return state}
  function reset(){state=seed();save()}
  window.CUTSYNC_QUEUE={all,save,log,servicesFor,duration,price,activeFor,schedule,estimate,bestBarber,createBooking,getBooking,getSelected,markLate,reschedule,newToken,start,extend,complete,setBreak,sendMessage,messagesFor,reset};
})();