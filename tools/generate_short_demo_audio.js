#!/usr/bin/env node
/* Generate calm ElevenLabs studio voice clips for the MI-BTrack Short Demo.
 * Reads ELEVENLABS_API_KEY from the environment only — never store keys here.
 *
 *   node tools/generate_short_demo_audio.js          # dry-run plan only
 *   node tools/generate_short_demo_audio.js --go     # generate missing clips
 */
'use strict';

const fs = require('fs');
const path = require('path');

const REPO = path.resolve(__dirname, '..');
const OUTPUT = path.join(REPO, '_build', 'assets', 'tour', 'audio', 'short-v2');
const MODEL = 'eleven_v4_turbo';
const PRIMARY_VOICE = 'hpp4J3VqNfWAUOO0d1Us'; // Bella (same as Full Demo)
const FALLBACK_VOICE = 'EXAVITQu4vr4xnSDxMaL'; // Sarah (premade)
const VOICE_SETTINGS = {
    stability: 0.65,
    similarity_boost: 0.75,
    style: 0.0,
    use_speaker_boost: true,
    speed: 0.88
};

const SCRIPTS = [
    {
        id: 'f01',
        en: 'Start on the dashboard. Here you can see due visits, renewals, and pending payments at a glance. Click any reminder card to jump straight to that work.',
        hi: 'डैशबोर्ड से शुरुआत करें। यहाँ आपको आज की विज़िट, नवीनीकरण और बकाया भुगतान एक नज़र में दिखते हैं। किसी भी कार्ड पर क्लिक करके सीधे वह काम खोलें।',
        mr: 'डॅशबोर्डवरून सुरुवात करा. इथे आजच्या भेटी, नूतनीकरण आणि बाकी देयके एकाच नजरेत दिसतात. कोणत्याही कार्डवर क्लिक करून थेट ते काम उघडा.'
    },
    {
        id: 'f02',
        en: 'Add each product you sell with its brand, model number, and price. Once saved, you can reuse the exact same product across quotations, sales, and AMC plans.',
        hi: 'आप जो भी प्रोडक्ट बेचते हैं, उसका ब्रांड, मॉडल नंबर और कीमत यहाँ जोड़ें। एक बार सेव करने पर यही प्रोडक्ट कोटेशन, बिक्री और AMC में इस्तेमाल होगा।',
        mr: 'तुम्ही विकत असलेले प्रत्येक उत्पादन ब्रँड, मॉडेल नंबर आणि किमतीसह इथे जोडा. एकदा सेव्ह केल्यावर तेच उत्पादन कोटेशन, विक्री आणि AMC मध्ये वापरता येईल.'
    },
    {
        id: 'f03',
        en: 'Set up your AMC plan with duration, number of visits, and price. Important: whatever you write in the AMC description prints word for word on the customer invoice, so clearly list what is covered and what is charged separately.',
        hi: 'अपना AMC प्लान अवधि, विज़िट संख्या और कीमत के साथ बनाएँ। ज़रूरी बात: AMC के विवरण में आप जो कुछ लिखते हैं, वह ग्राहक के इनवॉइस पर हूबहू छपता है। इसलिए शामिल सेवाएँ और अतिरिक्त शुल्क साफ़ लिखें।',
        mr: 'कालावधी, भेटींची संख्या आणि किमतीसह AMC योजना तयार करा. महत्त्वाचे: AMC वर्णनात तुम्ही जे काही लिहिता, ते ग्राहकाच्या बिलावर जसेचे तसे येते. त्यामुळे समाविष्ट सेवा आणि वेगळे शुल्क स्पष्ट लिहा.'
    },
    {
        id: 'f04',
        en: 'Add your one-time service with its name and price. Just like AMC, the service name and description print word for word on the customer invoice, so describe clearly what this single visit covers.',
        hi: 'एक बार की सेवा का नाम और कीमत यहाँ जोड़ें। AMC की तरह ही, इस सेवा का नाम और विवरण भी ग्राहक के इनवॉइस पर हूबहू छपता है। इसलिए इस विज़िट में क्या शामिल है, वह साफ़ लिखें।',
        mr: 'एकदाच्या सेवेचे नाव आणि किंमत इथे जोडा. AMC प्रमाणेच या सेवेचे नाव आणि वर्णनही ग्राहकाच्या बिलावर जसेचे तसे येते. त्यामुळे या भेटीत काय समाविष्ट आहे ते स्पष्ट लिहा.'
    },
    {
        id: 'f10',
        en: 'Now add the customer and select the AMC package. Four service dates are created automatically, and you can edit any date right here. Save the form to generate the invoice, payment balance, and customer ledger in under a minute.',
        hi: 'अब ग्राहक जोड़ें और AMC पैकेज चुनें। चार विज़िट की तारीखें अपने आप बन जाती हैं, और आप इन्हें यहीं बदल सकते हैं। सेव करते ही एक मिनट से भी कम समय में इनवॉइस, बकाया भुगतान और ग्राहक लेज़र तैयार हो जाते हैं।',
        mr: 'आता ग्राहक जोडा आणि AMC पॅकेज निवडा. चार भेटींच्या तारखा आपोआप तयार होतात, आणि तुम्ही त्या इथेच बदलू शकता. सेव्ह करताच एका मिनिटापेक्षा कमी वेळेत बिल, थकबाकी आणि ग्राहकाचे लेजर तयार होते.'
    },
    {
        id: 'f12',
        en: 'Here are the five parts of your invoice. One: your company name, address, email, website, and GST number. Two: the AMC or service name and exact description. Three: base amount, GST, and total. Four: bank details and QR code from My Account. Five: your terms and conditions from Admin settings.',
        hi: 'आपके इनवॉइस के पाँच मुख्य हिस्से हैं। पहला: कंपनी का नाम, पता, ईमेल, वेबसाइट और GST नंबर। दूसरा: AMC या सेवा का नाम और हूबहू विवरण। तीसरा: मूल राशि, GST और कुल रकम। चौथा: My Account से बैंक विवरण और QR कोड। पाँचवाँ: Admin सेटिंग से आपके नियम और शर्तें।',
        mr: 'तुमच्या बिलाचे पाच मुख्य भाग आहेत. पहिला: कंपनीचे नाव, पत्ता, ईमेल, वेबसाइट आणि GST नंबर. दुसरा: AMC किंवा सेवेचे नाव आणि जसेचे तसे वर्णन. तिसरा: मूळ रक्कम, GST आणि एकूण रक्कम. चौथा: My Account मधून बँक तपशील आणि QR कोड. पाचवा: Admin सेटिंगमधून तुमच्या अटी व शर्ती.'
    },
    {
        id: 'customer-dashboard',
        en: 'Right after adding a customer, return to the dashboard. Pending Services shows the first visit due, Payment Defaulter tracks unpaid balances, and Open Tickets tracks jobs assigned to your technicians.',
        hi: 'ग्राहक जोड़ने के तुरंत बाद डैशबोर्ड पर आएँ। Pending Services में पहली विज़िट, Payment Defaulter में बकाया भुगतान, और Open Tickets में तकनीशियनों को सौंपे गए काम दिखते हैं।',
        mr: 'ग्राहक जोडल्यावर लगेच डॅशबोर्डवर या. Pending Services मध्ये पहिली भेट, Payment Defaulter मध्ये थकबाकी, आणि Open Tickets मध्ये तंत्रज्ञांना दिलेली कामे दिसतात.'
    },
    {
        id: 'f11',
        en: 'This is the Customer Master Report, your complete customer ledger. Review contact details, purchased packages, contract dates, payment history, complaints, and upcoming visits in one place.',
        hi: 'यह Customer Master Report है, यानी ग्राहक का पूरा लेज़र। संपर्क विवरण, खरीदी गई सेवाएँ, अनुबंध की तारीखें, भुगतान, शिकायतें और आने वाली विज़िट एक ही जगह देखें।',
        mr: 'हा Customer Master Report म्हणजे ग्राहकाचे संपूर्ण लेजर आहे. संपर्क तपशील, घेतलेल्या सेवा, कराराच्या तारखा, देयके, तक्रारी आणि पुढील भेटी एकाच ठिकाणी पाहा.'
    },
    {
        id: 'f16',
        en: 'Schedule a service visit by creating a ticket. Choose the customer, write clear work instructions for the technician, assign the Ticket Owner, and add assistant technicians in Ticket Team Members for one ticket with multiple technicians.',
        hi: 'सर्विस विज़िट के लिए टिकट बनाएँ। ग्राहक चुनें, तकनीशियन के लिए साफ़ निर्देश लिखें, Ticket Owner चुनें, और यदि एक से ज़्यादा लोग जा रहे हैं तो सहायक तकनीशियन Ticket Team Members में जोड़ें।',
        mr: 'सेवा भेटीसाठी तिकीट तयार करा. ग्राहक निवडा, तंत्रज्ञासाठी स्पष्ट सूचना लिहा, Ticket Owner निवडा, आणि एकापेक्षा जास्त लोक जात असतील तर मदतनीस तंत्रज्ञ Ticket Team Members मध्ये जोडा.'
    },
    {
        id: 'f17',
        en: 'On the mobile app, the technician opens the assigned ticket, checks the address, and taps Start Work. Once finished, they submit the work review, resolve status, location, photo, and customer signature, which syncs straight back to the office.',
        hi: 'मोबाइल ऐप पर तकनीशियन मिला हुआ टिकट खोलकर पता जाँचता है और Start Work दबाता है। काम पूरा होने पर वह समीक्षा, स्थिति, लोकेशन, फ़ोटो और ग्राहक के हस्ताक्षर जमा करता है, जो तुरंत ऑफ़िस को दिखते हैं।',
        mr: 'मोबाइल अ‍ॅपवर तंत्रज्ञ दिलेले तिकीट उघडून पत्ता तपासतो आणि Start Work दाबतो. काम झाल्यावर नोंद, स्थिती, लोकेशन, फोटो आणि ग्राहकाची सही जमा करतो, जे लगेच ऑफिसला दिसते.'
    },
    {
        id: 'f18',
        en: 'Back in the office, review the technician update, photo, location, and customer signature. Confirm with the customer and close the ticket. Closing the service ticket reduces the remaining AMC visit count automatically.',
        hi: 'ऑफ़िस में वापस आकर तकनीशियन का अपडेट, फ़ोटो, लोकेशन और ग्राहक के हस्ताक्षर जाँचें। ग्राहक से पुष्टि करके टिकट बंद करें। टिकट बंद होते ही बाकी AMC विज़िट की संख्या अपने आप एक कम हो जाती है।',
        mr: 'ऑफिसमध्ये तंत्रज्ञाचे अपडेट, फोटो, लोकेशन आणि ग्राहकाची सही तपासा. ग्राहकाशी खात्री करून तिकीट बंद करा. तिकीट बंद होताच उरलेल्या AMC भेटींची संख्या आपोआप एकने कमी होते.'
    },
    {
        id: 'f13',
        en: 'Add a customer follow-up for payment or onboarding confirmation. Choose the next call date and time so the reminder appears on the dashboard on the exact day it is due.',
        hi: 'भुगतान या ऑनबोर्डिंग की पुष्टि के लिए ग्राहक का फ़ॉलो-अप जोड़ें। अगली कॉल की तारीख और समय चुनें ताकि तय दिन पर यह डैशबोर्ड पर अपने आप दिख सके।',
        mr: 'देयक किंवा सुरुवातीच्या खात्रीसाठी ग्राहकाचा पाठपुरावा जोडा. पुढील कॉलची तारीख व वेळ निवडा, म्हणजे त्या दिवशी ही आठवण डॅशबोर्डवर आपोआप दिसेल.'
    },
    {
        id: 'complaints',
        en: 'When a customer raises an issue, log it under Complaints. Select the customer, describe the problem, and set the priority. Every complaint becomes a trackable ticket inside the Customer Master Report.',
        hi: 'जब कोई ग्राहक समस्या बताता है, तो उसे Complaints में दर्ज करें। ग्राहक चुनें, समस्या और प्राथमिकता लिखें। हर शिकायत का टिकट Customer Master Report में ट्रैक किया जा सकता है।',
        mr: 'ग्राहकाने समस्या सांगितल्यावर ती Complaints मध्ये नोंदवा. ग्राहक निवडा, तक्रार आणि प्राधान्य लिहा. प्रत्येक तक्रारीचे तिकीट Customer Master Report मध्ये दिसते.'
    },
    {
        id: 'f06',
        en: 'Now capture new enquiries in Leads. Record the contact details, enquiry source, and requirement so your team can respond quickly from one central place.',
        hi: 'अब नई पूछताछ Leads में दर्ज करें। संपर्क विवरण, स्रोत और ज़रूरत लिखें ताकि आपकी टीम एक ही जगह से तुरंत जवाब दे सके।',
        mr: 'आता नवीन चौकशी Leads मध्ये नोंदवा. संपर्क तपशील, स्रोत आणि गरज लिहा, म्हणजे तुमची टीम एकाच ठिकाणाहून लवकर प्रतिसाद देऊ शकेल.'
    },
    {
        id: 'f08',
        en: 'Open the lead to log your conversation, status, and next follow-up date. Every due lead follow-up automatically appears on the dashboard so nothing slips through.',
        hi: 'लीड खोलकर बातचीत, स्थिति और अगली फ़ॉलो-अप तारीख दर्ज करें। हर देय लीड फ़ॉलो-अप डैशबोर्ड पर अपने आप दिखता है ताकि कोई मौका न छूटे।',
        mr: 'लीड उघडून संभाषण, स्थिती आणि पुढील पाठपुराव्याची तारीख नोंदवा. प्रत्येक बाकी पाठपुरावा डॅशबोर्डवर आपोआप दिसतो, म्हणजे कोणतीही संधी सुटत नाही.'
    },
    {
        id: 'lead-pipeline',
        en: 'Use the Lead Pipeline to see every enquiry visually across stages, from first contact to quotation and final approval. You can drag leads between stages and customize stage names anytime in Pipeline Stages.',
        hi: 'Lead Pipeline से हर पूछताछ को पहले संपर्क से लेकर कोटेशन और मंज़ूरी तक एक बोर्ड पर देखें। आप कार्ड को अगले चरण में ले जा सकते हैं और Pipeline Stages से नाम कभी भी बदल सकते हैं।',
        mr: 'Lead Pipeline मधून प्रत्येक चौकशी पहिल्या संपर्कापासून कोटेशन आणि मंजुरीपर्यंत एकाच बोर्डवर पाहा. तुम्ही कार्ड पुढच्या टप्प्यात हलवू शकता आणि Pipeline Stages मधून नावे बदलू शकता.'
    },
    {
        id: 'lead-pipeline-pest',
        en: 'Use the Lead Pipeline for pest control surveys and large sites. Track enquiries across Site Survey, Inspection Report, Quotation Sent, and Approval so you always know which bungalow, restaurant, warehouse, or factory needs a visit next.',
        hi: 'पेस्ट कंट्रोल सर्वे और बड़ी साइट्स के लिए Lead Pipeline का उपयोग करें। Site Survey, Inspection Report, Quotation Sent और Approval में पूछताछ ट्रैक करें ताकि बंगला, रेस्तरां, वेयरहाउस या फ़ैक्टरी की अगली विज़िट हमेशा स्पष्ट रहे।',
        mr: 'कीड नियंत्रण सर्व्हे आणि मोठ्या जागांसाठी Lead Pipeline वापरा. Site Survey, Inspection Report, Quotation Sent आणि Approval या टप्प्यांवर चौकशा ट्रॅक करा, म्हणजे बंगला, रेस्टॉरंट, गोदाम किंवा फॅक्टरीची पुढील भेट नेहमी स्पष्ट राहील.'
    },
    {
        id: 'f19',
        en: 'Create a quotation for the customer or lead. Select the package, review the service scope, pricing, and GST, and share a clear offer before approval.',
        hi: 'ग्राहक या लीड के लिए कोटेशन बनाएँ। पैकेज चुनें, सेवा का दायरा, कीमत और GST जाँचें, और मंज़ूरी से पहले साफ़ प्रस्ताव भेजें।',
        mr: 'ग्राहक किंवा लीडसाठी कोटेशन तयार करा. पॅकेज निवडा, कामाची व्याप्ती, किंमत आणि GST तपासा, आणि मंजुरीपूर्वी स्पष्ट प्रस्ताव पाठवा.'
    },
    {
        id: 'f20',
        en: 'All sent quotations stay centralized in the Quotation Report. Track follow-ups separately, link them with your Lead Pipeline, and open any quotation to switch between saved versions like Version 1 and Version 2.',
        hi: 'सभी भेजे गए कोटेशन Quotation Report में एक जगह रहते हैं। इनके फ़ॉलो-अप अलग से ट्रैक करें, Lead Pipeline से जोड़ें, और किसी भी कोटेशन में Version 1 और Version 2 जैसे पुराने संस्करण देखें।',
        mr: 'पाठवलेली सर्व कोटेशने Quotation Report मध्ये एकत्र राहतात. पाठपुरावा वेगळा ट्रॅक करा, Lead Pipeline शी जोडा, आणि कोणत्याही कोटेशनमधील Version 1 व Version 2 सारख्या आवृत्त्या पाहा.'
    },
    {
        id: 'renewals',
        en: 'Check AMC Renewal reminders on the dashboard before a contract expires. Contact the customer early so maintenance continues without a gap in service.',
        hi: 'अनुबंध समाप्त होने से पहले डैशबोर्ड पर AMC Renewal की याद देखें। समय रहते ग्राहक से संपर्क करें ताकि सेवा बिना रुके जारी रहे।',
        mr: 'करार संपण्यापूर्वी डॅशबोर्डवर AMC Renewal आठवण पाहा. वेळेत ग्राहकाशी संपर्क साधा, म्हणजे सेवा खंडित न होता चालू राहील.'
    },
    {
        id: 'inventory',
        en: 'Keep spare parts and stock items ready in Inventory. Record item name, code, cost, selling price, GST, and opening quantity so your team can track material before every visit.',
        hi: 'ज़रूरी पुर्ज़े और स्टॉक आइटम Inventory में तैयार रखें। नाम, कोड, लागत, बिक्री कीमत, GST और शुरुआती मात्रा दर्ज करें ताकि टीम हर विज़िट से पहले सामान देख सके।',
        mr: 'आवश्यक सुटे भाग आणि साठा वस्तू Inventory मध्ये तयार ठेवा. नाव, कोड, खरेदी किंमत, विक्री किंमत, GST आणि प्रमाण नोंदवा, म्हणजे प्रत्येक भेटीपूर्वी साहित्य तपासता येईल.'
    },
    {
        id: 'f15',
        en: 'Review employee attendance along with the recorded login and logout locations. This helps verify field visits before assigning the next job.',
        hi: 'लॉगिन और लॉगआउट स्थान के साथ कर्मचारियों की हाज़िरी देखें। इससे अगला काम देने से पहले फ़ील्ड विज़िट की पुष्टि करने में मदद मिलती है।',
        mr: 'लॉगिन व लॉगआउट ठिकाणासह कर्मचाऱ्यांची हजेरी पाहा. यामुळे पुढील काम देण्यापूर्वी फील्ड भेटीची खात्री करता येते.'
    },
    {
        id: 'integrations',
        en: 'To connect external channels, open Admin and click Integrations. Choose a service like IndiaMART, Meta, or Email, click Configure, enter your details, and save so new enquiries arrive in Leads automatically.',
        hi: 'बाहरी चैनल जोड़ने के लिए Admin खोलें और Integrations पर क्लिक करें। IndiaMART, Meta या Email चुनें, Configure दबाकर विवरण भरें और सेव करें ताकि नई पूछताछ अपने आप Leads में आए।',
        mr: 'बाह्य माध्यमे जोडण्यासाठी Admin उघडा आणि Integrations वर क्लिक करा. IndiaMART, Meta किंवा Email निवडा, Configure वर क्लिक करून तपशील भरा आणि सेव्ह करा, म्हणजे नवीन चौकशी आपोआप Leads मध्ये येईल.'
    }
];

const args = process.argv.slice(2);
const go = args.includes('--go');
const langs = ['en', 'hi', 'mr'];
const estCredits = text => Math.ceil(Array.from(text).length * 0.5);
const pause = ms => new Promise(r => setTimeout(r, ms));

const pending = [];
for (const lang of langs) {
    for (const item of SCRIPTS) {
        const dest = path.join(OUTPUT, lang, item.id + '.mp3');
        if (fs.existsSync(dest) && fs.statSync(dest).size > 200) continue;
        pending.push({ lang, id: item.id, text: item[lang], dest, credits: estCredits(item[lang]) });
    }
}

console.log(JSON.stringify({
    mode: go ? 'generate' : 'plan',
    totalClips: SCRIPTS.length * langs.length,
    pendingClips: pending.length,
    estimatedCredits: pending.reduce((sum, p) => sum + p.credits, 0),
    model: MODEL,
    voice: PRIMARY_VOICE,
    speed: VOICE_SETTINGS.speed,
    output: OUTPUT
}, null, 2));

if (!go) process.exit(0);

async function main() {
    const key = (process.env.ELEVENLABS_API_KEY || '').trim();
    if (!key) throw new Error('Set ELEVENLABS_API_KEY in the environment.');

    const subBefore = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
        headers: { 'xi-api-key': key },
        signal: AbortSignal.timeout(20000)
    });
    if (!subBefore.ok) throw new Error('Subscription check failed: HTTP ' + subBefore.status);
    const qb = await subBefore.json();
    const available = qb.character_limit - qb.character_count;
    const needed = pending.reduce((sum, p) => sum + p.credits, 0);
    console.log('QUOTA_BEFORE remaining=' + available + ' needed~=' + needed);
    if (available < needed + 100) {
        throw new Error('Insufficient ElevenLabs quota: remaining=' + available + ', needed~=' + needed);
    }

    let voiceId = PRIMARY_VOICE;
    let done = 0;
    for (const task of pending) {
        fs.mkdirSync(path.dirname(task.dest), { recursive: true });
        let res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
            method: 'POST',
            headers: { 'xi-api-key': key, 'content-type': 'application/json' },
            signal: AbortSignal.timeout(60000),
            body: JSON.stringify({
                text: task.text,
                model_id: MODEL,
                language_code: task.lang,
                voice_settings: VOICE_SETTINGS
            })
        });
        if (!res.ok && voiceId === PRIMARY_VOICE && [400, 404].includes(res.status)) {
            console.log('Primary voice unavailable (' + res.status + '), switching to fallback voice ' + FALLBACK_VOICE);
            voiceId = FALLBACK_VOICE;
            res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
                method: 'POST',
                headers: { 'xi-api-key': key, 'content-type': 'application/json' },
                signal: AbortSignal.timeout(60000),
                body: JSON.stringify({
                    text: task.text,
                    model_id: MODEL,
                    language_code: task.lang,
                    voice_settings: VOICE_SETTINGS
                })
            });
        }
        if (!res.ok) {
            const errBody = (await res.text()).slice(0, 200);
            throw new Error(`Failed ${task.lang}/${task.id}: HTTP ${res.status} ${errBody}`);
        }
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 200) throw new Error(`Tiny MP3 received for ${task.lang}/${task.id}: ${buf.length} bytes`);
        fs.writeFileSync(task.dest, buf);
        done++;
        console.log(`OK [${done}/${pending.length}] ${task.lang}/${task.id}.mp3 (${buf.length} bytes)`);
        await pause(250);
    }

    const subAfter = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
        headers: { 'xi-api-key': key },
        signal: AbortSignal.timeout(20000)
    });
    if (subAfter.ok) {
        const qa = await subAfter.json();
        console.log(JSON.stringify({
            generated: done,
            voiceUsed: voiceId,
            measuredCreditsSpent: qa.character_count - qb.character_count,
            remainingCredits: qa.character_limit - qa.character_count
        }, null, 2));
    }
}

main().catch(err => {
    console.error(err.message);
    process.exitCode = 1;
});
