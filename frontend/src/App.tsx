import { useEffect, useState, useRef } from "react";
import { Checklist } from "./Checklist";
import { Studio } from "./Studio";
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  CircleAlert,
  ClipboardList,
  FileBadge2,
  FolderOpen,
  GraduationCap,
  History,
  Languages,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { api, ApiError, type Job, type Language, type Service } from "./api";
import { RequestDesk } from "./RequestDesk";
import { Workspace } from "./Workspace";
import { CentreApp } from "./centre/CentreApp";

type Panel = { service?: Service; job?: Job };
export default function App() {
  const [lang, setLang] = useState<Language>("ta");
  const t = (ta: string, en: string) => (lang === "ta" ? ta : en);
  const [services, setServices] = useState<Service[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<number | null>(null);
  const [consent, setConsent] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState("");
  const [all, setAll] = useState(false);
  const [centre, setCentre] = useState(location.hash === "#centre");
  const [work, setWork] = useState<{ job: Job; service: Service } | null>(null);
  const job = panel?.job;
  const service = panel?.service;
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    if (panel && !dialog.current?.open) dialog.current?.showModal();
    if (!panel && dialog.current?.open) dialog.current.close();
  }, [panel]);
  function open(next: Panel | null) {
    setError(null);
    setConsent(false);
    setPanel(next);
  }
  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof ApiError ? e.status : 0);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run(async () => {
      const [items, recent] = await Promise.all([
        api<Service[]>("services"),
        api<Job[]>("jobs"),
      ]);
      setServices(items);
      setJobs(recent);
    });
  }, []);
  useEffect(() => {
    if (!jobs.length) return;
    const id = setTimeout(
      () => {
        setJobs((old) => old.filter((j) => j.expires_at * 1000 > Date.now()));
        if (job && job.expires_at * 1000 <= Date.now()) {
          setPanel(null);
          setError(404);
        }
      },
      Math.max(
        50,
        Math.min(...jobs.map((j) => j.expires_at)) * 1000 - Date.now(),
      ),
    );
    return () => clearTimeout(id);
  }, [job, jobs]);
  function create() {
    if (!service || !consent) return;
    void run(async () => {
      const result = await api<Job>("jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_id: service.id,
          synthetic_consent: true,
        }),
      });
      setJobs([result, ...jobs]);
      open({ job: result, service });
    });
  }
  function remove() {
    if (!job) return;
    void run(async () => {
      await api("jobs/" + job.id + "?version=" + job.version, {
        method: "DELETE",
      });
      setJobs(jobs.filter((j) => j.id !== job.id));
      open(null);
    });
  }
  const problem = error !== null && (
    <div className="warning" role="alert">
      <CircleAlert />
      {error === 429
        ? t("பழைய பணியை நீக்கவும்.", "Remove an older job or try later.")
        : error === 404
          ? t("பணி காலாவதியானது.", "Job unavailable or expired.")
          : t(
              "சேவையை அணுக முடியவில்லை.",
              "Could not reach the service. Check the server and origin.",
            )}
      <button onClick={() => location.reload()}>
        {t("மீண்டும் முயல்க", "Reload")}
      </button>
    </div>
  );
  const visible = services.filter((s) =>
    [s.code, s.name.ta, s.name.en]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase().trim()),
  );
  const icons = [FileBadge2, ClipboardList, GraduationCap];
  return (
    <>
      <header>
        <div className="wrap bar">
          <div className="brand">
            <span>
              <Layers size={25} />
            </span>
            SevaiDesk <b>AI</b>
          </div>
          <div className="actions">
            <span className="demo">{t("மாதிரி பயன்முறை", "Demo mode")}</span>
            <button
              className="lang"
              onClick={() => setLang(lang === "ta" ? "en" : "ta")}
            >
              <Languages size={19} />
              {t("English", "தமிழ்")}
            </button>
            <button
              className="lang"
              onClick={() => {
                location.hash = centre ? "" : "centre";
                setCentre(!centre);
                setWork(null);
              }}
            >
              {centre
                ? t("விரைவுப் பணி", "Quick jobs")
                : t("வாடிக்கையாளர்கள்", "Centre workspace")}
            </button>
          </div>
        </div>
      </header>
      {centre && (
        <main className="wrap">
          <CentreApp lang={lang} services={services} />
        </main>
      )}
      {work && (
        <main className="wrap">
          <Workspace
            key={work.job.id}
            job={work.job}
            service={work.service}
            lang={lang}
            onClose={() => setWork(null)}
            onVersion={(version) =>
              setJobs((old) =>
                old.map((j) => (j.id === work.job.id ? { ...j, version } : j)),
              )
            }
          />
        </main>
      )}
      <main className="wrap" hidden={!!work || centre}>
        <section className="hero">
          <div>
            <div className="eyebrow">
              <ShieldCheck size={18} />
              {t(
                "தனியார் உதவி மையம் • அரசு தளம் அல்ல",
                "Independent assistant • Not a government portal",
              )}
            </div>
            <h1>{t("சேவை முகப்பு", "Service dashboard")}</h1>
            <p>
              {t(
                "ஒரு சேவையைத் தேர்ந்தெடுத்து, அதிகாரப்பூர்வ ஆதாரங்களைப் பார்க்கலாம்.",
                "Choose a service to review its official sources and start a demo job.",
              )}
            </p>
            <button
              className="primary"
              disabled={busy || !services.length}
              onClick={() => open({})}
            >
              <Plus size={21} />
              {t("புதிய வாடிக்கையாளர்", "New customer")}
            </button>
          </div>
          <input
            type="search"
            aria-label={t("சேவை தேடல்", "Search services")}
            placeholder={t("சேவை அல்லது குறியீடு…", "Find a service or code…")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </section>
        {!panel && problem}
        <div role="status">{busy && !panel && t("ஏற்றுகிறது…", "Loading…")}</div>
        {!!services.length && (
          <>
            <div className="heading">
              <h2>{t("சேவைகள்", "Services")}</h2>
              <button
                className="link"
                aria-expanded={all}
                onClick={() => setAll(!all)}
              >
                {all
                  ? t("குறைவாகக் காட்டு", "Show fewer")
                  : t("அனைத்தும்", "All services")}{" "}
                <ArrowRight size={17} />
              </button>
            </div>
            <section className="grid">
              {!visible.length && (
                <p>{t("சேவை இல்லை", "No matching service")}</p>
              )}
              {visible.slice(0, all || search ? undefined : 3).map((s, i) => {
                const Icon = icons[i] ?? BookOpen;
                return (
                  <button
                    key={s.id}
                    className={"card tone" + i}
                    onClick={() => open({ service: s })}
                  >
                    <span className="top">
                      <span className="icon">
                        <Icon />
                      </span>
                      {s.code}
                      <ArrowUpRight size={19} />
                    </span>
                    <strong>{s.name[lang]}</strong>
                    <small>
                      {s.support_level === "guidance_only"
                        ? t("வரைவு உதவி", "Draft preparation")
                        : t("சரிபார்ப்பு தேவை", "Needs verification")}
                    </small>
                  </button>
                );
              })}
            </section>
            <div className="heading">
              <h2>
                <History size={21} />
                {t("சமீபத்திய பணிகள்", "Recent jobs")}
              </h2>
              <small>{t("இந்த அமர்வில் மட்டும்", "This session only")}</small>
            </div>
            <section className="recent">
              {!jobs.length ? (
                <p>
                  <FolderOpen />
                  {t("இதுவரை பணிகள் இல்லை", "No jobs in this session yet")}
                </p>
              ) : (
                jobs.map((j) => {
                  const s = services.find((item) => item.id === j.service_id)!;
                  return (
                    <button
                      key={j.id}
                      disabled={busy}
                      onClick={() =>
                        run(async () =>
                          open({
                            service: s,
                            job: await api<Job>("jobs/" + j.id),
                          }),
                        )
                      }
                    >
                      {s.name[lang]} <small>#{j.id.slice(0, 6)}</small>
                      <ArrowRight size={18} />
                    </button>
                  );
                })
              )}
            </section>
          </>
        )}
        <footer>
          {t(
            "அரசு தளத்தில் சமர்ப்பிப்பதை நீங்களே செய்ய வேண்டும். விவரங்கள் இந்த அமர்வில் மட்டும் இருக்கும்.",
            "You submit on the official portal yourself. Details are kept for this session only.",
          )}
        </footer>
      </main>
      <dialog
        ref={dialog}
        aria-labelledby="title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) open(null);
        }}
      >
        {panel && (
          <>
            <div className="heading">
              <h2 id="title">
                {service
                  ? service.name[lang]
                  : t("சேவையைத் தேர்ந்தெடுக்கவும்", "Choose a service")}
              </h2>
              <button
                disabled={busy}
                aria-label={t("மூடு", "Close")}
                onClick={() => open(null)}
              >
                <X />
              </button>
            </div>
            {!service ? (
              <RequestDesk
                lang={lang}
                services={services}
                onPick={(selected) => open({ service: selected })}
              />
            ) : (
              <>
                <small>
                  {service.code} ·{" "}
                  {job
                    ? t("மாதிரிப் பணி", "Demo intake") +
                      " #" +
                      job.id.slice(0, 6)
                    : t("வரைவு உதவி", "Draft preparation")}
                </small>
                <p>{service.note[lang]}</p>
                {job && (
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => {
                      setWork({ job, service });
                      open(null);
                    }}
                  >
                    {t("விண்ணப்ப விவரங்களை நிரப்பு", "Fill the application")}
                    <ArrowRight size={18} />
                  </button>
                )}
                {job && service.id === "tn-rev-103" && (
                  <Checklist
                    key={job.id}
                    job={job}
                    lang={lang}
                    update={(changed) => {
                      setJobs((previous) =>
                        previous.map((j) =>
                          j.id === changed.id ? changed : j,
                        ),
                      );
                      setPanel((current) =>
                        current?.job?.id === changed.id
                          ? { ...current, job: changed }
                          : current,
                      );
                    }}
                  />
                )}
                {job && service.id === "tn-rev-103" && (
                  <Studio key={job.id} job={job} lang={lang} />
                )}
                <strong>{t("அதிகாரப்பூர்வ ஆதாரங்கள்", "Official sources")}</strong>
                {service.sources.map((s) => (
                  <a
                    className="row"
                    key={s.id}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {s.authority} ·{" "}
                    {new URL(s.url).pathname.split("/").filter(Boolean).pop() ??
                      s.id}
                    <small>{s.retrieved_at}</small>
                    <ArrowUpRight size={16} />
                  </a>
                ))}
                {!job ? (
                  <>
                    <label>
                      <input
                        type="checkbox"
                        checked={consent}
                        onChange={(e) => setConsent(e.target.checked)}
                      />
                      {t(
                        "மாதிரித் தரவை மட்டும் பயன்படுத்துவேன். தனிப்பட்ட தகவல்களைப் பகிர மாட்டேன்.",
                        "I will use synthetic data only and share no personal information.",
                      )}
                    </label>
                    <button
                      className="primary"
                      disabled={busy || !consent}
                      onClick={create}
                    >
                      {t("மாதிரிப் பணியைத் தொடங்கு", "Start demo job")}
                      <ArrowRight size={18} />
                    </button>
                  </>
                ) : (
                  <>
                    <p role="status">
                      {t(
                        "இந்த அமர்வில் மட்டும் சேமிக்கப்பட்டது. காலாவதி நேரம்",
                        "Saved in this session. Expires at",
                      )}{" "}
                      {new Date(job.expires_at * 1000).toLocaleTimeString()}
                    </p>
                    <button className="delete" disabled={busy} onClick={remove}>
                      <Trash2 size={16} />
                      {t("பணியை நீக்கு", "Delete job")}
                    </button>
                  </>
                )}
              </>
            )}
            {busy && <p role="status">{t("காத்திருக்கவும்…", "Please wait…")}</p>}
            {problem}
          </>
        )}
      </dialog>
    </>
  );
}
