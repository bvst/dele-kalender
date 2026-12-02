// Lagring i nettleseren (localStorage). I GitHub Pages-demoen finnes ingen server,
// så kalendere de ansatte lager blir bare liggende i deres egen nettleser.
const KEY = "dele-kalender:kalendere";

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function save(all) {
  localStorage.setItem(KEY, JSON.stringify(all));
}

export const store = {
  list() {
    return load().sort((a, b) => b.oppdatert.localeCompare(a.oppdatert));
  },
  get(id) {
    return load().find((k) => k.id === id) ?? null;
  },
  create({ navn, beskrivelse = "", hendelser, kildefil = null }) {
    const now = new Date().toISOString();
    const kalender = {
      id: crypto.randomUUID(),
      navn,
      beskrivelse,
      kildefil,
      publisert: false,
      publisertTid: null,
      opprettet: now,
      oppdatert: now,
      hendelser,
    };
    save([...load(), kalender]);
    return kalender;
  },
  update(id, changes) {
    const all = load();
    const i = all.findIndex((k) => k.id === id);
    if (i === -1) return null;
    all[i] = { ...all[i], ...changes, id, oppdatert: new Date().toISOString() };
    save(all);
    return all[i];
  },
  remove(id) {
    save(load().filter((k) => k.id !== id));
  },
};

// API-nøkkelen lagres bare for denne fanen (sessionStorage) og sendes kun til Anthropic.
export const apiKeyStore = {
  get: () => sessionStorage.getItem("dele-kalender:apikey") ?? "",
  set: (v) => (v ? sessionStorage.setItem("dele-kalender:apikey", v) : sessionStorage.removeItem("dele-kalender:apikey")),
};
