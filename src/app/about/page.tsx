export const metadata = { title: "How it works" };

const steps = [
  ["📷 You snap a photo", "The photo's hidden GPS tag is read on your phone, then the image is redrawn so that location, device and owner details are removed before anything is uploaded."],
  ["🧠 The agent looks at it", "Claude (Anthropic's AI model) looks at the photo and your notes, decides what the problem is and how serious it is, and plans its next steps."],
  ["📍 It finds the address", "It turns your coordinates into a street address with OpenStreetMap."],
  ["🔎 It checks for duplicates", "It checks whether someone already reported the same issue within about 50 m, so reports reinforce each other instead of getting lost."],
  ["🏛️ It finds the right office", "It looks up a hand-checked directory of municipal bodies, departments, helplines, WhatsApp numbers and apps, including tricky cases such as live wires going to the electricity company rather than the municipality."],
  ["📝 It writes the complaint", "In English, Hindi, Marathi, Kannada or Tamil: factual, polite and specific, with the exact location and a clear request."],
  ["⏰ It follows up", "When you file and enter the ticket number, CivicFix starts a clock based on the expected response time. If nothing happens, it drafts a ward-level reminder, then a letter to the Commissioner plus the state grievance portal, and finally an RTI application asking who was responsible and why it wasn't fixed."],
];

export default function About() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">How CivicFix works</h1>
      <p className="text-black/70">
        Most civic complaints fail for two reasons: they go to the wrong office, and nobody follows up. CivicFix is an AI agent that fixes both.
      </p>
      <ol className="space-y-3">
        {steps.map(([t, d]) => (
          <li key={t} className="card p-4">
            <div className="font-semibold">{t}</div>
            <p className="text-sm text-black/70">{d}</p>
          </li>
        ))}
      </ol>
      <section className="card space-y-2 p-4 text-sm text-black/70">
        <h2 className="font-semibold text-ink">Privacy</h2>
        <p>Your cases, letters and photos are stored only in this browser. There is no account and no server database of complaints.</p>
        <p>The cleaned photo and your notes are sent to Claude to write the complaint, and are not stored by CivicFix. Anthropic&apos;s API does not use API traffic to train models by default.</p>
        <p>To spot duplicates, each new report adds an anonymous pin (issue type, short title, location) to the community map.</p>
      </section>
      <section className="card space-y-2 p-4 text-sm text-black/70">
        <h2 className="font-semibold text-ink">What it doesn&apos;t do</h2>
        <p>It doesn&apos;t file complaints for you or log in anywhere. Government portals need your own account and OTP, so you stay in control and the agent does the tedious parts.</p>
        <p>Contacts are verified for Pune, Mumbai, Bengaluru, Delhi and Chennai. Other cities get national channels (Swachhata app, CPGRAMS) until someone adds a profile.</p>
      </section>
    </div>
  );
}
