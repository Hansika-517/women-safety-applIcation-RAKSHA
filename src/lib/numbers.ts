// Offline copy of the India emergency list (M6b). Must match supabase/seed.sql. Checked 2026-12-08.
export interface EmergencyNumber {
  region_code: string; number: string; label: Record<string, string>; description: Record<string, string>; source_url: string; verified_on: string; sort?: number;
}
export const OFFLINE_NUMBERS: EmergencyNumber[] = [
  { region_code: "IN", number: "112", sort: 1, label: { en: "Emergency (police, fire, ambulance)", kn: "ತುರ್ತು ಸಹಾಯ (ಪೊಲೀಸ್, ಅಗ್ನಿಶಾಮಕ, ಆಂಬುಲೆನ್ಸ್)", hi: "आपातकाल (पुलिस, अग्निशमन, एम्बुलेंस)" },
    description: { en: "Pan-India Emergency Response Support System (ERSS).", kn: "ಭಾರತದಾದ್ಯಂತ ತುರ್ತು ಪ್ರತಿಕ್ರಿಯೆ ವ್ಯವಸ್ಥೆ (ERSS).", hi: "पूरे भारत की आपातकालीन प्रतिक्रिया सहायता प्रणाली (ERSS)।" },
    source_url: "https://www.ncw.gov.in/other-useful-helplines/", verified_on: "2026-12-08" },
  { region_code: "IN", number: "181", sort: 2, label: { en: "Women Helpline", kn: "ಮಹಿಳಾ ಸಹಾಯವಾಣಿ", hi: "महिला हेल्पलाइन" },
    description: { en: "24x7 support and referral for women affected by violence (Ministry of Women and Child Development).", kn: "ಹಿಂಸೆಗೆ ಒಳಗಾದ ಮಹಿಳೆಯರಿಗೆ 24x7 ಬೆಂಬಲ ಮತ್ತು ಮಾರ್ಗದರ್ಶನ.", hi: "हिंसा से प्रभावित महिलाओं के लिए 24x7 सहायता और रेफ़रल।" },
    source_url: "https://www.myscheme.gov.in/schemes/whl-181", verified_on: "2026-12-08" },
  { region_code: "IN", number: "1930", sort: 3, label: { en: "Cyber crime helpline", kn: "ಸೈಬರ್ ಅಪರಾಧ ಸಹಾಯವಾಣಿ", hi: "साइबर अपराध हेल्पलाइन" },
    description: { en: "Report online financial fraud quickly. Complaints can also be filed at cybercrime.gov.in.", kn: "ಆನ್‌ಲೈನ್ ಹಣಕಾಸು ವಂಚನೆಯನ್ನು ತಕ್ಷಣ ವರದಿ ಮಾಡಿ. cybercrime.gov.in ನಲ್ಲೂ ದೂರು ನೀಡಬಹುದು.", hi: "ऑनलाइन वित्तीय धोखाधड़ी की तुरंत रिपोर्ट करें। cybercrime.gov.in पर भी शिकायत दर्ज की जा सकती है।" },
    source_url: "https://www.ncw.gov.in/other-useful-helplines/", verified_on: "2026-12-08" },
  { region_code: "IN", number: "1098", sort: 4, label: { en: "Child helpline", kn: "ಮಕ್ಕಳ ಸಹಾಯವಾಣಿ", hi: "चाइल्ड हेल्पलाइन" },
    description: { en: "Free 24x7 service for children who need care and protection.", kn: "ಆರೈಕೆ ಮತ್ತು ರಕ್ಷಣೆ ಬೇಕಿರುವ ಮಕ್ಕಳಿಗೆ ಉಚಿತ 24x7 ಸೇವೆ.", hi: "देखभाल और सुरक्षा की ज़रूरत वाले बच्चों के लिए निःशुल्क 24x7 सेवा।" },
    source_url: "https://www.ncw.gov.in/other-useful-helplines/", verified_on: "2026-12-08" },
];
