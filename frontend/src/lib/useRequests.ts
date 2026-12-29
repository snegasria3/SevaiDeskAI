import { useEffect, useState } from "react";
import { answersTo } from "./answers";
import { TOOL_LIST } from "../pages/tools/toolList";
import { api } from "./api";
import { APP_STATUS, type Application, type AppStatus } from "./applications";
import { NEWS, statusIn } from "./calls";
import { errorCode, type Message } from "./case";
import { detailsIn, forAi } from "./chatDetails";
import { appsIn } from "./clients";
import { customersIn, withoutCustomers } from "./customers";
import { letterAnswer } from "./letters";
import { detailFor, detailName, PRIVATE_BOX, type Customer } from "./details";
import { missingDetails } from "./formDetails";
import { jobQuestion, toolValues } from "./toolInput";
import { nextStep, nextText } from "./nextStep";
import { today } from "./facts";
import { typedAnswer } from "./typedAnswer";
import type { ServiceSummary } from "./types";
import { ERROR } from "./words";
import { useWorkspace } from "./workspace";
import { inLang } from "./lang";

type Found = Awaited<ReturnType<typeof api.search>>;
/** Jobs that can start from a photo that is already here. */
const FROM_PHOTO = ["photo", "sheet", "white", "newcard", "biodata"];
/** Jobs that need a name or other words, not only files. */
const REGISTER =
  /\b(pending|to-?do|still to do|not finished|unfinished|my applications)\b|what.*\b(left|remaining)\b|நிலுவை|முடிக்க வேண்டிய|செய்ய வேண்டியவை|பாக்கி/i;

/**
 * What happens when the operator sends a message. Whatever this computer understands by itself is
 * done here at once, for free and without telling AI: answers, details, saved customers, photo and
 * PDF jobs. Everything else goes to the agent.
 */
export function useRequests() {
  const w = useWorkspace();
  const { L, lang, ai, job, post, person, customers } = w;
  const [found, setFound] = useState<ServiceSummary[] | null>(null);
  /** Several saved customers fit the name, so the operator picks one. */
  const [people, setPeople] = useState<{
    list: Customer[];
    service?: string;
    said: Message;
  } | null>(null);
  /** Several applications fit what was said about one, so the operator picks it. */
  const [which, setWhich] = useState<{
    list: Application[];
    status: AppStatus;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const { service, docs } = job;
  const forget = () => {
    setFound(null);
    setPeople(null);
    setWhich(null);
  };
  useEffect(forget, [service?.id]);

  const reply = (text: string) => {
    post({ who: "ai", text });
    if (ai === "live" && w.speaks()) void w.say(text);
  };
  const problem = (e: unknown) =>
    post({ who: "problem", text: inLang(lang, ERROR[errorCode(e)]) });

  /** Runs some work with the message box closed, and shows what went wrong. */
  async function during(work: () => Promise<unknown>) {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      problem(e);
    } finally {
      setBusy(false);
    }
  }

  /** Plain search, for when AI is off or did not answer. */
  async function show(result: Found | null, text: string) {
    try {
      const { services } = result ?? (await api.search(text, w.settings.state));
      if (services.length === 1) await w.openService(services[0].id);
      else setFound(services);
    } catch (e) {
      problem(e);
    }
  }

  /** A typed answer to the question on the screen, such as "no" or one of two names. */
  function answered(text: string): boolean {
    const plain = (s: string) => s.toLowerCase().replace(/[.!\s]+$/, "");
    const next = nextStep(job, person);
    if (next?.type === "question") {
      const { question: q } = next;
      const button = answersTo(q, lang).find(
        (o) => plain(o.text) === plain(text),
      );
      const answer = button ? button.value : typedAnswer(q, text, today());
      if (answer === null) return false;
      if (answer === "unsure") w.postpone(q.id);
      else w.setAnswer(q.id, answer);
    } else if (next?.type === "difference") {
      const { conflict: c } = next;
      const n = c.items.findIndex((i) => plain(i.value) === plain(text));
      if (n < 0) return false;
      if (c.reason === "two_readings") w.chooseReading(c, n);
      else if (c.role === "applicant") w.chooseValue(c, n);
      else return false;
    } else return false;
    post({ who: "ai", text: nextText(next, lang) }, { who: "you", text });
    return true;
  }

  /** Starts a job by name, from a button or from what was typed. */
  function begin(
    tool: NonNullable<Found["tool"]>,
    text = "",
    files: File[] = [],
    customer?: Customer,
  ) {
    const given = [...files];
    if (!files.length && FROM_PHOTO.includes(tool.tool)) {
      const here = docs.findLast((d) => d.kind === "photo");
      const kept = customer?.files.find((f) => f.kind === "photo");
      if (here)
        given.push(new File([here.file], here.name, { type: here.mime }));
      else if (kept)
        given.push(new File([kept.master ?? kept.blob], kept.name));
    }
    const line = w.startJob(tool.tool, {
      files: given,
      target: tool.target_kb ?? null,
      values: {
        ...(tool.target_kb ? { max: String(tool.target_kb) } : {}),
        ...toolValues(tool.tool, text),
      },
      customer: customer?.id,
      about: text,
    });
    if (text || files.length)
      post({ who: "you", text, given: files.map((f) => f.name) });
    post(line);
  }

  async function startFor(
    c: Customer,
    serviceId: string | undefined,
    said: Message,
  ) {
    setPeople(null);
    await during(() => w.startFor(c, serviceId, [said]));
  }

  /** Writes into the register what the operator said about an application. */
  async function settle(a: Application, status: AppStatus) {
    setWhich(null);
    await w.changeApplication(a.id, { status });
    // News gets a card of its own, from where the customer is told.
    if (!NEWS.includes(status))
      reply(`${a.person}: ${inLang(lang, APP_STATUS[status])}.`);
  }

  async function send(text: string, files: File[]) {
    forget();
    if (PRIVATE_BOX.test(text))
      return post({
        who: "problem",
        text: L(
          "Type passwords, OTP and CAPTCHA only on the portal. I did not send or keep that.",
          "கடவுச்சொல், OTP, CAPTCHA ஆகியவற்றைத் தளத்தில் மட்டும் எழுதவும். அதை நான் அனுப்பவோ வைத்திருக்கவோ இல்லை.",
        ),
      });
    if (!files.length && answered(text)) return;
    const said: Message = { who: "you", text };
    const letter = w.openJob?.tool === "letter" ? w.feeds[w.openJob.id] : null;
    if (letter && !files.length && !/\?\s*$/.test(text)) {
      const detail = letterAnswer(letter.values, text);
      if (Object.keys(detail).length) {
        w.feedJob([], detail);
        return post(said);
      }
    }
    const { sure, maybe } = customersIn(text, customers);
    const named = [...sure, ...maybe];
    const nameless = withoutCustomers(forAi(text), named) || forAi(text);
    const hit = text
      ? await api.search(nameless, w.settings.state).catch(() => null)
      : null;
    const asksService = Boolean(hit?.services.length);
    const asksForWork =
      !/\?\s*$/.test(text) ||
      Boolean(files.length) ||
      /^(?:can|could|would) you\b/i.test(text);

    // A photo, print or PDF job, or more for the one that is open.
    if (
      w.openJob &&
      w.openJob.tool !== "letter" &&
      !asksService &&
      asksForWork
    ) {
      const { tool, id } = w.openJob;
      const feed = w.feeds[id];
      const info = TOOL_LIST.find((entry) => entry.id === tool)!;
      const waiting = feed && jobQuestion(tool, feed, info.ask);
      let words = toolValues(tool, text, true);
      if (
        tool === "newcard" &&
        feed?.values.name &&
        !feed.values.org &&
        words.name &&
        !words.org
      )
        words = { ...words, name: feed.values.name, org: words.name };
      const revision =
        /^(?:make it|try|change it to|instead|under|at most|இதை|மாற்று)\b/i.test(
          text,
        );
      if (
        (waiting || revision || !hit?.tool || hit.tool.tool === tool) &&
        (files.length || Object.keys(words).length)
      ) {
        w.feedJob(files, words);
        return post({ ...said, given: files.map((f) => f.name) });
      }
    }
    if (hit?.tool && !asksService && asksForWork)
      return begin(hit.tool, text, files, sure[0]);
    if (!files.length && !asksService && REGISTER.test(text))
      return post(said, { who: "register", shelf: "todo" });
    const status = files.length ? null : statusIn(text);
    if (status) {
      const list = appsIn(
        text,
        status,
        w.applications,
        named,
        hit?.services.map((s) => s.id) ?? [],
      );
      if (list.length) {
        post(said);
        return list.length === 1
          ? settle(list[0], status)
          : setWhich({ list: list.slice(0, 6), status });
      }
    }

    // Somebody who was here before: their papers and details come back.
    const other = named.filter((c) => c.id !== job.customer);
    const only = hit?.services.length === 1 ? hit.services[0].id : undefined;
    if (other.length && !files.length && (asksService || !service)) {
      if (sure.length === 1) return startFor(sure[0], only, said);
      post(said);
      return setPeople({ list: other.slice(0, 6), service: only, said });
    }
    await tellAgent(text, files, hit);
  }

  async function tellAgent(text: string, files: File[], hit: Found | null) {
    // Details are taken out of the message here, so AI never gets them.
    const missing = service ? missingDetails(service, person.fields) : [];
    const first = detailsIn(text, files.length ? [] : missing);
    const { values, wrong, rest } =
      !files.length && !Object.keys(first.values).length && !first.wrong.length
        ? detailsIn(text, missing.slice(0, 1))
        : first;
    const got = Object.keys(values);
    if (got.length) w.saveDetails(values, false);
    const saved = [
      got.length &&
        L("Saved: ", "சேமித்தேன்: ") +
          got.map((k) => detailName(k, lang)).join(", ") +
          ".",
      ...wrong.map(
        (x) => `${detailName(x.key!, lang)}: ${inLang(lang, x.wrong!)}.`,
      ),
    ]
      .filter(Boolean)
      .join(" ");
    const tell = () => saved && reply(saved);
    const forModel = withoutCustomers(forAi(saved ? rest : text), customers);
    if (files.length) {
      await w.take(files, text, forModel);
      return void tell();
    }
    const more =
      rest.split(/\s+/).filter(Boolean).length > 2 || /\?/.test(rest);
    if (saved && (!more || detailFor(rest))) {
      post({ who: "you", text });
      return void tell();
    }
    if (ai === "live") {
      if (forModel.trim() && (await w.ask(forModel, [], text)))
        await show(hit, forModel);
      return void tell();
    }
    post({ who: "you", text });
    tell();
    await during(() => show(hit, forModel || text));
  }

  return {
    send,
    begin,
    busy,
    during,
    found,
    people,
    startFor,
    which,
    settle,
    reply,
  };
}
