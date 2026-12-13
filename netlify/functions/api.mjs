import { getStore } from "@netlify/blobs";

export const config = { path: "/api/*" };

const DEFAULT = {
  brand: "ABRIJA rental",
  logo: "/img/logo.jpg",
  tagline: "Rent a car · Take a trip",
  intro: "Makina me qera, taksi 24 orë, ture turistike dhe apartamente me qera në Qerret e Kavajë. Siguri, cilësi, besueshmëri.",
  about: "Të presim në Qerret, pranë Market Abrija. Mundësojmë dorëzim të makinës në aeroport, çdo ditë të javës.",
  services: [
    { title: "Makina me qera", text: "Flotë e kujdesshme, e pastër dhe e siguruar." },
    { title: "Taksi 24 orë", text: "Transport në çdo orë, brenda qytetit dhe drejt aeroportit." },
    { title: "Ture turistike", text: "Shoqërim dhe itinerare për bregdetin dhe më larg." },
    { title: "Apartamente me qera", text: "Qëndrim pranë detit në Qerret." }
  ],
  cars: [
    { name: "Audi S8", details: "Limuzinë sportive, lukse e plotë", price: "", image: "/img/s8.jpg" },
    { name: "Audi A8", details: "Presidential executive, ideale për ceremoni", price: "", image: "/img/a8.jpg" },
    { name: "Porsche Panamera", details: "Sport dhe rehati", price: "", image: "/img/panamera.jpg" },
    { name: "Mercedes E350 W212", details: "Viti 2015, elegante dhe e rehatshme", price: "", image: "/img/e350.jpg" },
    { name: "Golf 6 2.0", details: "Praktike për udhëtime të përditshme", price: "", image: "/img/golf.jpg" }
  ],
  gallery: [],
  contact: {
    phone: "+355692066523",
    whatsapp: "355692066523",
    email: "abrijarentcar@gmail.com",
    instagram: "abrija_rent_a_car",
    tiktok: "traveli03",
    facebook: "https://www.facebook.com/search/top?q=Abrija%20Travel",
    address: "Qerret, Kavajë (pranë Market Abrija)",
    map: "41.2134574,19.5158999"
  }
};

const json = (d, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

const authed = (req) => {
  const pass = Netlify.env.get("ADMIN_PASSWORD");
  return !!pass && req.headers.get("Authorization") === `Bearer ${pass}`;
};

const s = (v, n) => String(v ?? "").slice(0, n);
const img = (v) => { const u = s(v, 300); return u.startsWith("/") || u.startsWith("https://") ? u : ""; };
const list = (a, max) => (Array.isArray(a) ? a.slice(0, max) : []);

function sanitize(b) {
  const c = b.contact || {};
  return {
    brand: s(b.brand, 80), logo: img(b.logo), tagline: s(b.tagline, 120),
    intro: s(b.intro, 600), about: s(b.about, 1200),
    services: list(b.services, 12).map((x) => ({ title: s(x.title, 80), text: s(x.text, 300) })),
    cars: list(b.cars, 40).map((x) => ({ name: s(x.name, 80), details: s(x.details, 200), price: s(x.price, 60), image: img(x.image), busy: !!x.busy })),
    gallery: list(b.gallery, 60).map(img).filter(Boolean),
    contact: {
      phone: s(c.phone, 30), whatsapp: s(c.whatsapp, 30).replace(/\D/g, ""), email: s(c.email, 120),
      instagram: s(c.instagram, 80), tiktok: s(c.tiktok, 80), facebook: s(c.facebook, 300),
      address: s(c.address, 200), map: s(c.map, 200)
    }
  };
}

export default async (req) => {
  const route = new URL(req.url).pathname.replace(/^\/api/, "").replace(/\/$/, "");
  const content = getStore("content");
  const images = getStore("images");

  if (route === "/content" && req.method === "GET") {
    return json((await content.get("main", { type: "json" })) ?? DEFAULT);
  }
  if (route === "/login" && req.method === "POST") {
    return authed(req) ? json({ ok: true }) : json({ error: "Kodi është i gabuar." }, 401);
  }
  if (route === "/content" && req.method === "PUT") {
    if (!authed(req)) return json({ error: "Nuk ke leje." }, 401);
    let body;
    try { body = await req.json(); } catch { return json({ error: "JSON i pavlefshëm." }, 400); }
    await content.setJSON("main", sanitize(body));
    return json({ ok: true });
  }
  if (route === "/upload" && req.method === "POST") {
    if (!authed(req)) return json({ error: "Nuk ke leje." }, 401);
    let body;
    try { body = await req.json(); } catch { return json({ error: "JSON i pavlefshëm." }, 400); }
    const m = /^data:image\/jpeg;base64,(.+)$/.exec(body.data || "");
    if (!m) return json({ error: "Foto e pavlefshme." }, 400);
    const bytes = Uint8Array.from(atob(m[1]), (ch) => ch.charCodeAt(0));
    if (bytes.length > 4_000_000) return json({ error: "Foto është shumë e madhe." }, 413);
    const id = crypto.randomUUID();
    await images.set(id, bytes.buffer);
    return json({ url: `/api/img/${id}` });
  }
  if (route.startsWith("/img/") && req.method === "GET") {
    const buf = await images.get(route.slice(5), { type: "arrayBuffer" });
    if (!buf) return new Response("Not found", { status: 404 });
    return new Response(buf, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
  }
  if (route === "/reservations" && req.method === "POST") {
    let b;
    try { b = await req.json(); } catch { return json({ error: "JSON i pavlefshëm." }, 400); }
    if (b.website) return json({ ok: true });
    const r = {
      id: crypto.randomUUID(), car: s(b.car, 80), name: s(b.name, 80), phone: s(b.phone, 30),
      from: s(b.from, 10), to: s(b.to, 10), note: s(b.note, 500), at: new Date().toISOString()
    };
    if (!r.name || r.phone.replace(/\D/g, "").length < 6) return json({ error: "Shkruaj emrin dhe numrin e telefonit." }, 400);
    const all = (await content.get("reservations", { type: "json" })) ?? [];
    all.unshift(r);
    await content.setJSON("reservations", all.slice(0, 300));
    return json({ ok: true });
  }
  if (route === "/reservations" && req.method === "GET") {
    if (!authed(req)) return json({ error: "Nuk ke leje." }, 401);
    return json((await content.get("reservations", { type: "json" })) ?? []);
  }
  if (route.startsWith("/reservations/") && req.method === "DELETE") {
    if (!authed(req)) return json({ error: "Nuk ke leje." }, 401);
    const id = route.slice(14);
    const all = (await content.get("reservations", { type: "json" })) ?? [];
    await content.setJSON("reservations", all.filter((r) => r.id !== id));
    return json({ ok: true });
  }
  return json({ error: "Nuk u gjet." }, 404);
};
