import { useEffect, useState } from "react";
import { ApiError, api, setCsrf, type Language, type Service } from "../api";
import { Workspace } from "../Workspace";
import { CommandBox, type Target } from "./CommandBox";
import { CustomerPage } from "./CustomerPage";
import { Customers } from "./Customers";
import { ApplicationList, Readiness } from "./Readiness";
import { json, type Operator, type Saved } from "./types";
import { useTask } from "./useTask";
import "./centre.css";

type View =
  | { page: "overview" }
  | { page: "customers"; register?: boolean }
  | { page: "customer"; id: string; tab?: string }
  | { page: "applications" }
  | { page: "application"; id: string; customer: string; form?: boolean }
  | { page: "settings" };
type Dashboard = {
  customers: number;
  documents: number;
  open: number;
  ready: number;
  recent: Saved[];
};

export function CentreApp({
  lang,
  services,
}: {
  lang: Language;
  services: Service[];
}) {
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [operator, setOperator] = useState<Operator | null>();
  const [profileSaved, setProfileSaved] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [view, setView] = useState<View>({ page: "overview" });
  const [board, setBoard] = useState<Dashboard>();
  const [listed, setListed] = useState<Saved[]>([]);
  const signedOut = () => {
    setCsrf("");
    setOperator(null);
    setProfileSaved(false);
    setView({ page: "overview" });
    setBoard(undefined);
    setListed([]);
  };
  const { busy, error, run } = useTask(signedOut);
  function accept(next: Operator) {
    setCsrf(next.csrf);
    setOperator(next);
  }
  useEffect(() => {
    void (async () => {
      try {
        const status = await api<{ enabled: boolean }>("v1/auth/status");
        setEnabled(status.enabled);
        if (status.enabled) accept(await api<Operator>("v1/auth/me"));
      } catch (e) {
        if (!(e instanceof ApiError)) setEnabled(false);
        setOperator(null);
      }
    })();
  }, []);
  useEffect(() => {
    if (!operator) return;
    if (view.page === "overview")
      void run(async () => setBoard(await api<Dashboard>("v1/dashboard")));
    if (view.page === "applications")
      void run(async () => setListed(await api<Saved[]>("v1/applications")));
    // Reload only when the page or operator changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.page, operator]);

  const openApplication = (id: string, customer: string) =>
    setView({ page: "application", id, customer });
  function follow(target: Target) {
    if (target.application_id && target.customer_id)
      openApplication(target.application_id, target.customer_id);
    else if (target.register) setView({ page: "customers", register: true });
    else if (target.customer_id)
      setView({ page: "customer", id: target.customer_id });
  }

  if (!enabled)
    return (
      <div className="warning" role="alert">
        {t(
          "இந்தப் பகுதி ஆப்பரேட்டரின் கணினியில் மட்டுமே இயங்கும்.",
          "The centre workspace runs only on the operator's own computer. Start the app with python -m scripts.run_local.",
        )}
      </div>
    );
  if (operator === undefined)
    return <p role="status">{t("ஏற்றுகிறது…", "Loading…")}</p>;
  if (!operator)
    return (
      <form
        className="panel narrow"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void run(async () =>
            accept(
              await api<Operator>(
                "v1/auth/login",
                json("POST", Object.fromEntries(data)),
              ),
            ),
          );
        }}
      >
        <h1>{t("ஆப்பரேட்டர் உள்நுழைவு", "Operator sign in")}</h1>
        <p className="hint">
          {t(
            "மாதிரித் தரவு மட்டும். அரசு தளக் கடவுச்சொல்லை இங்கே இட வேண்டாம்.",
            "Sample data only. This is not a government login; never enter a portal password here.",
          )}
        </p>
        <label className="stack">
          {t("பயனர்பெயர்", "Username")}
          <input name="username" autoComplete="username" required />
        </label>
        <label className="stack">
          {t("கடவுச்சொல்", "Password")}
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p className="bad">{error}</p>}
        <button className="primary" disabled={busy}>
          {t("உள்நுழை", "Sign in")}
        </button>
        <p className="hint">
          {t(
            "கணக்கு இல்லையா? நிர்வாகி கட்டளையை இயக்கவும்.",
            "No account yet? Run: python -m scripts.provision_operator --username yourname",
          )}
        </p>
      </form>
    );

  const customerId =
    view.page === "customer"
      ? view.id
      : view.page === "application"
        ? view.customer
        : undefined;
  const nav = [
    ["overview", t("முகப்பு", "Overview")],
    ["customers", t("வாடிக்கையாளர்கள்", "Customers")],
    ["applications", t("விண்ணப்பங்கள்", "Applications")],
    ["settings", t("அமைப்புகள்", "Settings")],
  ] as const;
  const service =
    view.page === "application"
      ? listed.find((a) => a.id === view.id)
      : undefined;

  return (
    <div className="centre">
      <p className="hint no-print">
        {operator.centre} · {operator.name} ·{" "}
        <b>{t("மாதிரித் தரவு மட்டும்", "Sample data only")}</b>
      </p>
      <nav className="steps no-print" aria-label={t("பக்கங்கள்", "Sections")}>
        {nav.map(([page, label]) => (
          <button
            key={page}
            aria-current={view.page === page ? "page" : undefined}
            onClick={() => setView({ page })}
          >
            {label}
          </button>
        ))}
      </nav>
      {error && (
        <div className="warning" role="alert">
          {error}
        </div>
      )}
      {(view.page === "overview" || customerId) && (
        // Keyed by customer so nothing carries over to the next person.
        <CommandBox
          key={
            "command-" +
            (view.page === "application" ? view.id : (customerId ?? "none"))
          }
          applicationId={view.page === "application" ? view.id : undefined}
          lang={lang}
          customerId={customerId}
          onOpen={follow}
          onSignedOut={signedOut}
        />
      )}
      {view.page === "overview" && board && (
        <>
          <dl className="stats">
            {[
              [t("வாடிக்கையாளர்கள்", "Customers"), board.customers],
              [t("ஆவணங்கள்", "Saved documents"), board.documents],
              [t("நிலுவை", "Open applications"), board.open],
              [t("தயார்", "Ready for review"), board.ready],
            ].map(([label, count]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{count}</dd>
              </div>
            ))}
          </dl>
          <h2>{t("சமீபத்திய பணிகள்", "Recent applications")}</h2>
          <ApplicationList
            lang={lang}
            items={board.recent}
            onOpen={(a) => openApplication(a.id, a.customer_id)}
          />
        </>
      )}
      {view.page === "customers" && (
        <Customers
          lang={lang}
          register={view.register}
          onOpen={(id) => setView({ page: "customer", id })}
          onSignedOut={signedOut}
        />
      )}
      {view.page === "customer" && (
        <CustomerPage
          key={"customer-" + view.id}
          id={view.id}
          lang={lang}
          services={services}
          owner={operator.role === "owner"}
          onApplication={(id) => openApplication(id, view.id)}
          onGone={() => setView({ page: "customers" })}
          onSignedOut={signedOut}
        />
      )}
      {view.page === "applications" && (
        <ApplicationList
          lang={lang}
          items={listed}
          onOpen={(a) => openApplication(a.id, a.customer_id)}
        />
      )}
      {view.page === "application" &&
        (view.form ? (
          <ApplicationForm
            key={view.id}
            id={view.id}
            service={services.find((s) => s.id === service?.service_id)}
            serviceId={service?.service_id}
            services={services}
            lang={lang}
            onClose={() => setView({ ...view, form: false })}
          />
        ) : (
          <Readiness
            key={view.id}
            id={view.id}
            customerId={view.customer}
            lang={lang}
            services={services}
            onForm={async () => {
              setListed(await api<Saved[]>("v1/applications"));
              setView({ ...view, form: true });
            }}
            onCustomer={() =>
              setView({ page: "customer", id: view.customer, tab: "apps" })
            }
            onSignedOut={signedOut}
          />
        ))}
      {view.page === "settings" && (
        <>
          <form
            className="panel narrow"
            onSubmit={(event) => {
              event.preventDefault();
              const name = new FormData(event.currentTarget).get("name");
              void run(async () => {
                accept(
                  await api<Operator>("v1/auth/me", json("PATCH", { name })),
                );
                setProfileSaved(true);
              });
            }}
          >
            <h2>{t("ஆப்பரேட்டர் விவரம்", "Operator profile")}</h2>
            <p>
              {operator.username} · {operator.role} · {operator.centre}
            </p>
            <label className="stack">
              {t("காட்சிப் பெயர்", "Display name")}
              <input
                name="name"
                defaultValue={operator.name}
                maxLength={80}
                onChange={() => setProfileSaved(false)}
                required
              />
            </label>
            <button className="primary" disabled={busy}>
              {t("பெயரைச் சேமி", "Save profile")}
            </button>
            {profileSaved && (
              <p role="status">{t("சேமிக்கப்பட்டது", "Profile saved")}</p>
            )}
          </form>
          <form
            className="panel narrow"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              void run(async () => {
                await api(
                  "v1/auth/password",
                  json("POST", Object.fromEntries(new FormData(form))),
                );
                form.reset();
              });
            }}
          >
            <h2>{t("கடவுச்சொல் மாற்று", "Change password")}</h2>
            <label className="stack">
              {t("தற்போதையது", "Current password")}
              <input name="current" type="password" required />
            </label>
            <label className="stack">
              {t("புதியது", "New password (10 or more characters)")}
              <input name="new" type="password" minLength={10} required />
            </label>
            <button className="primary" disabled={busy}>
              {t("சேமி", "Save")}
            </button>
            <button
              type="button"
              className="outline"
              onClick={() =>
                void run(async () => {
                  await api("v1/auth/logout", { method: "POST" });
                  signedOut();
                })
              }
            >
              {t("வெளியேறு", "Sign out")}
            </button>
          </form>
        </>
      )}
      {view.page !== "settings" && (
        <button
          className="outline no-print signout"
          onClick={() =>
            void run(async () => {
              await api("v1/auth/logout", { method: "POST" });
              signedOut();
            })
          }
        >
          {t("வெளியேறு", "Sign out")}
        </button>
      )}
    </div>
  );
}

function ApplicationForm({
  id,
  service,
  serviceId,
  services,
  lang,
  onClose,
}: {
  id: string;
  service?: Service;
  serviceId?: string;
  services: Service[];
  lang: Language;
  onClose: () => void;
}) {
  const found = service ?? services.find((s) => s.id === serviceId);
  if (!found) return null;
  return (
    <Workspace
      job={{ id, version: 1, service_id: found.id, expires_at: 0 }}
      service={found}
      lang={lang}
      path={"v1/applications/" + id}
      onVersion={() => {}}
      onClose={onClose}
    />
  );
}
