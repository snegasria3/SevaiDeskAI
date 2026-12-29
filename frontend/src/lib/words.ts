import type { Both as Text } from "./lang";
import type { Status } from "./types";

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

export const FIELD = {
  name: t("Name", "பெயர்"),
  date_of_birth: t("Date of birth", "பிறந்த தேதி"),
  father_name: t("Father's name", "தந்தை பெயர்"),
};

export const SIDE = {
  front: t("front", "முன்பக்கம்"),
  back: t("back", "பின்பக்கம்"),
  both: t("front and back", "முன், பின் பக்கங்கள்"),
};

export const KIND: Record<string, Text> = {
  photo: t("Photo", "புகைப்படம்"),
  signature: t("Signature", "கையொப்பம்"),
  aadhaar: t("Aadhaar", "ஆதார்"),
  pan: t("PAN card", "பான் அட்டை"),
  voter_id: t("Voter ID", "வாக்காளர் அட்டை"),
  ration_card: t("Ration card", "குடும்ப அட்டை"),
  driving_licence: t("Driving licence", "ஓட்டுநர் உரிமம்"),
  passport: t("Passport", "பாஸ்போர்ட்"),
  salary_certificate: t("Salary certificate", "சம்பளச் சான்றிதழ்"),
  income_certificate: t("Income certificate", "வருமானச் சான்றிதழ்"),
  community_certificate: t("Community certificate", "சாதிச் சான்றிதழ்"),
  nativity_certificate: t("Nativity certificate", "பிறப்பிடச் சான்றிதழ்"),
  birth_certificate: t("Birth certificate", "பிறப்புச் சான்றிதழ்"),
  death_certificate: t("Death certificate", "இறப்புச் சான்றிதழ்"),
  mark_sheet: t("Mark sheet", "மதிப்பெண் சான்றிதழ்"),
  transfer_certificate: t("Transfer certificate", "மாற்றுச் சான்றிதழ்"),
  bank_passbook: t("Bank passbook", "வங்கிக் கணக்குப் புத்தகம்"),
  address_proof: t("Address proof", "முகவரிச் சான்று"),
  land_record: t("Land record", "நில ஆவணம்"),
  declaration: t("Declaration", "உறுதிமொழி"),
  consent_letter: t("Consent letter", "ஒப்புதல் கடிதம்"),
  police_report: t("Police report", "காவல்துறை அறிக்கை"),
  medical_certificate: t("Medical certificate", "மருத்துவச் சான்றிதழ்"),
  bill: t("Bill", "ரசீது"),
  other: t("Other paper", "மற்ற ஆவணம்"),
};

/** What each agent tool did, for the step list. */
export const TOOL: Record<string, Text> = {
  find_service: t("Searched the services", "சேவைகளில் தேடியது"),
  check_readiness: t("Checked what is ready", "எது தயார் என்று பார்த்தது"),
  search_rules: t(
    "Searched the official rules",
    "அதிகாரப்பூர்வ விதிகளில் தேடியது",
  ),
  check_reply: t("Corrected its answer", "தன் பதிலைத் திருத்தியது"),
  read_documents: t("Read a paper", "ஆவணத்தைப் படித்தது"),
  review_mismatches: t("Compared names and dates", "பெயர், தேதிகளை ஒப்பிட்டது"),
  prepare_file: t("Prepared a file", "கோப்பைத் தயாரித்தது"),
  build_package: t("Put the package together", "தொகுப்பை உருவாக்கியது"),
  hand_to_portal: t(
    "Made the customer ready for form filling",
    "படிவம் நிரப்ப வாடிக்கையாளரைத் தயார் செய்தது",
  ),
  customer_note: t(
    "Wrote a note for the customer",
    "வாடிக்கையாளருக்குக் குறிப்பு எழுதியது",
  ),
  official_info: t(
    "Looked up the official fee list",
    "அதிகாரப்பூர்வ கட்டணப் பட்டியலைப் பார்த்தது",
  ),
  read_official: t(
    "Read the official websites",
    "அதிகாரப்பூர்வ இணையதளங்களைப் படித்தது",
  ),
  open_tool: t("Started a job", "வேலையைத் தொடங்கியது"),
  show_applications: t("Opened your register", "உங்கள் பதிவேட்டைத் திறந்தது"),
  clear_workspace: t(
    "Offered to end this application",
    "விண்ணப்பத்தை முடிக்கக் கேட்டது",
  ),
  unknown: t("Tried an unknown step", "தெரியாத படியை முயன்றது"),
};

/** The same steps while they happen. */
export const DOING: Record<string, Text> = {
  find_service: t("Searching the services", "சேவைகளில் தேடுகிறேன்"),
  search_rules: t(
    "Reading the official rules",
    "அதிகாரப்பூர்வ விதிகளைப் பார்க்கிறேன்",
  ),
  official_info: t("Reading the official fee list", "கட்டணப் பட்டியலைப் பார்க்கிறேன்"),
  read_official: t(
    "Reading the official websites now",
    "அதிகாரப்பூர்வ இணையதளங்களை இப்போது படிக்கிறேன்",
  ),
  read_documents: t("Reading the papers", "ஆவணங்களைப் படிக்கிறேன்"),
  review_mismatches: t(
    "Comparing names and dates",
    "பெயர், தேதிகளை ஒப்பிடுகிறேன்",
  ),
  prepare_file: t("Preparing the files", "கோப்புகளைத் தயாரிக்கிறேன்"),
  customer_note: t("Writing the note", "குறிப்பு எழுதுகிறேன்"),
  check_reply: t("Checking the answer", "பதிலைச் சரிபார்க்கிறேன்"),
};

export const LANGUAGE: Record<string, Text> = {
  hi: t("Hindi", "இந்தி"),
  te: t("Telugu", "தெலுங்கு"),
  kn: t("Kannada", "கன்னடம்"),
  ml: t("Malayalam", "மலையாளம்"),
  bn: t("Bengali", "வங்காளம்"),
  mr: t("Marathi", "மராத்தி"),
  gu: t("Gujarati", "குஜராத்தி"),
  ur: t("Urdu", "உருது"),
  ta: t("Tamil", "தமிழ்"),
  en: t("English", "ஆங்கிலம்"),
};

export const NOTE: Record<string, Text> = {
  cropped: t("Cropped to the required shape.", "தேவையான வடிவில் வெட்டப்பட்டது."),
  straightened: t(
    "Page edges found and straightened.",
    "பக்கத்தின் ஓரங்கள் கண்டறியப்பட்டு நேராக்கப்பட்டது.",
  ),
  both_sides: t(
    "Front and back kept together on one page.",
    "முன்பக்கமும் பின்பக்கமும் ஒரே பக்கத்தில் வைக்கப்பட்டன.",
  ),
  turned: t("Turned the right way up.", "நேராகத் திருப்பப்பட்டது."),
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
  check_edges: t(
    "Look at the hair and shoulders before you use it.",
    "பயன்படுத்தும் முன் முடி, தோள் ஓரங்களைப் பார்க்கவும்.",
  ),
  not_plain: t(
    "The wall is not plain, so parts of it may stay. Take the photo again before a plain wall.",
    "சுவர் ஒரே நிறமாக இல்லை; சில பகுதிகள் மீதமிருக்கலாம். ஒரே நிறச் சுவரின் முன் மீண்டும் எடுக்கவும்.",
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
  case_limit: t(
    "This case reached its AI spending limit. Raise it in Settings to go on.",
    "இந்தப் பணிக்கான AI செலவு வரம்பு முடிந்தது. தொடர, அமைப்புகளில் வரம்பை உயர்த்தவும்.",
  ),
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
    "AI is off. Add your Sarvam API key in Settings.",
    "AI நிறுத்தத்தில் உள்ளது. அமைப்புகளில் உங்கள் Sarvam API விசையைச் சேர்க்கவும்.",
  ),
  ai_budget: t(
    "The AI spending limit is reached. Everything else still works.",
    "AI செலவு வரம்பு முடிந்தது. மற்றவை வேலை செய்யும்.",
  ),
  provider_key: t(
    "Sarvam rejected the API key. Check it in Settings.",
    "Sarvam API விசையை ஏற்கவில்லை. அமைப்புகளில் சரிபார்க்கவும்.",
  ),
  provider_credits: t(
    "The Sarvam account has no credits left.",
    "Sarvam கணக்கில் கிரெடிட் இல்லை.",
  ),
  call_key: t(
    "The calling agent did not accept its key. Check it in Settings.",
    "அழைப்பு முகவர் விசையை ஏற்கவில்லை. அமைப்புகளில் சரிபார்க்கவும்.",
  ),
  call_setup: t(
    "The calling agent refused this call. Check its ID, version and number in Settings.",
    "அழைப்பு முகவர் இந்த அழைப்பை ஏற்கவில்லை. அமைப்புகளில் ID, பதிப்பு, எண்ணைச் சரிபார்க்கவும்.",
  ),
  call_hours: t(
    "Customers are called between 9 am and 9 pm only.",
    "காலை 9 முதல் இரவு 9 வரை மட்டுமே வாடிக்கையாளர்களை அழைக்க முடியும்.",
  ),
  call_failed: t(
    "The call could not be placed. Try again or use your phone.",
    "அழைக்க இயலவில்லை. மீண்டும் முயலவும் அல்லது உங்கள் போனில் அழைக்கவும்.",
  ),
  provider_busy: t(
    "Sarvam is busy. Wait a minute and try again.",
    "Sarvam இப்போது பரபரப்பாக உள்ளது. ஒரு நிமிடம் கழித்து முயலவும்.",
  ),
  provider_timeout: t(
    "Sarvam took too long. Try again or type the details.",
    "Sarvam பதிலளிக்க தாமதமாகிறது. மீண்டும் முயலவும் அல்லது தட்டச்சு செய்யவும்.",
  ),
  provider_unread: t(
    "I could not read this paper. Add it again, or take a clearer photo.",
    "இந்த ஆவணத்தைப் படிக்க இயலவில்லை. மீண்டும் சேர்க்கவும், அல்லது தெளிவாகப் படம் எடுக்கவும்.",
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
  phone: t(
    "Write your ten-digit mobile number, or leave it empty.",
    "பத்து இலக்கக் கைபேசி எண்ணை எழுதவும், அல்லது காலியாக விடவும்.",
  ),
  signed_out: t("Please sign in again.", "மீண்டும் உள்நுழையவும்."),
  bad_login: t(
    "The email or password is not right.",
    "மின்னஞ்சல் அல்லது கடவுச்சொல் சரியில்லை.",
  ),
  confirm_email: t(
    "Open the link in our email first, then sign in.",
    "முதலில் மின்னஞ்சலில் உள்ள இணைப்பைத் திறந்து, பிறகு உள்நுழையவும்.",
  ),
  have_account: t(
    "This email already has an account. Sign in instead.",
    "இந்த மின்னஞ்சலுக்கு ஏற்கனவே கணக்கு உள்ளது. உள்நுழையவும்.",
  ),
  weak_password: t(
    "Use at least 10 characters that are hard to guess.",
    "எளிதில் ஊகிக்க முடியாத 10 எழுத்துகளாவது தேவை.",
  ),
  bad_email: t("Check the email address.", "மின்னஞ்சல் முகவரியைச் சரிபார்க்கவும்."),
  invalid: t("Check what you typed.", "உள்ளிட்டதைச் சரிபார்க்கவும்."),
  refused: t(
    "That was not accepted. Try again.",
    "ஏற்கப்படவில்லை. மீண்டும் முயலவும்.",
  ),
  slow_down: t(
    "Too many tries. Wait 15 minutes.",
    "பல முறை முயன்றுவிட்டீர்கள். 15 நிமிடங்கள் காத்திருக்கவும்.",
  ),
  signup_closed: t("New accounts are closed.", "புதிய கணக்குகள் நிறுத்தப்பட்டுள்ளன."),
  google: t(
    "Google sign-in did not finish. Try again.",
    "Google உள்நுழைவு முடியவில்லை. மீண்டும் முயலவும்.",
  ),
  accounts_down: t(
    "Accounts cannot be reached now. Try again soon.",
    "கணக்குச் சேவையை இப்போது அணுக இயலவில்லை. சிறிது நேரத்தில் முயலவும்.",
  ),
  accounts_setup: t(
    "Account setup is not finished. Run supabase/schema.sql.",
    "கணக்கு அமைப்பு முடியவில்லை. supabase/schema.sql-ஐ இயக்கவும்.",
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
