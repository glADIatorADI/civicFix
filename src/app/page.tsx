import { ReportForm } from "@/components/ReportForm";
import { InstallButton } from "@/components/InstallButton";

export default function Home() {
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-brand-900">
          Report it once. <span className="text-brand-600">Follow up until it&apos;s fixed.</span>
        </h1>
        <p className="text-black/70">
          Snap a pothole, garbage dump, broken streetlight or open manhole. CivicFix&apos;s AI agent works out which department is
          responsible, writes the complaint, and drafts the reminders, escalations and RTI if nobody acts.
        </p>
        <ol className="grid grid-cols-3 gap-2 text-center text-xs font-medium text-black/60">
          <li className="card p-2"><span className="block text-lg">📷</span>Snap</li>
          <li className="card p-2"><span className="block text-lg">🏛️</span>Right office</li>
          <li className="card p-2"><span className="block text-lg">⏰</span>Auto follow-up</li>
        </ol>
        <InstallButton />
      </section>
      <ReportForm />
    </div>
  );
}
