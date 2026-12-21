#!/usr/bin/env node
/* Generate calm ElevenLabs voice clips for the Short Demo "Why this matters" cards.
 * Reads ELEVENLABS_API_KEY from the environment only — never store keys here.
 *
 *   node tools/generate_short_summary_audio.js          # dry-run plan only
 *   node tools/generate_short_summary_audio.js --go     # generate missing clips
 */
'use strict';

const fs = require('fs');
const path = require('path');

const REPO = path.resolve(__dirname, '..');
const OUTPUT = path.join(REPO, '_build', 'assets', 'tour', 'audio', 'short-v2', 'summary');
const MODEL = 'eleven_v4_turbo';
const VOICE = 'hpp4J3VqNfWAUOO0d1Us'; // Bella (same as Short & Full Demo)
const VOICE_SETTINGS = {
    stability: 0.65,
    similarity_boost: 0.75,
    style: 0.0,
    use_speaker_boost: true,
    speed: 0.88
};

// Generic industry-neutral spoken versions matching demo-topic-summaries.js
const SUMMARIES = [
    {
        id: 'f01',
        en: 'Why this matters: Start with today’s reminders to see which visits, payment follow-ups, or renewals need attention before planning your day.',
        hi: 'यह क्यों ज़रूरी है: आज की यादों से दिन शुरू करें। देखें कि किस विज़िट, भुगतान या नवीनीकरण पर ध्यान देना है।',
        mr: 'हे का महत्त्वाचे आहे: आजच्या आठवणी पाहून दिवस ठरवा. कोणती भेट, देयक किंवा नूतनीकरण बाकी आहे ते एकाच ठिकाणी कळते.'
    },
    {
        id: 'f02',
        en: 'Why this matters: Use a consistent model and price so every quote and sale identifies the exact same product.',
        hi: 'यह क्यों ज़रूरी है: मॉडल और कीमत एक जगह रखें ताकि बिक्री और कोटेशन में वही प्रोडक्ट आए।',
        mr: 'हे का महत्त्वाचे आहे: मॉडेल आणि किंमत एकत्र ठेवा, म्हणजे विक्री आणि कोटेशनमध्ये तेच उत्पादन येईल.'
    },
    {
        id: 'f03',
        en: 'Why this matters: Save your AMC price, visit count, and service interval once so the team uses the same terms on every contract.',
        hi: 'यह क्यों ज़रूरी है: AMC की कीमत, विज़िट और अंतराल एक बार तय करें ताकि हर अनुबंध में वही शर्तें रहें।',
        mr: 'हे का महत्त्वाचे आहे: AMC ची किंमत, भेटी आणि अंतर एकदा ठरवल्याने प्रत्येक करारात त्याच अटी वापरता येतात.'
    },
    {
        id: 'f04',
        en: 'Why this matters: Write the service scope clearly so the customer can see exactly what is included on the invoice.',
        hi: 'यह क्यों ज़रूरी है: ग्राहक को इनवॉइस पर शामिल सेवाएँ दिखाने के लिए दायरा स्पष्ट लिखें।',
        mr: 'हे का महत्त्वाचे आहे: ग्राहकाला बिलावर समाविष्ट सेवा कळाव्यात म्हणून कामाची व्याप्ती लिहा.'
    },
    {
        id: 'f10',
        en: 'Why this matters: Link the customer to the AMC plan so the office can see what was sold, which visits are included, and what has been paid.',
        hi: 'यह क्यों ज़रूरी है: ग्राहक को AMC से जोड़ें ताकि बिक्री, शामिल विज़िट और भुगतान एक जगह दिखें।',
        mr: 'हे का महत्त्वाचे आहे: ग्राहकाला AMC शी जोडा, म्हणजे विक्री, करारातील भेटी आणि देयक एकत्र दिसतील.'
    },
    {
        id: 'f12',
        en: 'Why this matters: Check billing details, coverage, GST, and payment instructions before sharing the customer invoice.',
        hi: 'यह क्यों ज़रूरी है: ग्राहक को इनवॉइस देने से पहले बिलिंग, कवरेज, GST और भुगतान जाँचें।',
        mr: 'हे का महत्त्वाचे आहे: ग्राहकाला बिल देण्यापूर्वी तपशील, सेवा, GST व देयकाची माहिती तपासा.'
    },
    {
        id: 'customer-dashboard',
        en: 'Why this matters: Use the dashboard to see what work the office still owes the customer and what payment is still due.',
        hi: 'यह क्यों ज़रूरी है: डैशबोर्ड पर ग्राहक का बाकी काम और बकाया भुगतान एक नज़र में देखें।',
        mr: 'हे का महत्त्वाचे आहे: डॅशबोर्डवर ग्राहकाचे बाकी काम आणि थकबाकी एकाच नजरेत पाहा.'
    },
    {
        id: 'f11',
        en: 'Why this matters: Use the customer history to see which visits are complete and which still need scheduling.',
        hi: 'यह क्यों ज़रूरी है: ग्राहक के रिकॉर्ड में देखें कि कौन-सी विज़िट पूरी हुई हैं और कौन-सी तय करनी हैं।',
        mr: 'हे का महत्त्वाचे आहे: ग्राहकाच्या नोंदीतून झालेल्या आणि अजून ठरवायच्या भेटी पाहता येतात.'
    },
    {
        id: 'f16',
        en: 'Why this matters: A ticket gives every service request a named owner and a clear description of the work to do.',
        hi: 'यह क्यों ज़रूरी है: टिकट में ग्राहक का अनुरोध, काम की जानकारी और ज़िम्मेदार व्यक्ति स्पष्ट हो जाते हैं।',
        mr: 'हे का महत्त्वाचे आहे: तिकिटात ग्राहकाची विनंती, करायचे काम आणि जबाबदार व्यक्ती स्पष्ट होते.'
    },
    {
        id: 'f17',
        en: 'Why this matters: Keep the technician’s findings with the ticket so the office always knows what was done on site.',
        hi: 'यह क्यों ज़रूरी है: तकनीशियन की जानकारी टिकट में रखें ताकि ऑफ़िस को हमेशा पता रहे कि क्या काम हुआ।',
        mr: 'हे का महत्त्वाचे आहे: तंत्रज्ञाची नोंद तिकिटात ठेवा, म्हणजे ऑफिसला झालेले काम नेहमी कळेल.'
    },
    {
        id: 'f18',
        en: 'Why this matters: Review the technician’s update before closing the job so every completed visit is verified.',
        hi: 'यह क्यों ज़रूरी है: काम बंद करने से पहले तकनीशियन का अपडेट जाँचें ताकि हर विज़िट की पुष्टि रहे।',
        mr: 'हे का महत्त्वाचे आहे: काम बंद करण्यापूर्वी तंत्रज्ञाची नोंद तपासा, म्हणजे प्रत्येक भेटीची खात्री राहील.'
    },
    {
        id: 'f13',
        en: 'Why this matters: Put the next payment or onboarding call on the calendar so the team never misses a customer follow-up.',
        hi: 'यह क्यों ज़रूरी है: अगली भुगतान या ऑनबोर्डिंग कॉल तय करें ताकि कोई भी फ़ॉलो-अप न छूटे।',
        mr: 'हे का महत्त्वाचे आहे: पुढील देयक किंवा सुरुवातीचा कॉल ठरवा, म्हणजे कोणताही पाठपुरावा सुटणार नाही.'
    },
    {
        id: 'complaints',
        en: 'Why this matters: Keep every customer issue linked with the account so the team can follow it through to closure.',
        hi: 'यह क्यों ज़रूरी है: ग्राहक की समस्या खाते के साथ रखें ताकि टीम उसका पूरा फ़ॉलो-अप कर सके।',
        mr: 'हे का महत्त्वाचे आहे: ग्राहकाची समस्या खात्याशी जोडा, म्हणजे टीम पूर्ण पाठपुरावा करू शकेल.'
    },
    {
        id: 'f06',
        en: 'Why this matters: Capture each enquiry along with its source so the team knows what to discuss and where the lead came from.',
        hi: 'यह क्यों ज़रूरी है: हर पूछताछ और स्रोत दर्ज करें ताकि टीम को पता रहे कि क्या बात करनी है और पूछताछ कहाँ से आई।',
        mr: 'हे का महत्त्वाचे आहे: प्रत्येक चौकशी आणि स्रोत नोंदवा, म्हणजे काय बोलायचे आणि चौकशी कुठून आली हे टीमला कळेल.'
    },
    {
        id: 'f08',
        en: 'Why this matters: Record the next conversation with the lead so any colleague can follow up with context and on time.',
        hi: 'यह क्यों ज़रूरी है: अगली बातचीत दर्ज करें ताकि टीम का कोई भी सदस्य समय पर सही जानकारी से संपर्क कर सके।',
        mr: 'हे का महत्त्वाचे आहे: पुढील संभाषण नोंदवा, म्हणजे सहकाऱ्याला योग्य माहिती घेऊन वेळेत पाठपुरावा करता येईल.'
    },
    {
        id: 'lead-pipeline',
        en: 'Why this matters: See at a glance how many enquiries are waiting for a site survey, report, quotation, or approval.',
        hi: 'यह क्यों ज़रूरी है: एक नज़र में देखें कितनी पूछताछ सर्वे, रिपोर्ट, कोटेशन या मंज़ूरी पर हैं।',
        mr: 'हे का महत्त्वाचे आहे: किती चौकशा सर्व्हे, रिपोर्ट, कोटेशन किंवा मंजुरीच्या टप्प्यावर आहेत ते एका नजरेत पाहा.'
    },
    {
        id: 'f19',
        en: 'Why this matters: A quotation shows the customer the exact scope and visit count before they approve the contract.',
        hi: 'यह क्यों ज़रूरी है: कोटेशन ग्राहक को मंज़ूरी देने से पहले काम का दायरा और विज़िट स्पष्ट दिखाता है।',
        mr: 'हे का महत्त्वाचे आहे: कोटेशन ग्राहकाला मंजुरीपूर्वी कामाची व्याप्ती आणि भेटी स्पष्ट दाखवते.'
    },
    {
        id: 'f20',
        en: 'Why this matters: Keep quote versions and follow-ups together so the office can always track the latest offer.',
        hi: 'यह क्यों ज़रूरी है: कोटेशन के संस्करण और फ़ॉलो-अप साथ रखें ताकि ताज़ा प्रस्ताव हमेशा स्पष्ट रहे।',
        mr: 'हे का महत्त्वाचे आहे: कोटेशनच्या आवृत्त्या आणि पाठपुरावा एकत्र ठेवा, म्हणजे ताजा प्रस्ताव नेहमी स्पष्ट राहील.'
    },
    {
        id: 'renewals',
        en: 'Why this matters: Check renewals before the end date so there is time to continue coverage without a gap in service.',
        hi: 'यह क्यों ज़रूरी है: समाप्ति तारीख से पहले बात करें ताकि सेवा में रुकावट के बिना नवीनीकरण हो सके।',
        mr: 'हे का महत्त्वाचे आहे: सेवेत खंड पडू नये म्हणून मुदत संपण्यापूर्वी नूतनीकरणाबद्दल बोला.'
    },
    {
        id: 'inventory',
        en: 'Why this matters: Track spare parts stock and suppliers so technicians can collect materials before leaving for a visit.',
        hi: 'यह क्यों ज़रूरी है: स्टॉक और सप्लायर दर्ज रखें ताकि तकनीशियन विज़िट से पहले ज़रूरी सामान ले सके।',
        mr: 'हे का महत्त्वाचे आहे: साठा व पुरवठादार नोंदवा, म्हणजे भेटीपूर्वी तंत्रज्ञाला आवश्यक भाग मिळू शकेल.'
    },
    {
        id: 'f15',
        en: 'Why this matters: Review attendance with its recorded location before assigning the next field visit.',
        hi: 'यह क्यों ज़रूरी है: अगली फ़ील्ड विज़िट देने से पहले हाज़िरी और दर्ज स्थान देखें।',
        mr: 'हे का महत्त्वाचे आहे: पुढील भेट देण्यापूर्वी हजेरी व नोंदवलेले ठिकाण पाहा.'
    },
    {
        id: 'integrations',
        en: 'Why this matters: Check which channels can feed new enquiries straight into the CRM automatically.',
        hi: 'यह क्यों ज़रूरी है: देखें कि कौन-से चैनल नई पूछताछ सीधे CRM में अपने आप भेज सकते हैं।',
        mr: 'हे का महत्त्वाचे आहे: कोणत्या माध्यमांतून नवीन चौकशी थेट CRM मध्ये येऊ शकते ते पाहा.'
    }
];

const go = process.argv.includes('--go');
const langs = ['en', 'hi', 'mr'];
const estCredits = text => Math.ceil(Array.from(text).length * 0.5);
const pause = ms => new Promise(r => setTimeout(r, ms));

const pending = [];
for (const lang of langs) {
    for (const item of SUMMARIES) {
        const dest = path.join(OUTPUT, lang, item.id + '.mp3');
        if (fs.existsSync(dest) && fs.statSync(dest).size > 200) continue;
        pending.push({ lang, id: item.id, text: item[lang], dest, credits: estCredits(item[lang]) });
    }
}

console.log(JSON.stringify({
    mode: go ? 'generate' : 'plan',
    totalClips: SUMMARIES.length * langs.length,
    pendingClips: pending.length,
    estimatedCredits: pending.reduce((sum, p) => sum + p.credits, 0),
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
    console.log('QUOTA_BEFORE remaining=' + available);

    let done = 0;
    for (const task of pending) {
        fs.mkdirSync(path.dirname(task.dest), { recursive: true });
        const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`, {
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
        if (!res.ok) {
            throw new Error(`Failed ${task.lang}/${task.id}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
        }
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 200) throw new Error(`Tiny MP3 for ${task.lang}/${task.id}: ${buf.length} bytes`);
        fs.writeFileSync(task.dest, buf);
        done++;
        console.log(`OK [${done}/${pending.length}] summary/${task.lang}/${task.id}.mp3 (${buf.length} bytes)`);
        await pause(200);
    }

    const subAfter = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
        headers: { 'xi-api-key': key },
        signal: AbortSignal.timeout(20000)
    });
    if (subAfter.ok) {
        const qa = await subAfter.json();
        console.log(JSON.stringify({
            generated: done,
            measuredCreditsSpent: qa.character_count - qb.character_count,
            remainingCredits: qa.character_limit - qa.character_count
        }, null, 2));
    }
}

main().catch(err => {
    console.error(err.message);
    process.exitCode = 1;
});
