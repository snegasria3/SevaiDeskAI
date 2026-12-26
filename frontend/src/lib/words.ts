import type { Lang, Status } from "./types";

type Text = Record<Lang, string>;
const t = (en: string, ta: string): Text => ({ en, ta });

export const STATUS_TEXT: Record<Status, Text> = {
  done: t("Ready", "தயார்"),
  missing: t("Needed", "தேவை"),
  fix: t("Needs fixing", "சரிசெய்ய வேண்டும்"),
  question: t("Depends on an answer", "பதிலைப் பொறுத்தது"),
  confirm: t("Confirm yourself", "நீங்கள் உறுதி செய்யவும்"),
  optional: t("Optional", "விருப்பத்திற்குரியது"),
  later: t("Needed later", "பின்னர் தேவை"),
  not_needed: t("Not needed", "தேவையில்லை"),
};

export const ISSUE: Record<string, Text> = {
  type: t("This file type is not accepted.", "இந்தக் கோப்பு வகை ஏற்கப்படாது."),
  too_big: t(
    "The file is larger than the limit.",
    "கோப்பு அளவு வரம்பை விடப் பெரியது.",
  ),
  too_small: t(
    "The file is smaller than the minimum.",
    "கோப்பு குறைந்தபட்ச அளவை விடச் சிறியது.",
  ),
  dimensions: t("The pixel size does not match.", "பிக்சல் அளவு பொருந்தவில்லை."),
  pages: t("Too many pages.", "பக்கங்கள் அதிகம்."),
  quality: t("Check the picture quality.", "படத்தின் தெளிவைச் சரிபார்க்கவும்."),
};

export const QUALITY: Record<string, Text> = {
  low_resolution: t(
    "Low resolution. Scan again if the text is hard to read.",
    "தெளிவுத்திறன் குறைவு. எழுத்து தெரியவில்லை என்றால் மீண்டும் ஸ்கேன் செய்யவும்.",
  ),
  blurry: t(
    "Looks blurry. Scan or photograph it again.",
    "மங்கலாக உள்ளது. மீண்டும் ஸ்கேன் செய்யவும்.",
  ),
  dark: t(
    "Too dark. Use more light.",
    "இருட்டாக உள்ளது. கூடுதல் வெளிச்சத்தில் எடுக்கவும்.",
  ),
  overexposed: t(
    "Too bright. The face may be washed out.",
    "வெளிச்சம் அதிகம். முகம் தெளிவாக இல்லாமல் போகலாம்.",
  ),
};

export const NOTE: Record<string, Text> = {
  cropped: t("Cropped to the required shape.", "தேவையான வடிவில் வெட்டப்பட்டது."),
  straightened: t(
    "Page edges found and straightened.",
    "பக்கத்தின் ஓரங்கள் கண்டறியப்பட்டு நேராக்கப்பட்டது.",
  ),
  brightened: t(
    "Shadows removed and page brightened.",
    "நிழல் நீக்கப்பட்டு வெளிச்சம் கூட்டப்பட்டது.",
  ),
  compressed: t("Made smaller to fit the limit.", "வரம்பிற்குள் சுருக்கப்பட்டது."),
  converted: t(
    "Saved as JPEG. Hidden photo data removed.",
    "JPEG ஆகச் சேமிக்கப்பட்டது. மறைந்த படத் தரவு நீக்கப்பட்டது.",
  ),
  tight: t(
    "This limit is very small for a full page. Check that the text is readable.",
    "முழுப் பக்கத்திற்கு இந்த வரம்பு மிகக் குறைவு. எழுத்து தெளிவாக உள்ளதா எனப் பார்க்கவும்.",
  ),
  unchanged: t("Original PDF, unchanged.", "மூல PDF, மாற்றமில்லை."),
  joined: t("Pages joined into one PDF.", "பக்கங்கள் ஒரே PDF ஆக இணைக்கப்பட்டன."),
  flattened: t(
    "Pages became pictures, so text can no longer be selected.",
    "பக்கங்கள் படமாக மாற்றப்பட்டன; எழுத்தைத் தேர்வு செய்ய இயலாது.",
  ),
  signature_lost: t(
    "The digital signature no longer works in this copy. Keep the original.",
    "இந்த நகலில் டிஜிட்டல் கையொப்பம் செல்லாது. மூலக் கோப்பை வைத்திருக்கவும்.",
  ),
  padded: t(
    "Blank data added to reach the minimum size. The picture is unchanged.",
    "குறைந்தபட்ச அளவுக்கு வெற்றுத் தரவு சேர்க்கப்பட்டது. படம் மாறவில்லை.",
  ),
  strip_empty: t(
    "Add the name and photo date.",
    "பெயரையும் படம் எடுத்த தேதியையும் சேர்க்கவும்.",
  ),
};

export const ERROR: Record<string, Text> = {
  type: t(
    "Use a photo (JPG, PNG, WebP) or a PDF file.",
    "போட்டோ (JPG, PNG, WebP) அல்லது PDF கோப்பைப் பயன்படுத்தவும்.",
  ),
  heic: t(
    "This is an iPhone HEIC photo, which browsers cannot open. Send it again as JPG.",
    "இது iPhone HEIC படம்; உலாவியால் திறக்க முடியாது. JPG ஆக மீண்டும் அனுப்பவும்.",
  ),
  size: t(
    "The file is empty or larger than 25 MB.",
    "கோப்பு காலியாக உள்ளது அல்லது 25 MB-ஐ விடப் பெரியது.",
  ),
  pixels: t(
    "This picture is too large to open safely.",
    "இந்தப் படம் மிகப் பெரியது.",
  ),
  damaged: t(
    "This file cannot be opened. Try saving it again.",
    "இந்தக் கோப்பைத் திறக்க இயலவில்லை. மீண்டும் சேமித்து முயலவும்.",
  ),
  locked: t(
    "This PDF has a password. Remove the password first.",
    "இந்த PDF-க்குக் கடவுச்சொல் உள்ளது. அதை நீக்கிவிட்டு முயலவும்.",
  ),
  impossible: t(
    "This cannot fit the limit and stay readable. Scan it again or send fewer pages.",
    "தெளிவு குறையாமல் இந்த அளவுக்குள் கொண்டுவர இயலவில்லை. மீண்டும் ஸ்கேன் செய்யவும் அல்லது பக்கங்களைக் குறைக்கவும்.",
  ),
  pages: t("This PDF has too many pages.", "இந்த PDF-இல் பக்கங்கள் அதிகம்."),
  network: t(
    "No connection to the server. Check the internet and try again.",
    "சேவையகத்துடன் இணைப்பு இல்லை. இணையத்தைச் சரிபார்த்து மீண்டும் முயலவும்.",
  ),
  identity_number: t(
    "Remove ID, phone or account numbers from the message and try again.",
    "ஆதார், தொலைபேசி, கணக்கு எண்களை நீக்கிவிட்டு மீண்டும் முயலவும்.",
  ),
  ai_off: t(
    "AI is not set up here. Search and all file tools still work.",
    "இங்கு AI அமைக்கப்படவில்லை. தேடலும் கோப்புக் கருவிகளும் வேலை செய்யும்.",
  ),
  ai_locked: t(
    "Enter the access code to use AI.",
    "AI-ஐப் பயன்படுத்த அணுகல் குறியீட்டை உள்ளிடவும்.",
  ),
  ai_budget: t(
    "The AI spending limit is reached. Everything else still works.",
    "AI செலவு வரம்பு முடிந்தது. மற்றவை வேலை செய்யும்.",
  ),
  provider_key: t(
    "Sarvam rejected the API key. Check the server settings.",
    "Sarvam API விசையை ஏற்கவில்லை. சேவையக அமைப்பைச் சரிபார்க்கவும்.",
  ),
  provider_credits: t(
    "The Sarvam account has no credits left.",
    "Sarvam கணக்கில் கிரெடிட் இல்லை.",
  ),
  provider_busy: t(
    "Sarvam is busy. Wait a minute and try again.",
    "Sarvam இப்போது பரபரப்பாக உள்ளது. ஒரு நிமிடம் கழித்து முயலவும்.",
  ),
  provider_timeout: t(
    "Sarvam took too long. Try again or type the details.",
    "Sarvam பதிலளிக்க தாமதமாகிறது. மீண்டும் முயலவும் அல்லது தட்டச்சு செய்யவும்.",
  ),
  provider_unavailable: t(
    "Sarvam could not complete this. Try again or continue by hand.",
    "Sarvam இதை முடிக்க இயலவில்லை. மீண்டும் முயலவும் அல்லது கைமுறையாகத் தொடரவும்.",
  ),
  audio: t(
    "Record between 1 and 25 seconds.",
    "1 முதல் 25 விநாடிகள் வரை பதிவு செய்யவும்.",
  ),
  mic: t(
    "The microphone is blocked. Allow it in the browser, or type instead.",
    "மைக் அனுமதி இல்லை. உலாவியில் அனுமதிக்கவும் அல்லது தட்டச்சு செய்யவும்.",
  ),
  server: t("Something went wrong. Try again.", "பிழை ஏற்பட்டது. மீண்டும் முயலவும்."),
};

export const ROLE: Record<string, Text> = {
  applicant: t("Applicant", "விண்ணப்பதாரர்"),
  father: t("Father", "தந்தை"),
  mother: t("Mother", "தாய்"),
  spouse: t("Husband or wife", "கணவர் / மனைவி"),
  child: t("Child", "பிள்ளை"),
  family_head: t("Family head", "குடும்பத் தலைவர்"),
  earning_member: t("Earning member", "சம்பாதிப்பவர்"),
  land_owner: t("Land owner", "நில உரிமையாளர்"),
  business_owner: t("Business owner", "தொழில் உரிமையாளர்"),
  deceased: t("Person who died", "இறந்தவர்"),
  parent_or_sibling: t("Parent or sibling", "பெற்றோர் / உடன்பிறந்தவர்"),
  parent_or_guardian: t("Parent or guardian", "பெற்றோர் / பாதுகாவலர்"),
  applicant_or_family: t("Applicant or family", "விண்ணப்பதாரர் / குடும்பத்தினர்"),
  other: t("Someone else", "வேறு நபர்"),
};
