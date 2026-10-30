// 裝置編號只用於指定通知通道；是否准許收件由後端核准白名單決定。
(() => {
  'use strict';
  const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
  function deviceKey(){
    let key=localStorage.getItem('paw-account-push-device-key-v1')||'';
    if(!/^[a-f0-9]{64}$/.test(key)){
      key=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
      localStorage.setItem('paw-account-push-device-key-v1',key);
    }
    return key;
  }
  async function request(sdk,scope,mode,password){
    const config=await PAWConfig.get(),subscription=sdk.User.PushSubscription,id=String(subscription.id||'').trim().toLowerCase();
    if(config.notificationDeviceVersion!==2)throw new Error('通知後端尚未更新為裝置白名單，請更新系統後重新開啟。');
    if(!UUID.test(id))return {success:true,registered:false,approved:false,active:false,subscriptionId:'',scope:scope};
    const response=await PAWConfig.fetch(PAWConfig.bootstrapUrl,{method:'POST',body:JSON.stringify({action:'accountPushDevice',mode:mode,scope:scope,subscriptionId:id,appId:config.oneSignalAppId,deviceKey:deviceKey(),password:password||''})});
    const result=await response.json();if(!result.success)throw new Error(result.message||'裝置設定失敗，請稍後再試。');
    result.notificationCutoverDate=config.notificationCutoverDate||'';
    if(result.migrationRequired && mode!=='status')throw new Error(result.message||'此舊裝置須先由管理者核對驗證碼後才能變更設定。');
    return result;
  }
  function showDevice(state,anchor){
    if(!anchor)return;
    let box=document.getElementById('account-push-device-info');
    if(!box){box=document.createElement('div');box.id='account-push-device-info';box.style.cssText='font-size:.78rem;line-height:1.6;margin-top:.6rem;overflow-wrap:anywhere;color:#aeb9d0';anchor.insertAdjacentElement('afterend',box);}
    box.replaceChildren();
    const label=document.createElement('div');label.textContent='本機通知裝置編號：'+(state.subscriptionId||'尚未建立（請點擊開啟通知）');box.append(label);
    const note=document.createElement('div');note.textContent=state.migrationRequired?'已核准舊裝置，原通知保留；變更設定前須由管理者核對下方本機驗證碼。':state.approved?(state.active?'此裝置已核准接收此類通知。':'此裝置已停用通知。'):(state.registered?'已送出裝置登錄，待管理者核准後才會收件。':'新裝置須送出登錄並由管理者核准。');box.append(note);
    const start=document.createElement('div');start.textContent=state.notificationCutoverDate?'新通知機制啟用日期（台灣時間）：'+state.notificationCutoverDate:'新通知機制尚待管理者設定切換日期。';box.append(start);
    if(state.migrationRequired && /^[a-f0-9]{64}$/.test(state.deviceKeyHash||'')){const proof=document.createElement('div');proof.textContent='本機驗證碼：'+state.deviceKeyHash;box.append(proof);const copyProof=document.createElement('button');copyProof.type='button';copyProof.textContent='複製本機驗證碼';copyProof.onclick=async()=>{try{await navigator.clipboard.writeText(state.deviceKeyHash);copyProof.textContent='已複製';}catch(_){copyProof.textContent='請長按驗證碼複製';}};box.append(copyProof);}
    if(state.subscriptionId){const copy=document.createElement('button');copy.type='button';copy.textContent='複製裝置編號';copy.style.cssText='margin-top:.35rem;padding:.3rem .65rem;border-radius:.5rem;border:1px solid #6f72a6;background:transparent;color:inherit;font:inherit';copy.onclick=async()=>{try{await navigator.clipboard.writeText(state.subscriptionId);copy.textContent='已複製';}catch(_){copy.textContent='請長按上方編號複製';}};box.append(copy);}
  }
  window.PAWDevicePush=Object.freeze({state:(sdk,scope)=>request(sdk,scope,'status'),set:(sdk,scope,enabled,password)=>request(sdk,scope,enabled?'register':'unregister',password),showDevice:showDevice});
})();
