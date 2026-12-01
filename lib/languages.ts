// Languages for Northern Ghana.
// - mt: Khaya can make a first machine translation (Dagbani, Gurune, Kusaal, Twi). Native speakers then check it.
// - tts: Khaya can read the text aloud, which matters for people who do not read.
// - Languages without machine translation (Mampruli, Dagaare, Gonja, Kasem, Likpakpaanl) are translated by native
//   speakers on the /review page. They appear in the customer's language menu once enough of the app is translated.

export interface Language {
  code: string;
  name: string; // English name
  native: string; // name in the language itself
  mt?: string; // Khaya translation pair
  tts?: string; // Khaya speech language code
}

export const LANGUAGES: Language[] = [
  { code: "en", name: "English", native: "English", tts: "eng" },
  { code: "dag", name: "Dagbani", native: "Dagbanli", mt: "en-dag", tts: "dag" },
  { code: "gur", name: "Gurune (Frafra)", native: "Gurenɛ", mt: "en-gur", tts: "gur" },
  { code: "kus", name: "Kusaal", native: "Kusaal", mt: "en-kus", tts: "kus" },
  { code: "maw", name: "Mampruli", native: "Mampruli", tts: "maw" },
  { code: "dga", name: "Dagaare", native: "Dagaare", tts: "dga" },
  { code: "gjn", name: "Gonja", native: "Gonja", tts: "gjn" },
  { code: "xsm", name: "Kasem", native: "Kasɩm", tts: "xsm" },
  { code: "xon", name: "Likpakpaanl (Konkomba)", native: "Likpakpaanl", tts: "xon" },
  { code: "twi", name: "Twi", native: "Twi", mt: "en-tw", tts: "twi" },
];

// A language shows in the customer menu once this share of the app has text in it.
export const SHOW_AT = 0.6;

export const getLanguage = (code: string) => LANGUAGES.find((l) => l.code === code);

export type TrStatus = "machine" | "checked";
export interface TrEntry {
  text: string;
  status: TrStatus;
  at?: string;
}
