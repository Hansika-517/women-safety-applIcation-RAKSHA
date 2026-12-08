-- RAKSHA seed data. Safe to run on every environment.
-- Emergency numbers: checked on 2026-12-08 against the National Commission for Women's helpline list
-- and the india.gov.in helpline directory. Re-check on 112.gov.in, wcd.gov.in and cybercrime.gov.in before launch.

insert into public.emergency_numbers(region_code, number, label, description, sort, source_url, verified_on) values
('IN', '112', '{"en":"Emergency (police, fire, ambulance)","kn":"ತುರ್ತು ಸಹಾಯ (ಪೊಲೀಸ್, ಅಗ್ನಿಶಾಮಕ, ಆಂಬುಲೆನ್ಸ್)","hi":"आपातकाल (पुलिस, अग्निशमन, एम्बुलेंस)"}',
 '{"en":"Pan-India Emergency Response Support System (ERSS).","kn":"ಭಾರತದಾದ್ಯಂತ ತುರ್ತು ಪ್ರತಿಕ್ರಿಯೆ ವ್ಯವಸ್ಥೆ (ERSS).","hi":"पूरे भारत की आपातकालीन प्रतिक्रिया सहायता प्रणाली (ERSS)।"}',
 1, 'https://www.ncw.gov.in/other-useful-helplines/', '2026-12-08'),
('IN', '181', '{"en":"Women Helpline","kn":"ಮಹಿಳಾ ಸಹಾಯವಾಣಿ","hi":"महिला हेल्पलाइन"}',
 '{"en":"24x7 support and referral for women affected by violence (Ministry of Women and Child Development).","kn":"ಹಿಂಸೆಗೆ ಒಳಗಾದ ಮಹಿಳೆಯರಿಗೆ 24x7 ಬೆಂಬಲ ಮತ್ತು ಮಾರ್ಗದರ್ಶನ.","hi":"हिंसा से प्रभावित महिलाओं के लिए 24x7 सहायता और रेफ़रल।"}',
 2, 'https://www.myscheme.gov.in/schemes/whl-181', '2026-12-08'),
('IN', '1930', '{"en":"Cyber crime helpline","kn":"ಸೈಬರ್ ಅಪರಾಧ ಸಹಾಯವಾಣಿ","hi":"साइबर अपराध हेल्पलाइन"}',
 '{"en":"Report online financial fraud quickly. Complaints can also be filed at cybercrime.gov.in.","kn":"ಆನ್‌ಲೈನ್ ಹಣಕಾಸು ವಂಚನೆಯನ್ನು ತಕ್ಷಣ ವರದಿ ಮಾಡಿ. cybercrime.gov.in ನಲ್ಲೂ ದೂರು ನೀಡಬಹುದು.","hi":"ऑनलाइन वित्तीय धोखाधड़ी की तुरंत रिपोर्ट करें। cybercrime.gov.in पर भी शिकायत दर्ज की जा सकती है।"}',
 3, 'https://www.ncw.gov.in/other-useful-helplines/', '2026-12-08'),
('IN', '1098', '{"en":"Child helpline","kn":"ಮಕ್ಕಳ ಸಹಾಯವಾಣಿ","hi":"चाइल्ड हेल्पलाइन"}',
 '{"en":"Free 24x7 service for children who need care and protection.","kn":"ಆರೈಕೆ ಮತ್ತು ರಕ್ಷಣೆ ಬೇಕಿರುವ ಮಕ್ಕಳಿಗೆ ಉಚಿತ 24x7 ಸೇವೆ.","hi":"देखभाल और सुरक्षा की ज़रूरत वाले बच्चों के लिए निःशुल्क 24x7 सेवा।"}',
 4, 'https://www.ncw.gov.in/other-useful-helplines/', '2026-12-08')
on conflict (region_code, number) do update set label = excluded.label, description = excluded.description,
  source_url = excluded.source_url, verified_on = excluded.verified_on, sort = excluded.sort;

insert into public.message_templates(user_id, key, body) values
(null, 'call_me', '{"en":"Please call me now.","kn":"ದಯವಿಟ್ಟು ಈಗ ನನಗೆ ಕರೆ ಮಾಡಿ.","hi":"कृपया मुझे अभी कॉल करें।"}'),
(null, 'come_get_me', '{"en":"Please come and get me.","kn":"ದಯವಿಟ್ಟು ಬಂದು ನನ್ನನ್ನು ಕರೆದುಕೊಂಡು ಹೋಗಿ.","hi":"कृपया आकर मुझे ले जाइए।"}'),
(null, 'feel_unsafe', '{"en":"I feel unsafe. Please stay in touch with me.","kn":"ನನಗೆ ಅಸುರಕ್ಷಿತ ಅನಿಸುತ್ತಿದೆ. ದಯವಿಟ್ಟು ನನ್ನೊಂದಿಗೆ ಸಂಪರ್ಕದಲ್ಲಿರಿ.","hi":"मुझे असुरक्षित महसूस हो रहा है। कृपया मुझसे संपर्क में रहें।"}'),
(null, 'reached', '{"en":"I have reached safely.","kn":"ನಾನು ಸುರಕ್ಷಿತವಾಗಿ ತಲುಪಿದ್ದೇನೆ.","hi":"मैं सुरक्षित पहुँच गई हूँ।"}')
on conflict do nothing;

insert into public.articles(slug, lang, title, summary, body_md, source_url, reviewed_on) values
('emergency-numbers', 'en', 'Emergency numbers in India',
 'Which number to call, and what to say when you do.',
 E'## Which number\n\n- **112**: police, fire and ambulance anywhere in India. Works from any phone.\n- **181**: Women Helpline, for support, counselling and referral when you face violence at home or outside.\n- **1930**: cyber crime and online financial fraud. Report fraud quickly; complaints can also be filed at cybercrime.gov.in.\n- **1098**: child helpline, if a child needs care or protection.\n\n## What to say\n\n1. Where you are: a landmark, road name or the name of a shop near you.\n2. What is happening, in one sentence.\n3. Whether anyone is hurt.\n4. Your name and the number you are calling from.\n\nStay on the line if you can. If you cannot speak, keep the line open so the operator can hear.\n\nRAKSHA does not call these numbers for you. Tapping a number opens your phone''s dialer; you place the call.',
 'https://www.ncw.gov.in/other-useful-helplines/', '2026-12-08'),
('cyber-safety', 'en', 'Staying safe online',
 'Short steps against harassment, impersonation and fraud.',
 E'## Protect your accounts\n\n- Turn on two-step verification for email, WhatsApp and social media.\n- Never share a one-time password (OTP), even with someone who says they are from a bank or the police.\n\n## If someone harasses or impersonates you\n\n- Take screenshots that show the profile name, the message and the date.\n- Block and report the account on the platform.\n- Report at **cybercrime.gov.in**, which has a category for crimes against women.\n\n## If you lost money to fraud\n\nCall **1930** as soon as possible. Speed matters for stopping a transfer.',
 'https://cybercrime.gov.in/', '2026-12-08'),
('bystander-help', 'en', 'Helping someone who is being harassed',
 'Five safe ways to step in without putting yourself at risk.',
 E'You do not have to confront anyone to help. Choose what is safe for you:\n\n1. **Distract**: interrupt calmly. Ask the person the time or for directions.\n2. **Delegate**: get help from a guard, conductor, shopkeeper or call 112.\n3. **Document**: if someone is already helping and it is safe, note details. Give any recording to the person who was harassed; do not post it.\n4. **Delay**: afterwards, check in. Ask "Are you okay? Can I stay with you?"\n5. **Direct**: if it is safe, say clearly "That is not okay. Leave her alone." Then step back.\n\nYour safety comes first. Never follow or physically confront an aggressor.',
 'https://righttobe.org/guides/bystander-intervention-training/', '2026-12-08'),
('your-rights', 'en', 'Reporting to the police: your rights',
 'Basic rights when you report an offence. Not legal advice.',
 E'This is general information, not legal advice.\n\n- **Zero FIR**: under the Bharatiya Nagarik Suraksha Sanhita, 2023 (Section 173), information about a cognizable offence can be given at **any police station**, regardless of where it happened. The station must record it and transfer it.\n- You are entitled to a **free copy** of the FIR.\n- Information can also be given electronically (e-FIR) where the state provides it; you must sign it within three days.\n- For free legal aid, contact your District Legal Services Authority or call the national helpline **15100**.\n\nIf you are unsure, call **181** (Women Helpline) for guidance.',
 'https://www.mha.gov.in/en/commoncontent/new-criminal-laws', '2026-12-08')
on conflict (slug, lang) do update set title = excluded.title, summary = excluded.summary, body_md = excluded.body_md,
  source_url = excluded.source_url, reviewed_on = excluded.reviewed_on;
