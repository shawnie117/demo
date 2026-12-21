/* These chapters have on-screen guidance while recorded narration is pending. */
window.MIB_EXTRA_TOPICS = [
    {
        id: 'customer-dashboard', readAlong: true,
        module: {key:'dashboard', label:'Dashboard'},
        url:'vendor/dashboard', selector:'.pending-services-reminder',
        title:{en:'Customer activity on the dashboard',hi:'डैशबोर्ड पर ग्राहक की गतिविधि',mr:'डॅशबोर्डवरील ग्राहकाची कामे'},
        text:{en:'1. Pending Services shows the first visit.\n2. Payment Defaulter tracks unpaid balances.\n3. Open Tickets tracks jobs assigned to technicians.',hi:'1. Pending Services में पहली विज़िट देखें।\n2. Payment Defaulter में बकाया देखें।\n3. Open Tickets में सौंपे गए काम देखें।',mr:'१. Pending Services मध्ये पहिली भेट पाहा.\n२. Payment Defaulter मध्ये थकबाकी पाहा.\n३. Open Tickets मध्ये दिलेली कामे पाहा.'},
        cue:[{id:'pending-payments',kind:'focus',selector:'.payment-defaulter-reminder'}]
    },
    {
        id:'complaints', readAlong:true,
        module:{key:'complaints',label:'Complaints'}, url:'vendor/customers/add_complaint', selector:'.page-content form',
        title:{en:'Add a customer complaint',hi:'ग्राहक की शिकायत जोड़ें',mr:'ग्राहकाची तक्रार नोंदवा'},
        text:{en:'1. Select the customer.\n2. Record the complaint and its priority.\n3. The Customer Master Report is where the office reviews the customer’s complaints and tickets.',hi:'1. ग्राहक चुनें।\n2. शिकायत और प्राथमिकता लिखें।\n3. Customer Master Report में शिकायतें और टिकट देखें।',mr:'१. ग्राहक निवडा.\n२. तक्रार आणि प्राधान्य नोंदवा.\n३. Customer Master Report मध्ये तक्रारी आणि तिकिटे पाहा.'}
    },
    {
        id:'lead-pipeline', readAlong:true,
        module:{key:'leads',label:'Leads'}, url:'vendor/leads/pipeline', selector:'.pl-board-wrap',
        title:{en:'Lead Pipeline',hi:'लीड पाइपलाइन',mr:'लीड पाइपलाइन'},
        text:{
            en:'1. Track every enquiry visually from first visit to final approval.\n2. Drag or update a lead as it moves across stages.\n3. Open Pipeline Stages (Masters) to tailor stage names for your team.',
            hi:'1. हर पूछताछ को पहली विज़िट से मंज़ूरी तक एक बोर्ड पर देखें।\n2. चरण बदलने के लिए लीड को अगले कॉलम में ले जाएँ।\n3. Masters → Pipeline Stages से अपने व्यवसाय के चरण बदलें।',
            mr:'१. प्रत्येक चौकशी पहिल्या भेटीपासून मंजुरीपर्यंत एकाच बोर्डवर पाहा.\n२. टप्पा बदलण्यासाठी लीड पुढील कॉलममध्ये हलवा.\n३. Masters → Pipeline Stages मधून व्यवसायानुसार टप्पे बदला.'
        }
    },
    {
        id:'integrations', readAlong:true,
        module:{key:'integrations',label:'Integrations'}, url:'vendor/admin/integrations', selector:'.page-content',
        title:{en:'Find integrations & setup steps',hi:'इंटीग्रेशन और सेटअप चरण',mr:'इंटिग्रेशन आणि सेटअप टप्पे'},
        text:{
            en:'1. Open Admin → Integrations.\n2. Choose the channel you want (IndiaMART, Meta/Facebook, Email, etc.).\n3. Click Configure on that card and enter the required API or account details.\n4. Save and test the connection so new enquiries enter Leads automatically.',
            hi:'1. Admin → Integrations खोलें।\n2. अपनी सेवा चुनें (IndiaMART, Meta/Facebook, Email आदि)।\n3. उस कार्ड पर Configure दबाकर ज़रूरी विवरण भरें।\n4. सेव करके कनेक्शन जाँचें ताकि नई पूछताछ अपने आप Leads में आए।',
            mr:'१. Admin → Integrations उघडा.\n२. हवी ती सेवा निवडा (IndiaMART, Meta/Facebook, Email इ.).\n३. त्या कार्डवर Configure क्लिक करून आवश्यक तपशील भरा.\n४. सेव्ह करून कनेक्शन तपासा, म्हणजे नवीन चौकशी थेट Leads मध्ये येईल.'
        }
    },
    {
        id: 'renewals', readAlong: true,
        module: { key: 'dashboard', label: 'Dashboard' },
        url: 'vendor/dashboard', selector: '.amc-renewal-reminder',
        title: { en: 'AMC renewal reminders', hi: 'AMC नवीनीकरण की याद', mr: 'AMC नूतनीकरणाची आठवण' },
        text: {
            en: 'Start here when checking renewals. Find the sample 15-day pest control contract in AMC Renewal. Check the customer and end date, then follow up before their coverage ends. Choose See All Records to review other upcoming renewals.',
            hi: 'नवीनीकरण देखने के लिए यहाँ से शुरू करें। AMC Renewal में 15 दिन का नमूना पेस्ट कंट्रोल अनुबंध देखें। ग्राहक और समाप्ति की तारीख जाँचें, फिर समय रहते उनसे संपर्क करें। बाकी नवीनीकरण के लिए See All Records चुनें।',
            mr: 'नूतनीकरण तपासण्यासाठी इथून सुरुवात करा. AMC Renewal मध्ये १५ दिवसांचा नमुना कीड नियंत्रण करार पाहा. ग्राहक आणि शेवटची तारीख तपासा व मुदत संपण्याआधी संपर्क करा. इतर नूतनीकरणांसाठी See All Records निवडा.'
        }
    },
    {
        id: 'inventory', readAlong: true,
        module: { key: 'inventory', label: 'Inventory' },
        url: 'vendor/inventory/add_item', selector: '#add_edit_item',
        title: { en: 'Inventory · Add a stock item', hi: 'इन्वेंटरी · नया स्टॉक आइटम', mr: 'इन्व्हेंटरी · नवीन साठा वस्तू' },
        text: {
            en: 'Let’s add a rodent monitoring trap. The demo fills the name, description, prices and starting quantity. Choose Take control, review the sample details and select a supplier. After you save, the item appears in the Item Report.',
            hi: 'एक रोडेंट मॉनिटरिंग ट्रैप जोड़ें। डेमो नाम, विवरण, कीमत और शुरुआती मात्रा भरेगा। Take control चुनकर नमूना जानकारी जाँचें और सप्लायर चुनें। सेव करने पर आइटम Item Report में दिखेगा।',
            mr: 'उंदरांच्या हालचाली तपासण्याचा सापळा जोडा. डेमो नाव, वर्णन, किंमत आणि सुरुवातीचे प्रमाण भरेल. Take control निवडा, नमुना तपशील तपासा आणि पुरवठादार निवडा. सेव्ह केल्यावर वस्तू Item Report मध्ये दिसेल.'
        },
        cue: [
            { id: 'stock-name', kind: 'type', selector: '#p_name', value: 'Rodent monitoring trap' },
            { id: 'stock-description', kind: 'type', selector: '#p_desc', value: 'Reusable trap for pest control visits' },
            { id: 'stock-code', kind: 'type', selector: '#p_code', value: 'RMT15' },
            { id: 'stock-cost', kind: 'type', selector: '#p_price', value: '250' },
            { id: 'stock-price', kind: 'type', selector: '#p_price2', value: '350' },
            { id: 'stock-gst', kind: 'type', selector: '#p_gst', value: '18' },
            { id: 'stock-number', kind: 'type', selector: '#p_no', value: '1' },
            { id: 'stock-qty', kind: 'type', selector: '#p_quantity', value: '12' },
            { id: 'stock-unit', kind: 'select', selector: '#p_unit', value: 'Nos' },
            { id: 'stock-pack', kind: 'type', selector: '#p_itempack', value: '1' }
        ]
    }
];
