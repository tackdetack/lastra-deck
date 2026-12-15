'use strict';

{
  const {element}=window.LastraWidgetComponents;
  const {t}=window.LastraI18n;
  const labels={mute:'Mute in meeting',unmute:'Unmute in meeting','camera-on':'Start camera','camera-off':'Stop camera',leave:'Leave meeting'};
  const muted=value=>t(value===true?'Muted':value===false?'Unmuted':'Unknown');
  function button(label,run) {
    const node=element('button','',label);
    node.type='button';
    node.onclick=run;
    return node;
  }
  function mount(root,read,change) {
    const box=element('section','linked-account');
    root.append(box);
    let version=0,timer;
    async function refresh(message='') {
      clearTimeout(timer);
      const ticket=++version;
      box.replaceChildren(element('p','',t('Please wait…')));
      const data=await read().catch(()=>({status:'blocked'}));
      if (ticket!==version) return;
      const header=element('header','');
      header.append(button(t('Refresh'),()=>refresh()));
      const status=element('p','',message);
      status.setAttribute('role','status');
      box.replaceChildren(header,status);
      async function send(command) {
        if (ticket!==version) return;
        clearTimeout(timer);
        for (const control of box.querySelectorAll('button')) control.disabled=true;
        const result=await change(command,true);
        if (ticket!==version) return;
        if (result?.confirm) {
          const question=element('header','');
          question.append(button(t('Confirm')+' · '+t(labels[command.action]),()=>send({...command,confirm:result.confirm})),
            button(t('Cancel'),()=>refresh()));
          box.replaceChildren(question);
          timer=setTimeout(()=>refresh(),6500);
          return;
        }
        timer=setTimeout(()=>refresh(result?.ok?t('Sent. Check the meeting window.'):t('Meeting changed or control unavailable.')),500);
      }
      if (data.event) header.append(button(t('Join meeting')+' · '+new Date(data.event.startAt).toLocaleString(window.LastraI18n.language),
        ()=>send({action:'join',token:data.event.join})));
      box.append(element('strong','',t('Windows microphone')+' · '+muted(data.windowsMute)));
      if (data.status==='ready') {
        box.append(element('strong','',t('Meeting microphone')+' · '+muted(data.mute)));
        const actions=element('header','');
        const choices=[data.mute?'unmute':'mute'];
        if (typeof data.camera==='boolean') choices.push(data.camera?'camera-off':'camera-on');
        choices.push('leave');
        for (const action of choices) actions.append(button(t(labels[action]),()=>send({action,token:data.token})));
        box.append(actions);
        timer=setTimeout(()=>refresh(),4000);
      } else {
        box.append(element('p','',t('Make sure the call window is open and its meeting controls are visible, then refresh.')));
        timer=setTimeout(()=>refresh(),4000);
      }
    }
    function hide() {version++;clearTimeout(timer);box.replaceChildren();void change({action:'stop'},true);}
    return {setVisible(value){if(value) void refresh();else hide();},destroy:hide};
  }
  window.LastraMeeting={mount};
}
