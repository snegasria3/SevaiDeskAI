import { Check, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { CentreFields, goodPhone } from "../components/CentreFields";
import { Info } from "../components/Info";
import { LanguageMenu } from "../components/LanguageMenu";
import { ThemeButton } from "../components/ThemeButton";
import { Demo } from "../components/Demo";
import { api } from "../lib/api";
import { mobileOf } from "../lib/calls";
import { errorCode } from "../lib/case";
import { go, useRoute } from "../lib/router";
import { accounts, createAccount, signIn, type Account } from "../lib/vault";
import { ERROR } from "../lib/words";
import { useWorkspace } from "../lib/workspace";
import { Brand } from "./Landing";
import { inLang } from "../lib/lang";

/** The only way in. The rest of the app is not drawn until somebody is signed in. */
export function SignIn() {
  const { L, door, openDoor } = useWorkspace();
  return (
    <div className="gate">
      <header className="gate-top">
        <Brand />
        <ThemeButton />
        <LanguageMenu />
      </header>
      <main className="signin">
        {door === "loading" ? (
          <p role="status">{L("One moment…", "ஒரு நிமிடம்…")}</p>
        ) : door === "down" ? (
          <>
            <h1>{L("Cannot connect", "இணைக்க இயலவில்லை")}</h1>
            <button className="btn main" onClick={() => void openDoor()}>
              {L("Try again", "மீண்டும் முயல்க")}
            </button>
          </>
        ) : door === "cloud" ? (
          <CloudForm />
        ) : (
          <DeviceForm />
        )}
      </main>
      <Promise />
      <p className="foot">
        {L("Not a government website.", "இது அரசு இணையதளம் அல்ல.")}
      </p>
    </div>
  );
}

/** What waits behind the door, beside the form on a wide screen. */
function Promise() {
  const { L } = useWorkspace();
  const lines = [
    L(
      "Questions first, then the papers and the cost",
      "முதலில் கேள்விகள், பிறகு ஆவணங்களும் கட்டணமும்",
    ),
    L(
      "Papers read, photos and signatures cut to size",
      "ஆவணங்களைப் படிக்கும், புகைப்படம், கையொப்பத்தை அளவாக வெட்டும்",
    ),
    L(
      "The portal filled in, with OTP and payment left to you",
      "போர்ட்டல் நிரப்பப்படும், OTP-யும் கட்டணமும் உங்களிடம்",
    ),
    L(
      "Customers encrypted on this computer only",
      "வாடிக்கையாளர் விவரம் இந்தக் கணினியில் மட்டும், மறையாக்கத்துடன்",
    ),
  ];
  return (
    <aside className="gate-side">
      <h2>
        {L("Your counter in one workspace", "உங்கள் கவுண்டர் ஒரே பணியிடத்தில்")}
      </h2>
      <Demo still />
      <ul>
        {lines.map((text) => (
          <li key={text}>
            <Check aria-hidden size={17} />
            {text}
          </li>
        ))}
      </ul>
    </aside>
  );
}

const NOBODY = { name: "", centre: "", phone: "", state: "TN" };
type Person = typeof NOBODY;

function PersonFields({
  person,
  set,
}: {
  person: Person;
  set: (part: Partial<Person>) => void;
}) {
  const { L } = useWorkspace();
  return (
    <>
      <label>
        {L("Your name", "உங்கள் பெயர்")}
        <input
          required
          value={person.name}
          maxLength={60}
          autoComplete="name"
          onChange={(e) => set({ name: e.target.value })}
        />
      </label>
      <CentreFields value={person} onChange={set} />
    </>
  );
}

function PasswordField({
  value,
  set,
  label,
  fresh,
}: {
  value: string;
  set: (v: string) => void;
  label: string;
  fresh: boolean;
}) {
  return (
    <label>
      {label}
      <input
        required
        type="password"
        maxLength={72}
        value={value}
        autoComplete={fresh ? "new-password" : "current-password"}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}

/** Email and password, or Google. Works on any computer. */
function CloudForm() {
  const { L, lang, google, enterCloud } = useWorkspace();
  const problem = useRoute().endsWith("/problem");
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [person, setPerson] = useState(NOBODY);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(problem ? "google" : "");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (creating && password.length < 10) return setError("weak_password");
    if (creating && !goodPhone(person.phone)) return setError("phone");
    setError("");
    setBusy(true);
    try {
      const { signed_in } = creating
        ? await api.signUp({
            email,
            password,
            ...person,
            phone: mobileOf(person.phone),
          })
        : await api.signIn({ email, password });
      setPassword("");
      if (signed_in) await enterCloud();
      else setSent(true);
    } catch (x) {
      setError(errorCode(x));
    } finally {
      setBusy(false);
    }
  }
  if (sent)
    return (
      <>
        <h1>{L("Check your email", "மின்னஞ்சலைப் பார்க்கவும்")}</h1>
        <p>
          {L(
            `Open the link we sent to ${email}, then sign in.`,
            `${email}-க்கு அனுப்பிய இணைப்பைத் திறந்து, பிறகு உள்நுழையவும்.`,
          )}
        </p>
        <button
          className="btn main"
          onClick={() => {
            setSent(false);
            setCreating(false);
          }}
        >
          {L("Sign in", "உள்நுழை")}
        </button>
      </>
    );
  return (
    <>
      <h1>
        {creating
          ? L("Create account", "கணக்கை உருவாக்கு")
          : L("Sign in", "உள்நுழை")}
        <Info>
          {L(
            "Only what you write here is kept online. Customers and their papers never are.",
            "இங்கு நீங்கள் எழுதுவது மட்டுமே இணையத்தில் இருக்கும். வாடிக்கையாளர்களும் அவர்களின் ஆவணங்களும் இருக்காது.",
          )}
        </Info>
      </h1>
      {google && (
        <a className="btn" href="/api/auth/google">
          {L("Continue with Google", "Google மூலம் தொடர்")}
        </a>
      )}
      <form onSubmit={(e) => void submit(e)}>
        {creating && (
          <PersonFields
            person={person}
            set={(part) => setPerson({ ...person, ...part })}
          />
        )}
        <label>
          {L("Email", "மின்னஞ்சல்")}
          <input
            required
            type="email"
            value={email}
            maxLength={200}
            autoComplete="username"
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <PasswordField
          label={
            creating
              ? L(
                  "Password, 10 characters or more",
                  "கடவுச்சொல், குறைந்தது 10 எழுத்துகள்",
                )
              : L("Password", "கடவுச்சொல்")
          }
          value={password}
          set={setPassword}
          fresh={creating}
        />
        {error && (
          <p className="error" role="alert">
            {inLang(lang, ERROR[error])}
          </p>
        )}
        <button className="btn main" disabled={busy || !password}>
          {busy
            ? L("One moment…", "ஒரு நிமிடம்…")
            : creating
              ? L("Create account", "கணக்கை உருவாக்கு")
              : L("Sign in", "உள்நுழை")}
        </button>
      </form>
      <div className="other-ways">
        <button
          className="btn quiet"
          onClick={() => {
            setCreating(!creating);
            setError("");
          }}
        >
          {creating
            ? L("Sign in instead", "உள்நுழைவுக்குத் திரும்பு")
            : L("Create an account", "புதிய கணக்கை உருவாக்கு")}
        </button>
      </div>
    </>
  );
}

/** Used when no account service is set up: the account exists only on this computer. */
function DeviceForm() {
  const { L, lang, enter } = useWorkspace();
  const [list] = useState(accounts);
  const [chosen, setChosen] = useState<Account | null>(
    list.length === 1 ? list[0] : null,
  );
  const [creating, setCreating] = useState(!list.length);
  const [person, setPerson] = useState(NOBODY);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [keep, setKeep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (creating && password.length < 10)
      return setError(
        L("Use at least 10 characters.", "குறைந்தது 10 எழுத்துகள் தேவை."),
      );
    if (creating && password !== again)
      return setError(
        L("The two passwords differ.", "இரண்டு கடவுச்சொற்களும் பொருந்தவில்லை."),
      );
    if (creating && !goodPhone(person.phone))
      return setError(inLang(lang, ERROR.phone));
    setBusy(true);
    try {
      if (creating) {
        const own = { ...person, phone: mobileOf(person.phone) };
        await enter(await createAccount(own, password), { keepWork: keep });
      } else {
        const session = await signIn(chosen!, password);
        if (!session)
          return setError(
            L("That password is not right.", "கடவுச்சொல் சரியில்லை."),
          );
        await enter(session);
      }
      if (location.pathname.startsWith("/signin")) go("/");
    } catch {
      setError(
        L(
          "This browser did not allow saving. Private windows often block it.",
          "இந்த உலாவி சேமிக்க அனுமதிக்கவில்லை. தனிப்பட்ட சாளரங்கள் இதைத் தடுக்கும்.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const pick = !creating && !chosen;
  return (
    <>
      <h1>
        {creating
          ? L("Create account", "கணக்கை உருவாக்கு")
          : pick
            ? L("Choose your account", "உங்கள் கணக்கைத் தேர்வு செய்")
            : L(`Welcome back, ${chosen!.name}`, `வணக்கம், ${chosen!.name}`)}
        {creating && (
          <Info>
            {L(
              "The account and its customers stay on this computer, encrypted. A forgotten password cannot be recovered.",
              "கணக்கும் வாடிக்கையாளர்களும் இந்தக் கணினியில் மட்டும், மறையாக்கம் செய்யப்பட்டு இருக்கும். மறந்த கடவுச்சொல்லை மீட்க முடியாது.",
            )}
          </Info>
        )}
      </h1>
      {pick ? (
        <ul className="people">
          {list.map((a) => (
            <li key={a.id}>
              <button className="btn" onClick={() => setChosen(a)}>
                <UserRound aria-hidden size={18} />
                <span className="two-line">
                  <strong>{a.name}</strong>
                  {a.centre && <span>{a.centre}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <form onSubmit={(e) => void submit(e)}>
          {creating && (
            <PersonFields
              person={person}
              set={(part) => setPerson({ ...person, ...part })}
            />
          )}
          <PasswordField
            label={L("Password", "கடவுச்சொல்")}
            value={password}
            set={setPassword}
            fresh={creating}
          />
          {creating && (
            <>
              <PasswordField
                label={L("Password again", "மீண்டும் கடவுச்சொல்")}
                value={again}
                set={setAgain}
                fresh
              />
              <label className="check">
                <input
                  type="checkbox"
                  checked={keep}
                  onChange={(e) => setKeep(e.target.checked)}
                />
                {L(
                  "Save my customers and applications",
                  "என் வாடிக்கையாளர், விண்ணப்பங்களைச் சேமி",
                )}
              </label>
            </>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="btn main" disabled={busy || !password}>
            {busy
              ? L("One moment…", "ஒரு நிமிடம்…")
              : creating
                ? L("Create account", "கணக்கை உருவாக்கு")
                : L("Sign in", "உள்நுழை")}
          </button>
        </form>
      )}
      {list.length > 0 && (
        <div className="other-ways">
          {!creating && chosen && list.length > 1 && (
            <button className="btn quiet" onClick={() => setChosen(null)}>
              {L("Choose another account", "வேறு கணக்கைத் தேர்வு செய்")}
            </button>
          )}
          <button
            className="btn quiet"
            onClick={() => {
              setCreating(!creating);
              setPassword("");
              setError("");
            }}
          >
            {creating
              ? L("Sign in instead", "உள்நுழைவுக்குத் திரும்பு")
              : L("Create an account", "புதிய கணக்கை உருவாக்கு")}
          </button>
        </div>
      )}
    </>
  );
}
