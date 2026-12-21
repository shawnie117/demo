/* Display the supplied artwork unchanged before its matching tour topic. */
(function () {
    'use strict';
    var media = {
        f06: {file:'mi_btrack_lead_flow_animation_refined.gif', key:'leads', alt:'One place for every lead — MI-Btrack lead flow animation'},
        f08: {file:'MI Btrack CRM Follow-Up Dashboard.png', key:'followup', alt:'Never miss a follow-up — MI-Btrack follow-up dashboard'},
        f12: {file:'Invoice img.png', key:'invoice', alt:'Create invoices — MI-Btrack invoice feature'},
        f13: {file:'MI Btrack CRM Follow-Up Dashboard.png', key:'followup', alt:'Never miss a follow-up — MI-Btrack follow-up dashboard'},
        f16: {file:'mi_btrack_ticket_management_final_animation.gif', key:'tickets', alt:'Ticket and complaint management — MI-Btrack ticket animation'}
    };
    var labels = {
        en: {continue:'Continue to demo', hold:'Keep showing', auto:'Auto-continue', countdown:'Demo continues in {s}s', held:'Continue when you’re ready', paused:'Continuation paused', error:'The introduction image could not load. Continue to the demo.'},
        hi: {continue:'डेमो आगे बढ़ाएँ', hold:'यहाँ रुकें', auto:'अपने आप आगे बढ़ें', countdown:'डेमो {s} सेकंड में आगे बढ़ेगा', held:'तैयार होने पर आगे बढ़ें', paused:'आगे बढ़ना रुका हुआ है', error:'चित्र लोड नहीं हुआ। डेमो आगे बढ़ाएँ।'},
        mr: {continue:'डेमो पुढे चालू करा', hold:'इथे थांबा', auto:'आपोआप पुढे चला', countdown:'डेमो {s} सेकंदांत पुढे जाईल', held:'तयार झाल्यावर पुढे चला', paused:'पुढे जाणे थांबवले आहे', error:'चित्र उघडले नाही. डेमो पुढे चालू करा.'}
    };
    function show(options) {
        var item=media[options.id],host=document.getElementById('tour-feature-intro');
        if(!item||!host)return null;
        var t=labels[options.lang]||labels.en,frame=document.getElementById('tour-frame');
        var previousFocus=document.activeElement,hadInert=frame.hasAttribute('inert');
        var elapsed=0,lastTime,animation,closed=false,holding=false,loaded=false;
        var resolveDone,finished=new Promise(function(resolve){resolveDone=resolve;});
        host.textContent='';host.hidden=false;host.lang=options.lang;host.dataset.feature=item.key;
        frame.setAttribute('inert','');document.body.classList.add('feature-intro-open');
        var shell=document.createElement('div');shell.className='fi-media-shell';host.appendChild(shell);
        var picture=document.createElement('div');picture.className='fi-media-picture';shell.appendChild(picture);
        var img=document.createElement('img');img.className='fi-original-media';img.alt=item.alt;img.dataset.file=item.file;img.decoding='async';
        img.onload=function(){loaded=true;};img.onerror=function(){loaded=true;message.hidden=false;};
        img.src=new URL('assets/tour/feature-intros/'+encodeURIComponent(item.file),window.MIB_TOUR_BASE||document.baseURI).href;
        picture.appendChild(img);
        var message=document.createElement('p');message.className='fi-media-error';message.textContent=t.error;message.hidden=true;picture.appendChild(message);
        var footer=document.createElement('div');footer.className='fi-media-footer';shell.appendChild(footer);
        var status=document.createElement('span');status.className='fi-timer-label';footer.appendChild(status);
        var actions=document.createElement('div');actions.className='fi-media-actions';footer.appendChild(actions);
        var hold=document.createElement('button');hold.type='button';hold.className='fi-hold';actions.appendChild(hold);
        hold.onclick=function(){holding=!holding;update();};
        var proceed=document.createElement('button');proceed.type='button';proceed.className='fi-continue';proceed.textContent=t.continue;actions.appendChild(proceed);
        function update(){
            var paused=options.isPaused();
            status.textContent=paused?t.paused:holding?t.held:t.countdown.replace('{s}',Math.max(1,Math.ceil((12000-elapsed)/1000)));
            hold.textContent=holding?t.auto:t.hold;hold.setAttribute('aria-pressed',holding?'true':'false');
        }
        function close(cancelled){
            if(closed)return;closed=true;cancelAnimationFrame(animation);
            var restore=host.contains(document.activeElement);
            host.hidden=true;host.textContent='';document.body.classList.remove('feature-intro-open');
            if(!hadInert)frame.removeAttribute('inert');
            if(restore&&previousFocus&&previousFocus.isConnected)previousFocus.focus({preventScroll:true});
            resolveDone(!cancelled);
        }
        proceed.onclick=function(){options.onContinue();close(false);};
        function tick(now){
            if(closed)return;
            if(lastTime!==undefined&&loaded&&!options.isPaused()&&!holding)elapsed+=Math.min(now-lastTime,250);
            lastTime=now;update();
            if(elapsed>=12000){close(false);return;}
            animation=requestAnimationFrame(tick);
        }
        update();animation=requestAnimationFrame(tick);proceed.focus({preventScroll:true});
        return {finished:finished,cancel:function(){close(true);},summary:'',key:item.key};
    }
    window.MIB_FEATURE_INTROS={has:function(id){return !!media[id];},show:show};
})();
