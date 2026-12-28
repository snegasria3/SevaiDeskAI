import {
  onShelf,
  waitsForYou,
  type Application,
  type AppStatus,
  type Shelf,
} from "./applications";
import { matchesText } from "./customers";
import { plain, type Customer } from "./details";

/** One line of the customers page: a person, and the applications made for them. */
export interface Client {
  id: string;
  name: string;
  customer: Customer | null;
  /** The one that needs attention comes first. */
  apps: Application[];
  at: number;
}

/** Joins customers and applications. An application without a saved customer stands alone. */
export function clientsOf(
  customers: Customer[],
  applications: Application[],
  today: string,
): Client[] {
  const order = (list: Application[]) =>
    [...list].sort(
      (a, b) =>
        Number(waitsForYou(b, today)) - Number(waitsForYou(a, today)) ||
        b.at - a.at,
    );
  const newest = (from: number, apps: Application[]) =>
    Math.max(from, ...apps.map((a) => a.sent ?? a.at));
  const known = new Set(customers.map((c) => c.id));
  const ownerOf = (a: Application) => {
    if (a.customer && known.has(a.customer)) return a.customer;
    if (a.customer || a.trial) return undefined;
    // A line that names nobody by id still belongs to the only customer of that name.
    const same = customers.filter(
      (c) => plain(c.fields.name ?? "") === plain(a.person),
    );
    return same.length === 1 ? same[0].id : undefined;
  };
  return [
    ...customers.map((c) => {
      const apps = applications.filter((a) => ownerOf(a) === c.id);
      return {
        id: c.id,
        name: c.fields.name ?? "",
        customer: c,
        apps: order(apps),
        at: newest(c.at, apps),
      };
    }),
    ...applications
      .filter((a) => !ownerOf(a))
      .map((a) => ({
        id: a.id,
        name: a.person,
        customer: null,
        apps: [a],
        at: newest(0, [a]),
      })),
  ].sort((a, b) => b.at - a.at);
}

/** The lines that belong on a shelf. Each shows the application that put it there. */
export function shownClients(
  all: Client[],
  shelf: Shelf,
  query: string,
  today: string,
): Client[] {
  const q = plain(query);
  if (q)
    return all.filter(
      (c) =>
        (c.customer && matchesText(c.customer, query)) ||
        plain(
          [
            c.name,
            ...c.apps.flatMap((a) => [a.label_en, a.label_ta, a.number]),
          ].join(" "),
        ).includes(q),
    );
  if (shelf === "all") return all;
  return all.flatMap((c) => {
    const here = c.apps.filter((a) => onShelf(a, shelf, today));
    if (!here.length) return [];
    return {
      ...c,
      apps: [...here, ...c.apps.filter((a) => !here.includes(a))],
    };
  });
}

/**
 * The applications that a typed line is about, such as "Meena's community certificate is
 * approved": by number, else by person and service. Nothing is guessed when neither is named.
 */
export function appsIn(
  text: string,
  status: AppStatus,
  all: Application[],
  /** Saved customers whom the line names. */
  named: Customer[],
  /** Services that the line may mean, by id. */
  services: string[],
): Application[] {
  const open = all.filter((a) => a.status !== status && a.status !== "given");
  const squeezed = text.replace(/[\s-]/g, "").toLowerCase();
  const byNumber = open.filter((a) => {
    const number = a.number?.replace(/[\s-]/g, "").toLowerCase() ?? "";
    return number.length > 5 && squeezed.includes(number);
  });
  if (byNumber.length) return byNumber;
  const line = ` ${plain(text)} `;
  const people = open.filter(
    (a) =>
      named.some((c) => c.id === a.customer) ||
      (plain(a.person).length > 3 && line.includes(` ${plain(a.person)} `)),
  );
  const fits = (list: Application[]) =>
    list.filter((a) => services.includes(a.service));
  if (people.length) {
    // "Her PAN card is ready" says nothing about her community certificate.
    return services.length ? fits(people) : people;
  }
  return fits(open);
}
