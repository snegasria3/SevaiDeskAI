import { KeyRound, UserRound } from "lucide-react";
import { useState } from "react";
import { Info } from "../components/Info";
import { Kolam } from "../components/Kolam";
import { Link } from "../components/Link";
import { go } from "../lib/router";
import { accounts, createAccount, signIn, type Account } from "../lib/vault";
import { useWorkspace } from "../lib/workspace";

/** Accounts live on this computer only. There is no server account to break into. */
export function SignIn() {
  const { L, enter, settings } = useWorkspace();
  const [list] = useState(accounts);
  const [chosen, setChosen] = useState<Account | null>(
    list.length === 1 ? list[0] : null,
  );
  const [creating, setCreating] = useState(!list.length);
  const [name, setName] = useState("");
  const [centre, setCentre] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setError("");
    if (creating && password.length < 8)
      return setError(
        L("Use at least 8 characters.", "குறைந்தது 8 எழுத்துகள் தேவை."),
      );
    if (creating && password !== again)
      return setError(
        L("The two passwords differ.", "இரண்டு கடவுச்சொற்களும் பொருந்தவில்லை."),
      );
    setBusy(true);
    try {
      if (creating) {
        await enter(await createAccount(name, centre, password), {
          ...settings,
          saveCases: keep,
        });
      } else {
        const session = await signIn(chosen!, password);
        if (!session)
          return setError(
            L("That password is not right.", "கடவுச்சொல் சரியில்லை."),
          );
        await enter(session);
      }
      // Someone who already moved to another page stays there.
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
    <section className="signin">
      <Kolam n={3} />
      <h1>
        {creating
          ? L("Create account", "கணக்கை உருவாக்கு")
          : pick
            ? L("Who is working?", "யார் வேலை செய்கிறீர்கள்?")
            : L(`Welcome back, ${chosen!.name}`, `வணக்கம், ${chosen!.name}`)}
        {creating && (
          <Info>
            {L(
              "The account stays on this computer. If you forget the password, nobody can recover what it protects.",
              "இந்தக் கணக்கு இந்தக் கணினியில் மட்டும் இருக்கும். கடவுச்சொல்லை மறந்தால், அது பாதுகாப்பவற்றை யாராலும் மீட்க முடியாது.",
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
                <span>
                  <strong>{a.name}</strong>
                  {a.centre && <span>{a.centre}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {creating && (
            <>
              <label>
                {L("Your name", "உங்கள் பெயர்")}
                <input
                  required
                  value={name}
                  maxLength={60}
                  autoComplete="name"
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                {L("Centre name (optional)", "மையத்தின் பெயர் (விருப்பம்)")}
                <input
                  value={centre}
                  maxLength={80}
                  autoComplete="organization"
                  onChange={(e) => setCentre(e.target.value)}
                />
              </label>
            </>
          )}
          <label>
            {L("Password", "கடவுச்சொல்")}
            <input
              required
              type="password"
              value={password}
              autoComplete={creating ? "new-password" : "current-password"}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {creating && (
            <>
              <label>
                {L("Password again", "மீண்டும் கடவுச்சொல்")}
                <input
                  required
                  type="password"
                  value={again}
                  autoComplete="new-password"
                  onChange={(e) => setAgain(e.target.value)}
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={keep}
                  onChange={(e) => setKeep(e.target.checked)}
                />
                {L(
                  "Keep my cases here for 7 days, encrypted",
                  "என் பணிகளை 7 நாட்கள் குறியாக்கி வைக்கவும்",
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
            <KeyRound aria-hidden size={17} />
            {busy
              ? L("One moment…", "ஒரு நிமிடம்…")
              : creating
                ? L("Create account", "கணக்கை உருவாக்கு")
                : L("Sign in", "உள்நுழை")}
          </button>
        </form>
      )}
      <div className="row">
        {creating
          ? list.length > 0 && (
              <button
                className="btn quiet"
                onClick={() => {
                  setCreating(false);
                  setError("");
                }}
              >
                {L("I have an account", "என்னிடம் கணக்கு உள்ளது")}
              </button>
            )
          : [
              <button
                key="new"
                className="btn quiet"
                onClick={() => {
                  setCreating(true);
                  setPassword("");
                  setError("");
                }}
              >
                {L("New operator", "புதிய இயக்குநர்")}
              </button>,
              chosen && list.length > 1 && (
                <button
                  key="other"
                  className="btn quiet"
                  onClick={() => setChosen(null)}
                >
                  {L("Someone else", "வேறு நபர்")}
                </button>
              ),
            ]}
        <Link to="/" className="btn quiet">
          {L("Continue without signing in", "உள்நுழையாமல் தொடர்")}
        </Link>
      </div>
    </section>
  );
}
